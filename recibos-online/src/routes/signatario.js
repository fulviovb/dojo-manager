// Rotas do signatário (ex.: tesoureiro da FTPK), com sessão por cookie.
// Só aqui se define a assinatura desenhada e se valida/recusa recibo.
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { ler, alterar, auditar } = require('../storage');
const S = require('../seguranca');

const router = express.Router();

function exigirSessao(req, res, next) {
  const sessao = S.lerSessao(S.lerCookie(req, S.COOKIE));
  const usuario = sessao && ler().usuarios.find((u) => u.id === sessao.uid);
  if (!usuario) return res.status(401).json({ erro: 'Sessão expirada — entre de novo' });
  req.usuario = usuario;
  next();
}

const LOGIN_RE = /^[a-z0-9._-]{3,40}$/;

// POST /recibos/api/convite/:token { login, senha } — cria a conta.
router.post('/convite/:token', async (req, res) => {
  const ip = S.ipDe(req);
  if (S.bloqueado(ip)) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde 15 minutos.' });
  const { login, senha } = req.body || {};
  const loginNorm = String(login || '').trim().toLowerCase();
  if (!LOGIN_RE.test(loginNorm)) return res.status(400).json({ erro: 'Usuário: 3 a 40 caracteres (letras minúsculas, números, ponto, hífen)' });
  if (!senha || senha.length < 8) return res.status(400).json({ erro: 'A senha precisa ter pelo menos 8 caracteres' });
  const hashToken = S.sha256(req.params.token);
  const db = ler();
  const convite = db.convites.find((c) => c.token_hash === hashToken);
  if (!convite || convite.usado_em || new Date(convite.expira_em) < new Date()) {
    S.registrarFalha(ip);
    return res.status(400).json({ erro: 'Convite inválido, expirado ou já usado' });
  }
  if (db.usuarios.some((u) => u.login === loginNorm)) return res.status(400).json({ erro: 'Esse usuário já existe — escolha outro' });
  const senha_hash = await bcrypt.hash(senha, 12);
  const id = crypto.randomUUID();
  // Confere de novo DENTRO da escrita: o bcrypt acima é assíncrono, e um
  // clique duplo mandava dois pedidos que passavam juntos pela checagem
  // (em 10/12/2026 isso criou duas contas "juliano").
  const criada = alterar((d) => {
    const c = d.convites.find((x) => x.token_hash === hashToken);
    if (!c || c.usado_em || d.usuarios.some((u) => u.login === loginNorm)) return false;
    d.usuarios.push({ id, nome: convite.nome, cargo: convite.cargo, login: loginNorm, senha_hash, criado_em: new Date().toISOString() });
    c.usado_em = new Date().toISOString();
    return true;
  });
  if (!criada) return res.status(400).json({ erro: 'Convite já usado — entre com seu usuário e senha' });
  auditar({ evento: 'conta_criada', usuario_id: id, login: loginNorm, ip, ua: req.headers['user-agent'] });
  res.setHeader('Set-Cookie', S.cookieSessao(S.assinarSessao(id), S.DURACAO_MS / 1000));
  res.json({ ok: true });
});

router.post('/login', async (req, res) => {
  const ip = S.ipDe(req);
  if (S.bloqueado(ip)) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde 15 minutos.' });
  const { login, senha } = req.body || {};
  const usuario = ler().usuarios.find((u) => u.login === String(login || '').trim().toLowerCase());
  if (!usuario || !(await bcrypt.compare(String(senha || ''), usuario.senha_hash))) {
    S.registrarFalha(ip);
    auditar({ evento: 'login_falhou', login, ip });
    return res.status(401).json({ erro: 'Usuário ou senha incorretos' });
  }
  auditar({ evento: 'login', usuario_id: usuario.id, ip, ua: req.headers['user-agent'] });
  res.setHeader('Set-Cookie', S.cookieSessao(S.assinarSessao(usuario.id), S.DURACAO_MS / 1000));
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  res.setHeader('Set-Cookie', S.cookieSessao('', 0));
  res.json({ ok: true });
});

const assinaturaAtual = (db, usuario_id) => db.assinaturas.filter((a) => a.usuario_id === usuario_id && !a.substituida_em).pop() || null;

router.get('/eu', exigirSessao, (req, res) => {
  const a = assinaturaAtual(ler(), req.usuario.id);
  res.json({ nome: req.usuario.nome, cargo: req.usuario.cargo, assinatura: a ? { png_base64: a.png_base64, criada_em: a.criada_em } : null });
});

// PUT /recibos/api/assinatura { png_base64 } — a tela só oferece o quadro de
// desenho (sem upload de arquivo). Substituir não altera recibos já
// validados: cada validação guarda o id da assinatura usada naquele momento.
router.put('/assinatura', exigirSessao, (req, res) => {
  const b64 = String(req.body?.png_base64 || '').replace(/^data:image\/png;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  const ehPng = buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!ehPng || buf.length > 300 * 1024) return res.status(400).json({ erro: 'Assinatura inválida' });
  const id = crypto.randomUUID();
  const agora = new Date().toISOString();
  alterar((db) => {
    const anterior = assinaturaAtual(db, req.usuario.id);
    if (anterior) anterior.substituida_em = agora;
    db.assinaturas.push({ id, usuario_id: req.usuario.id, png_base64: b64, sha256: S.sha256(buf), criada_em: agora, ip: S.ipDe(req), ua: req.headers['user-agent'] });
  });
  auditar({ evento: 'assinatura_definida', usuario_id: req.usuario.id, assinatura_id: id, ip: S.ipDe(req) });
  res.json({ ok: true, criada_em: agora });
});

router.get('/recibos', exigirSessao, (req, res) => {
  const db = ler();
  res.json(db.recibos.map((r) => ({
    numero: r.numero, conteudo: r.conteudo, hash: r.hash, status: r.status,
    validado_em: r.validacao?.em || null, codigo: r.validacao?.codigo || null,
    recusa: r.recusa || null, revalidar: r.historico.some((h) => h.evento === 'conteudo_alterado'),
  })));
});

// POST /recibos/api/recibos/:numero/validar { hash } — o hash enviado é o do
// conteúdo que estava na tela; se o recibo mudou nesse meio-tempo, recusa.
router.post('/recibos/:numero/validar', exigirSessao, (req, res) => {
  const ip = S.ipDe(req);
  const resultado = alterar((db) => {
    const r = db.recibos.find((x) => x.numero === req.params.numero);
    if (!r) return { status: 404, erro: 'Recibo não encontrado' };
    if (r.hash !== req.body?.hash) return { status: 409, erro: 'O recibo foi alterado — recarregue a página' };
    if (r.status === 'validado') return { status: 200, ok: true, codigo: r.validacao.codigo };
    const a = assinaturaAtual(db, req.usuario.id);
    if (!a) return { status: 400, erro: 'Desenhe sua assinatura antes de validar' };
    let codigo;
    do { codigo = S.codigoVerificacao(); } while (db.recibos.some((x) => x.validacao?.codigo === codigo));
    r.status = 'validado';
    r.recusa = undefined;
    r.validacao = { usuario_id: req.usuario.id, assinatura_id: a.id, em: new Date().toISOString(), ip, ua: req.headers['user-agent'], hash: r.hash, codigo };
    return { status: 200, ok: true, codigo, numero: r.numero, hash: r.hash, assinatura_id: a.id };
  });
  if (resultado.ok && resultado.numero) auditar({ evento: 'recibo_validado', usuario_id: req.usuario.id, numero: resultado.numero, hash: resultado.hash, codigo: resultado.codigo, assinatura_id: resultado.assinatura_id, ip });
  res.status(resultado.status).json(resultado.erro ? { erro: resultado.erro } : { ok: true, codigo: resultado.codigo });
});

router.post('/recibos/:numero/recusar', exigirSessao, (req, res) => {
  const comentario = String(req.body?.comentario || '').trim().slice(0, 1000);
  if (!comentario) return res.status(400).json({ erro: 'Escreva o motivo da recusa' });
  const resultado = alterar((db) => {
    const r = db.recibos.find((x) => x.numero === req.params.numero);
    if (!r) return { status: 404, erro: 'Recibo não encontrado' };
    if (r.status === 'validado') return { status: 400, erro: 'Recibo já validado' };
    r.status = 'recusado';
    r.recusa = { usuario_id: req.usuario.id, comentario, em: new Date().toISOString() };
    return { status: 200 };
  });
  if (resultado.status === 200) auditar({ evento: 'recibo_recusado', usuario_id: req.usuario.id, numero: req.params.numero, comentario, ip: S.ipDe(req) });
  res.status(resultado.status).json(resultado.erro ? { erro: resultado.erro } : { ok: true });
});

module.exports = router;
