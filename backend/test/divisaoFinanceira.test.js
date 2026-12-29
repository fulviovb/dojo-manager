// Etapa 1 — divisão da mensalidade (escola-lote-e-repasse.md, seções 3 e 11)
// Rodar: docker compose exec backend npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cent, brutoCent, parteInstituicaoCent, dividirPagamento, valoresDaAssinaturaNoMes,
  resolverDivisao, dataPrevistaRecebimento, situacaoMensalidade, erroRegraDivisao,
} = require('../src/utils/divisaoFinanceira');
const { camposFinanceiros } = require('../src/services/mensalidadeService');

const inst = (o) => ({ id: 'i1', forma_recebimento: 'repasse', tipo_divisao: 'percentual', valor_divisao: '30.00', valor_divisao_matricula: null, dia_previsto: 5, ...o });
const mapa = (...is) => new Map(is.map((i) => [i.id, i]));
const plano = (o) => ({ id: 'p1', valor: '100.00', periodicidade: 'mensal', instituicao_id: 'i1', tipo_divisao: null, valor_divisao: null, ...o });

test('R$ 100 com valor fixo de R$ 20: líquido R$ 80; com 60%: líquido R$ 40', () => {
  assert.deepEqual(dividirPagamento('100.00', { tipo_divisao: 'valor_fixo', valor_divisao: '20.00' }), { valor_instituicao: '20.00', valor_liquido: '80.00' });
  assert.deepEqual(dividirPagamento('100.00', { tipo_divisao: 'percentual', valor_divisao: '60.00' }), { valor_instituicao: '60.00', valor_liquido: '40.00' });
});

test('sem regra: parte da instituição zero, líquido = bruto (RN-02)', () => {
  assert.deepEqual(dividirPagamento('150.00', { tipo_divisao: null, valor_divisao: '0.00' }), { valor_instituicao: '0.00', valor_liquido: '150.00' });
});

test('percentual arredonda em centavos; valor fixo nunca passa do bruto', () => {
  assert.equal(parteInstituicaoCent(cent('100.01'), 'percentual', '33.33'), 3333);
  assert.equal(parteInstituicaoCent(cent('15.00'), 'valor_fixo', '20.00'), 1500);
  assert.equal(parteInstituicaoCent(cent('150.00'), 'percentual', '30'), 4500);
});

test('bruto = valor − desconto + juros', () => {
  assert.equal(brutoCent({ valor: '150.00', desconto: '10.00', juros: '2.50' }), 14250);
});

test('dois alunos do mesmo plano com valores próprios de R$ 85 e R$ 90 (RN-16)', () => {
  const p = plano({ valor: '102.00' });
  const a1 = { instituicao_id: null, valor_mensalidade: '85.00' };
  const a2 = { instituicao_id: null, valor_mensalidade: '90.00' };
  const c = (a) => camposFinanceiros({ assinatura: a, plano: p, historico: [], instituicoesPorId: mapa(inst()), mesReferencia: '2027-01-10', dataVencimento: '2027-01-10' });
  assert.equal(c(a1).valor, '85.00');
  assert.equal(c(a2).valor, '90.00');
  assert.equal(c({ instituicao_id: null, valor_mensalidade: null }).valor, '102.00');
});

test('valor com início em fevereiro não altera a mensalidade de janeiro (RE-36)', () => {
  const a = { valor_mensalidade: '85.00' };
  const hist = [{ vigente_desde: '2027-02-01', valor_mensalidade: '95.00' }];
  assert.equal(valoresDaAssinaturaNoMes(a, hist, '2027-01-10').valor_mensalidade, '85.00');
  assert.equal(valoresDaAssinaturaNoMes(a, hist, '2027-02-10').valor_mensalidade, '95.00');
  assert.equal(valoresDaAssinaturaNoMes(a, hist, '2027-03-05').valor_mensalidade, '95.00');
});

test('ordem da instituição e da regra: assinatura, plano, instituição (RN-04)', () => {
  const i1 = inst(); const i2 = inst({ id: 'i2', valor_divisao: '60.00' });
  const instituicoesPorId = mapa(i1, i2);
  // instituição da assinatura vence a do plano
  let r = resolverDivisao({ assinatura: { instituicao_id: 'i2' }, valores: {}, plano: plano(), instituicoesPorId });
  assert.equal(r.instituicao_id, 'i2'); assert.equal(r.valor_divisao, '60.00');
  // regra do plano vence a da instituição
  r = resolverDivisao({ assinatura: {}, valores: {}, plano: plano({ tipo_divisao: 'valor_fixo', valor_divisao: '20' }), instituicoesPorId });
  assert.equal(r.tipo_divisao, 'valor_fixo'); assert.equal(r.valor_divisao, '20.00');
  // regra da assinatura vence a do plano
  r = resolverDivisao({ assinatura: {}, valores: { tipo_divisao: 'percentual', valor_divisao: '10' }, plano: plano({ tipo_divisao: 'valor_fixo', valor_divisao: '20' }), instituicoesPorId });
  assert.equal(r.tipo_divisao, 'percentual'); assert.equal(r.valor_divisao, '10.00');
  // sem instituição: parte zero
  r = resolverDivisao({ assinatura: {}, valores: {}, plano: plano({ instituicao_id: null }), instituicoesPorId });
  assert.equal(r.instituicao_id, null); assert.equal(r.valor_divisao, '0.00');
});

test('valor fixo é por mês: plano trimestral multiplica por 3 (RN-18)', () => {
  const r = resolverDivisao({ assinatura: {}, valores: {}, plano: plano({ periodicidade: 'trimestral' }), instituicoesPorId: mapa(inst({ tipo_divisao: 'valor_fixo', valor_divisao: '25.00' })) });
  assert.equal(r.valor_divisao, '75.00');
});

test('taxa de matrícula usa a regra própria da instituição, sem multiplicar', () => {
  const i = inst({ tipo_divisao: 'valor_fixo', valor_divisao: '25.00', valor_divisao_matricula: '10.00' });
  const r = resolverDivisao({ assinatura: {}, valores: {}, plano: plano({ periodicidade: 'anual' }), instituicoesPorId: mapa(i), matricula: true });
  assert.equal(r.valor_divisao, '10.00');
  const semPropria = resolverDivisao({ assinatura: {}, valores: {}, plano: plano({ periodicidade: 'anual' }), instituicoesPorId: mapa(inst({ tipo_divisao: 'valor_fixo', valor_divisao: '25.00' })), matricula: true });
  assert.equal(semPropria.valor_divisao, '25.00');
});

test('forma B: vencimento 10/01 e dia previsto 5 → aguardando até 05/02, vencida a partir de 06/02', () => {
  const i = inst({ forma_recebimento: 'liquido', dia_previsto: 5 });
  const prevista = dataPrevistaRecebimento({ instituicao: i, mesReferencia: '2027-01-10', dataVencimento: '2027-01-10' });
  assert.equal(prevista, '2027-02-05');
  const m = { status: 'pendente', data_vencimento: '2027-01-10', data_prevista_recebimento: prevista };
  assert.equal(situacaoMensalidade(m, '2027-01-20', 'liquido'), 'aguardando_instituicao');
  assert.equal(situacaoMensalidade(m, '2027-02-05', 'liquido'), 'aguardando_instituicao');
  assert.equal(situacaoMensalidade(m, '2027-02-06', 'liquido'), 'vencida');
});

test('forma A e sem instituição: data prevista = vencimento', () => {
  assert.equal(dataPrevistaRecebimento({ instituicao: inst(), mesReferencia: '2027-01-10', dataVencimento: '2027-01-10' }), '2027-01-10');
  assert.equal(dataPrevistaRecebimento({ instituicao: null, mesReferencia: '2027-01-10', dataVencimento: '2027-01-10' }), '2027-01-10');
});

test('dia previsto 31 é limitado ao último dia do mês seguinte', () => {
  const i = inst({ forma_recebimento: 'liquido', dia_previsto: 31 });
  assert.equal(dataPrevistaRecebimento({ instituicao: i, mesReferencia: '2027-01-15', dataVencimento: '2027-01-15' }), '2027-02-28');
  assert.equal(dataPrevistaRecebimento({ instituicao: i, mesReferencia: '2026-12-15', dataVencimento: '2026-12-15' }), '2027-01-31');
});

test('validação da regra de divisão', () => {
  assert.equal(erroRegraDivisao(null, null), null);
  assert.ok(erroRegraDivisao(null, null, { obrigatoria: true }));
  assert.ok(erroRegraDivisao('percentual', null));
  assert.ok(erroRegraDivisao('percentual', '120'));
  assert.ok(erroRegraDivisao('valor_fixo', '-1'));
  assert.equal(erroRegraDivisao('valor_fixo', '250'), null);
});
