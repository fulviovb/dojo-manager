const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/financeiroController');

router.get('/painel', autenticar, autorizarRole(['admin']), ctrl.painel);

module.exports = router;
