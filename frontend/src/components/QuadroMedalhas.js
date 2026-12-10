import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';

// Quadro de medalhas do ano (arte para redes sociais): uma linha por
// competição com ouro/prata/bronze/total, desenhado num <canvas> e baixado
// como PNG. Tudo calculado das conquistas cadastradas, sem endpoint próprio.

const LARGURA = 1080;
const ALTURA_MIN = 1350; // 4:5, formato de post do Instagram
const FONTE = "'Arial Black', 'Arial', sans-serif";

const MODALIDADE_EQUIPE = /equipe|enbu/i;

// Logos do rodapé: todo arquivo em src/assets/logos entra, na ordem do nome
// (prefixo numérico: 1-dojo, 2-nataraja, 3-ftpk…). Pra incluir outra logo
// basta colocar o arquivo na pasta.
const ctxLogos = require.context('../assets/logos', false, /\.(png|jpe?g|webp|svg)$/i);
const LOGOS_PADRAO = ctxLogos.keys().sort().map((k) => ({
  id: k,
  nome: k.replace(/^\.\//, '').replace(/^\d+-/, '').replace(/\.\w+$/, ''),
  url: ctxLogos(k),
}));

function carregarImagem(url) {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = url;
  });
}

export function nomeCurto(c) {
  if (c.nivel === 'mundial') return 'Mundial';
  if (c.nivel === 'panamericano') return 'Panamericano';
  return (c.nome || '')
    .replace(/^\s*(campeonato|copa)\s+/i, (m) => (/copa/i.test(m) ? 'Copa ' : ''))
    .replace(/\s+de\s+karat[eê](?=\s|$)/i, '')
    .replace(/\s+\d{4}\s*$/, '')
    .trim();
}

const chaveCompeticao = (c) => `${nomeCurto(c).toLowerCase()}|${(c.cidade || '').toLowerCase()}`;

// conquistas → [{ chave, nome, nivel, ouro, prata, bronze, total }]
export function montarQuadro(conquistas, { equipeUmaVez }) {
  const linhas = new Map();
  const vistas = new Set();
  for (const q of conquistas) {
    const c = q.Competicao;
    if (!c) continue;
    const chave = chaveCompeticao(c);
    if (!linhas.has(chave)) linhas.set(chave, { chave, nome: nomeCurto(c), nivel: c.nivel, ouro: 0, prata: 0, bronze: 0, total: 0 });
    const l = linhas.get(chave);
    if (![1, 2, 3].includes(q.colocacao)) continue;
    if (equipeUmaVez && MODALIDADE_EQUIPE.test(q.modalidade || '')) {
      const pódio = `${chave}|${(q.modalidade || '').toLowerCase()}|${(q.categoria || '').toLowerCase()}|${q.colocacao}`;
      if (vistas.has(pódio)) continue;
      vistas.add(pódio);
    }
    l[{ 1: 'ouro', 2: 'prata', 3: 'bronze' }[q.colocacao]] += 1;
    l.total += 1;
  }
  return [...linhas.values()].sort((a, b) => b.total - a.total || b.ouro - a.ouro || b.prata - a.prata || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ── desenho ──────────────────────────────────────────────────────────────

function ajustarFonte(ctx, texto, larguraMax, tamanho, estilo = 'italic 900') {
  let t = tamanho;
  ctx.font = `${estilo} ${t}px ${FONTE}`;
  while (t > 14 && ctx.measureText(texto).width > larguraMax) {
    t -= 2;
    ctx.font = `${estilo} ${t}px ${FONTE}`;
  }
  return t;
}

const CORES_MEDALHA = {
  1: ['#fff6c2', '#f2c230', '#a8740b', '#2e5bd8'],
  2: ['#ffffff', '#c9ced6', '#7c838f', '#2e5bd8'],
  3: ['#ffe0c2', '#d08a45', '#7d4514', '#2e5bd8'],
};

function medalha(ctx, x, y, r, n) {
  const [claro, meio, escuro, fita] = CORES_MEDALHA[n];
  // fita em V
  ctx.save();
  ctx.fillStyle = fita;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.75, y - r * 2.1); ctx.lineTo(x - r * 0.1, y - r * 2.1);
  ctx.lineTo(x + r * 0.35, y - r * 0.6); ctx.lineTo(x - r * 0.25, y - r * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d32f2f';
  ctx.beginPath();
  ctx.moveTo(x + r * 0.75, y - r * 2.1); ctx.lineTo(x + r * 0.1, y - r * 2.1);
  ctx.lineTo(x - r * 0.35, y - r * 0.6); ctx.lineTo(x + r * 0.25, y - r * 0.6); ctx.closePath(); ctx.fill();
  // disco
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, claro); g.addColorStop(0.55, meio); g.addColorStop(1, escuro);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = escuro; ctx.lineWidth = r * 0.08;
  ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = escuro;
  ctx.font = `900 ${Math.round(r * 0.95)}px ${FONTE}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y + r * 0.05);
  ctx.restore();
}

function textoComSombra(ctx, texto, x, y, cor = '#fff') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 12; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 4;
  ctx.fillStyle = cor;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

export function desenharQuadro(canvas, { linhas, ano, escola, fundo, mostrarTotalGeral, logos = [] }) {
  const ALT_LINHA = 104;
  const TOPO_LINHAS = 540;
  const RODAPE = logos.length ? 200 : 150;
  const nLinhas = linhas.length + (mostrarTotalGeral ? 1 : 0);
  const altura = Math.max(ALTURA_MIN, TOPO_LINHAS + nLinhas * ALT_LINHA + 40 + RODAPE);
  canvas.width = LARGURA;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');

  // fundo: foto escolhida (cobrindo, escurecida) ou gradiente de tatame
  if (fundo) {
    const esc = Math.max(LARGURA / fundo.width, altura / fundo.height);
    const w = fundo.width * esc; const h = fundo.height * esc;
    ctx.drawImage(fundo, (LARGURA - w) / 2, (altura - h) / 2, w, h);
    const v = ctx.createLinearGradient(0, 0, 0, altura);
    v.addColorStop(0, 'rgba(5,10,30,0.72)'); v.addColorStop(0.5, 'rgba(5,10,30,0.45)'); v.addColorStop(1, 'rgba(5,10,30,0.7)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, LARGURA, altura);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, altura);
    g.addColorStop(0, '#0b1636'); g.addColorStop(0.55, '#173a8a'); g.addColorStop(1, '#7a1220');
    ctx.fillStyle = g; ctx.fillRect(0, 0, LARGURA, altura);
    // quadrados de tatame em perspectiva suave
    ctx.save();
    ctx.globalAlpha = 0.08; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath(); ctx.moveTo(LARGURA / 2 + i * 60, altura * 0.42); ctx.lineTo(LARGURA / 2 + i * 260, altura); ctx.stroke();
    }
    for (let j = 0; j < 8; j++) {
      const yy = altura * 0.42 + Math.pow(j / 7, 1.6) * altura * 0.58;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(LARGURA, yy); ctx.stroke();
    }
    ctx.restore();
  }

  // título
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 900 92px ${FONTE}`;
  textoComSombra(ctx, 'QUADRO DE', 70, 150);
  const tMed = ajustarFonte(ctx, 'MEDALHAS', LARGURA - 140, 150);
  textoComSombra(ctx, 'MEDALHAS', 70, 150 + tMed * 0.95);
  ctx.textAlign = 'right';
  ctx.font = `italic 900 78px ${FONTE}`;
  textoComSombra(ctx, String(ano), LARGURA - 70, 150 + tMed * 0.95 + 80);

  // colunas
  const X_OURO = 680; const X_PRATA = 782; const X_BRONZE = 884; const X_TOTAL = 985;
  const yCab = TOPO_LINHAS - 40;
  medalha(ctx, X_OURO, yCab - 6, 28, 1);
  medalha(ctx, X_PRATA, yCab - 6, 28, 2);
  medalha(ctx, X_BRONZE, yCab - 6, 28, 3);
  ctx.textAlign = 'center';
  ctx.font = `italic 900 36px ${FONTE}`;
  textoComSombra(ctx, 'TOTAL', X_TOTAL, yCab + 8);

  const barra = (y, destaque) => {
    const x = 50; const w = LARGURA - 100; const h = ALT_LINHA - 22; const r = 16;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    if (destaque) { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9dee8'); } else { g.addColorStop(0, '#ffd84a'); g.addColorStop(1, '#f0a800'); }
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); ctx.fill();
    ctx.restore();
    return y + h / 2;
  };

  const linhaTabela = (y, rotuloPos, nome, l, destaque, tamFixo) => {
    const meio = barra(y, destaque);
    const cor = destaque ? '#0b1636' : '#fff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    let xNome = 80;
    if (rotuloPos) {
      ctx.font = `italic 900 46px ${FONTE}`;
      textoComSombra(ctx, rotuloPos, 80, meio + 2, cor);
      xNome = 175;
    }
    ctx.font = `italic 900 ${tamFixo || tamNome}px ${FONTE}`;
    if (ctx.measureText(nome.toUpperCase()).width > X_OURO - 60 - xNome) ajustarFonte(ctx, nome.toUpperCase(), X_OURO - 60 - xNome, tamFixo || tamNome);
    textoComSombra(ctx, nome.toUpperCase(), xNome, meio + 2, cor);
    ctx.textAlign = 'center';
    ctx.font = `italic 900 48px ${FONTE}`;
    [[X_OURO, l.ouro], [X_PRATA, l.prata], [X_BRONZE, l.bronze], [X_TOTAL, l.total]].forEach(([x, v]) => textoComSombra(ctx, String(v), x, meio + 2, cor));
  };

  // mesmo tamanho de letra em todas as linhas: o que couber no nome mais longo (mín. 28px)
  const tamNome = Math.max(28, Math.min(...linhas.map((l) => ajustarFonte(ctx, l.nome.toUpperCase(), X_OURO - 60 - 175, 42)), 42));
  linhas.forEach((l, i) => linhaTabela(TOPO_LINHAS + i * ALT_LINHA, `${i + 1}º`, l.nome, l, false));
  if (mostrarTotalGeral) {
    const soma = linhas.reduce((s, l) => ({ ouro: s.ouro + l.ouro, prata: s.prata + l.prata, bronze: s.bronze + l.bronze, total: s.total + l.total }), { ouro: 0, prata: 0, bronze: 0, total: 0 });
    linhaTabela(TOPO_LINHAS + linhas.length * ALT_LINHA + 10, null, 'Total geral', soma, true, 42);
  }

  // rodapé branco: logos lado a lado (ou o nome da escola, sem logos)
  const yR = altura - RODAPE + 20;
  const hR = RODAPE - 40;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.fillRect(30, yR, LARGURA - 60, hR);
  if (logos.length) {
    const margem = 30; const vao = 28;
    const altMax = hR - margem;
    const larguraUtil = LARGURA - 60 - margem * 2;
    let tams = logos.map((img) => ({ img, h: altMax, w: (img.width / img.height) * altMax }));
    const larguraLogos = tams.reduce((s2, t) => s2 + t.w, 0) + vao * (tams.length - 1);
    if (larguraLogos > larguraUtil) {
      const f = (larguraUtil - vao * (tams.length - 1)) / (larguraLogos - vao * (tams.length - 1));
      tams = tams.map((t) => ({ ...t, w: t.w * f, h: t.h * f }));
    }
    const total = tams.reduce((s2, t) => s2 + t.w, 0);
    const espaco = (larguraUtil - total) / (tams.length + 1);
    let x = 30 + margem + espaco;
    tams.forEach((t) => {
      ctx.drawImage(t.img, x, yR + (hR - t.h) / 2, t.w, t.h);
      x += t.w + espaco;
    });
  } else {
    ctx.fillStyle = '#0b1636';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ajustarFonte(ctx, escola, LARGURA - 120, 40, '900');
    ctx.fillText(escola, LARGURA / 2, yR + hR / 2);
  }
}

// ── tela ─────────────────────────────────────────────────────────────────

const estiloInput = { padding: '6px 8px', border: '1px solid #ddd', borderRadius: 4, fontSize: 13, boxSizing: 'border-box' };
const btn = { background: '#1e2a38', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 4, cursor: 'pointer', fontSize: 13 };
const btnCinza = { background: 'none', border: '1px solid #ccc', padding: '6px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };

export default function QuadroMedalhas({ anoInicial, anos, onFechar }) {
  const [ano, setAno] = useState(anoInicial || new Date().getFullYear());
  const [conquistas, setConquistas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [equipeUmaVez, setEquipeUmaVez] = useState(false);
  const [mostrarTotalGeral, setMostrarTotalGeral] = useState(true);
  const [mostrarSemMedalha, setMostrarSemMedalha] = useState(true);
  const [nomes, setNomes] = useState({}); // chave → nome editado
  const [ocultas, setOcultas] = useState({}); // chave → true
  const [escola, setEscola] = useState('');
  const [fundo, setFundo] = useState(null);
  // logos: [{ id, nome, img, ativa }] — padrão da pasta + as que o usuário anexar (só no navegador)
  const [logos, setLogos] = useState([]);
  const canvasRef = useRef(null);

  useEffect(() => {
    setCarregando(true);
    axios.get('/conquistas', { params: { ano } }).then((r) => setConquistas(r.data)).finally(() => setCarregando(false));
  }, [ano]);

  useEffect(() => {
    axios.get('/auth/me')
      .then((r) => (r.data?.escola_id ? axios.get(`/escolas/${r.data.escola_id}`) : null))
      .then((r) => r && setEscola(r.data?.nome || ''))
      .catch(() => {});
  }, []);

  useEffect(() => {
    Promise.all(LOGOS_PADRAO.map(async (l) => ({ ...l, img: await carregarImagem(l.url), ativa: true })))
      .then((ls) => setLogos((atuais) => [...ls.filter((l) => l.img), ...atuais.filter((l) => l.extra)]));
  }, []);

  const anexarLogos = async (e) => {
    const arqs = [...(e.target.files || [])];
    const novas = await Promise.all(arqs.map(async (a) => ({
      id: `extra-${a.name}-${Date.now()}`, nome: a.name.replace(/\.\w+$/, ''), extra: true, ativa: true,
      img: await carregarImagem(URL.createObjectURL(a)),
    })));
    setLogos((ls) => [...ls, ...novas.filter((l) => l.img)]);
    e.target.value = '';
  };

  const moverLogo = (i, d) => setLogos((ls) => {
    const j = i + d;
    if (j < 0 || j >= ls.length) return ls;
    const n = [...ls]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  const quadro = useMemo(() => montarQuadro(conquistas, { equipeUmaVez }), [conquistas, equipeUmaVez]);
  const linhas = useMemo(
    () => quadro
      .filter((l) => !ocultas[l.chave] && (mostrarSemMedalha || l.total > 0))
      .map((l) => ({ ...l, nome: nomes[l.chave] ?? l.nome })),
    [quadro, ocultas, nomes, mostrarSemMedalha],
  );

  useEffect(() => {
    if (canvasRef.current) desenharQuadro(canvasRef.current, {
      linhas, ano, escola: escola || 'Nossa equipe', fundo, mostrarTotalGeral,
      logos: logos.filter((l) => l.ativa).map((l) => l.img),
    });
  }, [linhas, ano, escola, fundo, mostrarTotalGeral, logos]);

  const escolherFundo = (e) => {
    const arq = e.target.files?.[0];
    if (!arq) return;
    const img = new Image();
    img.onload = () => setFundo(img);
    img.src = URL.createObjectURL(arq);
  };

  const baixar = () => {
    canvasRef.current.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `quadro-de-medalhas-${ano}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  const listaAnos = anos?.length ? anos : [ano];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px 16px', overflowY: 'auto' }}>
      <div style={{ background: '#fff', borderRadius: 8, width: 1040, maxWidth: '100%', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid #eee' }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>🏅 Quadro de medalhas</h3>
          <button onClick={onFechar} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#888' }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 24, padding: 20, flexWrap: 'wrap' }}>
          <div style={{ flex: '0 0 420px', maxWidth: '100%' }}>
            <canvas ref={canvasRef} style={{ width: '100%', borderRadius: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.2)' }} />
          </div>
          <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13 }}>
            <label>Ano{' '}
              <select value={ano} onChange={(e) => { setAno(Number(e.target.value)); setNomes({}); setOcultas({}); }} style={estiloInput}>
                {listaAnos.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>

            <div>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Competições</div>
              {carregando && <div style={{ color: '#999' }}>Carregando…</div>}
              {!carregando && quadro.length === 0 && <div style={{ color: '#999' }}>Nenhuma conquista em {ano}.</div>}
              {quadro.map((l) => (
                <div key={l.chave} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <input type="checkbox" checked={!ocultas[l.chave]} title="Mostrar no quadro"
                    onChange={(e) => setOcultas((o) => ({ ...o, [l.chave]: !e.target.checked }))} />
                  <input value={nomes[l.chave] ?? l.nome} onChange={(e) => setNomes((n) => ({ ...n, [l.chave]: e.target.value }))}
                    style={{ ...estiloInput, flex: 1 }} />
                  <span style={{ whiteSpace: 'nowrap', color: '#555', fontVariantNumeric: 'tabular-nums' }}>
                    🥇{l.ouro} 🥈{l.prata} 🥉{l.bronze} = <b>{l.total}</b>
                  </span>
                </div>
              ))}
            </div>

            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={equipeUmaVez} onChange={(e) => setEquipeUmaVez(e.target.checked)} />
              <span>Medalha de equipe/enbu conta <b>uma vez</b> por pódio<br />
                <span style={{ color: '#888' }}>Desmarcado: conta uma medalha por atleta da equipe.</span></span>
            </label>
            <label style={{ display: 'flex', gap: 8 }}>
              <input type="checkbox" checked={mostrarSemMedalha} onChange={(e) => setMostrarSemMedalha(e.target.checked)} />
              Mostrar competições sem medalha
            </label>
            <label style={{ display: 'flex', gap: 8 }}>
              <input type="checkbox" checked={mostrarTotalGeral} onChange={(e) => setMostrarTotalGeral(e.target.checked)} />
              Linha de total geral
            </label>
            <div>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Logos do rodapé</div>
              {logos.map((l, i) => (
                <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <input type="checkbox" checked={l.ativa}
                    onChange={(e) => setLogos((ls) => ls.map((x) => (x.id === l.id ? { ...x, ativa: e.target.checked } : x)))} />
                  <img src={l.img.src} alt="" style={{ height: 28, width: 40, objectFit: 'contain' }} />
                  <span style={{ flex: 1, textTransform: 'uppercase', fontSize: 12 }}>{l.nome}</span>
                  <button style={btnCinza} onClick={() => moverLogo(i, -1)} title="Mover para a esquerda">◀</button>
                  <button style={btnCinza} onClick={() => moverLogo(i, 1)} title="Mover para a direita">▶</button>
                </div>
              ))}
              <label style={{ display: 'block', marginTop: 4 }}>
                <span style={{ color: '#555' }}>+ Anexar outra logo: </span>
                <input type="file" accept="image/*" multiple onChange={anexarLogos} />
              </label>
              {!logos.some((l) => l.ativa) && (
                <label style={{ display: 'block', marginTop: 6 }}>Sem logos, o rodapé mostra o nome:
                  <input value={escola} onChange={(e) => setEscola(e.target.value)} style={{ ...estiloInput, width: '100%', marginTop: 4 }} />
                </label>
              )}
            </div>
            <div>
              <div style={{ marginBottom: 4 }}>Foto de fundo (opcional — fica só no seu computador)</div>
              <input type="file" accept="image/*" onChange={escolherFundo} />
              {fundo && <button style={{ ...btnCinza, marginLeft: 8 }} onClick={() => setFundo(null)}>Tirar foto</button>}
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
              <button style={btn} onClick={baixar} disabled={carregando}>⬇ Baixar imagem (PNG)</button>
              <button style={btnCinza} onClick={onFechar}>Fechar</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
