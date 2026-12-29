// Leitura do demonstrativo (Etapa 2B). Grades sintéticas, com nomes
// inventados (RT-13): a disposição imita os demonstrativos reais.
const test = require('node:test');
const assert = require('node:assert');
const {
  dinheiro, dataDoTexto, classificarCor, interpretarDemonstrativo, relacionarLinhas, compararNome, variantesDeLeitura, limparNome,
} = require('../src/utils/demonstrativo');

const VERDE = [148, 212, 76], SALMAO = [252, 204, 172], AMARELO = [252, 252, 4], BRANCO = [252, 252, 252], VERMELHO = [230, 40, 40];
const c = (texto, fundo = BRANCO, extra = {}) => ({ texto, fundo, ...extra });
const vazio = () => c('');

test('valores como o OCR lê', () => {
  assert.strictEqual(dinheiro('R$ 88,20'), 8820);
  assert.strictEqual(dinheiro('RS 165,60'), 16560);
  assert.strictEqual(dinheiro('R$ 1.237,50'), 123750);
  assert.strictEqual(dinheiro('R$ -'), 0);
  assert.strictEqual(dinheiro('95'), null);
  assert.strictEqual(dinheiro('95', { inteiro: true }), 9500);
  assert.strictEqual(dinheiro('Fulano'), null);
});

test('datas: dia e mês abreviado, sem confundir nome com mês', () => {
  assert.deepStrictEqual(dataDoTexto('03/nov'), { dia: 3, mes: 11 });
  assert.deepStrictEqual(dataDoTexto('O3!nov'), { dia: 3, mes: 11 });
  assert.strictEqual(dataDoTexto('O3tjan').mes, 1);
  assert.strictEqual(dataDoTexto('Odinow').mes, 11);
  assert.deepStrictEqual(dataDoTexto('18/11/2026'), { dia: 18, mes: 11 });
  assert.strictEqual(dataDoTexto('Tiago Moura'), null); // "ago" não é agosto
  assert.strictEqual(dataDoTexto('Marta Lima'), null);
});

test('cores: verde pago, vermelho não pago, salmão de título não é vermelho', () => {
  assert.strictEqual(classificarCor(VERDE), 'verde');
  assert.strictEqual(classificarCor(VERMELHO), 'vermelho');
  assert.strictEqual(classificarCor([255, 0, 0]), 'vermelho');
  assert.strictEqual(classificarCor([249, 203, 170]), 'outra');
  assert.strictEqual(classificarCor(BRANCO), 'neutra');
});

test('limpeza de nome e trocas conhecidas do OCR', () => {
  assert.strictEqual(limparNome('|Bia'), 'Bia');
  assert.strictEqual(limparNome('âna Paula'), 'Ana Paula');
  assert.deepStrictEqual(variantesDeLeitura(3500), [9500]);
  assert.ok(variantesDeLeitura(1395).includes(7395));
});

// Blocos por modalidade, como a Associação: título, cabeçalho, alunos em
// verde, linhas vazias "R$ -", subtotal em amarelo e total geral rotulado
function gradeBlocos() {
  return [
    [c('KARATE SEDE', SALMAO), c('', SALMAO)],
    [c('aluno', SALMAO), c('repasse', SALMAO)],
    [c('BRUNO TESTE', VERDE), c('R$ 88,20', BRANCO, { texto_num: '88,20' })],
    [vazio(), c('R$ -')],
    [vazio(), c('R$ 88,20', AMARELO)],
    [vazio(), vazio()],
    [c('JUDO SEDE', SALMAO), c('', SALMAO)],
    [c('aluno', SALMAO), c('repasse', SALMAO)],
    [c('Carla Exemplo', VERDE), c('R$ 73,95', BRANCO, { texto_num: '13,95' })], // OCR leu 13,95
    [c('Davi Ficticio', VERMELHO), c('R$ 78,30')], // vermelho: não pagou
    [c('Eva Modelo', VERDE), c('R$ 78,30')],
    [vazio(), c('R$ 152,25', AMARELO)], // 73,95 + 78,30: o vermelho não entra
    [vazio(), vazio()],
    [c('FUNCIONAL', SALMAO), c('', SALMAO)],
    [c('aluno', SALMAO), c('repasse', SALMAO)],
    [vazio(), c('R$ -', AMARELO)],
    [c('R$ 319,05', AMARELO), vazio()],
    [c('VALOR DE REPASSE', AMARELO), vazio()],
  ];
}

test('blocos: títulos, subtotais, total geral, cor e correção pelo subtotal', () => {
  const r = interpretarDemonstrativo([{ nome: 'p1', linhas: gradeBlocos() }]);
  assert.deepStrictEqual(r.linhas.map((l) => l.nome), ['BRUNO TESTE', 'Carla Exemplo', 'Davi Ficticio', 'Eva Modelo']);
  assert.deepStrictEqual(r.linhas.map((l) => l.bloco), ['KARATE SEDE', 'JUDO SEDE', 'JUDO SEDE', 'JUDO SEDE']);
  assert.strictEqual(r.usa_cores, true);
  assert.deepStrictEqual(r.linhas.map((l) => l.situacao), ['pago', 'pago', 'nao_pago', 'pago']);
  assert.strictEqual(r.totais.geral, 31905);
  // OCR leu 13,95; o subtotal 152,25 só fecha com a alternativa 73,95
  assert.strictEqual(r.linhas[1].repasse, 7395);
  assert.strictEqual(r.linhas[1].leitura_ajustada, 'subtotal');
  assert.deepStrictEqual(r.totais.blocos.map((b) => [b.nome, b.soma, b.subtotal]), [['KARATE SEDE', 8820, 8820], ['JUDO SEDE', 15225, 15225]]);
  // 88,20 + 152,25 = 240,45 < 319,05: com um print só, avisa que falta parte
  assert.strictEqual(r.totais.soma_pagas, 24045);
  assert.strictEqual(r.avisos.length, 1);
  assert.match(r.avisos[0], /outro print/);
});

test('subtotal corrige UMA leitura incerta que fecha a conta', () => {
  const grade = [
    [c('aluno'), c('repasse')],
    [c('Ana Um', VERDE), c('R$ 73,95', BRANCO, { texto_num: '13,95' })],
    [c('Bia Dois', VERDE), c('R$ 78,30', BRANCO, { texto_num: '78,30' })],
    [vazio(), c('R$ 152,25', AMARELO, { texto_num: '152,25' })],
  ];
  const r = interpretarDemonstrativo([{ nome: 'p', linhas: grade }]);
  assert.strictEqual(r.linhas[0].repasse, 7395);
  assert.strictEqual(r.linhas[0].leitura_ajustada, 'subtotal');
  assert.deepStrictEqual(r.avisos, []);
});

test('uma linha por aluno, sem cabeçalho legível: colunas pelo conteúdo, proporção e data fora', () => {
  const l = (nome, resp, cheio, data, rep, repNum) => [c(nome), c(resp), c('Karatê'), c('ATIVO'), c(cheio), c(data), c(rep, BRANCO, repNum ? { texto_num: repNum } : {})];
  const grade = [
    [c('EE', [236, 116, 36]), c('Do', [236, 116, 36]), c('', [236, 116, 36])], // cabeçalho ilegível
    l('Ana Teste', 'Paula', 'R$ 237,50', '03/nov', 'R$ 95,00'),
    l('Beto', 'Rosa', 'R$ 237,50', '03/jan', 'R$ 95,00'),
    l('Caio', 'Lia', 'R$ 255,00', '09/nov', 'R$ 102,00'),
    l('Dora', 'Rosa', 'R$ 237,50', '03/nov', 'R$ 35,00', '35,00'), // OCR: 35 no lugar de 95
    l('Enzo', 'Mara', 'R$ 95,00', '18/nov', '95'),
  ];
  const r = interpretarDemonstrativo([{ nome: 'p', linhas: grade }]);
  assert.strictEqual(r.linhas.length, 5, 'cabeçalho ilegível não vira linha');
  assert.deepStrictEqual(r.linhas.map((x) => x.responsavel), ['Paula', 'Rosa', 'Lia', 'Rosa', 'Mara']);
  assert.strictEqual(r.usa_cores, false);
  assert.ok(r.linhas.every((x) => x.situacao === 'pago'));
  const dora = r.linhas[3];
  assert.strictEqual(dora.repasse, 9500);
  assert.strictEqual(dora.leitura_ajustada, 'proporcao');
  assert.strictEqual(r.linhas[4].repasse, 9500, '"95" sozinho na coluna de valor');
  assert.strictEqual(r.linhas[4].valor_cheio, 9500);
  assert.strictEqual(r.linhas[1].data_fora, true);
  assert.strictEqual(r.linhas.filter((x) => x.data_fora).length, 1);
});

test('dois prints: linha repetida é apontada e não soma em dobro; print só aponta falta', () => {
  const p1 = [[c('aluno'), c('repasse')], [c('Ana Um', VERDE), c('R$ 50,00')], [vazio(), c('R$ 50,00', AMARELO)], [c('R$ 150,00', AMARELO), vazio()], [c('TOTAL', AMARELO), vazio()]];
  const p2 = [[c('aluno'), c('repasse')], [c('Bia Dois', VERDE), c('R$ 100,00')], [c('Ana Um', VERDE), c('R$ 50,00')], [vazio(), c('R$ 150,00', AMARELO)]];
  const so1 = interpretarDemonstrativo([{ nome: 'a', linhas: p1 }]);
  assert.strictEqual(so1.totais.geral, 15000);
  assert.strictEqual(so1.avisos.length, 1);
  const ambos = interpretarDemonstrativo([{ nome: 'a', linhas: p1 }, { nome: 'b', linhas: p2 }]);
  assert.strictEqual(ambos.linhas.filter((x) => x.repetida).length, 1);
  assert.strictEqual(ambos.totais.soma_pagas, 15000);
});

test('colunas fixas da instituição (RE-28) valem sobre a dedução', () => {
  const grade = [[c('x'), c('Ana Um'), c('R$ 10,00'), c('R$ 4,00')], [c('y'), c('Bia Dois'), c('R$ 20,00'), c('R$ 8,00')]];
  const r = interpretarDemonstrativo([{ nome: 'p', linhas: grade }], { colunas: { aluno: 'B', repasse: 'D', valor_cheio: 'C' } });
  assert.deepStrictEqual(r.linhas.map((l) => [l.nome, l.valor_cheio, l.repasse]), [['Ana Um', 1000, 400], ['Bia Dois', 2000, 800]]);
});

test('relação com os alunos: exata, aproximada, ambígua, memorizada, nunca cria', () => {
  assert.strictEqual(compararNome('Ana Teste', 'Ana Teste da Silva'), 'exata');
  assert.strictEqual(compararNome('Cristhianna', 'Cristhyanna Regina Exemplo'), 'aproximada');
  assert.strictEqual(compararNome('Pavi', 'Ravi Ficticio'), 'aproximada');
  assert.strictEqual(compararNome('Joao', 'Maria Souza'), null);
  const alunos = [
    { id: 'a1', nome: 'Ana Teste da Silva' }, { id: 'a2', nome: 'Pedro Lima' }, { id: 'a3', nome: 'Pedro Souza' },
    { id: 'a4', nome: 'Cristhyanna Regina Exemplo' }, { id: 'a5', nome: 'Gui Memoria' },
  ];
  const linhas = [
    { nome: 'Ana Teste', responsavel: '', bloco: null, situacao: 'pago' },
    { nome: 'Pedro', responsavel: '', bloco: null, situacao: 'pago' },
    { nome: 'Cristhianna', responsavel: '', bloco: null, situacao: 'pago' },
    { nome: 'Guilherme', responsavel: 'Camila', bloco: null, situacao: 'pago' },
    { nome: 'Desconhecido', responsavel: '', bloco: null, situacao: 'pago' },
  ];
  relacionarLinhas(linhas, alunos, [{ nome: 'guilherme', responsavel: 'camila', bloco: '', aluno_id: 'a5' }]);
  assert.deepStrictEqual(linhas.map((l) => [l.aluno_id, l.confianca]), [
    ['a1', 'exata'], [null, 'ambigua'], ['a4', 'aproximada'], ['a5', 'memorizada'], [null, 'nenhuma'],
  ]);
  assert.deepStrictEqual(linhas[1].candidatos.sort(), ['a2', 'a3']);
});

test('ambíguo com um só de mesmo primeiro nome: pré-seleciona, mas pede confirmação', () => {
  const linhas = [{ nome: 'Miguel', responsavel: 'Karla', situacao: 'pago' }];
  relacionarLinhas(linhas, [{ id: 'd', nome: 'Davi Miguel Exemplo' }, { id: 'm', nome: 'Miguel Ficticio' }]);
  assert.deepStrictEqual([linhas[0].aluno_id, linhas[0].confianca, linhas[0].candidatos], ['m', 'ambigua', ['m', 'd']]);
});

test('mesmo aluno sugerido para duas linhas: as duas pedem confirmação', () => {
  const linhas = [{ nome: 'Ana', responsavel: '', situacao: 'pago' }, { nome: 'Ana Teste', responsavel: '', situacao: 'pago' }];
  relacionarLinhas(linhas, [{ id: 'a1', nome: 'Ana Teste' }]);
  assert.deepStrictEqual(linhas.map((l) => l.confianca), ['ambigua', 'ambigua']);
});
