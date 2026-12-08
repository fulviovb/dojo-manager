const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/recibosOnlineController');

router.get('/', autenticar, autorizarRole(['admin']), ctrl.listar);
router.get('/impressao', autenticar, autorizarRole(['admin']), ctrl.impressao);
router.post('/sincronizar', autenticar, autorizarRole(['admin']), ctrl.sincronizar);

module.exports = router;
