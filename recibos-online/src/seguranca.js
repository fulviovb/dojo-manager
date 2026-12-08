// Hash do conteúdo, códigos de verificação, sessão por cookie assinado
// (HMAC) e limite de tentativas de login.
const crypto = require('crypto');

// Campos do recibo que entram no hash, na ordem canônica. O cliente local
// (cliente/recibos.py) calcula o mesmo hash para conferir, antes de gerar o
// PDF, que o recibo validado é exatamente o que ele tem.
const CAMPOS = ['numero', 'nome', 'cpf', 'cidade', 'valor', 'valor_extenso', 'referente_prefixo', 'referente_texto', 'emissao'];

function canonico(conteudo) {
  const obj = {};
  for (const c of CAMPOS) {
    if (conteudo[c] === undefined || conteudo[c] === null) throw new Error(`Campo obrigatório ausente: ${c}`);
    obj[c] = conteudo[c];
  }
  return JSON.stringify(obj);
}

const hashConteudo = (conteudo) => crypto.createHash('sha256').update(canonico(conteudo), 'utf8').digest('hex');

// Código legível, sem caracteres ambíguos (0/O, 1/I/L).
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function codigoVerificacao() {
  const b = crypto.randomBytes(8);
  let s = '';
  for (let i = 0; i < 8; i++) s += ALFABETO[b[i] % ALFABETO.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

const tokenAleatorio = () => crypto.randomBytes(24).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ── Sessão ────────────────────────────────────────────────────────────
const COOKIE = 'recibos_sessao';
const DURACAO_MS = 8 * 60 * 60 * 1000;

function segredo() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET ausente ou curto (mínimo 32 caracteres)');
  }
  return process.env.SESSION_SECRET;
}

function assinarSessao(usuario_id) {
  const payload = Buffer.from(JSON.stringify({ uid: usuario_id, exp: Date.now() + DURACAO_MS })).toString('base64url');
  const mac = crypto.createHmac('sha256', segredo()).update(payload).digest('base64url');
  return `${payload}.${mac}`;
}

function lerSessao(valor) {
  if (!valor || !valor.includes('.')) return null;
  const [payload, mac] = valor.split('.');
  const esperado = crypto.createHmac('sha256', segredo()).update(payload).digest('base64url');
  const a = Buffer.from(mac); const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const dados = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return dados.exp > Date.now() ? dados : null;
}

function lerCookie(req, nome) {
  const linha = req.headers.cookie || '';
  for (const parte of linha.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return decodeURIComponent(v.join('='));
  }
  return null;
}

function cookieSessao(valor, maxAgeSeg) {
  const seguro = process.env.COOKIE_INSEGURO === '1' ? '' : '; Secure';
  return `${COOKIE}=${valor}; Path=/recibos; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeg}${seguro}`;
}

// ── Limite de tentativas (login e convite) ─────────────────────────────
const tentativas = new Map(); // ip -> [timestamps]
function bloqueado(ip, limite = 10, janelaMs = 15 * 60 * 1000) {
  const agora = Date.now();
  const lista = (tentativas.get(ip) || []).filter((t) => agora - t < janelaMs);
  tentativas.set(ip, lista);
  return lista.length >= limite;
}
const registrarFalha = (ip) => tentativas.set(ip, [...(tentativas.get(ip) || []), Date.now()]);

const ipDe = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;

module.exports = {
  CAMPOS, hashConteudo, codigoVerificacao, tokenAleatorio, sha256,
  COOKIE, DURACAO_MS, assinarSessao, lerSessao, lerCookie, cookieSessao,
  bloqueado, registrarFalha, ipDe,
};
