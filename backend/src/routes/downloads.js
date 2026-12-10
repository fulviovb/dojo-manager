// Ticket de download: o frontend pede um JWT curto (60 s) amarrado a UM
// caminho GET e manda o navegador baixar direto (?dl_ticket=…), sem montar o
// arquivo em memória na página — no Chrome, respostas grandes (> ~5–12 MB)
// lidas por fetch/XHR caem com net::ERR_FAILED de forma intermitente.
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { autenticar } = require('../middleware/autenticacao');

router.post('/ticket', autenticar, (req, res) => {
  const caminho = String(req.body?.caminho || '');
  if (!caminho.startsWith('/') || caminho.startsWith('//')) return res.status(400).json({ erro: 'Caminho inválido' });
  const ticket = jwt.sign(
    { tipo: 'download', caminho: `/api${caminho}`, id: req.usuario.id, role: req.usuario.role, escola_id: req.usuario.escola_id },
    process.env.JWT_SECRET || 'seu_secret_key',
    { expiresIn: '60s' },
  );
  res.json({ ticket });
});

module.exports = router;
