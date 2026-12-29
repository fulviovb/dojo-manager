// Consulta para o Finanças Familiar (Etapa 4: RE-21 a RE-25; seção 7.2).
// Somente leitura, autenticada por chave própria (middleware chaveFinancas),
// ligada a UMA escola, a do ambiente (FINANCAS_ESCOLA_ID). Nunca envia nome
// completo, CPF, contato ou foto do aluno: só as iniciais (RE-24).
const { Op } = require('sequelize');
const {
  Escola, Usuario, Instituicao, Mensalidade, Pagamento, LoteRecebimento, Repasse, AssinaturaAluno, PlanoMensalidade,
} = require('../models');
const { gerarFaturasPendentes, proximoCiclo } = require('../services/faturaService');
const { carregarInstituicoes, historicoPorAssinatura, camposFinanceiros } = require('../services/mensalidadeService');
const { cent, real, dividirPagamento, MESES_POR_PERIODICIDADE } = require('../utils/divisaoFinanceira');
const { dataLocalISO } = require('../utils/data');

const DIAS_PROJECAO = 90;
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

// "Ana Clara de Souza" → "A. S." (primeiro e último nome). Nunca o nome.
function iniciais(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter((p) => p && !PARTICULAS.has(p.toLowerCase()));
  if (!partes.length) return '';
  const letras = partes.length === 1 ? [partes[0]] : [partes[0], partes[partes.length - 1]];
  return letras.map((p) => `${p[0].toLocaleUpperCase('pt-BR')}.`).join(' ');
}

const mesDia1 = (d) => (d ? `${String(d).slice(0, 7)}-01` : null);

// Data e hora local com o fuso (ex.: 2027-02-06T09:00:00-03:00), sem UTC (RT-04)
function agoraLocal() {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const p = (n) => String(Math.abs(n)).padStart(2, '0');
  return `${dataLocalISO(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off >= 0 ? '+' : '-'}${p(Math.trunc(off / 60))}:${p(off % 60)}`;
}

// Mensalidades sempre pelo aluno da escola (Mensalidade não tem escola_id)
const alunoDaEscola = (escola_id, attributes = ['nome']) => ({ model: Usuario, as: 'Aluno', attributes, where: { escola_id }, required: true });
const instituicaoNome = { model: Instituicao, as: 'Instituicao', attributes: ['nome'] };

// GET /api/integracoes/financas/recebimentos?desde=AAAA-MM-DD
async function recebimentos(req, res) {
  const escola_id = req.escolaIntegracao; // do ambiente; qualquer escola_id enviado é ignorado (RT-09)
  const { desde } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(desde || '')) || Number.isNaN(new Date(`${desde}T00:00:00`).getTime())) {
    return res.status(400).json({ erro: 'Informe desde=AAAA-MM-DD' });
  }

  try {
    const escola = await Escola.findByPk(escola_id, { attributes: ['id'] });
    if (!escola) return res.status(503).json({ erro: 'Integração não configurada' });

    // RE-25: as faturas do ciclo atual existem antes de responder
    await gerarFaturasPendentes(escola_id);

    const hoje = dataLocalISO(new Date());
    const limite = dataLocalISO(new Date(Date.now() + DIAS_PROJECAO * 24 * 60 * 60 * 1000));

    // ── Recebimentos individuais: o que entrou na conta é o bruto (RE-23) ──
    const pagamentos = await Pagamento.findAll({
      where: { lote_id: null, data_pagamento: { [Op.gte]: desde } },
      include: [{
        model: Mensalidade, attributes: ['mes_referencia', 'instituicao_id'], required: true,
        include: [alunoDaEscola(escola_id), instituicaoNome],
      }],
      order: [['data_pagamento', 'ASC'], ['created_at', 'ASC']],
    });
    const individuais = pagamentos.map((p) => {
      const bruto = cent(p.valor_pago);
      const terceiros = cent(p.valor_instituicao);
      return {
        id: `pagamento:${p.id}`,
        tipo: 'individual',
        instituicao: p.Mensalidade.Instituicao?.nome || null,
        data_pagamento: p.data_pagamento,
        forma_pagamento: p.forma_pagamento,
        valor_recebido: real(bruto),
        valor_proprio: real(p.valor_liquido === null ? bruto : cent(p.valor_liquido)),
        valor_terceiros: real(terceiros),
        itens: [{ mes_referencia: mesDia1(p.Mensalidade.mes_referencia), aluno_ref: iniciais(p.Mensalidade.Aluno?.nome) }],
      };
    });

    // ── Lotes: um único recebimento, o valor do depósito (RE-23) ──
    const lotes = await LoteRecebimento.findAll({
      where: { escola_id, desfeito_em: null, data_recebimento: { [Op.gte]: desde } },
      include: [
        instituicaoNome,
        {
          model: Pagamento, as: 'Pagamentos', attributes: ['id'], required: false,
          include: [{ model: Mensalidade, attributes: ['mes_referencia'], include: [alunoDaEscola(escola_id)] }],
        },
      ],
      order: [['data_recebimento', 'ASC'], ['created_at', 'ASC']],
    });
    const emLote = lotes.map((l) => ({
      id: `lote:${l.id}`,
      tipo: 'lote',
      instituicao: l.Instituicao?.nome || null,
      data_pagamento: l.data_recebimento,
      forma_pagamento: l.forma_pagamento,
      valor_recebido: real(cent(l.valor_recebido)),
      valor_proprio: real(cent(l.valor_recebido)),
      valor_terceiros: '0.00',
      itens: (l.Pagamentos || []).filter((p) => p.Mensalidade).map((p) => ({
        mes_referencia: mesDia1(p.Mensalidade.mes_referencia), aluno_ref: iniciais(p.Mensalidade.Aluno?.nome),
      })),
    }));

    const todos = [...individuais, ...emLote].sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento));

    // ── Repasses pagos (desfeito some da resposta) ──
    const repasses = await Repasse.findAll({
      where: { escola_id, desfeito_em: null, data_repasse: { [Op.gte]: desde } },
      include: [instituicaoNome],
      order: [['data_repasse', 'ASC']],
    });
    const repasses_pagos = repasses.map((r) => ({
      id: `repasse:${r.id}`, instituicao: r.Instituicao?.nome || null, data: r.data_repasse, valor: real(cent(r.valor)),
    }));

    // ── Previstos: faturas em aberto + projeção das assinaturas até 90 dias ──
    const abertas = await Mensalidade.findAll({
      where: { status: 'pendente' },
      include: [alunoDaEscola(escola_id), instituicaoNome],
      order: [['data_vencimento', 'ASC']],
    });
    const previstos = [];
    for (const m of abertas) {
      const data = m.data_prevista_recebimento || m.data_vencimento || m.mes_referencia;
      if (data < desde || data > limite) continue;
      const bruto = cent(m.valor) - cent(m.desconto) + cent(m.juros);
      previstos.push({
        id: m.id,
        origem: 'fatura',
        instituicao: m.Instituicao?.nome || null,
        valor_previsto: real(bruto),
        valor_proprio: dividirPagamento(real(bruto), m).valor_liquido,
        data_prevista: data,
        aluno_ref: iniciais(m.Aluno?.nome),
      });
    }

    // Ciclos que ainda não viraram fatura (proximo_vencimento em diante)
    const assinaturas = await AssinaturaAluno.findAll({
      where: { escola_id, status: 'ativa' },
      include: [{ model: PlanoMensalidade, as: 'Plano' }, { model: Usuario, as: 'Aluno', attributes: ['nome'], where: { escola_id } }],
    });
    if (assinaturas.length) {
      const instituicoesPorId = await carregarInstituicoes(escola_id);
      const historicos = await historicoPorAssinatura(assinaturas.map((a) => a.id));
      for (const a of assinaturas) {
        if (!a.Plano || !a.proximo_vencimento) continue;
        const meses = MESES_POR_PERIODICIDADE[a.Plano.periodicidade] || 1;
        let venc = a.proximo_vencimento;
        for (let n = 0; venc <= limite && n < 24; n++) {
          const campos = camposFinanceiros({
            assinatura: a, plano: a.Plano, historico: historicos.get(a.id) || [], instituicoesPorId, mesReferencia: venc, dataVencimento: venc,
          });
          const data = campos.data_prevista_recebimento || venc;
          if (data >= desde && data >= hoje && data <= limite) {
            previstos.push({
              id: `${a.id}:${venc}`,
              origem: 'assinatura',
              instituicao: campos.instituicao_id ? (instituicoesPorId.get(campos.instituicao_id)?.nome || null) : null,
              valor_previsto: campos.valor,
              valor_proprio: dividirPagamento(campos.valor, campos).valor_liquido,
              data_prevista: data,
              aluno_ref: iniciais(a.Aluno?.nome),
            });
          }
          venc = proximoCiclo(venc, a.dia_vencimento, meses);
        }
      }
    }
    previstos.sort((a, b) => a.data_prevista.localeCompare(b.data_prevista));

    return res.json({ gerado_em: agoraLocal(), desde, completo: true, recebimentos: todos, repasses_pagos, previstos });
  } catch (err) {
    // Falha: erro, nunca uma lista parcial
    console.error('[integracao-financas] erro ao montar a consulta:', err.message);
    return res.status(500).json({ erro: 'Erro ao montar a consulta', completo: false });
  }
}

module.exports = { recebimentos, iniciais };
