const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/recibosOnlineController');

router.get('/', autenticar, autorizarRole(['admin']), ctrl.listar);
router.get('/impressao', autenticar, autorizarRole(['admin']), ctrl.impressao);

module.exports = router;
