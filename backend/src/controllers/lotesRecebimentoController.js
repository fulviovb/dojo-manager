// Recebimento em lote da forma B (RE-05 a RE-12; seções 3.3, 7.1 e RT-02).
// Só admin; tudo filtrado por escola_id. O servidor recalcula esperado e
// diferença: não confia nos totais enviados pela tela.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const multer = require('multer');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { LoteRecebimento, Instituicao, Mensalidade, Pagamento, Usuario, PlanoMensalidade, DemonstrativoRelacao } = require('../models');
const { gerarFaturasPendentes } = require('../services/faturaService');
const { calcularLote, motivoDiferenca, realLinha } = require('../utils/loteRecebimento');
const { interpretarDemonstrativo, relacionarLinhas, chaveRelacao } = require('../utils/demonstrativo');
const { lerDemonstrativos } = require('../services/leituraDemonstrativo');
const { cent, real, brutoCent, parteInstituicaoCent } = require('../utils/divisaoFinanceira');
const { dataLocalISO } = require('../utils/data');

// Demonstrativos têm nomes de crianças: pasta FORA de /uploads (que é
// público), servida só pela rota autenticada /:id/anexo (RT-05)
const PASTA_PRIVADA = path.join(__dirname, '..', '..', 'arquivos-privados', 'lotes');
const FORMAS = ['dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'transferencia'];

// Um Excel ou vários prints (RE-27: um print por coluna de blocos)
const MAX_ANEXOS = 6;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: MAX_ANEXOS } }).array('anexos', MAX_ANEXOS);
const uploadMiddleware = (req, res, next) => upload(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ erro: 'Arquivo acima de 10 MB' });
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ erro: `No máximo ${MAX_ANEXOS} arquivos por lote` });
  return res.status(400).json({ erro: 'Não foi possível ler o arquivo enviado' });
});

// Arquivos enviados → [{ buffer, tipo, hash, nome }] ou { erro }
function arquivosRecebidos(files) {
  const lista = [];
  for (const f of files || []) {
    const tipo = tipoDoArquivo(f.buffer);
    if (!tipo) return { erro: `"${f.originalname}": o demonstrativo deve ser XLSX, PDF, JPG ou PNG` };
    lista.push({ buffer: f.buffer, tipo, hash: crypto.createHash('sha256').update(f.buffer).digest('hex'), nome: String(f.originalname || `documento.${tipo}`).slice(0, 300) });
  }
  if (new Set(lista.map((a) => a.hash)).size !== lista.length) return { erro: 'O mesmo arquivo foi enviado duas vezes' };
  return { lista };
}

// RE-33: algum destes arquivos já está em lote (não desfeito) da mesma
// instituição e mês?
async function loteComMesmoDocumento(escola_id, instituicao_id, mes_referencia, hashes, transaction) {
  if (!hashes.length) return null;
  const lotes = await LoteRecebimento.findAll({
    where: { escola_id, instituicao_id, mes_referencia, desfeito_em: null }, attributes: ['id', 'anexos'], transaction,
  });
  return lotes.find((l) => (l.anexos || []).some((a) => hashes.includes(a.hash))) || null;
}

// Tipo pelo conteúdo, não pelo nome (RT-06): XLSX, PDF, JPG e PNG
function tipoDoArquivo(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf.slice(0, 4).toString('latin1') === '%PDF') return 'pdf';
  if (buf[0] === 0x89 && buf.slice(1, 4).toString('latin1') === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04 && buf.includes(Buffer.from('xl/'))) return 'xlsx';
  return null;
}

const mesValido = (m) => /^\d{4}-\d{2}$/.test(String(m || ''));
const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const mesSeguinte = (mes) => { const [a, m] = mes.split('-').map(Number); return dataLocalISO(new Date(a, m, 1)).slice(0, 7); };
const fimDoMes = (mes) => { const [a, m] = mes.split('-').map(Number); return dataLocalISO(new Date(a, m, 0)); };

const INCLUDE_MENSALIDADE = [
  { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] },
  { model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome'] },
];

async function instituicaoDoLote(id, escola_id) {
  const i = await Instituicao.findOne({ where: { id, escola_id } });
  if (!i) return { status: 404, erro: 'Instituição não encontrada' };
  if (i.forma_recebimento !== 'liquido') {
    return { status: 400, erro: 'Recebimento em lote é para instituição que deposita já descontado (forma B)' };
  }
  return { instituicao: i };
}

const linhaMensalidade = (m) => {
  const bruto = brutoCent(m);
  const inst = parteInstituicaoCent(bruto, m.tipo_divisao, m.valor_divisao);
  return {
    id: m.id,
    aluno: { id: m.Aluno?.id, nome: m.Aluno?.nome },
    descricao: m.descricao || m.Plano?.nome || 'Fatura avulsa',
    mes_referencia: m.mes_referencia,
    data_vencimento: m.data_vencimento,
    data_prevista_recebimento: m.data_prevista_recebimento,
    bruto: real(bruto), instituicao: real(inst), liquido: real(bruto - inst),
  };
};

async function mensalidadesEmAberto(escola_id, instituicao_id, mes) {
  await gerarFaturasPendentes(escola_id);
  // Depósito adiantado: o mês escolhido pode ser o próximo (no máximo), e
  // as mensalidades dele são geradas agora, só desta instituição
  const limite = fimDoMes(mesSeguinte(dataLocalISO(new Date()).slice(0, 7)));
  const ate = fimDoMes(mes) < limite ? fimDoMes(mes) : limite;
  await gerarFaturasPendentes(escola_id, { ate, instituicao_id });
  const mensalidades = await Mensalidade.findAll({
    where: { instituicao_id, status: 'pendente', mes_referencia: { [Op.lte]: fimDoMes(mes) } },
    include: [{ ...INCLUDE_MENSALIDADE[0], where: { escola_id } }, INCLUDE_MENSALIDADE[1]],
    order: [['mes_referencia', 'ASC']],
  });
  const inicio = `${mes}-01`;
  const porNome = (a, b) => (a.aluno.nome || '').localeCompare(b.aluno.nome || '', 'pt-BR', { sensitivity: 'base' });
  return {
    do_mes: mensalidades.filter((m) => m.mes_referencia >= inicio).map(linhaMensalidade).sort(porNome),
    atrasadas: mensalidades.filter((m) => m.mes_referencia < inicio).map(linhaMensalidade).sort(porNome),
  };
}

// GET /api/lotes-recebimento/em-aberto?instituicao_id=&mes=AAAA-MM
// Pendentes da instituição no mês (todas vêm marcadas na tela) e as
// atrasadas de meses anteriores (RE-06, RE-10)
const emAberto = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { instituicao_id, mes } = req.query;
    if (!mesValido(mes)) return res.status(400).json({ erro: 'Informe o mês de referência (AAAA-MM)' });
    const r = await instituicaoDoLote(instituicao_id, escola_id);
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json({ instituicao: { id: r.instituicao.id, nome: r.instituicao.nome }, mes, ...(await mensalidadesEmAberto(escola_id, instituicao_id, mes)) });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/lotes-recebimento/ler-demonstrativo — multipart: instituicao_id,
// mes (AAAA-MM), anexos[] (um Excel ou vários prints). Lê LOCALMENTE,
// relaciona com os alunos em aberto da instituição e devolve a conferência
// (RE-26 a RE-33, RE-37). Não grava nada: a tela confirma pelo POST /.
const lerDemonstrativo = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { instituicao_id } = req.body || {};
    const mes = String(req.body?.mes || '').slice(0, 7);
    if (!mesValido(mes)) return res.status(400).json({ erro: 'Informe o mês de referência (AAAA-MM)' });
    const r = await instituicaoDoLote(instituicao_id, escola_id);
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    const { lista, erro } = arquivosRecebidos(req.files);
    if (erro) return res.status(400).json({ erro });
    if (!lista.length) return res.status(400).json({ erro: 'Envie o demonstrativo (Excel, PDF ou print)' });
    if (lista.some((a) => a.tipo === 'xlsx') && lista.length > 1) return res.status(400).json({ erro: 'Envie um Excel sozinho, ou só prints' });

    const repetido = await loteComMesmoDocumento(escola_id, instituicao_id, `${mes}-01`, lista.map((a) => a.hash));
    if (repetido) return res.status(409).json({ erro: 'Este documento já foi usado em outro lote desta instituição e mês', lote_id: repetido.id });

    let paginas;
    try { paginas = await lerDemonstrativos(lista); } catch (e) {
      if (e.status) return res.status(e.status).json({ erro: e.message });
      throw e;
    }
    const leitura = interpretarDemonstrativo(paginas, r.instituicao.modelo_demonstrativo || {});
    const aberto = await mensalidadesEmAberto(escola_id, instituicao_id, mes);
    const todas = [...aberto.do_mes, ...aberto.atrasadas];
    const alunos = [...new Map(todas.map((m) => [m.aluno.id, { id: m.aluno.id, nome: m.aluno.nome }])).values()];
    const relacoes = await DemonstrativoRelacao.findAll({ where: { escola_id, instituicao_id }, attributes: ['nome', 'responsavel', 'bloco', 'aluno_id'], raw: true });
    relacionarLinhas(leitura.linhas, alunos, relacoes);

    // Mensalidade de cada linha relacionada: a do mês; sem ela, a mais antiga.
    // Leitura incerta do OCR cuja alternativa é exatamente o líquido da regra:
    // usa a alternativa e marca (RE-32 continua mostrando).
    const usadas = new Set();
    for (const l of leitura.linhas) {
      l.mensalidade_id = null;
      if (!l.aluno_id || l.situacao === 'nao_pago' || l.repetida) continue;
      const doAluno = todas.filter((m) => m.aluno.id === l.aluno_id && !usadas.has(m.id));
      const m = doAluno.find((x) => x.mes_referencia >= `${mes}-01`) || doAluno[0];
      if (!m) continue;
      l.mensalidade_id = m.id;
      usadas.add(m.id);
      const esperado = cent(m.liquido);
      if (l.repasse !== esperado && (l.repasse_alternativas || []).includes(esperado)) {
        l.repasse_alternativas = [l.repasse, ...l.repasse_alternativas.filter((a) => a !== esperado)];
        l.repasse = esperado;
        l.leitura_ajustada = 'regra';
      }
    }
    const reais = (v) => (v === null || v === undefined ? null : real(v));
    res.json({
      instituicao: { id: r.instituicao.id, nome: r.instituicao.nome },
      mes,
      origem: lista[0].tipo === 'xlsx' ? 'xlsx' : 'imagem',
      arquivos: lista.map((a) => ({ nome: a.nome, tipo: a.tipo })),
      paginas: paginas.map((pg) => pg.nome),
      usa_cores: leitura.usa_cores,
      colunas: leitura.colunas,
      avisos: leitura.avisos,
      totais: {
        geral: reais(leitura.totais.geral),
        soma_pagas: reais(leitura.totais.soma_pagas),
        blocos: leitura.totais.blocos.map((b) => ({ ...b, soma: reais(b.soma), subtotal: reais(b.subtotal) })),
      },
      linhas: leitura.linhas.map((l, i) => ({
        indice: i, pagina: l.pagina, linha: l.linha, bloco: l.bloco, nome: l.nome, responsavel: l.responsavel,
        valor_cheio: reais(l.valor_cheio), repasse: reais(l.repasse), data: l.data, data_fora: !!l.data_fora,
        cor: l.cor, situacao: l.situacao, repetida: !!l.repetida,
        leitura_ajustada: l.leitura_ajustada || null,
        repasse_lido: l.leitura_ajustada ? reais(l.repasse_alternativas?.[0]) : null,
        aluno_id: l.aluno_id, confianca: l.confianca, candidatos: l.candidatos, mensalidade_id: l.mensalidade_id,
      })),
      ...aberto,
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro ao ler o demonstrativo' }); }
};

// Valida o corpo e calcula. Devolve { status, corpo } em erro, ou o cálculo.
// Com `transaction`, trava as mensalidades (lock UPDATE) — RT-02.
async function prepararLote(body, escola_id, transaction) {
  const { instituicao_id, mes_referencia, data_recebimento, forma_pagamento, valor_recebido, itens } = body || {};
  const r = await instituicaoDoLote(instituicao_id, escola_id);
  if (r.erro) return { status: r.status, corpo: { erro: r.erro } };
  const mes = String(mes_referencia || '').slice(0, 7);
  if (!mesValido(mes)) return { status: 400, corpo: { erro: 'Informe o mês de referência' } };
  if (!Array.isArray(itens) || !itens.length) return { status: 400, corpo: { erro: 'Marque ao menos uma mensalidade' } };
  const ids = itens.map((i) => i.mensalidade_id);
  if (new Set(ids).size !== ids.length) return { status: 400, corpo: { erro: 'Mensalidade repetida no lote' } };
  if (!(cent(valor_recebido) > 0)) return { status: 400, corpo: { erro: 'Informe o valor recebido' } };

  const mensalidades = await Mensalidade.findAll({
    where: { id: { [Op.in]: ids } },
    include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'], where: { escola_id } }],
    transaction,
    ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });
  const porId = new Map(mensalidades.map((m) => [m.id, m]));
  if (ids.some((id) => !porId.get(id) || porId.get(id).instituicao_id !== instituicao_id)) {
    return { status: 404, corpo: { erro: 'Mensalidade não encontrada nesta instituição' } };
  }
  const indisponiveis = mensalidades.filter((m) => m.status !== 'pendente').map((m) => m.id);
  if (indisponiveis.length) {
    return { status: 409, corpo: { erro: 'Alguma mensalidade do lote já foi paga ou cancelada. Recarregue a lista.', mensalidades: indisponiveis } };
  }

  const calc = calcularLote(itens.map((i) => {
    const m = porId.get(i.mensalidade_id);
    return { id: m.id, valor: m.valor, desconto: m.desconto, juros: m.juros, tipo_divisao: m.tipo_divisao, valor_divisao: m.valor_divisao, valor_liquido: i.valor_liquido };
  }), valor_recebido);

  if (calc.recebido > calc.bruto) {
    return { status: 400, corpo: { erro: 'O valor recebido passa do valor cheio das mensalidades marcadas. Provavelmente falta incluir alguma mensalidade.', bruto: real(calc.bruto) } };
  }
  return { instituicao: r.instituicao, mes, mensalidades: porId, calc, forma_pagamento, data_recebimento };
}

const resumoCalculo = (calc) => ({
  bruto: real(calc.bruto),
  esperado: real(calc.esperado),
  recebido: real(calc.recebido),
  diferenca: real(calc.diferenca),
  faltam_alunos: calc.faltamAlunos,
  pode_distribuir: calc.foraDoIntervalo.length === 0,
  itens: calc.itens.map(realLinha),
});

// POST /api/lotes-recebimento/simular — mesmo corpo, sem gravar
const simular = async (req, res) => {
  try {
    const p = await prepararLote(req.body, req.usuario.escola_id);
    if (p.status) return res.status(p.status).json(p.corpo);
    res.json(resumoCalculo(p.calc));
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/lotes-recebimento — JSON, ou multipart com `dados` (JSON) + `anexos`
const confirmar = async (req, res) => {
  const caminhosGravados = [];
  const apagarGravados = () => Promise.all(caminhosGravados.map((c) => fs.rm(c, { force: true }).catch(() => {})));
  try {
    const escola_id = req.usuario.escola_id;
    let body = req.body;
    if (typeof body?.dados === 'string') {
      try { body = JSON.parse(body.dados); } catch { return res.status(400).json({ erro: 'Dados do lote inválidos' }); }
    }
    if (!dataValida(body?.data_recebimento)) return res.status(400).json({ erro: 'Informe a data do recebimento' });
    if (!FORMAS.includes(body?.forma_pagamento)) return res.status(400).json({ erro: 'Forma de pagamento inválida' });
    const { motivo, erro: erroMotivo } = motivoDiferenca(body.motivo_diferenca, body.motivo_texto);
    if (erroMotivo) return res.status(400).json({ erro: erroMotivo });

    // Anexos: conferidos pelo conteúdo (RT-06) e pelo hash (mesmo documento,
    // mesma instituição e mês = recusado, RE-33)
    const { lista: anexos, erro: erroAnexo } = arquivosRecebidos(req.files);
    if (erroAnexo) return res.status(400).json({ erro: erroAnexo });
    const totalDocumento = body.total_documento === undefined || body.total_documento === null || body.total_documento === '' ? null : cent(body.total_documento);
    if (totalDocumento !== null && !(totalDocumento >= 0)) return res.status(400).json({ erro: 'Total do documento inválido' });
    const origem = ['xlsx', 'imagem'].includes(body.origem) ? body.origem : 'manual';

    const resultado = await sequelize.transaction(async (t) => {
      const p = await prepararLote(body, escola_id, t);
      if (p.status) return p;
      const { calc } = p;
      if (calc.diferenca !== 0 && !motivo) {
        return { status: 422, corpo: { erro: 'Há diferença entre o recebido e o esperado. Desmarque quem não pagou ou informe o motivo.', esperado: real(calc.esperado), diferenca: real(calc.diferenca), faltam_alunos: calc.faltamAlunos } };
      }
      // RE-31: total do documento, soma das baixas e depósito batem, ou motivo
      if (totalDocumento !== null && (totalDocumento !== calc.esperado || totalDocumento !== calc.recebido) && !motivo) {
        return { status: 422, corpo: { erro: 'O total do documento não bate com a soma das baixas ou com o depósito. Resolva as linhas ou informe o motivo.', total_documento: real(totalDocumento), esperado: real(calc.esperado), recebido: real(calc.recebido) } };
      }
      if (calc.foraDoIntervalo.length) {
        return { status: 400, corpo: { erro: 'A diferença não cabe nas mensalidades marcadas. Confira o valor recebido e as mensalidades.' } };
      }
      const mes_referencia = `${p.mes}-01`;
      const repetido = await loteComMesmoDocumento(escola_id, p.instituicao.id, mes_referencia, anexos.map((a) => a.hash), t);
      if (repetido) return { status: 409, corpo: { erro: 'Este documento já foi usado em outro lote desta instituição e mês', lote_id: repetido.id } };

      const lote = await LoteRecebimento.create({
        escola_id, instituicao_id: p.instituicao.id, mes_referencia,
        data_recebimento: body.data_recebimento, forma_pagamento: body.forma_pagamento,
        valor_bruto: real(calc.bruto), valor_esperado: real(calc.esperado), valor_recebido: real(calc.recebido),
        diferenca: real(calc.diferenca), motivo_diferenca: motivo, observacao: body.observacao || null,
        total_documento: totalDocumento === null ? null : real(totalDocumento),
        origem: anexos.length ? origem : 'manual', registrado_por: req.usuario.id,
        itens: calc.itens.map((l) => {
          const m = p.mensalidades.get(l.id);
          return {
            mensalidade_id: l.id, aluno_id: m.aluno_id, aluno: m.Aluno?.nome, mes_referencia: m.mes_referencia,
            bruto: real(l.bruto), instituicao: real(l.instituicao), liquido: real(l.liquido), liquido_esperado: real(l.esperado),
          };
        }),
      }, { transaction: t });

      for (const l of calc.itens) {
        await Pagamento.create({
          mensalidade_id: l.id,
          valor_pago: real(l.bruto), // bruto: recibo e histórico não mudam (RN-01)
          valor_instituicao: real(l.instituicao),
          valor_liquido: real(l.liquido),
          data_pagamento: body.data_recebimento,
          forma_pagamento: body.forma_pagamento,
          lote_id: lote.id,
          observacao: `Recebido em lote de ${p.instituicao.nome}`,
        }, { transaction: t });
        await p.mensalidades.get(l.id).update({ status: 'pago' }, { transaction: t });
      }

      // RE-29: memoriza nome no documento → aluno, para os próximos meses.
      // O aluno vem da mensalidade (do servidor), não da tela.
      const relacoes = Array.isArray(body.relacoes) ? body.relacoes : [];
      for (const r of relacoes) {
        const m = p.mensalidades.get(r?.mensalidade_id);
        if (!m || !String(r.nome || '').trim()) continue;
        const k = chaveRelacao(r);
        const chave = { escola_id, instituicao_id: p.instituicao.id, nome: k.nome.slice(0, 200), responsavel: k.responsavel.slice(0, 200), bloco: k.bloco.slice(0, 200) };
        const existente = await DemonstrativoRelacao.findOne({ where: chave, transaction: t, lock: t.LOCK.UPDATE });
        if (existente) await existente.update({ aluno_id: m.aluno_id, usado_em: new Date() }, { transaction: t });
        else await DemonstrativoRelacao.create({ ...chave, aluno_id: m.aluno_id, usado_em: new Date() }, { transaction: t });
      }

      if (anexos.length) {
        const pasta = path.join(PASTA_PRIVADA, escola_id);
        await fs.mkdir(pasta, { recursive: true });
        const gravados = [];
        for (const [i, a] of anexos.entries()) {
          const caminho = path.join(pasta, `${lote.id}-${i + 1}.${a.tipo}`);
          caminhosGravados.push(caminho);
          await fs.writeFile(caminho, a.buffer);
          gravados.push({ arquivo: path.relative(PASTA_PRIVADA, caminho), nome: a.nome, tipo: a.tipo, hash: a.hash });
        }
        await lote.update({ anexos: gravados }, { transaction: t });
      }
      return { status: 201, corpo: { ...semCaminhos(lote), quantidade: calc.itens.length } };
    });

    if (resultado.status >= 400) await apagarGravados();
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) {
    await apagarGravados();
    console.error(e); res.status(500).json({ erro: 'Erro interno' });
  }
};

// O caminho do arquivo fica no servidor: a tela recebe nome e tipo
function semCaminhos(lote) {
  const j = lote.toJSON ? lote.toJSON() : { ...lote };
  j.anexos = (j.anexos || []).map((a, i) => ({ indice: i, nome: a.nome, tipo: a.tipo }));
  j.tem_anexo = j.anexos.length > 0;
  return j;
}

const INCLUDE_LOTE = [
  { model: Instituicao, as: 'Instituicao', attributes: ['id', 'nome'] },
  { model: Usuario, as: 'RegistradoPor', attributes: ['id', 'nome'] },
  { model: Usuario, as: 'DesfeitoPor', attributes: ['id', 'nome'] },
];

// GET /api/lotes-recebimento?instituicao_id=
const listar = async (req, res) => {
  try {
    const where = { escola_id: req.usuario.escola_id };
    if (req.query.instituicao_id) where.instituicao_id = req.query.instituicao_id;
    const lotes = await LoteRecebimento.findAll({
      where, include: INCLUDE_LOTE, order: [['data_recebimento', 'DESC'], ['created_at', 'DESC']],
    });
    res.json(lotes.map((l) => ({ ...semCaminhos(l), quantidade: (l.itens || []).length })));
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const detalhe = async (req, res) => {
  try {
    const lote = await LoteRecebimento.findOne({
      where: { id: req.params.id, escola_id: req.usuario.escola_id }, include: INCLUDE_LOTE,
    });
    if (!lote) return res.status(404).json({ erro: 'Lote não encontrado' });
    res.json({ ...semCaminhos(lote), quantidade: (lote.itens || []).length });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/lotes-recebimento/:id/anexo/:indice (aceita ?dl_ticket=, ver
// routes/downloads.js)
const baixarAnexo = async (req, res) => {
  try {
    const lote = await LoteRecebimento.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    const anexo = (lote?.anexos || [])[Number(req.params.indice || 0)];
    if (!anexo?.arquivo) return res.status(404).json({ erro: 'Lote sem demonstrativo anexado' });
    const caminho = path.resolve(PASTA_PRIVADA, anexo.arquivo);
    if (!caminho.startsWith(PASTA_PRIVADA + path.sep)) return res.status(404).json({ erro: 'Arquivo não encontrado' });
    res.download(caminho, anexo.nome || path.basename(caminho), (err) => {
      if (err && !res.headersSent) res.status(404).json({ erro: 'Arquivo não encontrado' });
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/lotes-recebimento/:id/desfazer { motivo } — tudo ou nada (RN-10).
// Pagamentos saem e as mensalidades voltam a pendente; o lote fica no
// histórico (RN-13). Pagamento já repassado bloqueia (RN-12).
const desfazer = async (req, res) => {
  try {
    const motivo = String(req.body?.motivo || '').trim();
    if (!motivo) return res.status(400).json({ erro: 'Informe o motivo' });
    const resultado = await sequelize.transaction(async (t) => {
      const lote = await LoteRecebimento.findOne({
        where: { id: req.params.id, escola_id: req.usuario.escola_id }, transaction: t, lock: t.LOCK.UPDATE,
      });
      if (!lote) return { status: 404, corpo: { erro: 'Lote não encontrado' } };
      if (lote.desfeito_em) return { status: 409, corpo: { erro: 'Este lote já foi desfeito' } };
      const pagamentos = await Pagamento.findAll({ where: { lote_id: lote.id }, transaction: t, lock: t.LOCK.UPDATE });
      if (pagamentos.some((p) => p.repasse_id)) {
        return { status: 409, corpo: { erro: 'Há pagamento deste lote incluído em repasse. Desfaça o repasse antes.' } };
      }
      const ids = pagamentos.map((p) => p.mensalidade_id);
      for (const p of pagamentos) await p.destroy({ transaction: t });
      if (ids.length) await Mensalidade.update({ status: 'pendente' }, { where: { id: { [Op.in]: ids }, status: 'pago' }, transaction: t });
      await lote.update({ desfeito_em: new Date(), desfeito_por: req.usuario.id, motivo_desfazer: motivo.slice(0, 300) }, { transaction: t });
      return { status: 200, corpo: { mensagem: 'Lote desfeito', mensalidades_reabertas: ids.length } };
    });
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { uploadMiddleware, emAberto, lerDemonstrativo, simular, confirmar, listar, detalhe, baixarAnexo, desfazer, tipoDoArquivo };
