const sequelize = require('../config/database');
const { AssinaturaAluno, PlanoMensalidade, Usuario, Instituicao } = require('../models');
const { gerarFaturasPendentes, calcularPrimeiroVencimento, gerarFaturaAntecipada } = require('../services/faturaService');
const { recalcularEmAberto } = require('../services/mensalidadeService');
const { dataLocalISO } = require('../utils/data');
const { erroRegraDivisao } = require('../utils/divisaoFinanceira');

const INCLUDE_PADRAO = [
  { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] },
  { model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome', 'valor', 'periodicidade', 'instituicao_id'] },
  { model: Instituicao, as: 'Instituicao', attributes: ['id', 'nome', 'forma_recebimento'] },
];

// Instituição, valor e regra próprios da assinatura (RE-02, RE-34, RE-35).
// Vazio = segue o plano. Devolve { dados } ou { erro }.
async function camposFinanceirosDoCorpo(body, escola_id) {
  const dados = {};
  const nulo = (v) => (v === '' ? null : v);
  if (body.instituicao_id !== undefined) {
    dados.instituicao_id = nulo(body.instituicao_id);
    if (dados.instituicao_id && !(await Instituicao.findOne({ where: { id: dados.instituicao_id, escola_id } }))) {
      return { erro: 'Instituição não encontrada' };
    }
  }
  if (body.valor_mensalidade !== undefined) {
    dados.valor_mensalidade = nulo(body.valor_mensalidade);
    if (dados.valor_mensalidade !== null && !(Number(dados.valor_mensalidade) > 0)) return { erro: 'Valor da mensalidade inválido' };
  }
  if (body.tipo_divisao !== undefined || body.valor_divisao !== undefined) {
    dados.tipo_divisao = nulo(body.tipo_divisao ?? null);
    dados.valor_divisao = nulo(body.valor_divisao ?? null);
    const erro = erroRegraDivisao(dados.tipo_divisao, dados.valor_divisao);
    if (erro) return { erro };
  }
  return { dados };
}

const listar = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    await gerarFaturasPendentes(escola_id);

    const { status, aluno_id } = req.query;
    const where = { escola_id };
    if (aluno_id) where.aluno_id = aluno_id;
    if (!status || status === 'todas') {
      // sem filtro de status
    } else {
      where.status = status;
    }

    const assinaturas = await AssinaturaAluno.findAll({
      where,
      include: INCLUDE_PADRAO,
      order: [['created_at', 'DESC']],
    });
    res.json(assinaturas);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const criar = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { aluno_id, plano_id, dia_vencimento, data_inicio, observacao } = req.body;

    if (!(dia_vencimento >= 1 && dia_vencimento <= 31)) {
      return res.status(400).json({ erro: 'Dia de vencimento deve ser entre 1 e 31' });
    }

    const aluno = await Usuario.findOne({ where: { id: aluno_id, escola_id } });
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });

    const plano = await PlanoMensalidade.findOne({ where: { id: plano_id, escola_id } });
    if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });

    const { dados: financeiro, erro } = await camposFinanceirosDoCorpo(req.body, escola_id);
    if (erro) return res.status(400).json({ erro });

    const inicio = data_inicio || dataLocalISO(new Date());
    const proximo_vencimento = calcularPrimeiroVencimento(inicio, dia_vencimento);

    const assinatura = await AssinaturaAluno.create({
      escola_id, aluno_id, plano_id, dia_vencimento,
      data_inicio: inicio, proximo_vencimento, observacao, ...financeiro,
    });

    await gerarFaturasPendentes(escola_id);

    const completa = await AssinaturaAluno.findByPk(assinatura.id, { include: INCLUDE_PADRAO });
    res.status(201).json(completa);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const buscarDaEscola = async (id, escola_id) => {
  return AssinaturaAluno.findOne({ where: { id, escola_id }, include: INCLUDE_PADRAO });
};

const atualizar = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    const { plano_id, dia_vencimento, observacao } = req.body;
    const escola_id = req.usuario.escola_id;
    if (plano_id !== undefined && !(await PlanoMensalidade.findOne({ where: { id: plano_id, escola_id } }))) {
      return res.status(404).json({ erro: 'Plano não encontrado' });
    }
    if (dia_vencimento !== undefined && !(dia_vencimento >= 1 && dia_vencimento <= 31)) {
      return res.status(400).json({ erro: 'Dia de vencimento deve ser entre 1 e 31' });
    }
    const { dados: financeiro, erro } = await camposFinanceirosDoCorpo(req.body, escola_id);
    if (erro) return res.status(400).json({ erro });
    await assinatura.update({
      ...(plano_id !== undefined ? { plano_id } : {}),
      ...(dia_vencimento !== undefined ? { dia_vencimento } : {}),
      ...(observacao !== undefined ? { observacao } : {}),
      ...financeiro,
    });
    // RE-19: quantas faturas em aberto mudariam — a tela pergunta se aplica
    const em_aberto_afetadas = await recalcularEmAberto({
      escola_id, where: { assinatura_id: assinatura.id }, atualizarValor: true, simular: true,
    });
    const completa = await buscarDaEscola(assinatura.id, escola_id);
    res.json({ ...completa.toJSON(), em_aberto_afetadas });
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const pausar = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    await assinatura.update({ status: 'pausada' });
    res.json(assinatura);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const reativar = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    const hoje = dataLocalISO(new Date());
    // Pula o período pausado: só recalcula o cursor se ele já tiver ficado
    // no passado; se ainda está no futuro, mantém (não houve atraso real).
    const proximo_vencimento = assinatura.proximo_vencimento <= hoje
      ? calcularPrimeiroVencimento(hoje, assinatura.dia_vencimento)
      : assinatura.proximo_vencimento;
    await assinatura.update({ status: 'ativa', proximo_vencimento });
    res.json(assinatura);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const finalizar = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    await assinatura.update({ status: 'finalizada' });
    res.json(assinatura);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const gerarFatura = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    if (assinatura.status !== 'ativa') return res.status(400).json({ erro: 'Assinatura não está ativa' });
    const { fatura, criada } = await gerarFaturaAntecipada(assinatura);
    res.status(criada ? 201 : 200).json({ fatura, criada });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/assinaturas/:id/aplicar-em-aberto — reaplica valor, instituição
// e regra às faturas PENDENTES da assinatura (pagas nunca mudam)
const aplicarEmAberto = async (req, res) => {
  try {
    const assinatura = await buscarDaEscola(req.params.id, req.usuario.escola_id);
    if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    const alteradas = await sequelize.transaction((transaction) => recalcularEmAberto({
      escola_id: req.usuario.escola_id, where: { assinatura_id: assinatura.id }, atualizarValor: true, transaction,
    }));
    res.json({ alteradas });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { listar, criar, atualizar, pausar, reativar, finalizar, gerarFatura, aplicarEmAberto };
