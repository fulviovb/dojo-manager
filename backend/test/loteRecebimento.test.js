// Etapa 2 — cálculo do lote (escola-lote-e-repasse.md, seções 3.3 e 11)
const test = require('node:test');
const assert = require('node:assert/strict');
const { calcularLote, menorQuantidadeQueSoma, motivoDiferenca } = require('../src/utils/loteRecebimento');
const { tipoDoArquivo } = require('../src/controllers/lotesRecebimentoController');

const dez = (o = {}) => Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, valor: '150.00', desconto: 0, juros: 0, tipo_divisao: 'percentual', valor_divisao: '30', ...o }));

test('10 × R$ 150 a 30%, R$ 1.050 recebidos: diferença zero, líquido R$ 105 cada', () => {
  const c = calcularLote(dez(), '1050.00');
  assert.equal(c.bruto, 150000); assert.equal(c.esperado, 105000); assert.equal(c.diferenca, 0);
  assert.ok(c.itens.every((l) => l.bruto === 15000 && l.liquido === 10500 && l.instituicao === 4500));
});

test('R$ 945 com as 10 marcadas: falta o equivalente a 1 aluno', () => {
  const c = calcularLote(dez(), '945.00');
  assert.equal(c.diferenca, -10500);
  assert.equal(c.faltamAlunos, 1);
});

test('desmarcando 1, a diferença zera e 9 são baixadas', () => {
  const c = calcularLote(dez().slice(0, 9), '945.00');
  assert.equal(c.diferenca, 0); assert.equal(c.itens.length, 9);
});

test('R$ 1.049,99 com motivo: soma dos líquidos é exatamente R$ 1.049,99', () => {
  const c = calcularLote(dez(), '1049.99');
  assert.equal(c.diferenca, -1);
  assert.equal(c.itens.reduce((s, l) => s + l.liquido, 0), 104999);
  assert.ok(c.itens.every((l) => l.liquido + l.instituicao === l.bruto));
  assert.equal(c.foraDoIntervalo.length, 0);
});

test('diferença distribuída na proporção do bruto, sobra na última', () => {
  const itens = [
    { id: 'a', valor: '100.00', tipo_divisao: 'percentual', valor_divisao: '50' },
    { id: 'b', valor: '200.00', tipo_divisao: 'percentual', valor_divisao: '50' },
  ];
  const c = calcularLote(itens, '160.00'); // esperado 150, diferença +10
  assert.deepEqual(c.itens.map((l) => l.liquido), [5333, 10667]);
  assert.equal(c.itens[0].liquido + c.itens[1].liquido, 16000);
});

test('líquido do demonstrativo prevalece sobre a regra (RN-14)', () => {
  const c = calcularLote([{ id: 'a', valor: '237.50', tipo_divisao: 'percentual', valor_divisao: '60', valor_liquido: '95.00' }], '95.00');
  assert.equal(c.esperado, 9500); assert.equal(c.itens[0].instituicao, 23750 - 9500);
});

test('diferença que não cabe numa mensalidade é apontada', () => {
  const c = calcularLote([{ id: 'a', valor: '100.00', tipo_divisao: 'percentual', valor_divisao: '0' }], '100.00');
  assert.equal(c.foraDoIntervalo.length, 0);
  const d = calcularLote([{ id: 'a', valor: '100.00', tipo_divisao: 'percentual', valor_divisao: '90' }, { id: 'b', valor: '100.00', tipo_divisao: 'percentual', valor_divisao: '0' }], '150.00');
  assert.ok(Array.isArray(d.foraDoIntervalo));
});

test('menor quantidade de mensalidades que explica a falta', () => {
  assert.equal(menorQuantidadeQueSoma([10500, 10500, 10500], 21000), 2);
  assert.equal(menorQuantidadeQueSoma([7395, 7830, 8820], 16215), 2);
  assert.equal(menorQuantidadeQueSoma([10500], 100), null);
});

test('motivo: "outro" exige texto', () => {
  assert.ok(motivoDiferenca('outro', '').erro);
  assert.equal(motivoDiferenca('arredondamento').motivo, 'Arredondamento');
  assert.equal(motivoDiferenca('outro', 'taxa bancária').motivo, 'Outro: taxa bancária');
  assert.ok(motivoDiferenca('xpto').erro);
});

test('tipo do anexo pelo conteúdo', () => {
  assert.equal(tipoDoArquivo(Buffer.from('%PDF-1.4')), 'pdf');
  assert.equal(tipoDoArquivo(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0])), 'png');
  assert.equal(tipoDoArquivo(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(tipoDoArquivo(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('xl/workbook.xml')])), 'xlsx');
  assert.equal(tipoDoArquivo(Buffer.from('MZ executável')), null);
});
