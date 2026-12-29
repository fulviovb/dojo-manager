// Integração com o Finanças Familiar (RE-21, RE-22; RT-07 a RT-09).
// Chave própria do ambiente, ligada a uma única escola — nunca o JWT de
// usuário. Só GET; qualquer escola_id enviado é ignorado.
const crypto = require('crypto');
const express = require('express');
const ctrl = require('../controllers/integracaoFinancasController');

const router = express.Router();
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();

// Lido a cada chamada, para não exigir reinício ao configurar o .env
function chaveFinancas(req, res, next) {
  const chave = process.env.FINANCAS_API_KEY;
  const escola = process.env.FINANCAS_ESCOLA_ID;
  if (!chave || !escola) return res.status(503).json({ erro: 'Integração com o Finanças Familiar não configurada' });
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  // Compara os hashes (mesmo tamanho) com timingSafeEqual; a chave nunca vai para log (RT-08)
  if (!m || !crypto.timingSafeEqual(hash(m[1].trim()), hash(chave))) return res.status(401).json({ erro: 'Chave inválida' });
  req.escolaIntegracao = escola;
  return next();
}

router.get('/recebimentos', chaveFinancas, ctrl.recebimentos);
router.all('*', (req, res) => res.status(req.method === 'GET' ? 404 : 405).set('Allow', 'GET').json({ erro: 'Somente leitura (GET /recebimentos)' }));

module.exports = router;
