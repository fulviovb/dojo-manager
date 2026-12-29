const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/instituicoesController');

// Financeiro é só do administrador (decisão 12.2 #5)
router.use(autenticar, autorizarRole(['admin']));

router.get('/', ctrl.listar);
router.post('/', ctrl.criar);
router.get('/:id', ctrl.detalhe);
router.put('/:id', ctrl.atualizar);
router.delete('/:id', ctrl.desativar);
router.post('/:id/aplicar-em-aberto', ctrl.aplicarEmAberto);
router.get('/:id/valores-alunos', ctrl.valoresAlunos);
router.put('/:id/valores-alunos', ctrl.salvarValoresAlunos);

module.exports = router;
