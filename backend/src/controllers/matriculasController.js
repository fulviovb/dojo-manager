const { MatriculaAluno, Usuario, Turma, Faixa, Mensalidade } = require('../models');
const { camposTaxaMatricula } = require('../services/mensalidadeService');
const { ehDonoDaTurma } = require('../middleware/autorizacao');
const { dataLocalISO } = require('../utils/data');

const listar = async (req, res) => {
  try {
    const { turma_id, aluno_id } = req.query;
    const where = { ativa: true };
    if (turma_id) where.turma_id = turma_id;
    if (aluno_id) where.aluno_id = aluno_id;
    const matriculas = await MatriculaAluno.findAll({
      where,
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'email', 'foto_url', 'data_nascimento'] },
        // Isolamento por escola: só matrículas de turmas da escola do usuário.
        { model: Turma, attributes: ['id', 'nome'], where: { escola_id: req.usuario.escola_id }, required: true },
        { model: Faixa, as: 'FaixaAtual', attributes: ['id', 'nome', 'cor', 'cor_secundaria'] },
      ],
      order: [[{ model: Usuario, as: 'Aluno' }, 'nome', 'ASC']],
    });
    res.json(matriculas);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const criar = async (req, res) => {
  try {
    const { aluno_id, turma_id, graduacao_atual_faixa_id } = req.body;
    const turma = await Turma.findByPk(turma_id);
    if (!turma) return res.status(404).json({ erro: 'Turma não encontrada' });
    if (!ehDonoDaTurma(req.usuario, turma)) return res.status(403).json({ erro: 'Acesso negado a esta turma' });

    const [matricula, criada] = await MatriculaAluno.findOrCreate({
      where: { aluno_id, turma_id },
      defaults: {
        data_matricula: new Date(),
        ativa: true,
        graduacao_atual_faixa_id,
        aulas_desde_graduacao: 0,
      },
    });
    if (!criada) await matricula.update({ ativa: true, graduacao_atual_faixa_id });

    // Taxa de matrícula: cobrança única, só na primeira vez que o aluno
    // entra nesta turma (não recobra em reativação de matrícula existente).
    if (criada && turma.taxa_matricula && parseFloat(turma.taxa_matricula) > 0) {
      const hoje = dataLocalISO(new Date());
      // Herda a instituição da assinatura ativa do aluno, se houver (RE-04)
      const financeiro = await camposTaxaMatricula({
        escola_id: turma.escola_id, aluno_id, valor: turma.taxa_matricula, data: hoje,
      });
      await Mensalidade.create({
        aluno_id,
        turma_id: turma.id,
        descricao: `Taxa de Matrícula — ${turma.nome.split('\n')[0]}`,
        mes_referencia: hoje,
        data_vencimento: hoje,
        status: 'pendente',
        ...financeiro,
      });
    }

    res.status(criada ? 201 : 200).json(matricula);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const atualizar = async (req, res) => {
  try {
    const matricula = await MatriculaAluno.findByPk(req.params.id, { include: [{ model: Turma }] });
    if (!matricula) return res.status(404).json({ erro: 'Matrícula não encontrada' });
    if (!ehDonoDaTurma(req.usuario, matricula.Turma)) return res.status(403).json({ erro: 'Acesso negado a esta turma' });
    await matricula.update(req.body);
    res.json(matricula);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const desativar = async (req, res) => {
  try {
    const matricula = await MatriculaAluno.findByPk(req.params.id);
    if (!matricula) return res.status(404).json({ erro: 'Matrícula não encontrada' });
    await matricula.update({ ativa: false });
    res.json({ mensagem: 'Matrícula cancelada' });
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { listar, criar, atualizar, desativar };
