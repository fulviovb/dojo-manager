// Ponto único que decide valor, instituição, regra de divisão e data prevista
// de uma mensalidade (seção 8.1). Usado na geração automática, na fatura
// antecipada, na taxa de matrícula, na fatura manual e ao reaplicar cadastro
// às mensalidades em aberto (RE-19, RE-36).
const { Op } = require('sequelize');
const { Instituicao, AssinaturaAluno, AssinaturaValor, PlanoMensalidade, Mensalidade, Usuario } = require('../models');
const {
  real, cent, valoresDaAssinaturaNoMes, resolverDivisao, dataPrevistaRecebimento,
} = require('../utils/divisaoFinanceira');

async function carregarInstituicoes(escola_id, transaction) {
  const lista = await Instituicao.findAll({ where: { escola_id }, transaction });
  return new Map(lista.map((i) => [i.id, i]));
}

async function historicoPorAssinatura(assinaturaIds, transaction) {
  const mapa = new Map();
  if (!assinaturaIds.length) return mapa;
  const linhas = await AssinaturaValor.findAll({ where: { assinatura_id: { [Op.in]: assinaturaIds } }, transaction });
  for (const l of linhas) {
    if (!mapa.has(l.assinatura_id)) mapa.set(l.assinatura_id, []);
    mapa.get(l.assinatura_id).push(l);
  }
  return mapa;
}

// Valor da mensalidade (RN-16): o da assinatura (no mês), senão o do plano
function valorMensalidade(valores, plano) {
  const v = valores?.valor_mensalidade;
  return v !== null && v !== undefined && v !== '' ? real(cent(v)) : real(cent(plano?.valor));
}

// Campos financeiros de uma mensalidade nova. matricula=true: taxa de
// matrícula (regra própria da instituição, sem multiplicar por meses).
function camposFinanceiros({ assinatura, plano, historico, instituicoesPorId, mesReferencia, dataVencimento, matricula = false, valor }) {
  const valores = valoresDaAssinaturaNoMes(assinatura, historico, mesReferencia);
  const div = resolverDivisao({ assinatura, valores, plano, instituicoesPorId, matricula });
  return {
    valor: valor !== undefined ? real(cent(valor)) : valorMensalidade(valores, plano),
    instituicao_id: div.instituicao_id,
    tipo_divisao: div.tipo_divisao,
    valor_divisao: div.valor_divisao,
    data_prevista_recebimento: dataPrevistaRecebimento({ instituicao: div.instituicao, mesReferencia, dataVencimento }),
  };
}

// Assinatura ativa do aluno (a mais recente), para a taxa de matrícula e
// faturas avulsas herdarem a instituição (RE-04)
async function assinaturaAtivaDoAluno(escola_id, aluno_id, transaction) {
  return AssinaturaAluno.findOne({
    where: { escola_id, aluno_id, status: 'ativa' },
    include: [{ model: PlanoMensalidade, as: 'Plano' }],
    order: [['created_at', 'DESC']],
    transaction,
  });
}

async function camposTaxaMatricula({ escola_id, aluno_id, valor, data }) {
  const [assinatura, instituicoesPorId] = await Promise.all([
    assinaturaAtivaDoAluno(escola_id, aluno_id),
    carregarInstituicoes(escola_id),
  ]);
  const historico = assinatura ? (await historicoPorAssinatura([assinatura.id])).get(assinatura.id) : [];
  return camposFinanceiros({
    assinatura, plano: assinatura?.Plano, historico, instituicoesPorId,
    mesReferencia: data, dataVencimento: data, matricula: true, valor,
  });
}

// Recalcula instituição, regra e data prevista das mensalidades PENDENTES do
// filtro (pagas nunca mudam — RE-19). atualizarValor: também o valor da
// mensalidade (só as de assinatura, RE-36). simular: só conta. Devolve
// quantas mudam.
async function recalcularEmAberto({ escola_id, where = {}, atualizarValor = false, simular = false, transaction }) {
  const mensalidades = await Mensalidade.findAll({
    where: { ...where, status: 'pendente' },
    include: [
      { model: Usuario, as: 'Aluno', attributes: [], where: { escola_id } },
      { model: PlanoMensalidade, as: 'Plano' },
      { model: AssinaturaAluno, as: 'Assinatura', include: [{ model: PlanoMensalidade, as: 'Plano' }] },
    ],
    transaction,
  });
  if (!mensalidades.length) return 0;

  const instituicoesPorId = await carregarInstituicoes(escola_id, transaction);
  const historicos = await historicoPorAssinatura([...new Set(mensalidades.map((m) => m.assinatura_id).filter(Boolean))], transaction);
  const ativasPorAluno = new Map();

  let alteradas = 0;
  for (const m of mensalidades) {
    let assinatura = m.Assinatura;
    let plano = m.Plano || m.Assinatura?.Plano;
    const avulsa = !m.assinatura_id && !m.plano_id;
    if (avulsa) {
      if (!ativasPorAluno.has(m.aluno_id)) ativasPorAluno.set(m.aluno_id, await assinaturaAtivaDoAluno(escola_id, m.aluno_id, transaction));
      assinatura = ativasPorAluno.get(m.aluno_id);
      plano = assinatura?.Plano;
    }
    const campos = camposFinanceiros({
      assinatura, plano,
      historico: assinatura ? (historicos.get(assinatura.id) || []) : [],
      instituicoesPorId,
      mesReferencia: m.mes_referencia,
      dataVencimento: m.data_vencimento,
      matricula: avulsa,
      valor: atualizarValor && m.assinatura_id ? undefined : m.valor,
    });
    const mudou = ['valor', 'instituicao_id', 'tipo_divisao', 'valor_divisao', 'data_prevista_recebimento']
      .some((k) => String(m[k] ?? '') !== String(campos[k] ?? ''));
    if (!mudou) continue;
    alteradas += 1;
    if (!simular) await m.update(campos, { transaction });
  }
  return alteradas;
}

module.exports = {
  carregarInstituicoes, historicoPorAssinatura, camposFinanceiros,
  camposTaxaMatricula, assinaturaAtivaDoAluno, recalcularEmAberto, valorMensalidade,
};
