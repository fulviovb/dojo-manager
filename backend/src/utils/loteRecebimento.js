// Cálculo do lote sem demonstrativo (escola-lote-e-repasse.md, seção 3.3).
// Funções puras, em centavos inteiros.
const { cent, real, brutoCent, parteInstituicaoCent } = require('./divisaoFinanceira');

// itens: [{ id, valor, desconto, juros, tipo_divisao, valor_divisao, valor_liquido? }]
// valor_liquido (opcional) vem do demonstrativo: é o líquido daquele aluno
// (RN-14), e a parte da instituição passa a ser bruto − líquido.
function calcularLote(itens, valorRecebido) {
  const linhas = itens.map((m) => {
    const bruto = brutoCent(m);
    const doDocumento = m.valor_liquido !== undefined && m.valor_liquido !== null && m.valor_liquido !== '';
    const esperado = doDocumento
      ? cent(m.valor_liquido)
      : bruto - parteInstituicaoCent(bruto, m.tipo_divisao, m.valor_divisao);
    return { id: m.id, bruto, esperado, doDocumento };
  });
  const brutoTotal = linhas.reduce((s, l) => s + l.bruto, 0);
  const esperadoTotal = linhas.reduce((s, l) => s + l.esperado, 0);
  const recebido = cent(valorRecebido);
  const diferenca = recebido - esperadoTotal;

  // Diferença distribuída na proporção do bruto; os centavos que sobram vão
  // na última. Soma dos líquidos = recebido, exatamente (RN-09).
  let distribuido = 0;
  const finais = linhas.map((l, i) => {
    let parte;
    if (i === linhas.length - 1) parte = diferenca - distribuido;
    else parte = brutoTotal > 0 ? Math.trunc((diferenca * l.bruto) / brutoTotal) : 0;
    distribuido += parte;
    const liquido = l.esperado + parte;
    return { ...l, liquido, instituicao: l.bruto - liquido };
  });
  const foraDoIntervalo = finais.filter((l) => l.liquido < 0 || l.liquido > l.bruto).map((l) => l.id);

  return {
    itens: finais,
    bruto: brutoTotal, esperado: esperadoTotal, recebido, diferenca,
    foraDoIntervalo,
    faltamAlunos: diferenca < 0 ? menorQuantidadeQueSoma(linhas.map((l) => l.esperado), -diferenca) : null,
  };
}

// RE-07: a diferença corresponde ao líquido de quantas mensalidades? Menor
// quantidade cuja soma dá exatamente `alvo`, ou null. O sistema só conta: não
// escolhe quem não pagou.
function menorQuantidadeQueSoma(valores, alvo) {
  if (alvo <= 0 || alvo > 1_000_000) return null; // até R$ 10 mil: conta rápida
  const INF = Number.MAX_SAFE_INTEGER;
  const melhor = new Array(alvo + 1).fill(INF);
  melhor[0] = 0;
  for (const v of valores) {
    if (v <= 0 || v > alvo) continue;
    for (let s = alvo; s >= v; s -= 1) {
      if (melhor[s - v] !== INF && melhor[s - v] + 1 < melhor[s]) melhor[s] = melhor[s - v] + 1;
    }
  }
  return melhor[alvo] === INF ? null : melhor[alvo];
}

const MOTIVOS_DIFERENCA = { desconto: 'Desconto', ajuste: 'Ajuste', arredondamento: 'Arredondamento', outro: 'Outro' };

// Motivo da diferença (RE-08): um dos tipos, e texto obrigatório em "outro".
// Devolve { motivo } ou { erro }.
function motivoDiferenca(tipo, texto) {
  if (!tipo) return { motivo: null };
  if (!MOTIVOS_DIFERENCA[tipo]) return { erro: 'Motivo da diferença inválido' };
  const t = String(texto || '').trim();
  if (tipo === 'outro' && !t) return { erro: 'Descreva o motivo da diferença' };
  return { motivo: t ? `${MOTIVOS_DIFERENCA[tipo]}: ${t}`.slice(0, 300) : MOTIVOS_DIFERENCA[tipo] };
}

const realLinha = (l) => ({ ...l, bruto: real(l.bruto), esperado: real(l.esperado), liquido: real(l.liquido), instituicao: real(l.instituicao) });

module.exports = { calcularLote, menorQuantidadeQueSoma, motivoDiferenca, realLinha, MOTIVOS_DIFERENCA };
