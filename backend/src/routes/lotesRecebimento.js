const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/lotesRecebimentoController');

// Financeiro é só do administrador (decisão 12.2 #5)
router.use(autenticar, autorizarRole(['admin']));

router.get('/em-aberto', ctrl.emAberto);
router.post('/ler-demonstrativo', ctrl.uploadMiddleware, ctrl.lerDemonstrativo);
router.post('/simular', ctrl.simular);
router.post('/', ctrl.uploadMiddleware, ctrl.confirmar);
router.get('/', ctrl.listar);
router.get('/:id', ctrl.detalhe);
router.get('/:id/anexo/:indice', ctrl.baixarAnexo);
router.get('/:id/anexo', ctrl.baixarAnexo);
router.post('/:id/desfazer', ctrl.desfazer);

module.exports = router;
