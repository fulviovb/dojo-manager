// Instituições parceiras (RE-01, RE-19, RE-36). Só admin; tudo por escola_id.
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { Instituicao, PlanoMensalidade, AssinaturaAluno, AssinaturaValor, Usuario } = require('../models');
const { recalcularEmAberto, historicoPorAssinatura, carregarInstituicoes, camposFinanceiros } = require('../services/mensalidadeService');
const { erroRegraDivisao, valoresDaAssinaturaNoMes, cent, real, parteInstituicaoCent, resolverDivisao } = require('../utils/divisaoFinanceira');
const { dataLocalISO } = require('../utils/data');

const CAMPOS = ['nome', 'forma_recebimento', 'tipo_divisao', 'valor_divisao', 'valor_divisao_matricula', 'dia_previsto', 'ativa', 'modelo_demonstrativo'];
const pickBruto = (obj) => Object.fromEntries(CAMPOS.filter((c) => obj[c] !== undefined).map((c) => [c, obj[c] === '' ? null : obj[c]]));
// Campos aceitos; o modelo do demonstrativo passa pela whitelist abaixo
function pick(obj) {
  const d = pickBruto(obj || {});
  if (d.modelo_demonstrativo !== undefined) {
    const { modelo, erro } = limparModelo(d.modelo_demonstrativo);
    if (erro) d.__erro = erro; else d.modelo_demonstrativo = modelo;
  }
  return d;
}

// Como ler o demonstrativo (RE-28, RE-37): colunas por letra (A, B…), vazio
// = o sistema descobre; cores: true (verde pago, vermelho não), false
// (todas pagas) ou null (automático). Só esses campos são guardados.
const COLUNAS_MODELO = ['aluno', 'responsavel', 'valor_cheio', 'repasse', 'data'];
function limparModelo(m) {
  if (m === null || m === undefined) return { modelo: null };
  if (typeof m !== 'object' || Array.isArray(m)) return { erro: 'Modelo do demonstrativo inválido' };
  const colunas = {};
  for (const k of COLUNAS_MODELO) {
    const v = String(m.colunas?.[k] ?? '').trim().toUpperCase();
    if (!v) continue;
    if (!/^[A-Z]{1,2}$/.test(v)) return { erro: `Coluna "${v}" inválida: use a letra da coluna (A, B, C…)` };
    colunas[k] = v;
  }
  const usa_cores = m.usa_cores === true || m.usa_cores === false ? m.usa_cores : null;
  return { modelo: Object.keys(colunas).length || usa_cores !== null ? { colunas, usa_cores } : null };
}

function validar(dados, atual = {}) {
  if (dados.__erro) return dados.__erro;
  const v = { ...atual, ...dados };
  if (!String(v.nome || '').trim()) return 'Informe o nome';
  if (!['repasse', 'liquido'].includes(v.forma_recebimento)) return 'Forma de recebimento inválida';
  const erro = erroRegraDivisao(v.tipo_divisao, v.valor_divisao, { obrigatoria: true });
  if (erro) return erro;
  if (v.valor_divisao_matricula !== null && v.valor_divisao_matricula !== undefined) {
    const erroMat = erroRegraDivisao(v.tipo_divisao, v.valor_divisao_matricula);
    if (erroMat) return `Taxa de matrícula: ${erroMat}`;
  }
  if (v.dia_previsto !== null && v.dia_previsto !== undefined) {
    const d = Number(v.dia_previsto);
    if (!Number.isInteger(d) || d < 1 || d > 31) return 'Dia previsto deve ser entre 1 e 31';
  }
  if (v.forma_recebimento === 'liquido' && !v.dia_previsto) {
    return 'Informe o dia previsto do depósito: sem ele não há como saber quando a mensalidade vence';
  }
  return null;
}

const buscar = (id, escola_id) => Instituicao.findOne({ where: { id, escola_id } });

// Mensalidades cuja instituição é ou pode passar a ser esta: as já gravadas
// com ela e as de planos/assinaturas vinculados a ela.
async function filtroMensalidadesDa(instituicao) {
  const [planos, assinaturas] = await Promise.all([
    PlanoMensalidade.findAll({ where: { escola_id: instituicao.escola_id, instituicao_id: instituicao.id }, attributes: ['id'] }),
    AssinaturaAluno.findAll({ where: { escola_id: instituicao.escola_id, instituicao_id: instituicao.id }, attributes: ['id'] }),
  ]);
  const ou = [{ instituicao_id: instituicao.id }];
  if (planos.length) ou.push({ plano_id: { [Op.in]: planos.map((p) => p.id) } });
  if (assinaturas.length) ou.push({ assinatura_id: { [Op.in]: assinaturas.map((a) => a.id) } });
  return { [Op.or]: ou };
}

const listar = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const where = { escola_id };
    if (req.query.todas !== 'true') where.ativa = true;
    const lista = await Instituicao.findAll({ where, order: [['nome', 'ASC']] });
    const planos = await PlanoMensalidade.findAll({ where: { escola_id, ativo: true, instituicao_id: { [Op.ne]: null } }, attributes: ['id', 'nome', 'instituicao_id'] });
    res.json(lista.map((i) => ({ ...i.toJSON(), planos: planos.filter((p) => p.instituicao_id === i.id).map((p) => ({ id: p.id, nome: p.nome })) })));
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const detalhe = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    res.json(i);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const erroUnico = (e, res) => {
  if (e.name === 'SequelizeUniqueConstraintError') { res.status(409).json({ erro: 'Já existe uma instituição com esse nome' }); return true; }
  return false;
};

const criar = async (req, res) => {
  try {
    const dados = { forma_recebimento: 'repasse', tipo_divisao: 'percentual', ...pick(req.body) };
    const erro = validar(dados);
    if (erro) return res.status(400).json({ erro });
    const i = await Instituicao.create({ ...dados, nome: dados.nome.trim(), escola_id: req.usuario.escola_id });
    res.status(201).json(i);
  } catch (e) { if (!erroUnico(e, res)) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); } }
};

const atualizar = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    const dados = pick(req.body);
    const erro = validar(dados, i.toJSON());
    if (erro) return res.status(400).json({ erro });
    if (dados.nome) dados.nome = dados.nome.trim();
    await i.update(dados);
    // Mudar o cadastro não mexe em mensalidade já gerada (RN-03); a tela
    // pergunta se aplica às em aberto (RE-19).
    const em_aberto_afetadas = await recalcularEmAberto({
      escola_id: i.escola_id, where: await filtroMensalidadesDa(i), simular: true,
    });
    res.json({ ...i.toJSON(), em_aberto_afetadas });
  } catch (e) { if (!erroUnico(e, res)) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); } }
};

// DELETE só desativa
const desativar = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    await i.update({ ativa: false });
    res.json({ mensagem: 'Instituição desativada' });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/instituicoes/:id/aplicar-em-aberto — { simular?: true }
const aplicarEmAberto = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    const where = await filtroMensalidadesDa(i);
    const simular = req.body?.simular === true;
    const alteradas = await sequelize.transaction((transaction) => recalcularEmAberto({
      escola_id: i.escola_id, where, simular, transaction,
    }));
    res.json(simular ? { em_aberto_afetadas: alteradas } : { alteradas });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// ─── Valores por aluno (RE-36) ──────────────────────────────────────────────

const mesValido = (m) => /^\d{4}-\d{2}$/.test(String(m || ''));

async function assinaturasDa(instituicao) {
  const assinaturas = await AssinaturaAluno.findAll({
    where: { escola_id: instituicao.escola_id, status: 'ativa' },
    include: [
      { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] },
      { model: PlanoMensalidade, as: 'Plano' },
    ],
  });
  return assinaturas.filter((a) => (a.instituicao_id || a.Plano?.instituicao_id) === instituicao.id);
}

// GET /api/instituicoes/:id/valores-alunos?mes=AAAA-MM
const valoresAlunos = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    const mes = mesValido(req.query.mes) ? req.query.mes : dataLocalISO().slice(0, 7);
    const mes1 = `${mes}-01`;

    const assinaturas = await assinaturasDa(i);
    const historicos = await historicoPorAssinatura(assinaturas.map((a) => a.id));
    const instituicoesPorId = await carregarInstituicoes(i.escola_id);

    const linhas = assinaturas.map((a) => {
      const historico = historicos.get(a.id) || [];
      const proprios = valoresDaAssinaturaNoMes(a, historico, mes1);
      const efetivo = camposFinanceiros({ assinatura: a, plano: a.Plano, historico, instituicoesPorId, mesReferencia: mes1, dataVencimento: mes1 });
      const inst = parteInstituicaoCent(cent(efetivo.valor), efetivo.tipo_divisao, efetivo.valor_divisao);
      const proximas = historico.filter((h) => h.vigente_desde > mes1).map((h) => h.vigente_desde).sort();
      // Regra que vale quando o aluno não tem regra própria (plano, senão instituição)
      const padrao = resolverDivisao({ assinatura: a, valores: {}, plano: a.Plano, instituicoesPorId });
      return {
        assinatura_id: a.id,
        aluno: { id: a.Aluno?.id, nome: a.Aluno?.nome },
        plano: { id: a.Plano?.id, nome: a.Plano?.nome, valor: a.Plano?.valor, periodicidade: a.Plano?.periodicidade },
        // O que está gravado na assinatura para o mês (vazio = segue o plano / a instituição)
        valor_mensalidade: proprios.valor_mensalidade ?? null,
        tipo_divisao: proprios.tipo_divisao ?? null,
        valor_divisao: proprios.valor_divisao ?? null,
        // Resultado efetivo no mês
        efetivo: {
          valor: efetivo.valor, tipo_divisao: efetivo.tipo_divisao, valor_divisao: efetivo.valor_divisao,
          parte_instituicao: real(inst), liquido: real(cent(efetivo.valor) - inst),
        },
        regra_padrao: { tipo_divisao: padrao.tipo_divisao, valor_divisao: padrao.valor_divisao },
        mudancas_futuras: proximas,
      };
    }).sort((x, y) => (x.aluno.nome || '').localeCompare(y.aluno.nome || '', 'pt-BR', { sensitivity: 'base' }));

    res.json({ instituicao: i, mes, alunos: linhas });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// PUT /api/instituicoes/:id/valores-alunos
// { mes_inicio: 'AAAA-MM', itens: [{ assinatura_id, valor_mensalidade, tipo_divisao, valor_divisao }] }
// Grava os valores a partir do mês e atualiza as mensalidades PENDENTES
// desse mês em diante. Meses anteriores e faturas pagas não mudam.
const salvarValoresAlunos = async (req, res) => {
  try {
    const i = await buscar(req.params.id, req.usuario.escola_id);
    if (!i) return res.status(404).json({ erro: 'Instituição não encontrada' });
    const { mes_inicio, itens } = req.body || {};
    if (!mesValido(mes_inicio)) return res.status(400).json({ erro: 'Informe o mês de início (AAAA-MM)' });
    if (!Array.isArray(itens) || !itens.length) return res.status(400).json({ erro: 'Nenhum aluno informado' });
    const vigente_desde = `${mes_inicio}-01`;

    const permitidas = new Map((await assinaturasDa(i)).map((a) => [a.id, a]));
    const historicos = await historicoPorAssinatura([...permitidas.keys()]);
    const nulo = (v) => (v === '' || v === undefined ? null : v);

    const gravar = [];
    for (const item of itens) {
      const a = permitidas.get(item.assinatura_id);
      if (!a) return res.status(404).json({ erro: 'Assinatura não encontrada nesta instituição', assinatura_id: item.assinatura_id });
      const novo = {
        valor_mensalidade: nulo(item.valor_mensalidade),
        tipo_divisao: nulo(item.tipo_divisao),
        valor_divisao: nulo(item.valor_divisao),
      };
      if (novo.valor_mensalidade !== null && !(Number(novo.valor_mensalidade) > 0)) {
        return res.status(400).json({ erro: `Mensalidade inválida para ${a.Aluno?.nome}` });
      }
      const erro = erroRegraDivisao(novo.tipo_divisao, novo.valor_divisao);
      if (erro) return res.status(400).json({ erro: `${a.Aluno?.nome}: ${erro}` });

      const atual = valoresDaAssinaturaNoMes(a, historicos.get(a.id) || [], vigente_desde);
      const igual = ['valor_mensalidade', 'valor_divisao'].every((k) => (atual[k] == null ? null : cent(atual[k])) === (novo[k] == null ? null : cent(novo[k])))
        && (atual.tipo_divisao ?? null) === novo.tipo_divisao;
      if (!igual) gravar.push({ a, novo });
    }

    const resultado = await sequelize.transaction(async (transaction) => {
      for (const { a, novo } of gravar) {
        const existente = await AssinaturaValor.findOne({ where: { assinatura_id: a.id, vigente_desde }, transaction });
        if (existente) await existente.update({ ...novo, registrado_por: req.usuario.id }, { transaction });
        else await AssinaturaValor.create({ ...novo, escola_id: i.escola_id, assinatura_id: a.id, vigente_desde, registrado_por: req.usuario.id }, { transaction });
      }
      const ids = gravar.map((g) => g.a.id);
      const alteradas = ids.length ? await recalcularEmAberto({
        escola_id: i.escola_id,
        where: { assinatura_id: { [Op.in]: ids }, mes_referencia: { [Op.gte]: vigente_desde } },
        atualizarValor: true,
        transaction,
      }) : 0;
      return { alunos_alterados: ids.length, mensalidades_atualizadas: alteradas };
    });
    res.json(resultado);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { listar, detalhe, criar, atualizar, desativar, aplicarEmAberto, valoresAlunos, salvarValoresAlunos };
