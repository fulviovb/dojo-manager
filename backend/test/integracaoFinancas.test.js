// Etapa 4: o aluno vai para o Finanças Familiar só como iniciais (RE-24)
const test = require('node:test');
const assert = require('node:assert');
const { iniciais } = require('../src/controllers/integracaoFinancasController');

test('iniciais do primeiro e do último nome, sem partículas', () => {
  assert.strictEqual(iniciais('Ana Clara de Souza'), 'A. S.');
  assert.strictEqual(iniciais('  joão  dos santos '), 'J. S.');
  assert.strictEqual(iniciais('Ícaro'), 'Í.');
  assert.strictEqual(iniciais(''), '');
  assert.strictEqual(iniciais(null), '');
});
