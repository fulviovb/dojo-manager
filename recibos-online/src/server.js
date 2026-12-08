require('dotenv').config();
const express = require('express');
const { ler } = require('./storage');
const S = require('./seguranca');
const paginas = require('./paginas');
const syncRoutes = require('./routes/sync');
const signatarioRoutes = require('./routes/signatario');

// Tudo fica sob /recibos: no satélite, o Caddy encaminha só esse caminho
// de ftpk.duckdns.org para cá; o resto do domínio é o inscricao-online.
const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function autenticarSync(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!process.env.API_KEY || token !== process.env.API_KEY) return res.status(401).json({ erro: 'Não autorizado' });
  next();
}

const r = express.Router();
r.get('/health', (req, res) => res.json({ status: 'ok' }));
r.use('/api/sync', autenticarSync, syncRoutes);
r.use('/api', signatarioRoutes);

const logado = (req) => {
  const s = S.lerSessao(S.lerCookie(req, S.COOKIE));
  return s && ler().usuarios.some((u) => u.id === s.uid);
};
r.get('/', (req, res) => (logado(req) ? res.send(paginas.painel()) : res.redirect('/recibos/login')));
r.get('/login', (req, res) => res.send(paginas.login()));
r.get('/convite/:token', (req, res) => res.send(paginas.convite(req.params.token)));
r.get('/verificar', (req, res) => {
  const codigo = String(req.query.codigo || '').trim().toUpperCase();
  if (!codigo) return res.send(paginas.verificar(''));
  const db = ler();
  const rec = db.recibos.find((x) => x.status === 'validado' && x.validacao?.codigo === codigo);
  const sig = rec && db.usuarios.find((u) => u.id === rec.validacao.usuario_id);
  const integro = rec ? S.hashConteudo(rec.conteudo) === rec.validacao.hash : false;
  res.send(paginas.verificar(codigo, rec, sig, integro));
});

app.use('/recibos', r);
app.get('/', (req, res) => res.redirect('/recibos/'));

const PORT = process.env.PORT || 4200;
if (require.main === module) {
  S.assinarSessao('teste'); // falha cedo se SESSION_SECRET não estiver configurado
  app.listen(PORT, () => console.log(`✓ recibos-online em http://localhost:${PORT}/recibos`));
}
module.exports = app;
