// Visualização, no sistema principal, dos recibos que um terceiro (o
// tesoureiro da FTPK) valida no satélite `recibos-online/`
// (ftpk.duckdns.org/recibos). Só leitura: validar/recusar/assinar é
// exclusivo do signatário, logado lá — o sistema local não tem como.
//
// .env: RECIBOS_ONLINE_URL, RECIBOS_ONLINE_API_KEY, RECIBOS_ONLINE_ESCOLA_ID
// (a escola dona desses recibos — isolamento por escola_id) e, opcional,
// RECIBOS_ONLINE_SIMULACAO=1 (instância de teste: impressão sai marcada).

const exigirConfig = (req) => {
  const { RECIBOS_ONLINE_URL, RECIBOS_ONLINE_API_KEY, RECIBOS_ONLINE_ESCOLA_ID } = process.env;
  if (!RECIBOS_ONLINE_URL || !RECIBOS_ONLINE_API_KEY || !RECIBOS_ONLINE_ESCOLA_ID) {
    const e = new Error('Recibos online não configurado no .env'); e.status = 503; throw e;
  }
  if (req.usuario.escola_id !== RECIBOS_ONLINE_ESCOLA_ID) {
    const e = new Error('Acesso negado a estes recibos'); e.status = 403; throw e;
  }
};

async function satelite(caminho) {
  const r = await fetch(`${process.env.RECIBOS_ONLINE_URL.replace(/\/$/, '')}/recibos/api/sync${caminho}`, {
    headers: { Authorization: `Bearer ${process.env.RECIBOS_ONLINE_API_KEY}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) { const e = new Error(`Satélite respondeu ${r.status}`); e.status = 502; throw e; }
  return r.json();
}

const responderErro = (res, e) => {
  if (!e.status) console.error(e);
  res.status(e.status || 502).json({ erro: e.status ? e.message : 'Não foi possível falar com o satélite de recibos' });
};

const simulacao = () => process.env.RECIBOS_ONLINE_SIMULACAO === '1';

// GET /api/recibos-online — todos os recibos com situação (sem assinatura).
const listar = async (req, res) => {
  try {
    exigirConfig(req);
    const recibos = await satelite('/recibos');
    res.json({ simulacao: simulacao(), url_publica: process.env.RECIBOS_ONLINE_URL, recibos });
  } catch (e) { responderErro(res, e); }
};

// GET /api/recibos-online/impressao?numeros=0.0039,0.0040 — dados para a
// página de impressão: validados vêm com a assinatura e a trilha; os demais
// só com o conteúdo (impressos como PRÉVIA, sem assinatura).
const impressao = async (req, res) => {
  try {
    exigirConfig(req);
    const pedidos = String(req.query.numeros || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!pedidos.length) return res.status(400).json({ erro: 'Informe os números' });
    const [todos, validados] = await Promise.all([satelite('/recibos'), satelite('/validados')]);
    const porNumero = new Map(validados.map((v) => [v.numero, v]));
    const itens = pedidos.map((n) => {
      const v = porNumero.get(n);
      if (v) return { numero: n, status: 'validado', conteudo: v.conteudo, validacao: v.validacao, signatario: v.signatario, assinatura_png_base64: v.assinatura_png_base64 };
      const r = todos.find((x) => x.numero === n);
      return r ? { numero: n, status: r.status, conteudo: r.conteudo } : null;
    }).filter(Boolean);
    res.json({ simulacao: simulacao(), url_publica: process.env.RECIBOS_ONLINE_URL, itens });
  } catch (e) { responderErro(res, e); }
};

module.exports = { listar, impressao };
