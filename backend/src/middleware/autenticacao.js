const jwt = require('jsonwebtoken');

// Ticket de download (routes/downloads.js): vale só para GET no caminho exato
// para o qual foi emitido, por 60 s.
function porTicket(req) {
  const ticket = req.query?.dl_ticket;
  if (!ticket || req.method !== 'GET') return null;
  const d = jwt.verify(String(ticket), process.env.JWT_SECRET || 'seu_secret_key');
  const u = new URL(req.originalUrl, 'http://x');
  u.searchParams.delete('dl_ticket');
  if (d.tipo !== 'download' || d.caminho !== u.pathname + u.search) throw new Error('ticket de outro caminho');
  return { id: d.id, role: d.role, escola_id: d.escola_id };
}

const autenticar = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      const viaTicket = porTicket(req);
      if (viaTicket) { req.usuario = viaTicket; return next(); }
    }

    if (!token) {
      return res.status(401).json({ erro: 'Token não fornecido' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'seu_secret_key');
    if (decoded.tipo === 'download') throw new Error('ticket de download não é token de sessão');
    req.usuario = {
      id: decoded.id,
      role: decoded.role,
      escola_id: decoded.escola_id,
    };

    next();
  } catch (erro) {
    res.status(401).json({ erro: 'Token inválido ou expirado' });
  }
};

module.exports = { autenticar };
