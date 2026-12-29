// Leitura LOCAL do demonstrativo (Etapa 2B, seção 5.1). Nada sai do
// servidor: os documentos têm nomes de crianças.
//   XLSX: valores das células (sem executar fórmula, RT-12) e cor de
//         preenchimento/letra.
//   PNG/JPG: acha as linhas da tabela, recorta CÉLULA POR CÉLULA, amplia
//         e passa no tesseract (a imagem inteira não serve, ver 5.1). A cor
//         vem do fundo da célula, não do OCR.
//   PDF: cada página vira PNG (pdftoppm) e segue como imagem.
// Saída: páginas no formato de utils/demonstrativo.js.
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { PNG } = require('pngjs');
const jpeg = require('jpeg-js');
const ExcelJS = require('exceljs');

const executar = (cmd, args, opcoes = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { timeout: 60000, maxBuffer: 20 * 1024 * 1024, ...opcoes }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
});

// ─── Excel ─────────────────────────────────────────────────────────────────

const rgbDoArgb = (argb) => (typeof argb === 'string' && /^[0-9a-f]{8}$/i.test(argb)
  ? [parseInt(argb.slice(2, 4), 16), parseInt(argb.slice(4, 6), 16), parseInt(argb.slice(6, 8), 16)] : null);

function celulaDoExcel(cell) {
  let v = cell.value;
  if (cell.isMerged && cell.master && cell.master.address !== cell.address) v = null;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) v = v.result; // fórmula: só o resultado gravado
    else if (Array.isArray(v.richText)) v = v.richText.map((p) => p.text).join('');
    else if ('text' in v) v = v.text;
    else if ('error' in v) v = null;
  }
  const c = { texto: '' };
  if (v instanceof Date) {
    c.data = { dia: v.getUTCDate(), mes: v.getUTCMonth() + 1 };
    c.texto = `${String(c.data.dia).padStart(2, '0')}/${String(c.data.mes).padStart(2, '0')}`;
  } else if (typeof v === 'number') {
    c.numero = v; c.texto = String(v);
  } else if (v !== null && v !== undefined) c.texto = String(v);
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern && fill.pattern !== 'none') c.fundo = rgbDoArgb(fill.fgColor?.argb);
  c.tinta = rgbDoArgb(cell.font?.color?.argb);
  return c;
}

async function lerExcel(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const paginas = [];
  wb.eachSheet((ws) => {
    if (ws.state && ws.state !== 'visible') return;
    const linhas = [];
    const ncol = Math.min(ws.columnCount || 0, 60);
    for (let r = 1; r <= Math.min(ws.rowCount || 0, 2000); r++) {
      const row = ws.getRow(r);
      const linha = [];
      for (let c = 1; c <= ncol; c++) linha.push(celulaDoExcel(row.getCell(c)));
      linhas.push(linha);
    }
    paginas.push({ nome: ws.name, linhas });
  });
  return paginas;
}

// ─── Imagem ────────────────────────────────────────────────────────────────

function decodificar(buffer, tipo) {
  if (tipo === 'png') { const p = PNG.sync.read(buffer); return { W: p.width, H: p.height, data: p.data }; }
  const j = jpeg.decode(buffer, { useTArray: true, maxMemoryUsageInMB: 512 });
  return { W: j.width, H: j.height, data: j.data };
}

// Linhas da tabela: pixel mais escuro que os vizinhos a 3 px dos dois lados
// (pega borda fina, também sobre fundo colorido), em sequência longa.
// As verticais toleram falhas maiores: o triângulo verde de "número como
// texto" do Excel interrompe a borda no começo de cada célula.
function acharGrade(L, W, H) {
  const l = (x, y) => L[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  const C = 30, D = 3;
  const ehH = (x, y) => { const v = l(x, y), a = l(x, y - D), b = l(x, y + D); return (a - v > C && b - v > C) || (v < 90 && Math.abs(a - v) > C && Math.abs(b - v) > C); };
  const ehV = (x, y) => { const v = l(x, y), a = l(x - D, y), b = l(x + D, y); return (a - v > C && b - v > C) || (v < 90 && Math.abs(a - v) > C && Math.abs(b - v) > C); };
  const maiorSequencia = (n, f, tol) => {
    let melhor = 0, atual = 0, falha = 0;
    for (let i = 0; i < n; i++) {
      if (f(i)) { atual += 1 + falha; falha = 0; if (atual > melhor) melhor = atual; } else if (atual && falha < tol) falha++; else { atual = 0; falha = 0; }
    }
    return melhor;
  };
  const agrupar = (perfil, lim) => {
    const r = []; let ini = -1;
    perfil.forEach((v, i) => { if (v >= lim) { if (ini < 0) ini = i; } else if (ini >= 0) { r.push(Math.round((ini + i - 1) / 2)); ini = -1; } });
    if (ini >= 0) r.push(Math.round((ini + perfil.length - 1) / 2));
    return r;
  };
  const hs = agrupar(Array.from({ length: H }, (_, y) => maiorSequencia(W, (x) => ehH(x, y), 3)), W * 0.3);
  const vs = agrupar(Array.from({ length: W }, (_, x) => maiorSequencia(H, (y) => ehV(x, y), 9)), H * 0.25);
  if (!hs.length || hs[0] > 12) hs.unshift(0);
  if (H - 1 - hs[hs.length - 1] > 12) hs.push(H - 1);
  if (!vs.length || vs[0] > 12) vs.unshift(0);
  if (W - 1 - vs[vs.length - 1] > 12) vs.push(W - 1);
  return { hs, vs };
}

// Fila de OCR: alguns tesseract em paralelo
function criarFila(paralelo) {
  let ativos = 0; const espera = [];
  const proximo = () => { if (ativos >= paralelo || !espera.length) return; ativos++; const { fn, ok, erro } = espera.shift(); fn().then(ok, erro).finally(() => { ativos--; proximo(); }); };
  return (fn) => new Promise((ok, erro) => { espera.push({ fn, ok, erro }); proximo(); });
}

async function lerImagem(buffer, tipo, pasta) {
  const { W, H, data } = decodificar(buffer, tipo);
  if (W * H > 25e6) throw Object.assign(new Error('Imagem grande demais'), { status: 400 });
  const L = new Float32Array(W * H);
  const LT = new Float32Array(W * H); // sem as marcas coloridas (triângulo verde)
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    LT[i] = mx && (mx - mn) / mx > 0.45 && mx > 90 ? 255 : L[i];
  }
  const { hs, vs } = acharGrade(L, W, H);
  if (hs.length < 3 || vs.length < 2) {
    throw Object.assign(new Error('Não encontrei a tabela na imagem. Faça o print só da planilha, com as linhas de grade visíveis, e aumente o zoom para 200%.'), { status: 422 });
  }
  const alturas = hs.slice(1).map((y, i) => y - hs[i]).filter((h) => h > 8).sort((a, b) => a - b);
  const alturaLinha = alturas[Math.floor(alturas.length / 2)] || 24;
  const fator = Math.max(1, Math.min(5, Math.round(100 / alturaLinha)));

  const fila = criarFila(Math.max(1, Math.min(4, os.cpus().length)));
  let n = 0;
  const recortar = async (x0, y0, x1, y1, base, limiar = 0) => {
    const w = x1 - x0, h = y1 - y0;
    const out = new PNG({ width: w * fator + 20, height: h * fator + 20 });
    out.data.fill(255);
    const t = (xx, yy) => base[Math.min(H - 1, yy) * W + Math.min(W - 1, xx)];
    for (let y = 0; y < h * fator; y++) {
      for (let x = 0; x < w * fator; x++) {
        const sx = x0 + x / fator, sy = y0 + y / fator, ix = Math.floor(sx), iy = Math.floor(sy), dx = sx - ix, dy = sy - iy;
        const v = t(ix, iy) * (1 - dx) * (1 - dy) + t(ix + 1, iy) * dx * (1 - dy) + t(ix, iy + 1) * (1 - dx) * dy + t(ix + 1, iy + 1) * dx * dy;
        const o = ((y + 10) * out.width + (x + 10)) * 4;
        out.data[o] = out.data[o + 1] = out.data[o + 2] = limiar ? (v < limiar ? 0 : 255) : v; out.data[o + 3] = 255;
      }
    }
    const arq = path.join(pasta, `c${n++}.png`);
    await fs.writeFile(arq, PNG.sync.write(out));
    return arq;
  };
  const ocr = (arq, numerico) => fila(() => executar('tesseract', [arq, 'stdout', '-l', 'por', '--psm', '7',
    ...(numerico ? ['-c', 'tessedit_char_whitelist=0123456789,.-R$'] : [])]).then((s) => s.trim()).catch(() => ''));

  // cor mais comum entre os pixels claros (fundo) e média dos escuros (letra)
  const cores = (x0, y0, x1, y1) => {
    const m = new Map(); let tr = 0, tg = 0, tb = 0, tn = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4;
        if (L[y * W + x] < 120) { tr += data[i]; tg += data[i + 1]; tb += data[i + 2]; tn++; continue; }
        const k = `${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`;
        m.set(k, (m.get(k) || 0) + 1);
      }
    }
    let melhor = null, qt = 0;
    for (const [k, c] of m) if (c > qt) { qt = c; melhor = k; }
    return {
      fundo: melhor ? melhor.split(',').map((v) => v * 8 + 4) : null,
      tinta: tn >= 6 ? [tr / tn, tg / tn, tb / tn].map(Math.round) : null,
    };
  };

  const tarefas = [];
  const linhas = [];
  for (let r = 0; r + 1 < hs.length; r++) {
    const y0 = hs[r] + 3, y1 = hs[r + 1] - 2;
    if (y1 - y0 < 8) continue;
    const linha = [];
    linhas.push(linha);
    for (let c = 0; c + 1 < vs.length; c++) {
      const x0 = vs[c] + 3, x1 = vs[c + 1] - 2;
      if (x1 - x0 < 8) continue;
      const cel = { texto: '', ...cores(x0, y0, x1, y1) };
      linha.push(cel);
      // fundo neutro: tira as marcas coloridas; fundo colorido: imagem original
      const fundoNeutro = !cel.fundo || (Math.max(...cel.fundo) - Math.min(...cel.fundo)) / Math.max(1, Math.max(...cel.fundo)) < 0.25;
      const base = fundoNeutro ? LT : L;
      // pedaços da célula separados por >= 12 px sem tinta ("R$" … "88,20")
      const temTinta = (x) => { for (let y = y0; y < y1; y++) if (base[y * W + x] < 120) return true; return false; };
      const pedacos = []; let ini = -1, vazio = 0;
      for (let x = x0; x <= x1; x++) {
        const t = x < x1 && temTinta(x);
        if (t) { if (ini < 0) ini = x; vazio = 0; } else if (ini >= 0) {
          vazio++;
          if (vazio >= 12 || x === x1) { pedacos.push([Math.max(x0, ini - 3), Math.min(x1, x - vazio + 4)]); ini = -1; vazio = 0; }
        }
      }
      if (!pedacos.length) continue;
      tarefas.push((async () => {
        // Valores: duas leituras só com dígitos, em tons de cinza e
        // binarizada em limiar alto (letra clara: separa 95 de 35). Se
        // discordarem, a célula leva as duas e a conferência decide pela
        // regra do aluno, mostrando que a leitura foi incerta.
        const textos = [], nums = [], binarios = [];
        for (const [a, b] of pedacos) {
          const arq = await recortar(a, y0, b, y1, base);
          const t = await ocr(arq);
          textos.push(t);
          if (/\d/.test(t)) {
            nums.push(await ocr(arq, true));
            binarios.push(await ocr(await recortar(a, y0, b, y1, base, 190), true));
          }
        }
        cel.texto = textos.filter(Boolean).join(' ');
        if (nums.length) {
          cel.texto_num = nums.filter(Boolean).join(' ');
          cel.texto_bin = binarios.filter(Boolean).join(' ');
          // e a célula inteira, binarizada: outro recorte, outra leitura
          cel.texto_cel = await ocr(await recortar(x0, y0, x1, y1, L, 190), true);
        }
      })());
    }
  }
  await Promise.all(tarefas);
  return linhas;
}

// ─── Entrada ───────────────────────────────────────────────────────────────

// arquivos: [{ buffer, tipo ('xlsx'|'pdf'|'png'|'jpg'), nome }]
async function lerDemonstrativos(arquivos) {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'demonstrativo-'));
  try {
    const paginas = [];
    for (const [i, a] of arquivos.entries()) {
      const rotulo = a.nome || `Documento ${i + 1}`;
      if (a.tipo === 'xlsx') {
        for (const p of await lerExcel(a.buffer)) paginas.push({ ...p, nome: `${rotulo} · ${p.nome}`, origem: 'xlsx', arquivo: i });
      } else if (a.tipo === 'pdf') {
        const pdf = path.join(pasta, `d${i}.pdf`);
        await fs.writeFile(pdf, a.buffer);
        await executar('pdftoppm', ['-r', '150', '-png', '-l', '5', pdf, path.join(pasta, `p${i}`)]);
        const pngs = (await fs.readdir(pasta)).filter((f) => f.startsWith(`p${i}`) && f.endsWith('.png')).sort();
        for (const [k, f] of pngs.entries()) {
          paginas.push({ nome: `${rotulo} · página ${k + 1}`, origem: 'imagem', arquivo: i, linhas: await lerImagem(await fs.readFile(path.join(pasta, f)), 'png', pasta) });
        }
      } else {
        paginas.push({ nome: rotulo, origem: 'imagem', arquivo: i, linhas: await lerImagem(a.buffer, a.tipo, pasta) });
      }
    }
    return paginas;
  } finally {
    await fs.rm(pasta, { recursive: true, force: true });
  }
}

module.exports = { lerDemonstrativos, lerExcel, lerImagem, acharGrade };
