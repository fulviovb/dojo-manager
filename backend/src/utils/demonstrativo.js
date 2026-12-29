// Interpretação do demonstrativo da instituição (Etapa 2B: RE-26 a RE-33,
// RE-37; escola-lote-e-repasse.md, seção 5.1). Funções puras: recebem a
// GRADE já lida (do Excel ou do OCR célula a célula) e devolvem as linhas
// de aluno, os totais e as sugestões de relação com os alunos do sistema.
//
// Célula da grade: { texto, numero?, data?, fundo?: [r,g,b], tinta?: [r,g,b] }
//   numero: valor numérico da célula (Excel), em reais
//   data:   { dia, mes } (Excel, quando a célula é data)
//   texto_num: leitura do OCR só com dígitos (ajuda a separar 95 de 35)
// Página: { nome, linhas: [[celula]] } — um print, uma página de PDF ou uma
// aba do Excel.

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normalizar = (s) => semAcento(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const PALAVRAS_LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const tokens = (s) => normalizar(s).split(' ').filter((t) => t && !PALAVRAS_LIGACAO.has(t));

// ─── Valores ───────────────────────────────────────────────────────────────

// "R$ 1.237,50" → 123750; "RS 88,20" → 8820; "R$ -" → 0; "95" → 9500 só
// com `inteiro` (coluna já sabidamente de valor). null se não é valor.
function dinheiro(texto, { inteiro = false } = {}) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const m = [...s.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)\s?[,.]\s?(\d{2})(?!\d)/g)].pop();
  if (m) return Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]);
  if (/^(r\s?[$s5]\s*)?[-–—]+$/i.test(s)) return 0;
  if (inteiro) { const n = s.match(/^(?:r\s?[$s]\s*)?(\d{1,5})$/i); if (n) return Number(n[1]) * 100; }
  return null;
}

// Leituras possíveis da célula, em centavos, da mais confiável para a
// menos: número do Excel; no OCR, em cinza só dígitos, binarizada, texto.
function leiturasDaCelula(c, opcoes) {
  if (!c) return [];
  if (typeof c.numero === 'number' && Number.isFinite(c.numero)) return [Math.round(c.numero * 100)];
  const r = [];
  for (const t of [c.texto_num, c.texto_bin, c.texto_cel, c.texto]) {
    const v = t ? dinheiro(t, opcoes) : null;
    if (v !== null && !r.includes(v)) r.push(v);
  }
  return r;
}
const valorDaCelula = (c, opcoes) => leiturasDaCelula(c, opcoes)[0] ?? null;

// Trocas que o tesseract faz nessa fonte de planilha (3↔9, 1↔7): viram
// alternativas, usadas só quando fecham uma conta e sempre marcadas
const CONFUSOES = { 3: '9', 9: '3', 1: '7', 7: '1' };
function variantesDeLeitura(centavos) {
  if (centavos === null || centavos === undefined) return [];
  const s = String(centavos), r = [];
  for (let i = 0; i < s.length; i++) {
    if (CONFUSOES[s[i]]) r.push(Number(s.slice(0, i) + CONFUSOES[s[i]] + s.slice(i + 1)));
  }
  return r;
}

// "03/nov", "O3!nov", "18/11", "18/11/2026" → { dia, mes } (mes 1..12).
// O dia lido por OCR é pouco confiável; a conferência usa só o mês.
function dataDoTexto(texto) {
  const s = normalizar(texto).replace(/\s+/g, '').replace(/now$/, 'nov');
  if (!s) return null;
  // dia (como o OCR lê: O no lugar de 0, l/i/! no de 1…) + mês abreviado.
  // Exige o dia antes: "Thiago" não é agosto.
  const m = s.match(new RegExp(`^([0-9oilsdtf]{1,4})(${MESES.join('|')})[a-z]{0,2}$`)) || s.match(new RegExp(`^()(${MESES.join('|')})$`));
  if (m) {
    const d = m[1].replace(/o/g, '0').replace(/[il]/g, '1').match(/\d{1,2}/);
    return { dia: d ? Number(d[0]) : null, mes: MESES.indexOf(m[2]) + 1 };
  }
  const n = String(texto).match(/\b(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*\d{2,4})?\b/);
  if (n && Number(n[2]) >= 1 && Number(n[2]) <= 12 && Number(n[1]) >= 1 && Number(n[1]) <= 31) return { dia: Number(n[1]), mes: Number(n[2]) };
  return null;
}
const dataDaCelula = (c) => (c?.data ? c.data : c ? dataDoTexto(c.texto) : null);

// Nome lido pelo OCR, sem lixo nas pontas ("|Ravi" → "Ravi")
// "â" no começo é o OCR lendo o A maiúsculo ("âna" → "Ana")
const limparNome = (s) => String(s ?? '').replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, '').replace(/^â(?=\p{Ll})/u, 'A').replace(/\s+/g, ' ').trim();
const pareceNome = (s) => {
  const t = limparNome(s);
  return t.length >= 2 && /\p{L}{2,}/u.test(t) && dinheiro(t) === null && !/^r\s?[$s]$/i.test(t);
};

// ─── Cores (RE-37, RN-17) ──────────────────────────────────────────────────

function matiz([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const sat = mx ? (mx - mn) / mx : 0;
  if (mx === mn) return { h: 0, sat, v: mx };
  let h;
  if (mx === r) h = ((g - b) / (mx - mn)) % 6;
  else if (mx === g) h = (b - r) / (mx - mn) + 2;
  else h = (r - g) / (mx - mn) + 4;
  return { h: (h * 60 + 360) % 360, sat, v: mx };
}

// verde | vermelho | neutra | outra. Salmão dos títulos (249,203,170)
// tem matiz ~25° e saturação baixa: não é vermelho.
function classificarCor(rgb) {
  if (!rgb) return 'neutra';
  const { h, sat, v } = matiz(rgb);
  if (sat < 0.12 || v < 40) return 'neutra';
  if (h >= 60 && h <= 170 && sat >= 0.25) return 'verde';
  if ((h <= 15 || h >= 340) && sat >= 0.4) return 'vermelho';
  return 'outra';
}

// Cor da linha: fundo da célula do nome; com fundo neutro, a cor da letra
// (vermelho só na letra também vale)
function corDaLinha(celNome) {
  const fundo = classificarCor(celNome?.fundo);
  if (fundo !== 'neutra') return fundo;
  const tinta = classificarCor(celNome?.tinta);
  return tinta === 'vermelho' || tinta === 'verde' ? tinta : 'neutra';
}

// ─── Colunas ───────────────────────────────────────────────────────────────

const CABECALHOS = [
  ['responsavel', /respons|\bmae\b|\bpai\b/],
  ['repasse', /repasse|saldo|liquido|a receber|valor repasse/],
  ['valor_cheio', /mensalidade|valor cheio|bruto|\bvalor\b|\bpreco\b/],
  ['data', /\bdata\b|pagamento|pago em|vencimento/],
  ['aluno', /aluno|\bnome\b|crianca|atleta|beneficiario/],
];

function colunasDoCabecalho(linha) {
  const achadas = {};
  linha.forEach((c, i) => {
    const t = normalizar(c?.texto);
    if (!t || t.length > 40) return;
    for (const [campo, re] of CABECALHOS) {
      if (re.test(t) && achadas[campo] === undefined) { achadas[campo] = i; return; }
    }
  });
  return achadas.aluno !== undefined || achadas.repasse !== undefined ? achadas : null;
}

const letraParaIndice = (l) => {
  if (l === undefined || l === null || l === '') return undefined;
  if (typeof l === 'number') return l;
  const s = String(l).trim().toUpperCase();
  if (/^\d+$/.test(s)) return Number(s) - 1;
  if (!/^[A-Z]{1,2}$/.test(s)) return undefined;
  return s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
};

// Sem cabeçalho legível: deduz pelo conteúdo das linhas. Nome = 1ª coluna
// com nomes variados; responsável = 2ª, se também variar; valores = colunas
// com dinheiro (duas: a 1ª é o valor cheio, a última o repasse); data =
// coluna com dia/mês.
function colunasPeloConteudo(linhas) {
  const dados = linhas.filter((l) => l.filter((c) => c && String(c.texto ?? '').trim()).length >= 2);
  if (!dados.length) return {};
  const ncol = Math.max(...dados.map((l) => l.length));
  const stats = [];
  for (let i = 0; i < ncol; i++) {
    const vals = dados.map((l) => l[i]).filter((c) => c && (String(c.texto ?? '').trim() || typeof c.numero === 'number'));
    const n = vals.length || 1;
    const nomes = vals.filter((c) => typeof c.numero !== 'number' && pareceNome(c.texto) && !dataDoTexto(c.texto));
    stats.push({
      i,
      preenchida: vals.length / dados.length,
      dinheiro: vals.filter((c) => valorDaCelula(c) !== null && !c.data).length / n,
      data: vals.filter((c) => c.data || (dataDoTexto(c.texto) && valorDaCelula(c) === null)).length / n,
      nome: nomes.length / n,
      distintos: new Set(nomes.map((c) => normalizar(c.texto))).size,
    });
  }
  const r = {};
  const variadas = stats.filter((s) => s.nome >= 0.6 && s.preenchida >= 0.5 && (s.distintos >= Math.min(3, dados.length) || dados.length <= 2));
  if (variadas[0]) r.aluno = variadas[0].i;
  if (variadas[1] && variadas[1].distintos >= Math.min(3, dados.length)) r.responsavel = variadas[1].i;
  const valores = stats.filter((s) => s.dinheiro >= 0.6 && s.preenchida >= 0.5);
  if (valores.length >= 2) { r.valor_cheio = valores[0].i; r.repasse = valores[valores.length - 1].i; }
  else if (valores.length === 1) r.repasse = valores[0].i;
  const datas = stats.filter((s) => s.data >= 0.5 && s.i !== r.repasse && s.i !== r.valor_cheio);
  if (datas[0]) r.data = datas[0].i;
  return r;
}

// ─── Interpretação ─────────────────────────────────────────────────────────

const textoDaLinha = (l) => l.map((c) => String(c?.texto ?? '').trim()).filter(Boolean).join(' ');
const ROTULO_TOTAL = /total|valor de repasse|repasse total|soma/;

// modelo (Instituicao.modelo_demonstrativo, RE-28), tudo opcional:
//   { colunas: { aluno, responsavel, valor_cheio, repasse, data } (letra A, B…
//     ou número da coluna, contando da esquerda), usa_cores: true|false|null }
// Devolve { linhas, totais: { blocos, candidatos, geral }, colunas, usa_cores, avisos }
function interpretarDemonstrativo(paginas, modelo = {}) {
  const fixas = {};
  for (const [k, v] of Object.entries(modelo?.colunas || {})) {
    const i = letraParaIndice(v);
    if (i !== undefined && i >= 0) fixas[k] = i;
  }
  const linhas = [];
  const blocos = [];
  const candidatos = [];
  const avisos = [];
  const colunasUsadas = [];

  paginas.forEach((pagina, pIdx) => {
    const grade = pagina.linhas || [];
    let colunas = { ...colunasPeloConteudo(grade), ...fixas };
    colunasUsadas.push({ pagina: pagina.nome || `Documento ${pIdx + 1}`, ...colunas });
    let bloco = null;
    const abrirBloco = (nome) => { bloco = { nome, pagina: pIdx, linhas: 0, soma: 0, subtotal: null, itens: [] }; blocos.push(bloco); };
    // Subtotal do documento diferente da soma lida: se UMA troca de leitura
    // incerta (alternativa do OCR) fecha a conta, usa a alternativa e marca
    const reconciliar = (b, alvo) => {
      const opcoes = [];
      for (const l of b.itens) {
        if (l.cor === 'vermelho') continue;
        for (const alt of l.repasse_alternativas || []) if (b.soma - (l.repasse || 0) + alt === alvo) opcoes.push([l, alt]);
      }
      if (opcoes.length !== 1) return;
      const [l, alt] = opcoes[0];
      l.repasse_alternativas = [l.repasse, ...l.repasse_alternativas.filter((a) => a !== alt)].filter((a) => a !== null);
      b.soma += alt - (l.repasse || 0);
      l.repasse = alt;
      l.leitura_ajustada = 'subtotal';
    };

    grade.forEach((linha, lIdx) => {
      const preenchidas = linha.filter((c) => c && (String(c.texto ?? '').trim() || typeof c.numero === 'number'));
      if (!preenchidas.length) return;
      const cab = colunasDoCabecalho(linha);
      if (cab) {
        colunas = { ...colunasPeloConteudo(grade), ...cab, ...fixas };
        return;
      }
      const celNome = colunas.aluno !== undefined ? linha[colunas.aluno] : null;
      const nome = celNome && typeof celNome.numero !== 'number' && pareceNome(celNome.texto) && !dataDoTexto(celNome.texto) ? limparNome(celNome.texto) : '';
      const repasse = colunas.repasse !== undefined ? valorDaCelula(linha[colunas.repasse], { inteiro: true }) : null;
      const valores = linha.map((c) => valorDaCelula(c)).filter((v) => v !== null);

      if (nome) {
        // Título de bloco: só texto, sem valor nenhum na linha, e a
        // instituição repete o cabeçalho logo depois (ACC). Linha de aluno
        // sem valor é linha de aluno (aparece para conferência).
        const proxima = grade.slice(lIdx + 1).find((l) => l.some((c) => String(c?.texto ?? '').trim()));
        if (!valores.length && preenchidas.length === 1 && proxima && colunasDoCabecalho(proxima)) { abrirBloco(nome); return; }
        if (!valores.length && preenchidas.length === 1 && ROTULO_TOTAL.test(normalizar(nome))) return;
        // Linha sem valor nenhum, sem cor de pago/não pago, numa tabela que
        // tem coluna de valor: cabeçalho ilegível ou faixa decorativa
        const corNome = corDaLinha(celNome);
        if (!valores.length && colunas.repasse !== undefined && corNome !== 'verde' && corNome !== 'vermelho') return;
        if (!bloco) abrirBloco(null);
        const resp = colunas.responsavel !== undefined && pareceNome(linha[colunas.responsavel]?.texto) ? limparNome(linha[colunas.responsavel].texto) : '';
        const valorCheio = colunas.valor_cheio !== undefined ? valorDaCelula(linha[colunas.valor_cheio], { inteiro: true }) : null;
        const celRepasse = colunas.repasse !== undefined ? linha[colunas.repasse] : null;
        const alternativas = celRepasse ? leiturasDaCelula(celRepasse, { inteiro: true }).slice(1) : [];
        if (celRepasse && typeof celRepasse.numero !== 'number') {
          for (const v of variantesDeLeitura(repasse)) if (!alternativas.includes(v) && v !== repasse) alternativas.push(v);
        }
        const data = colunas.data !== undefined ? dataDaCelula(linha[colunas.data]) : null;
        const l = {
          pagina: pIdx, linha: lIdx + 1, bloco: bloco.nome,
          nome, responsavel: resp,
          valor_cheio: valorCheio, repasse, data,
          ...(alternativas.length ? { repasse_alternativas: alternativas } : {}),
          cor: corDaLinha(celNome),
        };
        linhas.push(l);
        bloco.itens.push(l);
        bloco.linhas += 1;
        if (l.repasse && l.cor !== 'vermelho') bloco.soma += l.repasse; // vermelho não entra na soma (RN-17)
        return;
      }

      // Sem nome: subtotal de bloco, total geral ou linha vazia ("R$ -")
      if (!valores.length) {
        if (preenchidas.length === 1 && !bloco?.linhas && pareceNome(preenchidas[0].texto) && !ROTULO_TOTAL.test(normalizar(preenchidas[0].texto))) {
          abrirBloco(limparNome(preenchidas[0].texto));
        }
        return;
      }
      const v = valores[valores.length - 1];
      if (v === 0) return;
      const vizinhas = [grade[lIdx - 1], linha, grade[lIdx + 1]].filter(Boolean).map((l) => normalizar(textoDaLinha(l))).join(' ');
      const rotulada = ROTULO_TOTAL.test(vizinhas);
      if (bloco && bloco.linhas && bloco.subtotal === null && v !== bloco.soma && !rotulada) reconciliar(bloco, v);
      if (bloco && bloco.linhas && bloco.subtotal === null && (v === bloco.soma || !rotulada)) {
        bloco.subtotal = v;
        if (v !== bloco.soma) avisos.push(`Subtotal ${bloco.nome ? `de "${bloco.nome}" ` : ''}no documento é ${(v / 100).toFixed(2)}, e as linhas lidas somam ${(bloco.soma / 100).toFixed(2)}. Confira os valores do bloco.`);
        return;
      }
      candidatos.push({ valor: v, rotulado: rotulada, pagina: pIdx });
    });
  });

  // Total geral: o rotulado ("VALOR DE REPASSE", "Total"); senão o maior
  const rotulados = candidatos.filter((c) => c.rotulado);
  const geral = rotulados.length ? rotulados[rotulados.length - 1].valor
    : candidatos.length ? Math.max(...candidatos.map((c) => c.valor)) : null;

  // Cores: por instituição (modelo.usa_cores); sem configuração, ligadas se
  // o documento tem linha verde ou vermelha (RN-17)
  const usa_cores = typeof modelo?.usa_cores === 'boolean' ? modelo.usa_cores
    : linhas.some((l) => l.cor === 'verde' || l.cor === 'vermelho');
  for (const l of linhas) {
    if (!usa_cores) l.situacao = 'pago';
    else l.situacao = l.cor === 'verde' ? 'pago' : l.cor === 'vermelho' ? 'nao_pago' : 'perguntar';
  }

  // Proporção repasse ÷ valor cheio do próprio documento (Criança em Foco:
  // 40% em quase todas). Linha fora dela cuja leitura alternativa volta à
  // proporção: usa a alternativa e marca. Linha fora sem alternativa que
  // feche fica como está, para a conferência apontar.
  const comCheio = linhas.filter((l) => l.valor_cheio > 0 && l.repasse > 0);
  const razoes = {};
  for (const l of comCheio) { const k = Math.round((l.repasse * 1000) / l.valor_cheio); razoes[k] = (razoes[k] || 0) + 1; }
  const dominante = Object.entries(razoes).sort((a, b) => b[1] - a[1])[0];
  if (dominante && dominante[1] >= 3 && dominante[1] > comCheio.length / 2) {
    const alvo = Number(dominante[0]);
    for (const l of comCheio) {
      if (Math.round((l.repasse * 1000) / l.valor_cheio) === alvo) continue;
      const alt = (l.repasse_alternativas || []).filter((a) => Math.abs((a * 1000) / l.valor_cheio - alvo) < 1);
      if (alt.length !== 1) continue;
      l.repasse_alternativas = [l.repasse, ...l.repasse_alternativas.filter((a) => a !== alt[0])];
      l.repasse = alt[0];
      l.leitura_ajustada = 'proporcao';
    }
  }

  // Mesma linha em dois prints: apontada, não somada em dobro
  const vistos = new Map();
  for (const l of linhas) {
    const k = `${normalizar(l.bloco)}|${normalizar(l.nome)}|${normalizar(l.responsavel)}|${l.repasse}`;
    if (vistos.has(k) && vistos.get(k).pagina !== l.pagina) l.repetida = true;
    else vistos.set(k, l);
  }

  // Data fora do padrão (RE-32): mês diferente do mais comum do documento
  const contagem = {};
  for (const l of linhas) if (l.data?.mes) contagem[l.data.mes] = (contagem[l.data.mes] || 0) + 1;
  const mesComum = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0];
  if (mesComum && mesComum[1] >= 2) for (const l of linhas) if (l.data?.mes && l.data.mes !== Number(mesComum[0])) l.data_fora = true;

  const somaPagas = linhas.filter((l) => l.situacao === 'pago' && !l.repetida).reduce((s, l) => s + (l.repasse || 0), 0);
  if (geral !== null && somaPagas < geral && paginas.length === 1) {
    avisos.push('As linhas lidas não chegam ao total do documento. Se o demonstrativo tem outra parte (outro print ou outra coluna de blocos), adicione também.');
  }
  return {
    linhas,
    totais: {
      blocos: blocos.filter((b) => b.linhas).map((b) => ({ nome: b.nome, pagina: b.pagina, linhas: b.linhas, soma: b.soma, subtotal: b.subtotal })),
      candidatos: candidatos.map((c) => c.valor),
      geral,
      soma_pagas: somaPagas,
    },
    colunas: colunasUsadas, usa_cores, avisos,
  };
}

// ─── Relação com os alunos (RE-29) ─────────────────────────────────────────

function distancia(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  let ant = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = cur;
  }
  return ant[n];
}
const parecidas = (a, b) => {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3) return false;
  return distancia(a, b) <= (Math.max(a.length, b.length) >= 8 ? 2 : 1);
};

// Cada palavra do nome no documento aparece no nome do aluno ("Ana Olívia"
// ↔ "Ana Olívia Souza"). exata: todas iguais; aproximada: com erro de
// leitura ou grafia (Cristhianna ↔ Cristhyanna).
function compararNome(doc, aluno) {
  const d = tokens(doc), a = tokens(aluno);
  if (!d.length || !a.length) return null;
  if (d.every((t) => a.includes(t))) return 'exata';
  if (d.every((t) => a.some((x) => parecidas(t, x)))) return 'aproximada';
  return null;
}

const chaveRelacao = ({ nome, responsavel, bloco }) => ({ nome: normalizar(nome), responsavel: normalizar(responsavel), bloco: normalizar(bloco) });

// linhas: as do interpretarDemonstrativo; alunos: [{ id, nome }] com
// mensalidade em aberto NAQUELA instituição; relacoes: memorizadas
// [{ nome, responsavel, bloco, aluno_id }] (já normalizadas).
// Acrescenta a cada linha { aluno_id, confianca, candidatos }:
//   memorizada | exata → relacionada; aproximada | ambigua → confirmar;
//   nenhuma → não encontrada. Nunca cria aluno.
function relacionarLinhas(linhas, alunos, relacoes = []) {
  const ids = new Set(alunos.map((a) => a.id));
  for (const l of linhas) {
    const k = chaveRelacao(l);
    const memo = relacoes.filter((r) => r.nome === k.nome && r.responsavel === k.responsavel && ids.has(r.aluno_id));
    const memoBloco = memo.filter((r) => r.bloco === k.bloco);
    const escolhida = memoBloco.length === 1 ? memoBloco[0] : (memo.length && new Set(memo.map((r) => r.aluno_id)).size === 1 ? memo[0] : null);
    if (escolhida) { l.aluno_id = escolhida.aluno_id; l.confianca = 'memorizada'; l.candidatos = [escolhida.aluno_id]; continue; }

    const exatas = alunos.filter((a) => compararNome(l.nome, a.nome) === 'exata');
    const aprox = exatas.length ? [] : alunos.filter((a) => compararNome(l.nome, a.nome) === 'aproximada');
    const cands = exatas.length ? exatas : aprox;
    l.candidatos = cands.map((a) => a.id);
    if (cands.length === 1) { l.aluno_id = cands[0].id; l.confianca = exatas.length ? 'exata' : 'aproximada'; }
    else {
      // Ambíguo é sempre perguntado; se só um candidato tem o mesmo primeiro
      // nome ("Miguel" → Miguel Reis, e não Davi Miguel), ele vem pré-
      // selecionado, mas continua pedindo confirmação
      const primeiro = tokens(l.nome)[0];
      const mesmoPrimeiro = cands.filter((a) => tokens(a.nome)[0] === primeiro);
      l.aluno_id = cands.length > 1 && mesmoPrimeiro.length === 1 ? mesmoPrimeiro[0].id : null;
      l.confianca = cands.length ? 'ambigua' : 'nenhuma';
      if (l.aluno_id) l.candidatos = [l.aluno_id, ...l.candidatos.filter((id) => id !== l.aluno_id)];
    }
  }
  // Mesmo aluno sugerido para duas linhas: as duas viram "confirmar"
  const porAluno = {};
  for (const l of linhas) if (l.aluno_id && l.situacao !== 'nao_pago' && !l.repetida) (porAluno[l.aluno_id] ||= []).push(l);
  for (const grupo of Object.values(porAluno)) {
    if (grupo.length > 1) for (const l of grupo) if (l.confianca !== 'memorizada') l.confianca = 'ambigua';
  }
  return linhas;
}

module.exports = {
  dinheiro, valorDaCelula, leiturasDaCelula, variantesDeLeitura, dataDoTexto, limparNome, pareceNome,
  classificarCor, corDaLinha, colunasDoCabecalho, colunasPeloConteudo, letraParaIndice,
  interpretarDemonstrativo, compararNome, relacionarLinhas, chaveRelacao, normalizar, MESES,
};
