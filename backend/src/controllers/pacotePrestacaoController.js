const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const { BolsaIncentivo, DespesaBolsaIncentivo, DivulgacaoBolsaIncentivo, Competicao } = require('../models');
const { CATEGORIAS_DESPESA, TIPOS_DOCUMENTO_DESPESA, TIPOS_CONTRAPARTIDA } = require('../constants/incentivoEsporte');

// Limites do "Anexar Comprovante" da prefeitura.
const LIMITE_ANEXO = 4 * 1024 * 1024;
const FORMATOS_ANEXO = ['.jpg', '.png', '.pdf'];
const { montarRelatorioTecnico, participanteDaBolsa, horariosDe, prova } = require('../utils/relatorioTecnico');
const { montarFormulario, DIAS } = require('../utils/textoProjeto');
const { caminhoDoArquivo } = require('./pacoteProjetoController');

// "Baixar prestação de contas": .zip com tudo o que a tela de prestação de
// contas do Sistema Incentivo online pede, pronto pra copiar e colar —
// modalidade, currículo, resultado alcançado por competição, locais de
// treinamento, relatório técnico e a lista de despesas por TIPO DE DESPESA
// (Ação | Cidade | Valor, com subtotal e total) — + os comprovantes
// numerados na mesma ordem da lista, pra anexar um a um. Uma bolsa
// (/bolsas/:id/pacote-prestacao) ou todas do ano (?ano=), uma pasta por atleta.

// Nome dos tipos como aparecem no "Tipo de Despesa" da prefeitura (os dois
// primeiros conferidos na tela; os demais seguem o texto da Resolução).
const TIPO_PREFEITURA = {
  inscricoes_competicoes: 'CUSTEIO DE INSCRIÇÕES PARA COMPETIÇÕES, TAXAS E OUTRAS DESPESAS FEDERATIVAS',
  transporte_hospedagem_fora_curitiba: 'CUSTEIO DE TRANSPORTE, HOSPEDAGEM E ALIMENTAÇÃO FORA DO MUNICÍPIO DE CURITIBA (restrito a participação em competições e treinamentos)',
};
const tipoDespesa = (cat) => TIPO_PREFEITURA[cat] || (CATEGORIAS_DESPESA.find(c => c.valor === cat)?.label || cat).toUpperCase();

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEP = '────────────────────────────────────────────────────────';
const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const moeda = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const juntarE = (itens) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);
const hora = (t) => (t ? String(t).slice(0, 5) : '');

function nomeSeguro(texto, max = 80) {
  return String(texto).normalize('NFC').replace(/[\\/:*?"<>|\n\r\t]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

// Cidade da despesa: a escrita no fim da descrição ("Alimentação -
// Paranaense - Figueira"), ou uma cidade de competição do ano citada na
// descrição; senão Curitiba, marcada pra conferir.
function cidadeDaDespesa(d, cidadesConhecidas) {
  const desc = String(d.descricao || '');
  const partes = desc.split(/\s+[-–—]\s+/).map(p => p.trim()).filter(Boolean);
  const ultima = partes.length > 1 ? partes[partes.length - 1] : '';
  const conhecida = (t) => cidadesConhecidas.find(c => norm(t) === norm(c));
  if (ultima && conhecida(ultima)) return { cidade: conhecida(ultima), conferir: false };
  const citada = cidadesConhecidas.find(c => norm(desc).includes(norm(c)));
  if (citada) return { cidade: citada, conferir: false };
  return { cidade: 'Curitiba', conferir: true };
}

// "Realizado em junho, em João Pessoa/PB. 5 pódios: 1º Kumite Individual
// (Adulto faixa preta), …" — base pro RESULTADO ALCANÇADO.
function textoResultado(c) {
  const quando = /^\d{4}-\d{2}/.test(String(c.periodo || '')) ? MESES[Number(c.periodo.slice(5, 7)) - 1] : c.periodo;
  const onde = [quando && `em ${quando}`, c.cidade && `em ${c.cidade}`].filter(Boolean).join(', ');
  const provas = c.resultados.map(r => prova(r, true));
  const podios = c.resultados.filter(r => r.colocacao && r.colocacao <= 3).length;
  const cabeca = podios > 1 ? `${podios} pódios` : podios === 1 ? '1 pódio' : 'Resultado';
  return `${onde ? `Realizado ${onde}. ` : ''}${cabeca}: ${juntarE(provas)}.`;
}

// Como na tela da prefeitura: uma linha por endereço e horário, com os dias
// juntos ("Segunda-feira, Quarta-feira e Sexta-feira | 19:00 | 21:00");
// horários seguidos no mesmo dia (19-20h + 20-21h) viram um só.
function agruparLocais(itens) {
  const ord = [...itens].sort((a, b) => a.endereco.localeCompare(b.endereco) || a.diaN - b.diaN || a.inicio.localeCompare(b.inicio));
  const unidos = [];
  for (const l of ord) {
    const u = unidos[unidos.length - 1];
    if (u && u.endereco === l.endereco && u.diaN === l.diaN && l.inicio <= u.fim) { if (l.fim > u.fim) u.fim = l.fim; } else unidos.push({ ...l });
  }
  const grupos = new Map();
  for (const l of unidos) {
    const k = `${l.endereco}|${l.inicio}|${l.fim}`;
    if (!grupos.has(k)) grupos.set(k, { ...l, dias: [] });
    if (!grupos.get(k).dias.includes(l.diaN)) grupos.get(k).dias.push(l.diaN);
  }
  return [...grupos.values()]
    .sort((a, b) => Math.min(...a.dias) - Math.min(...b.dias) || a.inicio.localeCompare(b.inicio))
    .map(g => ({ ...g, dia: juntarE(g.dias.sort((x, y) => x - y).map(d => DIAS[d])) }));
}

async function montarPasta(zip, bolsa, pasta) {
  const participante = await participanteDaBolsa(bolsa);
  const tecnico = await montarRelatorioTecnico(bolsa);
  const formulario = participante ? await montarFormulario(participante) : null;
  const atencao = [];

  // Locais de treinamento: os do projeto; sem projeto, das turmas.
  let locais = (formulario?.locais || []).map(l => ({ ...l, diaN: DIAS.indexOf(l.dia) }));
  if (!locais.length) {
    const h = await horariosDe(bolsa, participante);
    locais = h.itens.map(i => ({ endereco: i.local, cep: '', diaN: i.dia, inicio: hora(i.inicio), fim: hora(i.fim) }));
    if (locais.length) atencao.push('Locais de treinamento vieram das turmas (sem projeto no sistema) — complete o endereço');
  }
  locais = agruparLocais(locais);

  const comps = await Competicao.findAll({ where: { escola_id: bolsa.escola_id, ano: bolsa.ano }, attributes: ['cidade'] });
  const cidades = [...new Set(['Curitiba', ...comps.map(c => String(c.cidade || '').trim()).filter(Boolean)])].sort((a, b) => b.length - a.length);

  // Todas as despesas lançadas, por tipo e data. O excedente (além do
  // recebido) só aparece no total — quem decide o que declarar é o usuário.
  const despesas = [...bolsa.Despesas].sort((a, b) => String(a.data_despesa).localeCompare(String(b.data_despesa)));
  const declarar = despesas;

  const ordemCat = CATEGORIAS_DESPESA.map(c => c.valor);
  const grupos = [...new Set(declarar.map(d => d.categoria))].sort((a, b) => ordemCat.indexOf(a) - ordemCat.indexOf(b));
  const linhasDespesa = [];
  let n = 0; let total = 0;
  const semComprovante = [];
  const semTipoNumero = [];
  for (const cat of grupos) {
    const itens = declarar.filter(d => d.categoria === cat);
    linhasDespesa.push(`TIPO DE DESPESA: ${tipoDespesa(cat)}`);
    let sub = 0;
    for (const d of itens) {
      n++;
      const { cidade, conferir } = cidadeDaDespesa(d, cidades);
      const acao = d.descricao || '(sem descrição — escreva a ação)';
      let anexo = 'SEM COMPROVANTE';
      const caminho = caminhoDoArquivo(d.comprovante_url);
      if (caminho && fs.existsSync(caminho)) {
        // .jpeg vira .jpg (a prefeitura só aceita .jpg, .png e .pdf).
        const ext = path.extname(caminho).toLowerCase().replace('.jpeg', '.jpg');
        anexo = `Comprovantes/${String(n).padStart(2, '0')} - ${nomeSeguro(acao, 60)} - ${moeda(d.valor).replace('R$ ', 'R$')}${ext}`;
        zip.file(`${pasta}/${anexo}`, fs.readFileSync(caminho));
        const tamanho = fs.statSync(caminho).size;
        if (!FORMATOS_ANEXO.includes(ext)) atencao.push(`Despesa ${n}: arquivo ${ext} — a prefeitura só aceita .jpg, .png e .pdf; converta antes de anexar`);
        if (tamanho > LIMITE_ANEXO) atencao.push(`Despesa ${n}: arquivo com ${(tamanho / 1048576).toFixed(1).replace('.', ',')} MB — o limite da prefeitura é 4 MB; reduza antes de anexar`);
      } else {
        if (d.comprovante_url) atencao.push(`Despesa ${n}: arquivo do comprovante não encontrado no servidor — envie de novo`);
        semComprovante.push(`${n}. ${acao} (${moeda(d.valor)})`);
      }
      linhasDespesa.push(`  ${String(n).padStart(2, '0')}. AÇÃO: ${acao}`);
      linhasDespesa.push(`      CIDADE: ${cidade}${conferir ? '  [conferir]' : ''}`);
      linhasDespesa.push(`      VALOR: ${moeda(d.valor)}`);
      // Campos do "Anexar Comprovante".
      const tipoDoc = TIPOS_DOCUMENTO_DESPESA.find(t => t.valor === d.tipo_documento)?.label;
      linhasDespesa.push(`      ANEXAR COMPROVANTE → Data da Despesa: ${dataBr(d.data_despesa)} · Tipo de Documento: ${tipoDoc || '(informe)'} · Número do Documento: ${d.numero_documento || '(informe)'} · Confirmar Valor: ${moeda(d.valor).replace('R$ ', '')}`);
      linhasDespesa.push(`      ARQUIVO: ${anexo}`);
      if (anexo !== 'SEM COMPROVANTE' && (!d.tipo_documento || !d.numero_documento)) semTipoNumero.push(n);
      sub += Number(d.valor);
    }
    linhasDespesa.push(`  SUB-TOTAL: ${moeda(sub)}`, '');
    total += sub;
  }
  if (!declarar.length) linhasDespesa.push('  (nenhum gasto lançado)', '');

  // Prints de divulgação / contrapartidas (Art. 38 §1º II–IV), numerados na
  // pasta Divulgação, pra subir no Sistema Incentivo online como os comprovantes.
  const divulgacoes = await DivulgacaoBolsaIncentivo.findAll({
    where: { bolsa_id: bolsa.id, escola_id: bolsa.escola_id }, order: [['data', 'ASC'], ['created_at', 'ASC']],
  });
  const linhasDivulgacao = [];
  divulgacoes.forEach((dv, i) => {
    const k = String(i + 1).padStart(2, '0');
    const tipo = TIPOS_CONTRAPARTIDA.find(t => t.valor === dv.tipo)?.label.replace(/\s*\(.*$/, '') || dv.tipo;
    const titulo = [dataBr(dv.data), dv.rede, dv.descricao].filter(Boolean).join(' - ') || tipo;
    const caminho = caminhoDoArquivo(dv.arquivo_url);
    let arquivo = 'ARQUIVO NÃO ENCONTRADO';
    if (caminho && fs.existsSync(caminho)) {
      const ext = path.extname(caminho).toLowerCase().replace('.jpeg', '.jpg');
      arquivo = `Divulgação/${k} - ${nomeSeguro(titulo, 70)}${ext}`;
      zip.file(`${pasta}/${arquivo}`, fs.readFileSync(caminho));
      if (!FORMATOS_ANEXO.includes(ext)) atencao.push(`Divulgação ${k}: arquivo ${ext} — a prefeitura só aceita .jpg, .png e .pdf; converta antes de anexar`);
      if (fs.statSync(caminho).size > LIMITE_ANEXO) atencao.push(`Divulgação ${k}: arquivo acima de 4 MB — reduza antes de anexar`);
    } else atencao.push(`Divulgação ${k}: arquivo não encontrado no servidor — envie de novo`);
    linhasDivulgacao.push(`  ${k}. ${tipo}${dv.data ? ` — ${dataBr(dv.data)}` : ''}${dv.rede ? ` — ${dv.rede}` : ''}`);
    if (dv.descricao) linhasDivulgacao.push(`      ${dv.descricao}`);
    if (dv.link) linhasDivulgacao.push(`      LINK: ${dv.link}`);
    linhasDivulgacao.push(`      ARQUIVO: ${arquivo}`);
  });
  if (!divulgacoes.some(dv => dv.tipo === 'divulgacao_rede_social')) {
    atencao.push('Nenhum print de postagem em rede social — o Art. 38 §1º III exige (marcar @smeljpmc #curitiba #incentivoesportecuritiba #incentivo, com o brasão da PMC)');
  }
  linhasDespesa.push(`TOTAL: ${moeda(total)}`);

  const recebido = Number(bolsa.valor_bolsa) + Number(bolsa.valor_suplementacao || 0);
  if (total < recebido - 0.005) atencao.push(`Faltam ${moeda(recebido - total)} em gastos para cobrir o recebido (${moeda(recebido)})`);
  if (total > recebido + 0.005) atencao.push(`Lançado ${moeda(total)}, ${moeda(total - recebido)} além do recebido (${moeda(recebido)}) — o excedente não precisa ser declarado`);
  if (!tecnico.competicoes.length) atencao.push(`Nenhuma conquista de ${bolsa.ano} cadastrada — sem resultados para os objetivos`);
  if (tecnico.relatorio.length > tecnico.limite) atencao.push(`Relatório técnico com ${tecnico.relatorio.length} caracteres (limite ${tecnico.limite})`);
  if (semTipoNumero.length) atencao.push(`Despesas ${semTipoNumero.join(', ')}: falta tipo e/ou número do documento — preencha na ficha da bolsa (Editar gasto)`);
  if (declarar.some(d => !d.descricao)) atencao.push('Há despesas sem descrição — o campo AÇÃO é obrigatório');
  if (declarar.some(d => cidadeDaDespesa(d, cidades).conferir)) atencao.push('Cidades marcadas [conferir] foram deduzidas — confira com a nota/recibo');
  // Possíveis lançamentos repetidos (mesma data, valor e descrição).
  const vistos = new Map();
  for (const d of despesas) {
    const k = `${d.data_despesa}|${d.valor}|${norm(d.descricao)}`;
    vistos.set(k, (vistos.get(k) || 0) + 1);
  }
  for (const [k, q] of vistos) if (q > 1) { const [dt, v, desc] = k.split('|'); atencao.push(`Possível gasto repetido (${q}x): ${desc || 'sem descrição'} — ${moeda(v)} em ${dataBr(dt)}`); }

  const linhas = [
    `PRESTAÇÃO DE CONTAS — ${bolsa.nome} — bolsa ${bolsa.ano}`,
    `Bolsa ${moeda(bolsa.valor_bolsa)}${bolsa.data_recebimento_bolsa ? ` (recebida em ${dataBr(bolsa.data_recebimento_bolsa)})` : ''}`
      + (bolsa.valor_suplementacao != null ? ` · Suplementação ${moeda(bolsa.valor_suplementacao)}${bolsa.data_recebimento_suplementacao ? ` (recebida em ${dataBr(bolsa.data_recebimento_suplementacao)})` : ''}` : '')
      + ` · Total ${moeda(recebido)}`,
    `Gerado em ${dataBr(new Date().toISOString())} pelo sistema da escola. Copie e cole cada campo no Sistema Incentivo online.`,
    '',
    `ATENÇÃO (${atencao.length})`,
    ...(atencao.length ? atencao.map(a => `  ! ${a}`) : ['  (nada)']),
    '', SEP, 'PRESTAÇÃO TÉCNICA', SEP, '',
    'MODALIDADE ESPORTIVA / PARADESPORTIVA:', `  ${tecnico.esporte || ''}`, '',
    'CURRÍCULO ESPORTIVO / PARADESPORTIVO (já vem do projeto — só confira):',
    `  ${formulario?.curriculo || '(sem projeto no sistema)'}`, '',
    `RESULTADO ALCANÇADO — por competição de ${bolsa.ano} (${tecnico.competicoes.length}).`,
    '  Use em cada linha de OBJETIVOS e de EVENTOS do projeto. Nos objetivos, comece por',
    '  "Objetivo alcançado." ou "Objetivo superado."; se a sede ou a data mudou, diga ("mudança de sede").',
    '',
    ...(tecnico.competicoes.length ? tecnico.competicoes.flatMap((c, i) => [
      `  ${i + 1}. ${c.nome}${c.periodo ? ` — ${/^\d{4}-/.test(c.periodo) ? dataBr(c.periodo) : c.periodo}` : ''}${c.cidade ? ` — ${c.cidade}` : ''}`,
      `     ${textoResultado(c)}`, '',
    ]) : ['  (nenhuma conquista cadastrada)', '']),
    `LOCAIS DE TREINAMENTO — ENDEREÇO | DIA DA SEMANA | HORA INICIAL | HORA FINAL (${locais.length}):`,
    ...(locais.length ? locais.map((l, i) => `  ${i + 1}. ${l.endereco}${l.cep ? ` (CEP ${l.cep})` : ''} | ${l.dia} | ${l.inicio} | ${l.fim}`) : ['  (nenhum)']),
    '',
    `RELATÓRIO TÉCNICO (${tecnico.relatorio.length}/${tecnico.limite} caracteres):`,
    `  ${tecnico.relatorio}`,
    '', SEP, `DIVULGAÇÃO E CONTRAPARTIDAS — prints para anexar (${divulgacoes.length})`, SEP, '',
    '  A postagem deve mostrar o perfil do beneficiário, ele(a) no evento, o brasão da PMC, o local',
    '  e marcar @smeljpmc #curitiba #incentivoesportecuritiba #incentivo (Res. CIE 005/2025, Art. 37 §2º).',
    '',
    ...(linhasDivulgacao.length ? linhasDivulgacao : ['  (nenhum print enviado)']),
    '', SEP, 'PRESTAÇÃO DE CONTAS — DESPESAS (um "Adicionar" por item; depois "Anexar" com os dados de ANEXAR COMPROVANTE)', SEP, '',
    ...linhasDespesa,
    '',
    `SEM COMPROVANTE (${semComprovante.length}):`,
    ...(semComprovante.length ? semComprovante.map(s => `  ✗ ${s}`) : ['  (nenhum)']),
    '',
    `RECEBIDO: ${moeda(recebido)} · LANÇADO: ${moeda(total)}${total > recebido + 0.005 ? ` · EXCEDENTE: ${moeda(total - recebido)}` : ''}`,
  ];
  // BOM UTF-8 pra acentos abrirem certo no Bloco de Notas do Windows.
  zip.file(`${pasta}/00 - PRESTAÇÃO DE CONTAS.txt`, '﻿' + linhas.join('\r\n'));
}

const nomeArquivo = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');

function enviar(res, zip, nome) {
  const buffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${nome}"`, 'Access-Control-Expose-Headers': 'Content-Disposition' });
  res.send(buffer);
}

const incluirDespesas = [{ model: DespesaBolsaIncentivo, as: 'Despesas' }];

const baixarUma = async (req, res) => {
  try {
    const bolsa = await BolsaIncentivo.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id }, include: incluirDespesas });
    if (!bolsa) return res.status(404).json({ erro: 'Bolsa não encontrada' });
    const zip = new PizZip();
    await montarPasta(zip, bolsa, nomeSeguro(bolsa.nome, 60));
    enviar(res, zip, `Prestacao_${bolsa.ano}_${nomeArquivo(bolsa.nome)}.zip`);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro ao montar a prestação de contas' }); }
};

const baixarAno = async (req, res) => {
  try {
    const ano = parseInt(req.query.ano, 10);
    if (!ano) return res.status(400).json({ erro: 'Informe o ano' });
    const bolsas = await BolsaIncentivo.findAll({ where: { escola_id: req.usuario.escola_id, ano }, include: incluirDespesas, order: [['nome', 'ASC']] });
    if (!bolsas.length) return res.status(404).json({ erro: 'Nenhuma bolsa no ano' });
    const zip = new PizZip();
    for (const b of bolsas) await montarPasta(zip, b, nomeSeguro(b.nome, 60));
    enviar(res, zip, `Prestacao_${ano}_todos.zip`);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro ao montar a prestação de contas' }); }
};

module.exports = { baixarUma, baixarAno, _test: { cidadeDaDespesa, textoResultado } };
