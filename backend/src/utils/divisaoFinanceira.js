// Divisão da mensalidade entre instituição parceira e professor
// (gestao-financeira/escola-lote-e-repasse.md, seção 3). Funções puras, sem
// banco: contas em centavos inteiros (RT-03), datas como 'AAAA-MM-DD' locais.
const cent = (v) => Math.round(Number(v || 0) * 100);
const real = (c) => (c / 100).toFixed(2);

const MESES_POR_PERIODICIDADE = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
const TIPOS_DIVISAO = ['percentual', 'valor_fixo'];

const temRegra = (o) => !!o && TIPOS_DIVISAO.includes(o.tipo_divisao)
  && o.valor_divisao !== null && o.valor_divisao !== undefined && o.valor_divisao !== '';

// Bruto = o que a família paga: valor − desconto + juros
const brutoCent = (m) => cent(m.valor) - cent(m.desconto) + cent(m.juros);

// Parte da instituição sobre um bruto: percentual arredondado em centavos, ou
// valor fixo nunca maior que o bruto (seção 3.1).
function parteInstituicaoCent(bruto, tipo, valorDivisao) {
  if (!TIPOS_DIVISAO.includes(tipo) || bruto <= 0) return 0;
  if (tipo === 'percentual') return Math.round((bruto * cent(valorDivisao)) / 10000);
  return Math.min(Math.max(0, cent(valorDivisao)), bruto);
}

// Divide um valor pago (bruto) pela regra gravada na mensalidade (RN-02)
function dividirPagamento(valorPago, mensalidade) {
  const bruto = cent(valorPago);
  const inst = parteInstituicaoCent(bruto, mensalidade.tipo_divisao, mensalidade.valor_divisao);
  return { valor_instituicao: real(inst), valor_liquido: real(bruto - inst) };
}

// Linha de valores da assinatura que vale para o mês (RE-36): a de maior
// vigente_desde <= mês; sem linha, as colunas da própria assinatura.
function valoresDaAssinaturaNoMes(assinatura, historico, mesISO) {
  const mes1 = `${String(mesISO).slice(0, 7)}-01`;
  const linha = (historico || [])
    .filter((h) => h.vigente_desde <= mes1)
    .sort((a, b) => (a.vigente_desde < b.vigente_desde ? 1 : -1))[0];
  return linha || assinatura || {};
}

// Instituição e regra de uma mensalidade de assinatura (RN-04, RN-16, RN-18).
// `valores` = valoresDaAssinaturaNoMes(...). Devolve o que é gravado na
// mensalidade quando ela nasce (RN-03).
function resolverDivisao({ assinatura, valores, plano, instituicoesPorId, matricula = false }) {
  const instituicaoId = assinatura?.instituicao_id || plano?.instituicao_id || null;
  const instituicao = instituicaoId ? instituicoesPorId.get(instituicaoId) : null;
  if (!instituicao) return { instituicao_id: null, instituicao: null, tipo_divisao: null, valor_divisao: '0.00' };

  let tipo; let valor;
  if (matricula && instituicao.valor_divisao_matricula !== null && instituicao.valor_divisao_matricula !== undefined) {
    tipo = instituicao.tipo_divisao; valor = instituicao.valor_divisao_matricula;
  } else {
    const fonte = [valores, plano, instituicao].find(temRegra);
    tipo = fonte.tipo_divisao; valor = fonte.valor_divisao;
  }
  // Valor fixo é por mês: plano trimestral/semestral/anual multiplica (RN-18).
  // Taxa de matrícula é cobrança única: não multiplica.
  if (tipo === 'valor_fixo' && !matricula) {
    valor = real(cent(valor) * (MESES_POR_PERIODICIDADE[plano?.periodicidade] || 1));
  }
  return { instituicao_id: instituicao.id, instituicao, tipo_divisao: tipo, valor_divisao: real(cent(valor)) };
}

function somarMeses(anoMesISO, n) {
  const [a, m] = anoMesISO.slice(0, 7).split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() };
}

// Data prevista de recebimento (RN-05): na forma B, o dia_previsto do mês
// seguinte ao de referência (limitado ao último dia); senão, o vencimento.
function dataPrevistaRecebimento({ instituicao, mesReferencia, dataVencimento }) {
  if (instituicao?.forma_recebimento === 'liquido' && instituicao.dia_previsto && mesReferencia) {
    const { ano, mes } = somarMeses(String(mesReferencia), 1);
    const ultimo = new Date(ano, mes + 1, 0).getDate();
    const dia = Math.min(Math.max(1, Number(instituicao.dia_previsto)), ultimo);
    return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  }
  return dataVencimento || mesReferencia;
}

// Situação exibida de uma mensalidade (RN-06, RE-16)
function situacaoMensalidade(m, hojeISO, formaRecebimento) {
  if (m.status !== 'pendente') return m.status;
  const prevista = m.data_prevista_recebimento || m.data_vencimento;
  if (prevista && prevista < hojeISO) return 'vencida';
  if (formaRecebimento === 'liquido') return 'aguardando_instituicao';
  return 'pendente';
}

// Valida uma regra de divisão vinda do corpo da requisição. Devolve a
// mensagem de erro, ou null. Os dois campos vazios = sem regra própria.
function erroRegraDivisao(tipo, valor, { obrigatoria = false } = {}) {
  const vazioTipo = tipo === null || tipo === undefined || tipo === '';
  const vazioValor = valor === null || valor === undefined || valor === '';
  if (vazioTipo && vazioValor) return obrigatoria ? 'Informe a regra de divisão' : null;
  if (vazioTipo || vazioValor) return 'Informe o tipo e o valor da divisão juntos';
  if (!TIPOS_DIVISAO.includes(tipo)) return 'Tipo de divisão inválido';
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) return 'Valor da divisão inválido';
  if (tipo === 'percentual' && n > 100) return 'Percentual deve ficar entre 0 e 100';
  return null;
}

module.exports = {
  cent, real, MESES_POR_PERIODICIDADE, TIPOS_DIVISAO,
  brutoCent, parteInstituicaoCent, dividirPagamento,
  valoresDaAssinaturaNoMes, resolverDivisao, dataPrevistaRecebimento,
  situacaoMensalidade, erroRegraDivisao,
};
