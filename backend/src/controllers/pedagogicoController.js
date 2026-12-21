const { Op } = require('sequelize');
const sequelize = require('../config/database');
const {
  ArteMarcial, Faixa, Turma, Aula, Chamada, Usuario, MatriculaAluno, GraduacaoAluno,
  Tecnica, TecnicaFaixa, BlocoTecnica, BlocoTecnicaItem, AulaTecnica, CicloPedagogico,
} = require('../models');
const { ehDonoDaTurma } = require('../middleware/autorizacao');
const { dataLocalISO } = require('../utils/data');
const { periodoDoCiclo, faixaNaData, nivelDaTecnica, tecnicasValidas, analisar } = require('../utils/analisePedagogica');

// Módulo Pedagógico: conteúdo técnico dado em cada aula, blocos de técnicas e
// dashboard de vieses/lacunas. Tudo filtrado por escola_id; professor só
// enxerga e altera aulas das próprias turmas (o catálogo é da escola).

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const erro500 = (res, e) => { console.error(e); res.status(500).json({ erro: 'Erro interno' }); };
const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const nomeTurma = (t) => String(t?.nome || '').split('\n')[0].replace(/^Turma de Aula:\s*/i, '');
const PARTES = ['KIHON', 'KATA', 'KUMITE'];
const unicos = (v) => [...new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])];

const buscarArte = (req, id) => (id ? ArteMarcial.findOne({ where: { id, escola_id: req.usuario.escola_id } }) : null);

async function carregarTecnicas(escola_id, arte_marcial_id) {
  const [tecnicas, faixas] = await Promise.all([
    Tecnica.findAll({ where: { escola_id, arte_marcial_id }, order: [['ordem', 'ASC'], ['nome', 'ASC']] }),
    Faixa.findAll({ where: { arte_marcial_id }, attributes: ['id', 'nome', 'cor', 'cor_secundaria', 'ordem'], order: [['ordem', 'ASC']], raw: true }),
  ]);
  const vinculos = tecnicas.length ? await TecnicaFaixa.findAll({ where: { tecnica_id: tecnicas.map((t) => t.id) }, raw: true }) : [];
  const mapa = {};
  vinculos.forEach((v) => { (mapa[v.tecnica_id] = mapa[v.tecnica_id] || []).push(v.faixa_id); });
  return {
    faixas,
    // Na ordem do programa: KIHON, KATA, KUMITE.
    tecnicas: tecnicas.map((t) => ({ id: t.id, nome: t.nome, parte: t.parte, categoria: t.categoria, ordem: t.ordem, ativa: t.ativa, faixas: mapa[t.id] || [] }))
      .sort((a, b) => PARTES.indexOf(a.parte) - PARTES.indexOf(b.parte)),
  };
}

async function carregarBlocos(escola_id, arte_marcial_id) {
  const blocos = await BlocoTecnica.findAll({ where: { escola_id, arte_marcial_id }, order: [['ordem', 'ASC'], ['nome', 'ASC']], raw: true });
  const itens = blocos.length ? await BlocoTecnicaItem.findAll({ where: { bloco_id: blocos.map((b) => b.id) }, order: [['ordem', 'ASC']], raw: true }) : [];
  return blocos.map((b) => ({
    id: b.id, nome: b.nome, descricao: b.descricao, faixa_id: b.faixa_id, ordem: b.ordem,
    tecnica_ids: itens.filter((i) => i.bloco_id === b.id).map((i) => i.tecnica_id),
  }));
}

const zeragens = async (escola_id, arte_marcial_id) => (await CicloPedagogico.findAll({
  where: { escola_id, arte_marcial_id }, order: [['data_inicio', 'ASC']], raw: true,
}));

// Graduações por aluno: { aluno_id: [{ faixa_id, data_inicio, atual }] }
async function carregarGraduacoes(escola_id, arte_marcial_id, alunoIds) {
  const linhas = alunoIds.length ? await GraduacaoAluno.findAll({
    where: { escola_id, arte_marcial_id, aluno_id: alunoIds }, attributes: ['aluno_id', 'faixa_id', 'data_inicio', 'atual'], raw: true,
  }) : [];
  const mapa = {};
  linhas.forEach((g) => { (mapa[g.aluno_id] = mapa[g.aluno_id] || []).push(g); });
  return mapa;
}
const faixaAtual = (gs) => gs?.find((g) => g.atual)?.faixa_id || faixaNaData(gs, '9999-12-31');

// ── Catálogo ────────────────────────────────────────────────────────────────

// GET /pedagogico/artes — modalidades da escola (abas da tela)
const artes = async (req, res) => {
  try {
    const lista = await ArteMarcial.findAll({ where: { escola_id: req.usuario.escola_id }, attributes: ['id', 'nome'], order: [['nome', 'DESC']] });
    res.json(lista);
  } catch (e) { erro500(res, e); }
};

// GET /pedagogico/catalogo?arte_marcial_id
const catalogo = async (req, res) => {
  try {
    const { escola_id } = req.usuario;
    const arte = await buscarArte(req, req.query.arte_marcial_id);
    if (!arte) return res.status(404).json({ erro: 'Modalidade não encontrada' });
    const whereTurma = { escola_id, arte_marcial_id: arte.id };
    if (req.usuario.role === 'professor') whereTurma.professor_id = req.usuario.id;
    const [{ tecnicas, faixas }, blocos, zs, turmas] = await Promise.all([
      carregarTecnicas(escola_id, arte.id), carregarBlocos(escola_id, arte.id), zeragens(escola_id, arte.id),
      Turma.findAll({ where: whereTurma, attributes: ['id', 'nome', 'ativa', 'tipo'], order: [['ativa', 'DESC'], ['nome', 'ASC']], raw: true }),
    ]);
    const matriculas = turmas.length ? await MatriculaAluno.findAll({
      where: { turma_id: turmas.map((t) => t.id), ativa: true }, include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] }],
    }) : [];
    const alunos = [...new Map(matriculas.filter((m) => m.Aluno).map((m) => [m.Aluno.id, { id: m.Aluno.id, nome: m.Aluno.nome }])).values()]
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const ciclo = periodoDoCiclo(dataLocalISO(), zs.map((z) => z.data_inicio));
    res.json({
      arte: { id: arte.id, nome: arte.nome }, faixas, tecnicas, blocos, alunos,
      turmas: turmas.map((t) => ({ ...t, nome: nomeTurma(t) })),
      ciclo: { ...ciclo, zeragem_id: ciclo.zeragem ? zs.filter((z) => z.data_inicio === ciclo.zeragem).pop().id : null },
    });
  } catch (e) { erro500(res, e); }
};

// Valida { nome, categoria, faixa_ids } de uma técnica. → { erro } | { dados, faixaIds }
async function validarTecnica(req, arteId, atualId) {
  const nome = texto(req.body.nome); const categoria = texto(req.body.categoria);
  if (!nome) return { erro: 'Informe o nome da técnica' };
  if (nome.length > 160) return { erro: 'Nome muito longo (máximo 160 caracteres)' };
  if (!categoria) return { erro: 'Informe a categoria' };
  if (categoria.length > 80) return { erro: 'Categoria muito longa (máximo 80 caracteres)' };
  const parte = req.body.parte || null;
  if (parte && !PARTES.includes(parte)) return { erro: 'Parte inválida' };
  if (!parte && await Tecnica.count({ where: { arte_marcial_id: arteId, parte: PARTES } })) return { erro: 'Escolha a parte: KIHON, KATA ou KUMITE' };
  const faixaIds = unicos(req.body.faixa_ids);
  if (faixaIds.length && await Faixa.count({ where: { id: faixaIds, arte_marcial_id: arteId } }) !== faixaIds.length) return { erro: 'Faixa inválida para esta modalidade' };
  const igual = await Tecnica.findOne({ where: { arte_marcial_id: arteId, nome, ...(atualId ? { id: { [Op.ne]: atualId } } : {}) } });
  if (igual) return { erro: igual.ativa ? 'Já existe uma técnica com esse nome' : 'Já existe uma técnica com esse nome, desativada — reative-a em vez de criar outra' };
  return { dados: { nome, parte, categoria }, faixaIds };
}

const gravarFaixas = async (tecnica_id, faixaIds, transaction) => {
  await TecnicaFaixa.destroy({ where: { tecnica_id }, transaction });
  await TecnicaFaixa.bulkCreate(faixaIds.map((faixa_id) => ({ tecnica_id, faixa_id })), { transaction });
};

const criarTecnica = async (req, res) => {
  try {
    const arte = await buscarArte(req, req.body.arte_marcial_id);
    if (!arte) return res.status(404).json({ erro: 'Modalidade não encontrada' });
    const v = await validarTecnica(req, arte.id);
    if (v.erro) return res.status(400).json({ erro: v.erro });
    const ordem = ((await Tecnica.max('ordem', { where: { arte_marcial_id: arte.id } })) || 0) + 1;
    const t = await sequelize.transaction(async (transaction) => {
      const nova = await Tecnica.create({ ...v.dados, ordem, escola_id: req.usuario.escola_id, arte_marcial_id: arte.id }, { transaction });
      await gravarFaixas(nova.id, v.faixaIds, transaction);
      return nova;
    });
    res.status(201).json({ id: t.id, nome: t.nome, parte: t.parte, categoria: t.categoria, ordem: t.ordem, ativa: true, faixas: v.faixaIds });
  } catch (e) { erro500(res, e); }
};

const atualizarTecnica = async (req, res) => {
  try {
    const t = await Tecnica.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!t) return res.status(404).json({ erro: 'Técnica não encontrada' });
    // Só reativar/desativar, sem reenviar o cadastro.
    if (req.body.nome === undefined) {
      if (typeof req.body.ativa !== 'boolean') return res.status(400).json({ erro: 'Nada para alterar' });
      await t.update({ ativa: req.body.ativa });
      return res.json({ id: t.id, ativa: t.ativa });
    }
    const v = await validarTecnica(req, t.arte_marcial_id, t.id);
    if (v.erro) return res.status(400).json({ erro: v.erro });
    await sequelize.transaction(async (transaction) => {
      await t.update(v.dados, { transaction });
      await gravarFaixas(t.id, v.faixaIds, transaction);
    });
    res.json({ id: t.id, nome: t.nome, parte: t.parte, categoria: t.categoria, ordem: t.ordem, ativa: t.ativa, faixas: v.faixaIds });
  } catch (e) { erro500(res, e); }
};

// Usada em aula → desativa (o histórico fica). Nunca usada → apaga.
const removerTecnica = async (req, res) => {
  try {
    const t = await Tecnica.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!t) return res.status(404).json({ erro: 'Técnica não encontrada' });
    if (await AulaTecnica.count({ where: { tecnica_id: t.id } })) {
      await t.update({ ativa: false });
      return res.json({ desativada: true });
    }
    await sequelize.transaction(async (transaction) => {
      await TecnicaFaixa.destroy({ where: { tecnica_id: t.id }, transaction });
      await BlocoTecnicaItem.destroy({ where: { tecnica_id: t.id }, transaction });
      await t.destroy({ transaction });
    });
    res.json({ removida: true });
  } catch (e) { erro500(res, e); }
};

// ── Blocos ──────────────────────────────────────────────────────────────────

async function validarBloco(req, arteId, atualId) {
  const nome = texto(req.body.nome);
  if (!nome) return { erro: 'Informe o nome do bloco' };
  if (nome.length > 120) return { erro: 'Nome muito longo (máximo 120 caracteres)' };
  const ids = unicos(req.body.tecnica_ids);
  if (!ids.length) return { erro: 'Escolha ao menos uma técnica' };
  if (await Tecnica.count({ where: { id: ids, arte_marcial_id: arteId } }) !== ids.length) return { erro: 'Há técnica de outra modalidade no bloco' };
  const faixa_id = req.body.faixa_id || null;
  if (faixa_id && !(await Faixa.count({ where: { id: faixa_id, arte_marcial_id: arteId } }))) return { erro: 'Faixa inválida para esta modalidade' };
  if (await BlocoTecnica.count({ where: { arte_marcial_id: arteId, nome, ...(atualId ? { id: { [Op.ne]: atualId } } : {}) } })) return { erro: 'Já existe um bloco com esse nome' };
  return { dados: { nome, descricao: texto(req.body.descricao).slice(0, 255) || null, faixa_id }, ids };
}

const gravarItens = async (bloco_id, ids, transaction) => {
  await BlocoTecnicaItem.destroy({ where: { bloco_id }, transaction });
  await BlocoTecnicaItem.bulkCreate(ids.map((tecnica_id, i) => ({ bloco_id, tecnica_id, ordem: i + 1 })), { transaction });
};

const criarBloco = async (req, res) => {
  try {
    const arte = await buscarArte(req, req.body.arte_marcial_id);
    if (!arte) return res.status(404).json({ erro: 'Modalidade não encontrada' });
    const v = await validarBloco(req, arte.id);
    if (v.erro) return res.status(400).json({ erro: v.erro });
    const ordem = ((await BlocoTecnica.max('ordem', { where: { arte_marcial_id: arte.id } })) || 0) + 1;
    const b = await sequelize.transaction(async (transaction) => {
      const novo = await BlocoTecnica.create({ ...v.dados, ordem, escola_id: req.usuario.escola_id, arte_marcial_id: arte.id }, { transaction });
      await gravarItens(novo.id, v.ids, transaction);
      return novo;
    });
    res.status(201).json({ id: b.id, ...v.dados, ordem, tecnica_ids: v.ids });
  } catch (e) { erro500(res, e); }
};

const atualizarBloco = async (req, res) => {
  try {
    const b = await BlocoTecnica.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!b) return res.status(404).json({ erro: 'Bloco não encontrado' });
    const v = await validarBloco(req, b.arte_marcial_id, b.id);
    if (v.erro) return res.status(400).json({ erro: v.erro });
    await sequelize.transaction(async (transaction) => {
      await b.update(v.dados, { transaction });
      await gravarItens(b.id, v.ids, transaction);
    });
    res.json({ id: b.id, ...v.dados, ordem: b.ordem, tecnica_ids: v.ids });
  } catch (e) { erro500(res, e); }
};

const removerBloco = async (req, res) => {
  try {
    const b = await BlocoTecnica.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!b) return res.status(404).json({ erro: 'Bloco não encontrado' });
    await sequelize.transaction(async (transaction) => {
      await BlocoTecnicaItem.destroy({ where: { bloco_id: b.id }, transaction });
      await b.destroy({ transaction });
    });
    res.json({ removido: true });
  } catch (e) { erro500(res, e); }
};

// ── Zerar a contagem ────────────────────────────────────────────────────────

const zerar = async (req, res) => {
  try {
    const arte = await buscarArte(req, req.body.arte_marcial_id);
    if (!arte) return res.status(404).json({ erro: 'Modalidade não encontrada' });
    const hoje = dataLocalISO();
    const data_inicio = req.body.data_inicio || hoje;
    if (!DATA.test(data_inicio) || Number.isNaN(Date.parse(data_inicio))) return res.status(400).json({ erro: 'Data inválida' });
    if (data_inicio > hoje || data_inicio.slice(0, 4) !== hoje.slice(0, 4)) return res.status(400).json({ erro: 'A data precisa ser do ano corrente e não pode ser futura' });
    // Uma nova zeragem com data anterior à última não teria efeito.
    await CicloPedagogico.destroy({ where: { escola_id: req.usuario.escola_id, arte_marcial_id: arte.id, data_inicio: { [Op.gte]: data_inicio } } });
    const c = await CicloPedagogico.create({ escola_id: req.usuario.escola_id, arte_marcial_id: arte.id, data_inicio });
    res.status(201).json(c);
  } catch (e) { erro500(res, e); }
};

const desfazerZeragem = async (req, res) => {
  try {
    const n = await CicloPedagogico.destroy({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!n) return res.status(404).json({ erro: 'Zeragem não encontrada' });
    res.json({ desfeita: true });
  } catch (e) { erro500(res, e); }
};

// ── Técnicas de uma aula ────────────────────────────────────────────────────

async function buscarAula(req, res) {
  const aula = await Aula.findByPk(req.params.aula_id, { include: [{ model: Turma, include: [{ model: ArteMarcial, attributes: ['id', 'nome'] }] }] });
  if (!aula || aula.Turma?.escola_id !== req.usuario.escola_id) { res.status(404).json({ erro: 'Aula não encontrada' }); return null; }
  if (!ehDonoDaTurma(req.usuario, aula.Turma)) { res.status(403).json({ erro: 'Acesso negado a esta aula' }); return null; }
  return aula;
}

// GET /pedagogico/aulas/:aula_id — catálogo com nível para a turma e calor
const tecnicasDaAula = async (req, res) => {
  try {
    const aula = await buscarAula(req, res);
    if (!aula) return;
    const { escola_id } = req.usuario; const arteId = aula.Turma.arte_marcial_id;
    const [{ tecnicas, faixas }, blocos, zs, matriculas, chamadas, marcadas] = await Promise.all([
      carregarTecnicas(escola_id, arteId), carregarBlocos(escola_id, arteId), zeragens(escola_id, arteId),
      MatriculaAluno.findAll({ where: { turma_id: aula.turma_id, ativa: true }, attributes: ['aluno_id'], raw: true }),
      Chamada.findAll({ where: { aula_id: aula.id }, attributes: ['aluno_id'], include: [{ model: Usuario, as: 'Aluno', attributes: ['nome'] }] }),
      AulaTecnica.findAll({ where: { aula_id: aula.id }, attributes: ['tecnica_id'], raw: true }),
    ]);
    const alunoIds = [...new Set([...matriculas, ...chamadas].map((x) => x.aluno_id))];
    const graduacoes = await carregarGraduacoes(escola_id, arteId, alunoIds);
    const faixasAlunos = alunoIds.map((id) => faixaNaData(graduacoes[id], aula.data)).filter(Boolean);
    const ordemFaixa = Object.fromEntries(faixas.map((f) => [f.id, f.ordem]));

    // Calor: no ano DA AULA, para que preencher uma aula antiga mostre o contexto certo.
    const zerada = zs.map((z) => z.data_inicio);
    const ciclo = periodoDoCiclo(aula.data, zerada);
    const usos = tecnicas.length ? await AulaTecnica.findAll({
      where: { tecnica_id: tecnicas.map((t) => t.id) }, attributes: ['tecnica_id'],
      include: [{ model: Aula, attributes: ['id', 'data', 'turma_id', 'conteudo_por_faixa'], required: true, where: { data: { [Op.between]: [ciclo.inicio, ciclo.fim] } } }],
    }) : [];
    // Nas aulas por graduação, só conta o que era da faixa de algum presente.
    const idsPorFaixa = [...new Set(usos.filter((u) => u.Aula.conteudo_por_faixa).map((u) => u.Aula.id))];
    const presencas = idsPorFaixa.length ? await Chamada.findAll({ where: { aula_id: idsPorFaixa }, attributes: ['aula_id', 'aluno_id'], raw: true }) : [];
    const gradsUso = await carregarGraduacoes(escola_id, arteId, [...new Set(presencas.map((p) => p.aluno_id))]);
    const presentesDe = {};
    presencas.forEach((p) => { (presentesDe[p.aula_id] = presentesDe[p.aula_id] || []).push(p.aluno_id); });
    const porId = new Map(tecnicas.map((t) => [t.id, t]));
    const contou = (u) => {
      const presentes = presentesDe[u.Aula.id] || [];
      return tecnicasValidas({ por_faixa: u.Aula.conteudo_por_faixa, presentes }, [porId.get(u.tecnica_id)], presentes.map((id) => faixaNaData(gradsUso[id], u.Aula.data))).length > 0;
    };
    const calor = {};
    usos.filter(contou).forEach((u) => {
      const c = calor[u.tecnica_id] = calor[u.tecnica_id] || { vezes_turma: 0, vezes_total: 0, ultima_turma: null };
      c.vezes_total += 1;
      if (u.Aula.turma_id === aula.turma_id) {
        c.vezes_turma += 1;
        if (!c.ultima_turma || u.Aula.data > c.ultima_turma) c.ultima_turma = u.Aula.data;
      }
    });
    const selecionadas = marcadas.map((m) => m.tecnica_id);
    const contagem = {};
    faixasAlunos.forEach((f) => { contagem[f] = (contagem[f] || 0) + 1; });
    res.json({
      aula: { id: aula.id, data: aula.data, turma: nomeTurma(aula.Turma), por_faixa: aula.conteudo_por_faixa },
      presentes: chamadas.map((c) => ({ id: c.aluno_id, nome: c.Aluno?.nome || '', faixa_id: faixaNaData(graduacoes[c.aluno_id], aula.data) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      arte: aula.Turma.ArteMarcial, ciclo, faixas, blocos, selecionadas,
      faixas_turma: faixas.filter((f) => contagem[f.id]).map((f) => ({ ...f, alunos: contagem[f.id] })),
      tecnicas: tecnicas.filter((t) => t.ativa || selecionadas.includes(t.id)).map((t) => ({
        ...t, ...nivelDaTecnica(t.faixas, faixasAlunos, ordemFaixa),
        vezes_turma: 0, vezes_total: 0, ultima_turma: null, ...calor[t.id],
      })),
    });
  } catch (e) { erro500(res, e); }
};

// PUT /pedagogico/aulas/:aula_id  { adicionar: [id], remover: [id], por_faixa: bool } — idempotente
const alterarTecnicasDaAula = async (req, res) => {
  try {
    const aula = await buscarAula(req, res);
    if (!aula) return;
    const { por_faixa } = req.body;
    if (por_faixa !== undefined && typeof por_faixa !== 'boolean') return res.status(400).json({ erro: 'por_faixa deve ser verdadeiro ou falso' });
    const adicionar = unicos(req.body.adicionar); const remover = unicos(req.body.remover);
    if (adicionar.length && await Tecnica.count({ where: { id: adicionar, escola_id: req.usuario.escola_id, arte_marcial_id: aula.Turma.arte_marcial_id } }) !== adicionar.length) {
      return res.status(400).json({ erro: 'Técnica inválida para a modalidade desta aula' });
    }
    await sequelize.transaction(async (transaction) => {
      if (por_faixa !== undefined) await aula.update({ conteudo_por_faixa: por_faixa }, { transaction });
      if (remover.length) await AulaTecnica.destroy({ where: { aula_id: aula.id, tecnica_id: remover }, transaction });
      if (adicionar.length) await AulaTecnica.bulkCreate(adicionar.map((tecnica_id) => ({ aula_id: aula.id, tecnica_id })), { ignoreDuplicates: true, transaction });
    });
    const atuais = await AulaTecnica.findAll({ where: { aula_id: aula.id }, attributes: ['tecnica_id'], raw: true });
    res.json({ selecionadas: atuais.map((a) => a.tecnica_id), por_faixa: aula.conteudo_por_faixa });
  } catch (e) { erro500(res, e); }
};

// ── Dashboard ───────────────────────────────────────────────────────────────

// GET /pedagogico/dashboard?arte_marcial_id&inicio&fim&turma_id&aluno_id&faixa_id&tecnica_id&parte&categoria
//   turma    → aulas da turma            aluno → aulas em que ele esteve presente
//   faixa    → aulas com aluno que tinha essa faixa no dia; compara com o programa dela
//   Em aula "por graduação", aluno e faixa também restringem o conteúdo ao que era deles.
//   técnica / parte / categoria → foco: as aulas continuam todas, só o conteúdo é filtrado
const dashboard = async (req, res) => {
  try {
    const { escola_id } = req.usuario; const q = req.query;
    const arte = await buscarArte(req, q.arte_marcial_id);
    if (!arte) return res.status(404).json({ erro: 'Modalidade não encontrada' });
    const hoje = dataLocalISO();
    const zs = await zeragens(escola_id, arte.id);
    const ciclo = periodoDoCiclo(hoje, zs.map((z) => z.data_inicio));
    const inicio = q.inicio || ciclo.inicio; const fim = q.fim || hoje;
    if (!DATA.test(inicio) || !DATA.test(fim) || inicio > fim) return res.status(400).json({ erro: 'Período inválido' });

    const whereTurma = { escola_id, arte_marcial_id: arte.id };
    if (q.turma_id) whereTurma.id = q.turma_id;
    if (req.usuario.role === 'professor') whereTurma.professor_id = req.usuario.id;
    const turmas = await Turma.findAll({ where: whereTurma, attributes: ['id', 'nome'], raw: true });
    const turmaIds = turmas.map((t) => t.id);

    const [{ tecnicas, faixas }, matriculas, aulasBanco] = await Promise.all([
      carregarTecnicas(escola_id, arte.id),
      turmaIds.length ? MatriculaAluno.findAll({
        where: { turma_id: turmaIds, ativa: true, ...(q.aluno_id ? { aluno_id: q.aluno_id } : {}) },
        include: [{ model: Usuario, as: 'Aluno', attributes: ['id', 'nome'] }],
      }) : [],
      turmaIds.length ? Aula.findAll({ where: { turma_id: turmaIds, data: { [Op.between]: [inicio, fim] } }, attributes: ['id', 'turma_id', 'data', 'conteudo_por_faixa'], raw: true }) : [],
    ]);
    const aulaIds = aulasBanco.map((a) => a.id);
    const [chamadas, registros] = aulaIds.length ? await Promise.all([
      Chamada.findAll({ where: { aula_id: aulaIds }, attributes: ['aula_id', 'aluno_id'], raw: true }),
      AulaTecnica.findAll({ where: { aula_id: aulaIds }, attributes: ['aula_id', 'tecnica_id'], raw: true }),
    ]) : [[], []];
    const agrupar = (linhas, campo) => linhas.reduce((m, l) => { (m[l.aula_id] = m[l.aula_id] || []).push(l[campo]); return m; }, {});
    const presentes = agrupar(chamadas, 'aluno_id'); const dadas = agrupar(registros, 'tecnica_id');

    const graduacoes = await carregarGraduacoes(escola_id, arte.id,
      [...new Set([...matriculas.map((m) => m.aluno_id), ...chamadas.map((c) => c.aluno_id)])]);
    let aulas = aulasBanco.map((a) => ({ ...a, por_faixa: !!a.conteudo_por_faixa, presentes: presentes[a.id] || [], tecnicas: dadas[a.id] || [] }));
    if (q.aluno_id) aulas = aulas.filter((a) => a.presentes.includes(q.aluno_id));
    if (q.faixa_id) aulas = aulas.filter((a) => a.presentes.some((al) => faixaNaData(graduacoes[al], a.data) === q.faixa_id));
    if (q.aluno_id || q.faixa_id) {
      aulas = aulas.map((a) => ({ ...a, alvo: a.presentes.filter((al) => (!q.aluno_id || al === q.aluno_id) && (!q.faixa_id || faixaNaData(graduacoes[al], a.data) === q.faixa_id)) }));
    }

    const mapaAlunos = new Map();
    matriculas.filter((m) => m.Aluno).forEach((m) => {
      const al = mapaAlunos.get(m.aluno_id) || { id: m.aluno_id, nome: m.Aluno.nome, faixa_id: faixaAtual(graduacoes[m.aluno_id]), turma_ids: [] };
      if (!al.turma_ids.includes(m.turma_id)) al.turma_ids.push(m.turma_id);
      mapaAlunos.set(m.aluno_id, al);
    });
    let alunos = [...mapaAlunos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (q.faixa_id) alunos = alunos.filter((a) => a.faixa_id === q.faixa_id);

    const foco = tecnicas.filter((t) => (!q.tecnica_id || t.id === q.tecnica_id) && (!q.parte || t.parte === q.parte) && (!q.categoria || t.categoria === q.categoria));
    res.json({
      periodo: { inicio, fim }, ciclo, faixas,
      ...analisar({
        inicio, fim, hoje, tecnicas: foco, aulas, alunos, graduacoes,
        turmas: turmas.map((t) => ({ id: t.id, nome: nomeTurma(t) })),
        ordemFaixa: Object.fromEntries(faixas.map((f) => [f.id, f.ordem])), focado: q.tecnica_id || q.categoria ? 'tudo' : q.parte ? 'parte' : null,
      }),
    });
  } catch (e) { erro500(res, e); }
};

module.exports = {
  artes, catalogo, criarTecnica, atualizarTecnica, removerTecnica, criarBloco, atualizarBloco, removerBloco,
  zerar, desfazerZeragem, tecnicasDaAula, alterarTecnicasDaAula, dashboard,
};
