// Etapa 3 (repasse): o "a repassar" é a soma da parte da instituição gravada
// em cada pagamento (RN-11). Critério de aceite da seção 11.
const test = require('node:test');
const assert = require('node:assert');
const { dividirPagamento, cent } = require('../src/utils/divisaoFinanceira');

test('10 pagamentos de R$ 150 a 30%: R$ 450 a repassar e R$ 1.050 de ganho líquido', () => {
  const pags = Array.from({ length: 10 }, () => dividirPagamento(150, { tipo_divisao: 'percentual', valor_divisao: 30 }));
  assert.strictEqual(pags.reduce((s, p) => s + cent(p.valor_instituicao), 0), 45000);
  assert.strictEqual(pags.reduce((s, p) => s + cent(p.valor_liquido), 0), 105000);
});

test('valor fixo: a parte da instituição nunca passa do pago', () => {
  const p = dividirPagamento(20, { tipo_divisao: 'valor_fixo', valor_divisao: 35 });
  assert.deepStrictEqual([cent(p.valor_instituicao), cent(p.valor_liquido)], [2000, 0]);
});
