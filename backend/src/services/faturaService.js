const { AssinaturaAluno, Mensalidade, PlanoMensalidade } = require('../models');
const { dataLocalISO } = require('../utils/data');
const { MESES_POR_PERIODICIDADE } = require('../utils/divisaoFinanceira');
const { carregarInstituicoes, historicoPorAssinatura, camposFinanceiros } = require('./mensalidadeService');
const ANTECEDENCIA_GERACAO_DIAS = 5;

function ultimoDiaDoMes(ano, mes) {
  // mes 0-indexado — dia 0 do mês seguinte é o último dia do mês atual
  return new Date(ano, mes + 1, 0).getDate();
}

// Vencimento de um ciclo específico, com clamp de fim de mês (ex: dia 31
// configurado cai no dia 28/29 em fevereiro, nunca "vaza" pro mês seguinte).
function calcularVencimento(ano, mes, diaVencimento) {
  const dia = Math.min(diaVencimento, ultimoDiaDoMes(ano, mes));
  return dataLocalISO(new Date(ano, mes, dia));
}

// Primeira fatura sempre cobre o mês de entrada do aluno (data_inicio) —
// mesmo que o dia de vencimento configurado já tenha passado nesse mês.
// Ex: aluno entra dia 16 com dia_vencimento=5 → primeira fatura vence dia 5
// do mês corrente (já vencida), não pula pro mês seguinte: ele deve o mês
// em que está entrando, não o próximo. Os ciclos seguintes (proximoCiclo)
// continuam normalmente a partir daí.
function calcularPrimeiroVencimento(dataInicioISO, diaVencimento) {
  const inicio = new Date(dataInicioISO + 'T00:00:00');
  return calcularVencimento(inicio.getFullYear(), inicio.getMonth(), diaVencimento);
}

function proximoCiclo(vencimentoAtualISO, diaVencimento, mesesIntervalo) {
  const atual = new Date(vencimentoAtualISO + 'T00:00:00');
  return calcularVencimento(atual.getFullYear(), atual.getMonth() + mesesIntervalo, diaVencimento);
}

// Gera (idempotente) todas as faturas pendentes de ciclos que já entraram
// na janela de antecedência (venc <= hoje + ANTECEDENCIA_GERACAO_DIAS) de
// todas as assinaturas ativas da escola. Sem cron: chamada no início de
// leituras relevantes, igual ao padrão de aulasController.gerarAulasPorData.
// A fatura mantém a data_vencimento real — só a geração antecipa.
//
// Opções (só o Receber em lote usa): `ate` estende o limite até essa data e
// `instituicao_id` restringe às assinaturas dessa instituição (a da
// assinatura, senão a do plano). Serve para a instituição que deposita
// adiantado (ex: em dezembro, as mensalidades de janeiro).
async function gerarFaturasPendentes(escola_id, opcoes = {}) {
  const padrao = dataLocalISO(new Date(Date.now() + ANTECEDENCIA_GERACAO_DIAS * 24 * 60 * 60 * 1000));
  const limiteGeracao = opcoes.ate && opcoes.ate > padrao ? opcoes.ate : padrao;

  let assinaturas = await AssinaturaAluno.findAll({
    where: { escola_id, status: 'ativa' },
    include: [{ model: PlanoMensalidade, as: 'Plano' }],
  });
  if (opcoes.instituicao_id) {
    assinaturas = assinaturas.filter((a) => (a.instituicao_id || a.Plano?.instituicao_id) === opcoes.instituicao_id);
  }

  if (!assinaturas.length) return;
  const instituicoesPorId = await carregarInstituicoes(escola_id);
  const historicos = await historicoPorAssinatura(assinaturas.map((a) => a.id));

  for (const assinatura of assinaturas) {
    const meses = MESES_POR_PERIODICIDADE[assinatura.Plano.periodicidade] || 1;
    let venc = assinatura.proximo_vencimento;

    while (venc <= limiteGeracao) {
      await Mensalidade.findOrCreate({
        where: { assinatura_id: assinatura.id, data_vencimento: venc },
        defaults: {
          aluno_id: assinatura.aluno_id,
          plano_id: assinatura.plano_id,
          assinatura_id: assinatura.id,
          mes_referencia: venc,
          data_vencimento: venc,
          status: 'pendente',
          ...camposFinanceiros({
            assinatura, plano: assinatura.Plano, historico: historicos.get(assinatura.id) || [],
            instituicoesPorId, mesReferencia: venc, dataVencimento: venc,
          }),
        },
      });
      venc = proximoCiclo(venc, assinatura.dia_vencimento, meses);
    }

    if (venc !== assinatura.proximo_vencimento) {
      await assinatura.update({ proximo_vencimento: venc });
    }
  }
}

// Gera (ou reaproveita, se já existir) a fatura do ciclo atual de uma
// assinatura antes do vencimento normal — para quem quer pagar adiantado.
// Idempotente: se a assinatura já tem uma fatura pendente em aberto (gerada
// antecipadamente ou não), reaproveita ela em vez de criar outra — só avança
// pro próximo ciclo depois que a fatura pendente atual for paga/cancelada.
async function gerarFaturaAntecipada(assinatura) {
  const pendenteExistente = await Mensalidade.findOne({
    where: { assinatura_id: assinatura.id, status: 'pendente' },
    order: [['data_vencimento', 'DESC']],
  });
  if (pendenteExistente) return { fatura: pendenteExistente, criada: false };

  const plano = assinatura.Plano || await assinatura.getPlano();
  const meses = MESES_POR_PERIODICIDADE[plano.periodicidade] || 1;
  const instituicoesPorId = await carregarInstituicoes(assinatura.escola_id);
  const historico = (await historicoPorAssinatura([assinatura.id])).get(assinatura.id) || [];
  const venc = assinatura.proximo_vencimento;

  const [fatura, criada] = await Mensalidade.findOrCreate({
    where: { assinatura_id: assinatura.id, data_vencimento: assinatura.proximo_vencimento },
    defaults: {
      aluno_id: assinatura.aluno_id,
      plano_id: assinatura.plano_id,
      assinatura_id: assinatura.id,
      mes_referencia: venc,
      data_vencimento: venc,
      status: 'pendente',
      ...camposFinanceiros({ assinatura, plano, historico, instituicoesPorId, mesReferencia: venc, dataVencimento: venc }),
    },
  });

  if (criada) {
    const proximo = proximoCiclo(assinatura.proximo_vencimento, assinatura.dia_vencimento, meses);
    await assinatura.update({ proximo_vencimento: proximo });
  }

  return { fatura, criada };
}

module.exports = {
  calcularPrimeiroVencimento,
  proximoCiclo,
  gerarFaturasPendentes,
  gerarFaturaAntecipada,
};
