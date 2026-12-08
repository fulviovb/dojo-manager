const router = require('express').Router();
const { autenticar } = require('../middleware/autenticacao');
const ctrl = require('../controllers/relatoriosController');
const { autorizarRole } = require('../middleware/autorizacao');

router.get('/alunos-por-graduacao', autenticar, ctrl.alunosPorGraduacao);
router.get('/alunos-por-turma', autenticar, ctrl.alunosPorTurma);
router.get('/ficha-cadastral', autenticar, ctrl.fichaCadastral);
router.get('/frequencia-turma', autenticar, ctrl.frequenciaTurma);
router.get('/frequencia-aluno', autenticar, ctrl.frequenciaAluno);
router.get('/aniversariantes', autenticar, ctrl.aniversariantes);
router.get('/frequencia-percentual', autenticar, ctrl.frequenciaPercentual);
router.get('/exame-faixa', autenticar, ctrl.exameFaixa);
router.get('/financeiro', autenticar, ctrl.relatorioFinanceiro);
router.get('/financeiro-exame', autenticar, autorizarRole(['admin']), ctrl.financeiroExame);
router.get('/alunos-sem-plano', autenticar, ctrl.alunosSemPlano);
router.get('/alunos-sem-turma', autenticar, ctrl.alunosSemTurma);

module.exports = router;
