// Relatório semestral (Evolução Infantil): pontos fortes, avanço e foco saem
// só dos níveis registrados no início e no fim do período.
const test = require('node:test');
const assert = require('node:assert');
const { destaquesDaCrianca } = require('../src/controllers/evolucaoInfantilController');
const { AREAS } = require('../src/constants/evolucaoInfantil');

const [a, b, c, d, e] = AREAS.map((x) => x.k);

test('fortes = RS/DA no fim; foco = PA/ED; avançou = subiu de nível', () => {
  const r = destaquesDaCrianca(AREAS, { [a]: 1, [b]: 2, [c]: 2, [d]: 3, [e]: 1 }, { [a]: 3, [b]: 2, [c]: 1, [d]: 4, [e]: 1 });
  assert.deepStrictEqual(r.pontos_fortes, [d, a]);
  assert.deepStrictEqual(r.avancou, [a, d]);
  assert.deepStrictEqual(r.foco, [c, e, b]);
});

test('sem nenhuma área em RS/DA, o ponto forte é a de maior nível, que não vira foco', () => {
  const r = destaquesDaCrianca(AREAS, { [a]: 1, [b]: 2 }, { [a]: 1, [b]: 2 });
  assert.deepStrictEqual(r.pontos_fortes, [b]);
  assert.deepStrictEqual(r.foco, [a]);
  assert.deepStrictEqual(r.avancou, []);
});

test('sem fichas: tudo vazio', () => {
  assert.deepStrictEqual(destaquesDaCrianca(AREAS, {}, {}), { pontos_fortes: [], foco: [], avancou: [] });
});
