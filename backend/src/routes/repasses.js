const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/repassesController');

// Financeiro é só do administrador (decisão 12.2 #5)
router.use(autenticar, autorizarRole(['admin']));

router.get('/pendentes', ctrl.pendentes);
router.get('/', ctrl.listar);
router.post('/', ctrl.uploadMiddleware, ctrl.registrar);
router.get('/:id', ctrl.detalhe);
router.get('/:id/comprovante', ctrl.baixarComprovante);
router.post('/:id/desfazer', ctrl.desfazer);

module.exports = router;
