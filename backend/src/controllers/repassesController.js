// Repasse à instituição (Etapa 3: RE-13, RE-14, RE-15, RE-20; RN-11 a RN-13).
// A repassar = parte da instituição (valor_instituicao) dos pagamentos ainda
// sem repasse e que não vieram de lote: forma A, e as baixas diretas da
// forma B ("recebido direto do responsável"). Lote nunca gera a repassar.
// Só admin; tudo filtrado por escola_id; registrar e desfazer em transação
// com as linhas travadas (RT-02).
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const multer = require('multer');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { Repasse, Instituicao, Mensalidade, Pagamento, Usuario, PlanoMensalidade, Escola } = require('../models');
const { cent, real } = require('../utils/divisaoFinanceira');
const { dataLocalISO } = require('../utils/data');
const { tipoDoArquivo } = require('./lotesRecebimentoController');

const PASTA_PRIVADA = path.join(__dirname, '..', '..', 'arquivos-privados', 'repasses');
const FORMAS = ['dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'transferencia'];
const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }).single('comprovante');
const uploadMiddleware = (req, res, next) => upload(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ erro: 'Arquivo acima de 10 MB' });
  return res.status(400).json({ erro: 'Não foi possível ler o arquivo enviado' });
});

// Pagamentos que podem entrar em repasse (RN-11)
const whereARepassar = { repasse_id: null, lote_id: null, valor_instituicao: { [Op.gt]: 0 } };
const includeMensalidade = (escola_id, instituicao_id) => ({
  model: Mensalidade,
  required: true,
  where: instituicao_id ? { instituicao_id } : { instituicao_id: { [Op.ne]: null } },
  attributes: ['id', 'aluno_id', 'instituicao_id', 'mes_referencia', 'descricao'],
  include: [
    { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'], where: { escola_id } },
    { model: PlanoMensalidade, as: 'Plano', attributes: ['nome'] },
  ],
});

const linhaPagamento = (p) => ({
  pagamento_id: p.id,
  mensalidade_id: p.mensalidade_id,
  aluno: p.Mensalidade?.Aluno?.nome,
  descricao: p.Mensalidade?.descricao || p.Mensalidade?.Plano?.nome || 'Fatura avulsa',
  mes_referencia: p.Mensalidade?.mes_referencia,
  data_pagamento: p.data_pagamento,
  valor_pago: real(cent(p.valor_pago)),
  valor_instituicao: real(cent(p.valor_instituicao)),
  recebido_direto: !!String(p.observacao || '').startsWith('Recebido direto do responsável'),
});

// Total a repassar por instituição (painel e lista de instituições)
async function totaisARepassar(escola_id, ate) {
  const pags = await Pagamento.findAll({
    where: { ...whereARepassar, ...(ate ? { data_pagamento: { [Op.lte]: ate } } : {}) },
    attributes: ['id', 'valor_instituicao'],
    include: [{ ...includeMensalidade(escola_id), attributes: ['instituicao_id'], include: [{ model: Usuario, as: 'Aluno', attributes: [], where: { escola_id } }] }],
  });
  const por = {};
  for (const p of pags) {
    const k = p.Mensalidade.instituicao_id;
    por[k] = (por[k] || 0) + cent(p.valor_instituicao);
  }
  return por; // instituicao_id → centavos
}

// GET /api/repasses/pendentes?ate=AAAA-MM-DD&instituicao_id=
const pendentes = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const ate = dataValida(req.query.ate) ? req.query.ate : dataLocalISO(new Date());
    const { instituicao_id } = req.query;
    const insts = await Instituicao.findAll({ where: { escola_id, ...(instituicao_id ? { id: instituicao_id } : {}) }, order: [['nome', 'ASC']] });
    if (instituicao_id && !insts.length) return res.status(404).json({ erro: 'Instituição não encontrada' });
    const pags = await Pagamento.findAll({
      where: { ...whereARepassar, data_pagamento: { [Op.lte]: ate } },
      include: [includeMensalidade(escola_id, instituicao_id || null)],
      order: [['data_pagamento', 'ASC']],
    });
    const resposta = insts.map((i) => {
      const meus = pags.filter((p) => p.Mensalidade.instituicao_id === i.id);
      const total = meus.reduce((s, p) => s + cent(p.valor_instituicao), 0);
      return {
        instituicao: { id: i.id, nome: i.nome, forma_recebimento: i.forma_recebimento, dia_previsto: i.dia_previsto, ativa: i.ativa },
        total: real(total), quantidade: meus.length, pagamentos: meus.map(linhaPagamento),
      };
    }).filter((r) => instituicao_id || r.quantidade > 0);
    res.json({ ate, instituicoes: resposta });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/repasses — JSON, ou multipart com `dados` (JSON) + `comprovante`
// { instituicao_id, ate, data_repasse, forma_pagamento, observacao, pagamento_ids }
// pagamento_ids são os que a tela mostrou: se algum deixou de estar a
// repassar (outro repasse, desfeito), recusa com 409 em vez de repassar
// coisa diferente da que o usuário viu.
const registrar = async (req, res) => {
  let caminhoGravado = null;
  try {
    const escola_id = req.usuario.escola_id;
    let body = req.body;
    if (typeof body?.dados === 'string') {
      try { body = JSON.parse(body.dados); } catch { return res.status(400).json({ erro: 'Dados do repasse inválidos' }); }
    }
    const { instituicao_id, ate, data_repasse, forma_pagamento, observacao } = body || {};
    if (!dataValida(data_repasse)) return res.status(400).json({ erro: 'Informe a data do repasse' });
    if (!dataValida(ate)) return res.status(400).json({ erro: 'Informe até que data o repasse vale' });
    if (!FORMAS.includes(forma_pagamento)) return res.status(400).json({ erro: 'Forma de pagamento inválida' });
    const ids = Array.isArray(body.pagamento_ids) ? body.pagamento_ids : [];
    if (!ids.length) return res.status(400).json({ erro: 'Não há pagamentos a repassar' });
    if (new Set(ids).size !== ids.length) return res.status(400).json({ erro: 'Pagamento repetido' });

    let anexo = null;
    if (req.file) {
      const tipo = tipoDoArquivo(req.file.buffer);
      if (!tipo || tipo === 'xlsx') return res.status(400).json({ erro: 'Comprovante deve ser PDF, JPG ou PNG' });
      anexo = { tipo, nome: String(req.file.originalname || `comprovante.${tipo}`).slice(0, 300), hash: crypto.createHash('sha256').update(req.file.buffer).digest('hex') };
    }

    const resultado = await sequelize.transaction(async (t) => {
      const inst = await Instituicao.findOne({ where: { id: instituicao_id, escola_id }, transaction: t });
      if (!inst) return { status: 404, corpo: { erro: 'Instituição não encontrada' } };
      const pags = await Pagamento.findAll({
        where: { id: { [Op.in]: ids } },
        include: [includeMensalidade(escola_id, inst.id)],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (pags.length !== ids.length) return { status: 404, corpo: { erro: 'Pagamento não encontrado nesta instituição' } };
      const indisponiveis = pags.filter((p) => p.repasse_id || p.lote_id || !(cent(p.valor_instituicao) > 0) || p.data_pagamento > ate).map((p) => p.id);
      if (indisponiveis.length) {
        return { status: 409, corpo: { erro: 'Algum pagamento já foi repassado ou mudou. Recarregue a lista.', pagamentos: indisponiveis } };
      }
      const total = pags.reduce((s, p) => s + cent(p.valor_instituicao), 0);
      const repasse = await Repasse.create({
        escola_id, instituicao_id: inst.id, data_repasse, ate, valor: real(total), forma_pagamento,
        observacao: observacao ? String(observacao).slice(0, 2000) : null,
        itens: pags.sort((a, b) => String(a.data_pagamento).localeCompare(String(b.data_pagamento))).map(linhaPagamento),
        registrado_por: req.usuario.id,
      }, { transaction: t });
      await Pagamento.update({ repasse_id: repasse.id }, { where: { id: { [Op.in]: ids } }, transaction: t });
      if (anexo) {
        const pasta = path.join(PASTA_PRIVADA, escola_id);
        await fs.mkdir(pasta, { recursive: true });
        caminhoGravado = path.join(pasta, `${repasse.id}.${anexo.tipo}`);
        await fs.writeFile(caminhoGravado, req.file.buffer);
        await repasse.update({ anexo: { ...anexo, arquivo: path.relative(PASTA_PRIVADA, caminhoGravado) } }, { transaction: t });
      }
      return { status: 201, corpo: { ...publico(repasse), quantidade: pags.length } };
    });
    if (resultado.status >= 400 && caminhoGravado) await fs.rm(caminhoGravado, { force: true });
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) {
    if (caminhoGravado) await fs.rm(caminhoGravado, { force: true }).catch(() => {});
    console.error(e); res.status(500).json({ erro: 'Erro interno' });
  }
};

// O caminho do arquivo fica no servidor
function publico(r) {
  const j = r.toJSON ? r.toJSON() : { ...r };
  j.tem_comprovante = !!j.anexo?.arquivo;
  j.comprovante_nome = j.anexo?.nome || null;
  delete j.anexo;
  return j;
}

const INCLUDE = [
  { model: Instituicao, as: 'Instituicao', attributes: ['id', 'nome', 'forma_recebimento'] },
  { model: Usuario, as: 'RegistradoPor', attributes: ['id', 'nome'] },
  { model: Usuario, as: 'DesfeitoPor', attributes: ['id', 'nome'] },
];

// GET /api/repasses?instituicao_id=
const listar = async (req, res) => {
  try {
    const where = { escola_id: req.usuario.escola_id };
    if (req.query.instituicao_id) where.instituicao_id = req.query.instituicao_id;
    const lista = await Repasse.findAll({ where, include: INCLUDE, order: [['data_repasse', 'DESC'], ['created_at', 'DESC']] });
    res.json(lista.map((r) => ({ ...publico(r), quantidade: (r.itens || []).length })));
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/repasses/:id — também alimenta o demonstrativo imprimível (RE-15)
const detalhe = async (req, res) => {
  try {
    const r = await Repasse.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id }, include: INCLUDE });
    if (!r) return res.status(404).json({ erro: 'Repasse não encontrado' });
    const escola = await Escola.findByPk(req.usuario.escola_id);
    res.json({
      ...publico(r), quantidade: (r.itens || []).length,
      escola: { nome: escola?.nome || '', cnpj: escola?.cnpj || null, assinatura_url: escola?.assinatura_url || null },
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/repasses/:id/comprovante (aceita ?dl_ticket=)
const baixarComprovante = async (req, res) => {
  try {
    const r = await Repasse.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!r?.anexo?.arquivo) return res.status(404).json({ erro: 'Repasse sem comprovante' });
    const caminho = path.resolve(PASTA_PRIVADA, r.anexo.arquivo);
    if (!caminho.startsWith(PASTA_PRIVADA + path.sep)) return res.status(404).json({ erro: 'Arquivo não encontrado' });
    res.download(caminho, r.anexo.nome || path.basename(caminho), (err) => {
      if (err && !res.headersSent) res.status(404).json({ erro: 'Arquivo não encontrado' });
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/repasses/:id/desfazer { motivo } — os pagamentos voltam a
// "a repassar"; o repasse fica no histórico (RN-13)
const desfazer = async (req, res) => {
  try {
    const motivo = String(req.body?.motivo || '').trim();
    if (!motivo) return res.status(400).json({ erro: 'Informe o motivo' });
    const resultado = await sequelize.transaction(async (t) => {
      const r = await Repasse.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id }, transaction: t, lock: t.LOCK.UPDATE });
      if (!r) return { status: 404, corpo: { erro: 'Repasse não encontrado' } };
      if (r.desfeito_em) return { status: 409, corpo: { erro: 'Este repasse já foi desfeito' } };
      const [liberados] = await Pagamento.update({ repasse_id: null }, { where: { repasse_id: r.id }, transaction: t });
      await r.update({ desfeito_em: new Date(), desfeito_por: req.usuario.id, motivo_desfazer: motivo.slice(0, 300) }, { transaction: t });
      return { status: 200, corpo: { mensagem: 'Repasse desfeito', pagamentos_liberados: liberados } };
    });
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { uploadMiddleware, pendentes, registrar, listar, detalhe, baixarComprovante, desfazer, totaisARepassar };
