const { Op } = require('sequelize');
const sequelize = require('../config/database');
const {
  Usuario, Turma, ArteMarcial, Faixa, MatriculaAluno, GraduacaoAluno,
  HorarioTurma, Sala, Aula, Chamada, AssinaturaAluno, PlanoMensalidade, CriterioGraduacao,
  Pagamento, Mensalidade, IndicacaoExame,
  Exame, ExameParticipante, ExamePagamento, Instituicao,
} = require('../models');
const { resumoFinanceiro, cent, real } = require('../utils/pagamentoExame');
const { ehDonoDaTurma } = require('../middleware/autorizacao');
const { dataLocalISO } = require('../utils/data');

const umMesAtras = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return dataLocalISO(d);
};

// GET /api/relatorios/alunos-por-graduacao?arte_marcial_id=&exibir_turmas=
const alunosPorGraduacao = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { arte_marcial_id } = req.query;
    const exibirTurmas = req.query.exibir_turmas === 'true';

    const matriculas = await MatriculaAluno.findAll({
      where: { ativa: true },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'], where: { escola_id, role: 'aluno', ativo: true } },
        { model: Faixa, as: 'FaixaAtual', attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem', 'arte_marcial_id'] },
        { model: Turma, attributes: ['id', 'nome'], where: { ativa: true, ...(arte_marcial_id ? { arte_marcial_id } : {}) } },
      ],
    });

    const porFaixa = new Map();
    for (const m of matriculas) {
      if (!m.FaixaAtual) continue;
      const fid = m.FaixaAtual.id;
      if (!porFaixa.has(fid)) porFaixa.set(fid, { faixa: m.FaixaAtual, alunos: new Map() });
      const grupo = porFaixa.get(fid);
      if (!grupo.alunos.has(m.aluno_id)) {
        grupo.alunos.set(m.aluno_id, { id: m.Aluno.id, nome: m.Aluno.nome, turmas: new Set() });
      }
      grupo.alunos.get(m.aluno_id).turmas.add(m.Turma.nome);
    }

    const faixas = [...porFaixa.values()]
      .sort((a, b) => (a.faixa.ordem ?? 0) - (b.faixa.ordem ?? 0))
      .map((g) => ({
        faixa: { id: g.faixa.id, nome: g.faixa.nome, cor: g.faixa.cor, cor_secundaria: g.faixa.cor_secundaria },
        alunos: [...g.alunos.values()]
          .sort((a, b) => a.nome.localeCompare(b.nome))
          .map((a) => ({ id: a.id, nome: a.nome, turmas: exibirTurmas ? [...a.turmas] : undefined })),
      }));

    res.json({ exibir_turmas: exibirTurmas, faixas });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/alunos-por-turma?turma_id=&plano_pagamento=
const alunosPorTurma = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { turma_id } = req.query;
    if (!turma_id) return res.status(400).json({ erro: 'turma_id é obrigatório' });
    const comPlano = req.query.plano_pagamento === 'true';

    const turma = await Turma.findOne({
      where: { id: turma_id, escola_id, ativa: true },
      include: [
        { model: ArteMarcial, attributes: ['id', 'nome'] },
        { model: Usuario, as: 'Professor', attributes: ['id', 'nome'] },
        { model: HorarioTurma, include: [{ model: Sala, attributes: ['id', 'nome'] }] },
      ],
    });
    if (!turma) return res.status(404).json({ erro: 'Turma não encontrada' });
    if (!ehDonoDaTurma(req.usuario, turma)) return res.status(403).json({ erro: 'Acesso negado a esta turma' });

    const matriculas = await MatriculaAluno.findAll({
      where: { turma_id, ativa: true },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] },
        { model: Faixa, as: 'FaixaAtual', attributes: ['id', 'nome', 'cor', 'cor_secundaria'] },
      ],
    });

    const planosPorAluno = {};
    if (comPlano && matriculas.length) {
      const assinaturas = await AssinaturaAluno.findAll({
        where: { aluno_id: { [Op.in]: matriculas.map((m) => m.aluno_id) }, status: 'ativa' },
        include: [{ model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome'] }],
      });
      for (const a of assinaturas) planosPorAluno[a.aluno_id] = a.Plano?.nome || null;
    }

    const alunos = matriculas
      .map((m) => ({
        id: m.Aluno.id,
        nome: m.Aluno.nome,
        faixa: m.FaixaAtual?.nome || null,
        faixa_cor: m.FaixaAtual?.cor || null, faixa_cor_secundaria: m.FaixaAtual?.cor_secundaria || null,
        plano: comPlano ? (planosPorAluno[m.aluno_id] || null) : undefined,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    res.json({
      turma: {
        id: turma.id,
        nome: turma.nome,
        arte_marcial: turma.ArteMarcial?.nome,
        professor: turma.Professor?.nome,
        horarios: (turma.HorarioTurmas || []).map((h) => ({
          dia_semana: h.dia_semana, hora_inicio: h.hora_inicio, hora_fim: h.hora_fim, sala: h.Sala?.nome,
        })),
      },
      com_plano_pagamento: comPlano,
      alunos,
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/ficha-cadastral?aluno_id=
const fichaCadastral = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { aluno_id } = req.query;
    if (!aluno_id) return res.status(400).json({ erro: 'aluno_id é obrigatório' });

    const aluno = await Usuario.findOne({
      where: { id: aluno_id, escola_id, role: 'aluno' },
      attributes: { exclude: ['senha_hash'] },
    });
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });

    const [matriculas, graduacoesAtuais] = await Promise.all([
      MatriculaAluno.findAll({
        where: { aluno_id, ativa: true },
        include: [{ model: Turma, attributes: ['id', 'nome'] }],
      }),
      GraduacaoAluno.findAll({
        where: { aluno_id, atual: true },
        include: [
          { model: Faixa, attributes: ['id', 'nome', 'cor', 'cor_secundaria'] },
          { model: ArteMarcial, attributes: ['id', 'nome'] },
        ],
      }),
    ]);

    res.json({
      aluno: aluno.toJSON(),
      turmas: matriculas.map((m) => m.Turma?.nome).filter(Boolean),
      graduacoes_atuais: graduacoesAtuais.map((g) => ({ arte: g.ArteMarcial?.nome, faixa: g.Faixa?.nome, faixa_cor: g.Faixa?.cor || null, faixa_cor_secundaria: g.Faixa?.cor_secundaria || null })),
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/frequencia-turma?turma_id=&inicio=&fim=&modo=relacao|quantitativo
const frequenciaTurma = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { turma_id, modo } = req.query;
    if (!turma_id) return res.status(400).json({ erro: 'turma_id é obrigatório' });

    const turma = await Turma.findOne({ where: { id: turma_id, escola_id, ativa: true } });
    if (!turma) return res.status(404).json({ erro: 'Turma não encontrada' });
    if (!ehDonoDaTurma(req.usuario, turma)) return res.status(403).json({ erro: 'Acesso negado a esta turma' });

    const inicio = req.query.inicio || umMesAtras();
    const fim = req.query.fim || dataLocalISO(new Date());

    const aulas = await Aula.findAll({
      where: { turma_id, data: { [Op.between]: [inicio, fim] } },
      include: [{ model: Chamada, include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] }] }],
      order: [['data', 'ASC']],
    });

    if (modo === 'quantitativo') {
      const matriculas = await MatriculaAluno.findAll({
        where: { turma_id, ativa: true },
        include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] }],
      });
      const totalAulas = aulas.length;
      const contagem = new Map(matriculas.map((m) => [m.aluno_id, { id: m.Aluno.id, nome: m.Aluno.nome, presencas: 0 }]));
      for (const a of aulas) {
        for (const c of a.Chamadas) {
          if (contagem.has(c.aluno_id)) contagem.get(c.aluno_id).presencas++;
        }
      }
      const alunos = [...contagem.values()]
        .map((a) => ({ ...a, total_aulas: totalAulas, percentual: totalAulas ? Math.round((a.presencas / totalAulas) * 100) : 0 }))
        .sort((a, b) => b.percentual - a.percentual);
      return res.json({ turma: { id: turma.id, nome: turma.nome }, periodo: { inicio, fim }, modo: 'quantitativo', total_aulas: totalAulas, alunos });
    }

    const relacao = aulas.map((a) => ({
      id: a.id, data: a.data, hora_inicio: a.hora_inicio,
      presentes: a.Chamadas.map((c) => c.Aluno?.nome).filter(Boolean),
    }));
    res.json({ turma: { id: turma.id, nome: turma.nome }, periodo: { inicio, fim }, modo: 'relacao', aulas: relacao });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/frequencia-aluno?aluno_id=&inicio=&fim=
const frequenciaAluno = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { aluno_id } = req.query;
    if (!aluno_id) return res.status(400).json({ erro: 'aluno_id é obrigatório' });

    const aluno = await Usuario.findOne({ where: { id: aluno_id, escola_id, role: 'aluno' } });
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });

    const inicio = req.query.inicio || umMesAtras();
    const fim = req.query.fim || dataLocalISO(new Date());

    const chamadas = await Chamada.findAll({
      where: { aluno_id },
      include: [{
        model: Aula,
        attributes: ['id', 'data', 'hora_inicio', 'turma_id'],
        where: { data: { [Op.between]: [inicio, fim] } },
        include: [{ model: Turma, attributes: ['id', 'nome'] }],
      }],
      order: [[{ model: Aula }, 'data', 'DESC']],
    });

    res.json({
      aluno: { id: aluno.id, nome: aluno.nome },
      periodo: { inicio, fim },
      total: chamadas.length,
      chamadas: chamadas.map((c) => ({ data: c.Aula.data, hora_inicio: c.Aula.hora_inicio, turma: c.Aula.Turma?.nome, origem: c.origem })),
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/aniversariantes?mes=
const aniversariantes = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const mes = parseInt(req.query.mes) || new Date().getMonth() + 1;

    const alunos = await Usuario.findAll({
      where: {
        escola_id, role: 'aluno', ativo: true,
        [Op.and]: sequelize.where(sequelize.fn('MONTH', sequelize.col('data_nascimento')), mes),
      },
      attributes: ['id', 'nome', 'data_nascimento', 'matricula', 'telefone'],
    });

    alunos.sort((a, b) => (a.data_nascimento || '').slice(8, 10).localeCompare((b.data_nascimento || '').slice(8, 10)));

    res.json({ mes, aniversariantes: alunos.map((a) => a.toJSON()) });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// Aulas presentes desde o início da graduação atual (carência cumprida) —
// presença em QUALQUER turma daquela arte marcial, somando `quantidade`
// (Treino Extra pode valer mais de 1). Base comum de frequencia-percentual
// e exame-faixa; mesma regra de usuariosController.perfil.
const aulasNaFaixaAtual = async (aluno_id, arte_marcial_id, dataInicio) => {
  if (!dataInicio) return 0;
  return (await Chamada.sum('quantidade', {
    where: { aluno_id },
    include: [{
      model: Aula,
      attributes: [],
      where: { data: { [Op.gte]: dataInicio } },
      include: [{ model: Turma, attributes: [], where: { arte_marcial_id } }],
    }],
  })) || 0;
};

const idadeEm = (nascimento, hojeISO) => {
  if (!nascimento) return null;
  const [an, mn, dn] = String(nascimento).slice(0, 10).split('-').map(Number);
  const [ah, mh, dh] = hojeISO.split('-').map(Number);
  return ah - an - ((mh < mn || (mh === mn && dh < dn)) ? 1 : 0);
};

// GET /api/relatorios/exame-faixa?arte_marcial_id=&aluno_ids=id1,id2&exame_id=
// Com `exame_id`, em vez dos indicados lista os candidatos daquele exame.
// Alunos ativos da arte marcial (matrícula ativa em turma ativa) com faixa
// atual, próxima faixa (a seguinte na ordem da arte) e aulas na faixa atual.
// Só alunos INDICADOS ao próximo exame (IndicacaoExame status 'indicado',
// marcado na tela do aluno); faixa pretendida vem da indicação.
// Sem `aluno_ids` devolve todos os indicados (lista de seleção do card); com
// `aluno_ids` devolve só os marcados (é o relatório). Professor só enxerga
// alunos das turmas em que é professor_id.
const exameFaixa = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { arte_marcial_id } = req.query;
    if (!arte_marcial_id) return res.status(400).json({ erro: 'arte_marcial_id é obrigatório' });
    const idsSelecionados = req.query.aluno_ids
      ? new Set(String(req.query.aluno_ids).split(',').map((x) => x.trim()).filter(Boolean))
      : null;

    const arte = await ArteMarcial.findOne({ where: { id: arte_marcial_id, escola_id }, attributes: ['id', 'nome'] });
    if (!arte) return res.status(404).json({ erro: 'Arte marcial não encontrada' });

    const faixas = await Faixa.findAll({ where: { arte_marcial_id }, order: [['ordem', 'ASC']] });
    const criterios = await CriterioGraduacao.findAll({ where: { escola_id, arte_marcial_id } });

    const whereTurma = { ativa: true, arte_marcial_id, escola_id };
    if (req.usuario.role === 'professor') whereTurma.professor_id = req.usuario.id;
    // Só entra quem foi indicado ao próximo exame na tela do aluno.
    let exame = null;
    if (req.query.exame_id) {
      exame = await Exame.findOne({ where: { id: req.query.exame_id, escola_id, arte_marcial_id }, attributes: ['id', 'nome', 'data'] });
      if (!exame) return res.status(404).json({ erro: 'Exame não encontrado' });
    }
    const includePretendida = [{ model: Faixa, as: 'FaixaPretendida', attributes: ['id', 'nome', 'cor', 'cor_secundaria'] }];
    const indicacoes = exame
      ? await ExameParticipante.findAll({ where: { exame_id: exame.id, aluno_id: { [Op.ne]: null }, status_inscricao: ['indicado', 'confirmado'] }, include: includePretendida })
      : await IndicacaoExame.findAll({ where: { escola_id, arte_marcial_id, status: 'indicado' }, include: includePretendida });
    const indicacaoPorAluno = new Map(indicacoes.map((i) => [i.aluno_id, i]));
    let idsPermitidos = [...indicacaoPorAluno.keys()];
    if (idsSelecionados) idsPermitidos = idsPermitidos.filter((id) => idsSelecionados.has(id));
    if (!idsPermitidos.length) return res.json({ arte_marcial: arte, exame, gerado_em: dataLocalISO(new Date()), alunos: [] });
    const whereAluno = { escola_id, role: 'aluno', ativo: true, id: idsPermitidos };

    const matriculas = await MatriculaAluno.findAll({
      where: { ativa: true },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'data_nascimento', 'foto_url'], where: whereAluno },
        { model: Faixa, as: 'FaixaAtual', attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem', 'arte_marcial_id'] },
        { model: Turma, attributes: ['id', 'nome'], where: whereTurma },
      ],
    });

    const porAluno = new Map();
    for (const m of matriculas) {
      if (!porAluno.has(m.aluno_id)) porAluno.set(m.aluno_id, { aluno: m.Aluno, faixa: null, turmas: new Set() });
      const g = porAluno.get(m.aluno_id);
      g.turmas.add(m.Turma.nome.split('\n')[0]);
      // várias matrículas na mesma arte: vale a faixa mais alta
      if (m.FaixaAtual && m.FaixaAtual.arte_marcial_id === arte_marcial_id
        && (!g.faixa || m.FaixaAtual.ordem > g.faixa.ordem)) g.faixa = m.FaixaAtual;
    }

    const atuais = await GraduacaoAluno.findAll({
      where: { escola_id, atual: true, arte_marcial_id, aluno_id: [...porAluno.keys()] },
      attributes: ['aluno_id', 'data_inicio'],
    });
    const inicio = new Map(atuais.map((g) => [g.aluno_id, g.data_inicio]));
    const hoje = dataLocalISO(new Date());

    const alunos = [];
    for (const [id, g] of porAluno) {
      // faixa pretendida vem da indicação (fallback: a seguinte na ordem)
      const proxima = indicacaoPorAluno.get(id)?.FaixaPretendida
        || (g.faixa ? faixas.find((f) => f.ordem > g.faixa.ordem) : null);
      const criterio = g.faixa ? criterios.find((c) => c.faixa_id === g.faixa.id) : null;
      const dataInicio = inicio.get(id) || null;
      alunos.push({
        id,
        nome: g.aluno.nome,
        foto_url: g.aluno.foto_url,
        data_nascimento: g.aluno.data_nascimento,
        idade: idadeEm(g.aluno.data_nascimento, hoje),
        turmas: [...g.turmas],
        faixa_atual: g.faixa ? { id: g.faixa.id, nome: g.faixa.nome, cor: g.faixa.cor, cor_secundaria: g.faixa.cor_secundaria, ordem: g.faixa.ordem } : null,
        faixa_pretendida: proxima ? { id: proxima.id, nome: proxima.nome, cor: proxima.cor, cor_secundaria: proxima.cor_secundaria } : null,
        data_inicio_faixa: dataInicio,
        aulas_na_faixa: await aulasNaFaixaAtual(id, arte_marcial_id, dataInicio),
        min_aulas: criterio ? criterio.min_aulas : null,
      });
    }
    // pela graduação pretendida, da mais baixa pra mais alta (ordem da
    // faixa); sem pretendida no fim; empate pela faixa atual e depois nome
    const ordemFaixa = new Map(faixas.map((f) => [f.id, f.ordem]));
    const pretendida = (a) => (a.faixa_pretendida ? ordemFaixa.get(a.faixa_pretendida.id) ?? Infinity : Infinity);
    const atual = (a) => (a.faixa_atual ? a.faixa_atual.ordem : Infinity);
    alunos.sort((a, b) => pretendida(a) - pretendida(b) || atual(a) - atual(b) || a.nome.localeCompare(b.nome, 'pt-BR'));

    res.json({ arte_marcial: arte, exame, gerado_em: hoje, alunos });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/frequencia-percentual?arte_marcial_id=&turma_id=&ordenar_por=
// — % de carência cumprida por cada aluno ativo em relação à FAIXA ATUAL (uma
// linha por aluno+arte marcial): aulas presentes desde o início da graduação
// atual dividido pelo min_aulas do CriterioGraduacao cadastrado pra essa
// faixa — mesma base de cálculo de dashboardController.graduacao (usada no
// relatório "Presença Mínima"), mas sem o corte de só mostrar quem já
// atingiu 100%. `turma_id` restringe a uma turma específica (senão, todas as
// turmas, filtradas por `arte_marcial_id` se informado). `ordenar_por` aceita
// 'nome', 'faixa' (ordem de graduação) ou 'percentual' (padrão).
const frequenciaPercentual = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { arte_marcial_id, turma_id, ordenar_por } = req.query;

    const criterios = await CriterioGraduacao.findAll({
      where: { escola_id },
      include: [{ model: Faixa, attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem'] }],
    });

    const matriculas = await MatriculaAluno.findAll({
      where: { ativa: true },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome', 'foto_url'], where: { escola_id, role: 'aluno', ativo: true } },
        { model: Faixa, as: 'FaixaAtual', attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem', 'arte_marcial_id'] },
        {
          model: Turma, attributes: ['id', 'nome', 'arte_marcial_id'],
          where: { ativa: true, ...(arte_marcial_id ? { arte_marcial_id } : {}), ...(turma_id ? { id: turma_id } : {}) },
        },
      ],
    });

    // Um aluno pode estar matriculado em várias turmas da mesma arte marcial
    // — agrupa por (aluno, arte) pra contar a presença uma vez só.
    const porAlunoArte = new Map();
    for (const m of matriculas) {
      if (!m.FaixaAtual) continue;
      if (arte_marcial_id && m.FaixaAtual.arte_marcial_id !== arte_marcial_id) continue;
      const chave = `${m.aluno_id}:${m.FaixaAtual.arte_marcial_id}`;
      if (!porAlunoArte.has(chave)) {
        porAlunoArte.set(chave, { aluno: m.Aluno, faixaAtual: m.FaixaAtual, turmaNomes: [], turmaIds: [] });
      }
      porAlunoArte.get(chave).turmaNomes.push(m.Turma.nome);
      porAlunoArte.get(chave).turmaIds.push(m.turma_id);
    }

    const graduacoesAtuais = await GraduacaoAluno.findAll({
      where: { escola_id, atual: true },
      attributes: ['aluno_id', 'arte_marcial_id', 'data_inicio'],
    });
    const inicioGraduacao = new Map(graduacoesAtuais.map((g) => [`${g.aluno_id}:${g.arte_marcial_id}`, g.data_inicio]));

    const alunosResp = [];
    for (const [chave, grupo] of porAlunoArte) {
      const criterio = criterios.find(
        (c) => c.arte_marcial_id === grupo.faixaAtual.arte_marcial_id && c.faixa_id === grupo.faixaAtual.id
      );

      const dataInicio = inicioGraduacao.get(chave);
      // Mesma base do perfil do aluno (usuariosController.perfil): conta
      // presença em QUALQUER turma daquela arte marcial desde o início da
      // graduação atual — não só nas turmas em que está matriculado agora,
      // porque o aluno pode ter trocado de turma/horário no meio do caminho
      // sem isso "resetar" a carência já cumprida.
      // sum(quantidade), não count(*): Treino Extra pode valer mais de 1
      // "aula" por registro (ex: 2 treinos seguidos no mesmo dia).
      const aulasPresentes = await aulasNaFaixaAtual(grupo.aluno.id, grupo.faixaAtual.arte_marcial_id, dataInicio);

      alunosResp.push({
        id: grupo.aluno.id,
        nome: grupo.aluno.nome,
        foto_url: grupo.aluno.foto_url,
        turmas: [...new Set(grupo.turmaNomes)],
        faixa_atual: grupo.faixaAtual.nome,
        faixa_cor: grupo.faixaAtual.cor || null, faixa_cor_secundaria: grupo.faixaAtual.cor_secundaria || null,
        faixa_ordem: grupo.faixaAtual.ordem ?? 0,
        aulas_presentes: aulasPresentes,
        min_aulas_criterio: criterio ? criterio.min_aulas : null,
        percentual: criterio ? Math.round((aulasPresentes / criterio.min_aulas) * 100) : null,
      });
    }

    alunosResp.sort((a, b) => {
      if (ordenar_por === 'nome') return a.nome.localeCompare(b.nome);
      if (ordenar_por === 'faixa') return a.faixa_ordem - b.faixa_ordem || a.nome.localeCompare(b.nome);
      return (a.percentual ?? -1) - (b.percentual ?? -1) || a.nome.localeCompare(b.nome);
    });

    res.json({ arte_marcial_id: arte_marcial_id || null, turma_id: turma_id || null, ordenar_por: ordenar_por || 'percentual', alunos: alunosResp });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/financeiro?turma_id=&plano_id=&instituicao_id=&inicio=&fim=
// Pagamentos do período (corpo do relatório) filtrados por turma (via
// matrícula ativa) e/ou plano de pagamento, com um briefing de indicadores
// no cabeçalho — recebido no período e situação atual (em aberto/vencidas)
// das mensalidades do mesmo recorte, não só as do período.
const relatorioFinanceiro = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const { turma_id, plano_id, instituicao_id } = req.query;
    const inicio = req.query.inicio || umMesAtras();
    const fim = req.query.fim || dataLocalISO(new Date());
    // A parte da instituição vem da divisão GRAVADA em cada pagamento (RE-18):
    // o antigo "% do contratante" digitado no relatório deixou de existir.
    let instituicao = null;
    if (instituicao_id) {
      instituicao = await Instituicao.findOne({ where: { id: instituicao_id, escola_id } });
      if (!instituicao) return res.status(404).json({ erro: 'Instituição não encontrada' });
    }

    let turma = null;
    if (turma_id) {
      turma = await Turma.findOne({ where: { id: turma_id, escola_id } });
      if (!turma) return res.status(404).json({ erro: 'Turma não encontrada' });
      if (!ehDonoDaTurma(req.usuario, turma)) return res.status(403).json({ erro: 'Acesso negado a esta turma' });
    }

    let plano = null;
    if (plano_id) {
      plano = await PlanoMensalidade.findOne({ where: { id: plano_id, escola_id } });
      if (!plano) return res.status(404).json({ erro: 'Plano não encontrado' });
    }

    let alunoIds = null;
    if (turma_id) {
      const matriculas = await MatriculaAluno.findAll({ where: { turma_id, ativa: true }, attributes: ['aluno_id'] });
      alunoIds = matriculas.map((m) => m.aluno_id);
    }

    const whereMensalidade = {
      ...(plano_id ? { plano_id } : {}),
      ...(alunoIds ? { aluno_id: { [Op.in]: alunoIds } } : {}),
      ...(instituicao_id ? { instituicao_id } : {}),
    };

    const pagamentos = await Pagamento.findAll({
      where: { data_pagamento: { [Op.between]: [inicio, fim] } },
      include: [{
        model: Mensalidade,
        required: true,
        where: whereMensalidade,
        include: [
          { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'], where: { escola_id } },
          { model: PlanoMensalidade, as: 'Plano', attributes: ['id', 'nome'] },
          { model: Instituicao, as: 'Instituicao', attributes: ['id', 'nome'] },
        ],
      }],
      order: [['data_pagamento', 'DESC']],
    });

    // Situação atual (independente do período) das mensalidades do mesmo
    // recorte turma/plano — dá contexto de inadimplência no cabeçalho.
    const mensalidadesDoRecorte = await Mensalidade.findAll({
      where: whereMensalidade,
      include: [{ model: Usuario, as: 'Aluno', attributes: [], where: { escola_id } }],
    });

    const hoje = dataLocalISO(new Date());
    let mensalidades_em_aberto = 0, mensalidades_vencidas = 0, valor_a_receber = 0;
    for (const m of mensalidadesDoRecorte) {
      if (m.status !== 'pendente') continue;
      valor_a_receber += parseFloat(m.valor) - parseFloat(m.desconto || 0) + parseFloat(m.juros || 0);
      if ((m.data_prevista_recebimento || m.data_vencimento) < hoje) mensalidades_vencidas++; else mensalidades_em_aberto++;
    }

    const total_recebido = pagamentos.reduce((soma, p) => soma + parseFloat(p.valor_pago), 0);
    const parte_instituicoes = pagamentos.reduce((soma, p) => soma + parseFloat(p.valor_instituicao || 0), 0);
    const ganho_liquido = pagamentos.reduce((soma, p) => soma + parseFloat(p.valor_liquido ?? p.valor_pago), 0);
    const alunosPagantes = new Set(pagamentos.map((p) => p.Mensalidade.aluno_id));

    res.json({
      turma: turma ? { id: turma.id, nome: turma.nome } : null,
      plano: plano ? { id: plano.id, nome: plano.nome } : null,
      instituicao: instituicao ? { id: instituicao.id, nome: instituicao.nome } : null,
      periodo: { inicio, fim },
      indicadores: {
        total_recebido,
        qtd_pagamentos: pagamentos.length,
        ticket_medio: pagamentos.length ? total_recebido / pagamentos.length : 0,
        alunos_pagantes: alunosPagantes.size,
        mensalidades_em_aberto,
        mensalidades_vencidas,
        valor_a_receber,
        parte_instituicoes: Math.round(parte_instituicoes * 100) / 100,
        ganho_liquido: Math.round(ganho_liquido * 100) / 100,
      },
      pagamentos: pagamentos.map((p) => ({
        id: p.id,
        data_pagamento: p.data_pagamento,
        valor_pago: p.valor_pago,
        valor_instituicao: p.valor_instituicao,
        valor_liquido: p.valor_liquido ?? p.valor_pago,
        instituicao: p.Mensalidade.Instituicao?.nome || null,
        em_lote: !!p.lote_id,
        forma_pagamento: p.forma_pagamento,
        aluno_id: p.Mensalidade.aluno_id,
        aluno: p.Mensalidade.Aluno?.nome,
        plano: p.Mensalidade.Plano?.nome || 'Fatura avulsa',
        mes_referencia: p.Mensalidade.mes_referencia,
      })),
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/alunos-sem-plano
// Alunos ativos que nunca tiveram nenhuma AssinaturaAluno (qualquer status) —
// não é "sem plano ativo", é sem NENHUM registro de assinatura.
const alunosSemPlano = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;

    const comAssinatura = await AssinaturaAluno.findAll({
      where: { escola_id },
      attributes: ['aluno_id'],
      group: ['aluno_id'],
    });
    const idsComAssinatura = comAssinatura.map((a) => a.aluno_id);

    const alunos = await Usuario.findAll({
      where: {
        escola_id, role: 'aluno', ativo: true,
        ...(idsComAssinatura.length ? { id: { [Op.notIn]: idsComAssinatura } } : {}),
      },
      attributes: ['id', 'nome', 'matricula', 'telefone', 'data_ingresso'],
      order: [['nome', 'ASC']],
    });

    res.json({ total: alunos.length, alunos: alunos.map((a) => a.toJSON()) });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/alunos-sem-turma
// Parte da lista de alunos INATIVOS (Usuario.ativo=false — mesma lista do
// filtro "Inativos" em Alunos.js), que já é o jeito que a escola sinaliza
// "esse aluno não está mais treinando" — não é derivado de matrícula.
// Excluído dela só quem, apesar de estar marcado inativo, ainda tem
// matrícula ativa numa turma ATIVA (inconsistência de cadastro; matrícula
// numa turma desativada não conta como "ter turma"). Ordenado pela
// presença mais recente em qualquer aula (quem sumiu há mais tempo vai pro
// fim; quem nunca teve presença nenhuma registrada vai por último de
// todos, depois desses).
const alunosSemTurma = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;

    const comMatriculaAtiva = await MatriculaAluno.findAll({
      where: { ativa: true },
      attributes: ['aluno_id'],
      include: [{ model: Turma, attributes: [], where: { ativa: true } }],
      group: ['aluno_id'],
    });
    const idsComMatricula = comMatriculaAtiva.map((m) => m.aluno_id);

    const alunos = await Usuario.findAll({
      where: {
        escola_id, role: 'aluno', ativo: false,
        ...(idsComMatricula.length ? { id: { [Op.notIn]: idsComMatricula } } : {}),
      },
      attributes: ['id', 'nome', 'matricula', 'telefone'],
    });

    const alunoIds = alunos.map((a) => a.id);
    const ultimaPresencaPorAluno = new Map();
    if (alunoIds.length) {
      const chamadas = await Chamada.findAll({
        where: { aluno_id: { [Op.in]: alunoIds } },
        include: [{ model: Aula, attributes: ['data'] }],
      });
      for (const c of chamadas) {
        const data = c.Aula.data;
        const atual = ultimaPresencaPorAluno.get(c.aluno_id);
        if (!atual || data > atual) ultimaPresencaPorAluno.set(c.aluno_id, data);
      }
    }

    const resultado = alunos
      .map((a) => ({
        id: a.id, nome: a.nome, matricula: a.matricula, telefone: a.telefone,
        ultima_presenca: ultimaPresencaPorAluno.get(a.id) || null,
      }))
      .sort((a, b) => {
        if (!a.ultima_presenca && !b.ultima_presenca) return a.nome.localeCompare(b.nome);
        if (!a.ultima_presenca) return 1;
        if (!b.ultima_presenca) return -1;
        return b.ultima_presenca.localeCompare(a.ultima_presenca) || a.nome.localeCompare(b.nome);
      });

    res.json({ total: resultado.length, alunos: resultado });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

// GET /api/relatorios/financeiro-exame?exame_id=&participante_ids=a,b&percentual=
// Financeiro de um exame de faixa: só as TAXAS (venda de faixa fica de fora)
// devidas, pagas e pendentes dos candidatos selecionados + o repasse (% sobre
// o recebido e sobre o previsto). Sem participante_ids → todos os indicados/confirmados
// (é o que a tela de seleção usa). Só admin.
const financeiroExame = async (req, res) => {
  try {
    const escola_id = req.usuario.escola_id;
    const exame = await Exame.findOne({
      where: { id: req.query.exame_id || null, escola_id },
      include: [{ model: ArteMarcial, attributes: ['id', 'nome'] }],
    });
    if (!exame) return res.status(404).json({ erro: 'Exame não encontrado' });
    const percentual = Math.min(100, Math.max(0, Number(String(req.query.percentual || '0').replace(',', '.')) || 0));
    const selecionados = req.query.participante_ids
      ? new Set(String(req.query.participante_ids).split(',').map((x) => x.trim()).filter(Boolean))
      : null;

    const participantes = await ExameParticipante.findAll({
      where: { exame_id: exame.id, status_inscricao: ['indicado', 'confirmado'] },
      include: [
        { model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] },
        { model: Faixa, as: 'FaixaPretendida', attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem'] },
        { model: ExamePagamento, as: 'Pagamentos' },
      ],
    });
    const hoje = dataLocalISO(new Date());
    const linhas = participantes
      .filter((p) => !selecionados || selecionados.has(p.id))
      .map((p) => {
        const f = resumoFinanceiro(p, exame, hoje);
        return {
          id: p.id,
          nome: p.Aluno?.nome || p.externo_nome || '—',
          externo: !p.aluno_id,
          status_inscricao: p.status_inscricao,
          faixa_pretendida: p.FaixaPretendida ? { nome: p.FaixaPretendida.nome, cor: p.FaixaPretendida.cor, cor_secundaria: p.FaixaPretendida.cor_secundaria, ordem: p.FaixaPretendida.ordem } : null,
          isento: p.isento,
          desconto: Number(p.desconto || 0),
          taxa: f.taxa, valor_taxa: f.valor_taxa,
          pagamentos: (p.Pagamentos || []).filter((x) => !x.estornado_em && x.referente === 'taxa')
            .map((x) => ({ id: x.id, data: x.data, forma: x.forma, valor: Number(x.valor) })),
        };
      })
      .sort((a, b) => (a.faixa_pretendida?.ordem ?? 999) - (b.faixa_pretendida?.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR'));

    const soma = (fn) => real(linhas.reduce((s, l) => s + cent(fn(l)), 0));
    const t = {
      candidatos: linhas.length,
      isentos: linhas.filter((l) => l.isento).length,
      taxa: { previsto: soma((l) => l.taxa.devido), recebido: soma((l) => l.taxa.pago), pendente: soma((l) => l.taxa.saldo) },
    };
    const pct = (v) => real(Math.round(cent(v) * percentual / 100));
    const repasse = {
      percentual,
      sobre_recebido: pct(t.taxa.recebido), sobre_previsto: pct(t.taxa.previsto),
    };
    for (const l of linhas) {
      l.repasse = { sobre_pago: pct(l.taxa.pago), sobre_devido: pct(l.taxa.devido) };
    }
    const pagamentos = linhas.flatMap((l) => l.pagamentos.map((p) => ({ ...p, aluno: l.nome })))
      .sort((a, b) => a.data.localeCompare(b.data) || a.aluno.localeCompare(b.aluno, 'pt-BR'));

    res.json({
      exame: { id: exame.id, nome: exame.nome, data: exame.data, prazo_pagamento: exame.prazo_pagamento },
      arte_marcial: exame.ArteMarcial, gerado_em: hoje, totais: t, repasse, candidatos: linhas, pagamentos,
    });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = {
  alunosPorGraduacao, alunosPorTurma, fichaCadastral, frequenciaTurma, frequenciaAluno, aniversariantes,
  frequenciaPercentual, exameFaixa, relatorioFinanceiro, alunosSemPlano, alunosSemTurma, financeiroExame,
};
