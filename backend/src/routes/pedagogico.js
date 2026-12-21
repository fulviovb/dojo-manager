const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const { autorizarRole } = require('../middleware/autorizacao');
const ctrl = require('../controllers/pedagogicoController');

router.use(autenticar, autorizarRole(['admin', 'professor']));

router.get('/artes', ctrl.artes);
router.get('/catalogo', ctrl.catalogo);
router.get('/dashboard', ctrl.dashboard);

router.post('/tecnicas', ctrl.criarTecnica);
router.put('/tecnicas/:id', ctrl.atualizarTecnica);
router.delete('/tecnicas/:id', ctrl.removerTecnica);

router.post('/blocos', ctrl.criarBloco);
router.put('/blocos/:id', ctrl.atualizarBloco);
router.delete('/blocos/:id', ctrl.removerBloco);

router.post('/zeragens', ctrl.zerar);
router.delete('/zeragens/:id', ctrl.desfazerZeragem);

router.get('/aulas/:aula_id', ctrl.tecnicasDaAula);
router.put('/aulas/:aula_id', ctrl.alterarTecnicasDaAula);

module.exports = router;
