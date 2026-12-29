const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { PlanoMensalidade, AssinaturaAluno, Mensalidade, Pagamento, Usuario, Escola, Instituicao } = require('../models');
const { gerarFaturasPendentes } = require('../services/faturaService');
const { camposFinanceiros, camposTaxaMatricula, carregarInstituicoes, recalcularEmAberto } = require('../services/mensalidadeService');
const { dataLocalISO } = require('../utils/data');
const { dividirPagamento, erroRegraDivisao, dataPrevistaRecebimento } = require('../utils/divisaoFinanceira');
const { totaisARepassar } = require('./repassesController');

const INCLUDE_INSTITUICAO = { model: Instituicao, as: 'Instituicao', attributes: ['id', 'nome', 'forma_recebimento', 'dia_previsto'] };

// Campos de plano aceitos do corpo (instituição e regra própria: RE-02, RE-34)
const CAMPOS_PLANO = ['nome', 'valor', 'periodicidade', 'descricao', 'ativo', 'instituicao_id', 'tipo_divisao', 'valor_divisao'];
const vazioParaNull = (v) => (v === '' || v === undefined ? null : v);

async function validarCamposPlano(dados, escola_id) {
  if ('instituicao_id' in dados) {
    dados.instituicao_id = vazioParaNull(dados.instituicao_id);
    if (dados.instituicao_id && !(await Instituicao.findOne({ where: { id: dados.instituicao_id, escola_id } }))) {
      return 'Instituição não encontrada';
    }
  }
  if ('tipo_divisao' in dados || 'valor_divisao' in dados) {
    dados.tipo_divisao = vazioParaNull(dados.tipo_divisao);
    dados.valor_divisao = vazioParaNull(dados.valor_divisao);
    return erroRegraDivisao(dados.tipo_divisao, dados.valor_divisao);
  }
  return null;
}

const pick = (obj, campos) => Object.fromEntries(campos.filter((c) => obj[c] !== undefined).map((c) => [c, obj[c]]));

// ─── PLANOS ──────────────────────────────────────────────────────────────────

const listarPlanos = async (req, res) => {
  try {
    const where = { escola_id: req.usuario.escola_id };
    if (req.query.todos !== 'true') where.ativo = true;
    const planos = await PlanoMensalidade.findAll({ where, include: [INCLUDE_INSTITUICAO], order: [['valor', 'ASC']] });
    res.json(planos);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const criarPlano = async (req, res) => {
  try {
    const dados = pick(req.body, CAMPOS_PLANO);
    const erro = await validarCamposPlano(dados, req.usuario.escola_id);
    if (erro) return res.status(400).json({ erro });
    const plano = await PlanoMensalidade.create({ ...dados, escola_id: req.usuario.escola_id });
    res.status(201).json(plano);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const atualizarPlano = async (req, res) => {
  try {
    const plano = await PlanoMensalidade.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });
    const dados = pick(req.body, CAMPOS_PLANO);
    const erro = await validarCamposPlano(dados, req.usuario.escola_id);
    if (erro) return res.status(400).json({ erro });
    await plano.update(dados);
    // RE-19: quantas mensalidades em aberto mudariam com o cadastro novo — a
    // tela pergunta se aplica. Nada muda sozinho (RN-03).
    const em_aberto_afetadas = await recalcularEmAberto({
      escola_id: req.usuario.escola_id, where: { plano_id: plano.id }, simular: true,
    });
    res.json({ ...plano.toJSON(), em_aberto_afetadas });
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

// POST /api/planos/:id/aplicar-em-aberto (RE-19) — reaplica instituição,
// regra e data prevista às mensalidades PENDENTES do plano
const aplicarPlanoEmAberto = async (req, res) => {
  try {
    const plano = await PlanoMensalidade.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });
    const alteradas = await sequelize.transaction((transaction) => recalcularEmAberto({
      escola_id: req.usuario.escola_id, where: { plano_id: plano.id }, transaction,
    }));
    res.json({ alteradas });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const removerPlano = async (req, res) => {
  try {
    const plano = await PlanoMensalidade.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });
    await plano.update({ ativo: false });
    res.json({ mensagem: 'Plano desativado' });
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

// ─── MENSALIDADES (Faturas) ───────────────────────────────────────────────────

const listarMensalidades = async (req, res) => {
  try {
    await gerarFaturasPendentes(req.usuario.escola_id);

    const { aluno_id, status, ano, vencida, instituicao_id } = req.query;
    const hoje = dataLocalISO(new Date());
    const where = {};
    if (aluno_id) where.aluno_id = aluno_id;
    if (status) where.status = status;
    if (instituicao_id) where.instituicao_id = instituicao_id === 'nenhuma' ? null : instituicao_id;
    if (ano) where.data_vencimento = { [Op.gte]: `${ano}-01-01`, [Op.lte]: `${ano}-12-31` };
    // Vencida = pendente com a data PREVISTA de recebimento já passada (RN-06)
    if (vencida === 'true') { where.status = 'pendente'; where.data_prevista_recebimento = { [Op.lt]: hoje }; }
    if (vencida === 'false') { where.status = 'pendente'; where.data_prevista_recebimento = { [Op.gte]: hoje }; }

    const mensalidades = await Mensalidade.findAll({
      where,
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'foto_url'], where: { escola_id: req.usuario.escola_id } },
        { model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome', 'valor', 'periodicidade'] },
        { model: Pagamento, attributes: ['id', 'valor_pago', 'valor_instituicao', 'valor_liquido', 'data_pagamento', 'forma_pagamento', 'lote_id', 'repasse_id'] },
        INCLUDE_INSTITUICAO,
      ],
      order: [['data_vencimento', 'DESC']],
    });
    res.json(mensalidades);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// Fatura manual. Aluno precisa ser da escola (8.4 #3); instituição e regra
// saem da assinatura/plano informados ou, numa avulsa, da assinatura ativa
// do aluno (mesma regra da taxa de matrícula).
const criarMensalidade = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { aluno_id, plano_id, assinatura_id, descricao, mes_referencia, data_vencimento, valor, desconto, juros } = req.body;
    if (!mes_referencia) return res.status(400).json({ erro: 'Informe o mês de referência' });
    const aluno = await Usuario.findOne({ where: { id: aluno_id, escola_id } });
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });

    let plano = null; let assinatura = null;
    if (assinatura_id) {
      assinatura = await AssinaturaAluno.findOne({ where: { id: assinatura_id, escola_id, aluno_id } });
      if (!assinatura) return res.status(404).json({ erro: 'Assinatura não encontrada' });
    }
    const planoId = plano_id || assinatura?.plano_id;
    if (planoId) {
      plano = await PlanoMensalidade.findOne({ where: { id: planoId, escola_id } });
      if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });
    }
    const venc = data_vencimento || mes_referencia;
    const financeiro = plano || assinatura
      ? camposFinanceiros({
          assinatura, plano, historico: [], instituicoesPorId: await carregarInstituicoes(escola_id),
          mesReferencia: mes_referencia, dataVencimento: venc, valor: valor ?? undefined,
        })
      : await camposTaxaMatricula({ escola_id, aluno_id, valor, data: venc });
    if (!(Number(financeiro.valor) > 0)) return res.status(400).json({ erro: 'Informe o valor' });

    const mensalidade = await Mensalidade.create({
      aluno_id, plano_id: plano?.id || null, assinatura_id: assinatura?.id || null, descricao,
      mes_referencia, data_vencimento: venc, desconto: desconto || 0, juros: juros || 0, status: 'pendente',
      ...financeiro,
    });
    res.status(201).json(mensalidade);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const buscarMensalidadeDaEscola = async (id, escola_id, opcoes = {}) => {
  return Mensalidade.findOne({
    where: { id },
    include: [
      { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'email'], where: { escola_id } },
      INCLUDE_INSTITUICAO,
    ],
    ...opcoes,
  });
};

// Campos editáveis de uma fatura (8.4 #4): status só muda por pagamento ou
// cancelamento; instituição e regra são as gravadas quando ela nasceu.
const CAMPOS_MENSALIDADE = ['descricao', 'valor', 'desconto', 'juros', 'data_vencimento', 'mes_referencia'];

const atualizarMensalidade = async (req, res) => {
  try {
    const m = await buscarMensalidadeDaEscola(req.params.id, req.usuario.escola_id);
    if (!m) return res.status(404).json({ erro: 'Mensalidade não encontrada' });
    if (m.status !== 'pendente') return res.status(409).json({ erro: 'Só fatura pendente pode ser editada' });
    const dados = pick(req.body, CAMPOS_MENSALIDADE);
    if ('data_vencimento' in dados || 'mes_referencia' in dados) {
      dados.data_prevista_recebimento = dataPrevistaRecebimento({
        instituicao: m.Instituicao,
        mesReferencia: dados.mes_referencia || m.mes_referencia,
        dataVencimento: dados.data_vencimento || m.data_vencimento,
      });
    }
    await m.update(dados);
    res.json(m);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const cancelarMensalidade = async (req, res) => {
  try {
    const m = await buscarMensalidadeDaEscola(req.params.id, req.usuario.escola_id);
    if (!m) return res.status(404).json({ erro: 'Mensalidade não encontrada' });
    await m.update({ status: 'cancelado' });
    res.json(m);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

const reciboMensalidade = async (req, res) => {
  try {
    const m = await Mensalidade.findOne({
      where: { id: req.params.id },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'escola_id'], where: { escola_id: req.usuario.escola_id } },
        { model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome', 'periodicidade'] },
        { model: Pagamento, order: [['data_pagamento', 'DESC']] },
      ],
    });
    if (!m || m.status !== 'pago') return res.status(404).json({ erro: 'Fatura paga não encontrada' });
    const escola = await Escola.findByPk(req.usuario.escola_id);
    const pagamento = m.Pagamentos?.[0];

    res.json({
      numero: m.id.slice(0, 8).toUpperCase(),
      aluno_nome: m.Aluno.nome,
      valor_pago: pagamento?.valor_pago ?? m.valor,
      data_vencimento: m.data_vencimento,
      data_pagamento: pagamento?.data_pagamento,
      forma_pagamento: pagamento?.forma_pagamento,
      plano_nome: m.descricao || m.Plano?.nome || 'Fatura avulsa',
      periodicidade: m.Plano?.periodicidade || null,
      escola_nome: escola?.nome || '',
      escola_assinatura_url: escola?.assinatura_url || null,
      escola_cnpj: escola?.cnpj || null,
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// ─── PAGAMENTOS ───────────────────────────────────────────────────────────────

const listarPagamentos = async (req, res) => {
  try {
    const { mensalidade_id, aluno_id } = req.query;
    const where = {};
    if (mensalidade_id) where.mensalidade_id = mensalidade_id;
    const mensalidadeWhere = aluno_id ? { aluno_id } : undefined;
    const pagamentos = await Pagamento.findAll({
      where,
      include: [{
        model: Mensalidade,
        where: mensalidadeWhere,
        include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'], where: { escola_id: req.usuario.escola_id } }],
      }],
      order: [['data_pagamento', 'DESC']],
    });
    res.json(pagamentos);
  } catch (e) { res.status(500).json({ erro: 'Erro interno' }); }
};

// Baixa individual. Em transação, com a mensalidade travada: um segundo
// clique (ou fatura já paga) recebe 409 em vez de um segundo pagamento
// (8.4 #1 e #2). A parte da instituição sai da regra gravada (RN-02).
const registrarPagamento = async (req, res) => {
  try {
    const { mensalidade_id, valor_pago, data_pagamento, forma_pagamento, juros, desconto, recebido_direto } = req.body;
    let { observacao } = req.body;
    if (!(Number(valor_pago) > 0)) return res.status(400).json({ erro: 'Informe o valor do pagamento' });

    const resultado = await sequelize.transaction(async (t) => {
      const mensalidade = await buscarMensalidadeDaEscola(mensalidade_id, req.usuario.escola_id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!mensalidade) return { status: 404, corpo: { erro: 'Mensalidade não encontrada' } };
      if (mensalidade.status !== 'pendente') return { status: 409, corpo: { erro: 'Esta fatura não está pendente' } };
      // Forma B: quem recebe é a instituição, em lote. Baixa individual só
      // como exceção, "recebido direto do responsável" — e então a parte da
      // instituição vai para "a repassar" (RE-20)
      if (mensalidade.Instituicao?.forma_recebimento === 'liquido') {
        if (!recebido_direto) {
          return { status: 400, corpo: { erro: `Esta mensalidade é recebida por ${mensalidade.Instituicao.nome}, em lote (Faturas → Receber em lote). Só dê baixa aqui se o responsável pagou direto a você, marcando "recebido direto do responsável".` } };
        }
        observacao = `Recebido direto do responsável${observacao ? ` — ${observacao}` : ''}`;
      }

      if (juros !== undefined || desconto !== undefined) {
        await mensalidade.update({
          ...(juros !== undefined ? { juros } : {}),
          ...(desconto !== undefined ? { desconto } : {}),
        }, { transaction: t });
      }

      const pagamento = await Pagamento.create({
        mensalidade_id, valor_pago, data_pagamento, forma_pagamento, observacao,
        ...dividirPagamento(valor_pago, mensalidade),
      }, { transaction: t });
      await mensalidade.update({ status: 'pago' }, { transaction: t });
      return { status: 201, corpo: pagamento };
    });
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// Pagamento de lote só sai desfazendo o lote inteiro (RE-11); pagamento já
// repassado, só depois de desfazer o repasse (RN-12).
const desfazerPagamento = async (req, res) => {
  try {
    const resultado = await sequelize.transaction(async (t) => {
      const pagamento = await Pagamento.findOne({
        where: { id: req.params.id },
        include: [{ model: Mensalidade, include: [{ model: Usuario, as: 'Aluno', attributes: ['escola_id'], where: { escola_id: req.usuario.escola_id } }] }],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!pagamento) return { status: 404, corpo: { erro: 'Pagamento não encontrado' } };
      if (pagamento.lote_id) {
        return { status: 409, corpo: { erro: 'Este pagamento faz parte de um lote. Desfaça o lote inteiro.', lote_id: pagamento.lote_id } };
      }
      if (pagamento.repasse_id) {
        return { status: 409, corpo: { erro: 'Este pagamento já foi repassado à instituição. Para desfazê-lo, desfaça antes o repasse em Financeiro → Instituições → Repasses; o pagamento volta para "a repassar".', repasse_id: pagamento.repasse_id } };
      }
      const mensalidade = pagamento.Mensalidade;
      await pagamento.destroy({ transaction: t });
      await mensalidade.update({ status: 'pendente' }, { transaction: t });
      return { status: 200, corpo: { mensagem: 'Pagamento desfeito', mensalidade } };
    });
    res.status(resultado.status).json(resultado.corpo);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// ─── PAINEL FINANCEIRO ────────────────────────────────────────────────────────

const painel = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    await gerarFaturasPendentes(escola_id);

    const ano = parseInt(req.query.ano) || new Date().getFullYear();
    const hoje = dataLocalISO(new Date());
    const hojeDate = new Date();
    const mesAtualISO = dataLocalISO(hojeDate).slice(0, 7);
    const mesPassadoDate = new Date(hojeDate.getFullYear(), hojeDate.getMonth() - 1, 1);
    const mesPassadoISO = dataLocalISO(mesPassadoDate).slice(0, 7);

    const todasFaturas = await Mensalidade.findAll({
      include: [
        { model: Usuario, as: 'Aluno', attributes: [], where: { escola_id } },
        { model: Pagamento, attributes: ['valor_pago', 'valor_instituicao', 'valor_liquido', 'data_pagamento'] },
        { model: Instituicao, as: 'Instituicao', attributes: ['forma_recebimento'] },
      ],
    });

    let aguardando_instituicao = 0;
    let em_aberto = 0, vencidas = 0, ganhos_mes_atual = 0, ganhos_mes_passado = 0;
    let total_ganho = 0, pagasNoPrazo = 0, pagasEmAtraso = 0;
    // RE-17: o mês atual separado em bruto, parte das instituições e ganho
    // líquido (o que fica com a escola). "Ganhos" passam a ser o líquido (8.3).
    let bruto_mes_atual = 0, instituicoes_mes_atual = 0;
    const serie = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, ganhos: 0, a_receber: 0 }));

    for (const f of todasFaturas) {
      if (f.status === 'pendente') {
        const prevista = f.data_prevista_recebimento || f.data_vencimento;
        if (prevista < hoje) vencidas++;
        else if (f.Instituicao?.forma_recebimento === 'liquido') aguardando_instituicao++;
        else em_aberto++;
        if (f.data_vencimento?.slice(0, 4) === String(ano)) {
          const mesIdx = parseInt(f.data_vencimento.slice(5, 7)) - 1;
          serie[mesIdx].a_receber += parseFloat(f.valor) - parseFloat(f.desconto || 0) + parseFloat(f.juros || 0);
        }
      }
      if (f.status === 'pago') {
        const pagamento = f.Pagamentos?.[0];
        const bruto = parseFloat(pagamento?.valor_pago || 0);
        const valorPago = pagamento?.valor_liquido !== null && pagamento?.valor_liquido !== undefined ? parseFloat(pagamento.valor_liquido) : bruto;
        total_ganho += valorPago;
        if (pagamento?.data_pagamento) {
          // Forma B: não se sabe quando a família pagou à instituição — fica
          // fora do indicador de pagas em atraso (seção 8.2)
          if (f.Instituicao?.forma_recebimento !== 'liquido') {
            if (pagamento.data_pagamento > f.data_vencimento) pagasEmAtraso++; else pagasNoPrazo++;
          }
          if (pagamento.data_pagamento.slice(0, 7) === mesAtualISO) {
            ganhos_mes_atual += valorPago;
            bruto_mes_atual += bruto;
            instituicoes_mes_atual += parseFloat(pagamento.valor_instituicao || 0);
          }
          if (pagamento.data_pagamento.slice(0, 7) === mesPassadoISO) ganhos_mes_passado += valorPago;
          if (pagamento.data_pagamento.slice(0, 4) === String(ano)) {
            const mesIdx = parseInt(pagamento.data_pagamento.slice(5, 7)) - 1;
            serie[mesIdx].ganhos += valorPago;
          }
        }
      }
    }

    const totalPagas = pagasNoPrazo + pagasEmAtraso;
    const pct_pagas_em_atraso = totalPagas > 0 ? Math.round((pagasEmAtraso / totalPagas) * 100) : 0;

    const porInstituicao = await totaisARepassar(escola_id);
    const a_repassar = Object.values(porInstituicao).reduce((s, v) => s + v, 0) / 100;

    const [total_planos, total_assinaturas] = await Promise.all([
      PlanoMensalidade.count({ where: { escola_id, ativo: true } }),
      AssinaturaAluno.count({ where: { escola_id, status: 'ativa' } }),
    ]);

    res.json({
      ano,
      em_aberto, vencidas, aguardando_instituicao, ganhos_mes_atual, ganhos_mes_passado,
      bruto_mes_atual: Math.round(bruto_mes_atual * 100) / 100,
      instituicoes_mes_atual: Math.round(instituicoes_mes_atual * 100) / 100,
      a_repassar,
      total_faturas: todasFaturas.length,
      total_ganho, total_planos, total_assinaturas, pct_pagas_em_atraso,
      serie,
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = {
  listarPlanos, criarPlano, atualizarPlano, removerPlano, aplicarPlanoEmAberto,
  listarMensalidades, criarMensalidade, atualizarMensalidade, cancelarMensalidade, reciboMensalidade,
  listarPagamentos, registrarPagamento, desfazerPagamento,
  painel,
};
