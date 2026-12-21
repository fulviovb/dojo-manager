// Cálculos do módulo Pedagógico — funções puras (sem banco), para o
// controller só carregar os dados. Datas sempre 'YYYY-MM-DD'.

const DIAS_ESQUECIDA = 45;      // técnica do nível dos alunos sem aparecer há tanto tempo
const MIN_AULAS_ANALISE = 5;    // abaixo disso não dá pra falar em viés

const pct = (parte, total) => (total > 0 ? Math.round((parte / total) * 100) : null);
const dias = (de, ate) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

// Contagem é do ano corrente (de `referencia`), ou desde a última zeragem
// manual feita dentro desse ano.
function periodoDoCiclo(referencia, zeragens = []) {
  const ano = referencia.slice(0, 4);
  const zeragem = zeragens.filter((d) => d.slice(0, 4) === ano && d <= referencia).sort().pop() || null;
  return { inicio: zeragem || `${ano}-01-01`, fim: `${ano}-12-31`, zeragem };
}

// Faixa que o aluno tinha na data (histórico de graduações); sem registro
// anterior à data, a mais antiga que houver.
function faixaNaData(graduacoes, data) {
  if (!graduacoes?.length) return null;
  const ord = [...graduacoes].sort((a, b) => (a.data_inicio || '').localeCompare(b.data_inicio || ''));
  const ate = ord.filter((g) => (g.data_inicio || '') <= data);
  return (ate.length ? ate[ate.length - 1] : ord[0]).faixa_id;
}

// Relação da técnica com um grupo de alunos. faixasAlunos: [faixa_id] (um
// por aluno); ordemFaixa: { faixa_id: ordem }.
//   livre    – vale para qualquer faixa (conta como do nível)
//   turma    – está no programa atual de pelo menos um aluno
//   avancado – acima da faixa mais alta do grupo
//   revisao  – já passou (ou está entre as faixas do grupo)
function nivelDaTecnica(faixasTecnica, faixasAlunos, ordemFaixa) {
  if (!faixasTecnica.length) return { nivel: 'livre', alunos_no_nivel: faixasAlunos.length };
  const noNivel = faixasAlunos.filter((f) => faixasTecnica.includes(f)).length;
  if (noNivel) return { nivel: 'turma', alunos_no_nivel: noNivel };
  const ordens = faixasAlunos.map((f) => ordemFaixa[f]).filter((o) => o != null);
  if (!ordens.length) return { nivel: 'revisao', alunos_no_nivel: 0 };
  const menor = Math.min(...faixasTecnica.map((f) => ordemFaixa[f] ?? 0));
  return { nivel: menor > Math.max(...ordens) ? 'avancado' : 'revisao', alunos_no_nivel: 0 };
}

const serveParaFaixa = (tecnica, faixaId) => !tecnica.faixas.length || tecnica.faixas.includes(faixaId);

// Técnicas da aula que valem para um conjunto de faixas. Aula comum: todas.
// Aula "por graduação": só as do programa de alguma dessas faixas — a que ficou
// registrada para uma faixa sem ninguém presente não conta como dada.
// Sem nenhuma presença lançada não há como separar: vale o que foi registrado.
const tecnicasValidas = (aula, tecnicas, faixasIds) => (!aula.por_faixa || !aula.presentes.length ? tecnicas
  : tecnicas.filter((t) => faixasIds.some((f) => serveParaFaixa(t, f))));

/**
 * dados = {
 *   inicio, fim, hoje,
 *   tecnicas: [{ id, nome, parte, categoria, ordem, ativa, faixas: [faixa_id] }]  (já no foco técnica/categoria)
 *   ordemFaixa: { faixa_id: ordem },
 *   aulas: [{ id, turma_id, data, presentes: [aluno_id], tecnicas: [tecnica_id], por_faixa, alvo? }]  (já filtradas)
 *     por_faixa: cada presente só leva o conteúdo da própria faixa
 *     alvo: [aluno_id] do filtro de aluno/faixa — restringe o conteúdo das aulas por_faixa
 *   turmas: [{ id, nome }], alunos: [{ id, nome, faixa_id, turma_ids }] (matriculados do escopo),
 *   graduacoes: { aluno_id: [{ faixa_id, data_inicio }] },
 *   focado: 'tudo' (filtro de técnica/categoria), 'parte' ou null — o que está filtrado não pode ser comparado
 * }
 */
function analisar(dados) {
  const { inicio, fim, hoje, tecnicas, ordemFaixa, turmas, alunos, graduacoes, focado } = dados;
  const porId = new Map(tecnicas.map((t) => [t.id, t]));
  // Aula gerada pela grade mas sem ninguém nem conteúdo = não aconteceu.
  const realizadas = dados.aulas
    .filter((a) => a.presentes.length || a.tecnicas.length)
    .map((a) => {
      const doFoco = a.tecnicas.filter((id) => porId.has(id)).map((id) => porId.get(id));
      const faixasAlvo = (a.alvo || a.presentes).map((id) => faixaNaData(graduacoes[id], a.data));
      return { ...a, registrada: a.tecnicas.length > 0, doFoco, faixasAlvo, tecnicas: tecnicasValidas(a, doFoco, faixasAlvo).map((t) => t.id) };
    });
  const registradas = realizadas.filter((a) => a.registrada);
  const primeiro = registradas.map((a) => a.data).sort()[0] || null;
  // Aulas anteriores ao primeiro registro não são "esquecimento".
  const desdePrimeiro = primeiro ? realizadas.filter((a) => a.data >= primeiro) : [];
  const referencia = fim < hoje ? fim : hoje;

  // ── Técnicas ──
  const uso = new Map(tecnicas.map((t) => [t.id, { vezes: 0, ultima: null, por_mes: {}, por_turma: {} }]));
  const vistasPorAluno = new Map(); // aluno_id → Map(tecnica_id → vezes)
  const niveis = { turma: 0, revisao: 0, avancado: 0 };
  const categoriasNaAula = {}; const partesNaAula = {};
  for (const a of registradas) {
    const faixasPresentes = (a.por_faixa ? a.faixasAlvo : a.presentes.map((id) => faixaNaData(graduacoes[id], a.data))).filter(Boolean);
    const cats = new Set(); const pts = new Set();
    for (const id of a.tecnicas) {
      const t = porId.get(id); const u = uso.get(id);
      u.vezes += 1;
      if (!u.ultima || a.data > u.ultima) u.ultima = a.data;
      const mes = a.data.slice(0, 7);
      u.por_mes[mes] = (u.por_mes[mes] || 0) + 1;
      u.por_turma[a.turma_id] = (u.por_turma[a.turma_id] || 0) + 1;
      cats.add(t.categoria); if (t.parte) pts.add(t.parte);
      if (faixasPresentes.length) {
        const { nivel } = nivelDaTecnica(t.faixas, faixasPresentes, ordemFaixa);
        niveis[nivel === 'livre' ? 'turma' : nivel] += 1;
      }
    }
    for (const al of a.presentes) {
      if (!vistasPorAluno.has(al)) vistasPorAluno.set(al, new Map());
      const m = vistasPorAluno.get(al);
      tecnicasValidas(a, a.doFoco, [faixaNaData(graduacoes[al], a.data)]).forEach((t) => m.set(t.id, (m.get(t.id) || 0) + 1));
    }
    pts.forEach((p) => { partesNaAula[p] = (partesNaAula[p] || 0) + 1; });
    cats.forEach((c) => { categoriasNaAula[c] = (categoriasNaAula[c] || 0) + 1; });
  }

  const linhas = tecnicas.map((t) => {
    const u = uso.get(t.id);
    const noNivel = t.ativa ? alunos.filter((a) => serveParaFaixa(t, a.faixa_id)) : [];
    return {
      id: t.id, nome: t.nome, parte: t.parte, categoria: t.categoria, ordem: t.ordem, ativa: t.ativa, faixas: t.faixas,
      ...u, dias_sem: u.ultima ? Math.max(0, dias(u.ultima, referencia)) : null,
      alunos_no_nivel: noNivel.length,
      alunos_nunca_viram: noNivel.filter((a) => !vistasPorAluno.get(a.id)?.has(t.id)).length,
    };
  }).filter((t) => t.ativa || t.vezes);
  const totalRegistros = linhas.reduce((s, t) => s + t.vezes, 0);
  const programa = linhas.filter((t) => t.ativa && t.alunos_no_nivel > 0);
  const lacunas = programa.filter((t) => t.vezes === 0 || t.dias_sem >= DIAS_ESQUECIDA)
    .sort((a, b) => (a.vezes === 0 ? 0 : 1) - (b.vezes === 0 ? 0 : 1)
      || b.alunos_no_nivel - a.alunos_no_nivel || (b.dias_sem || 0) - (a.dias_sem || 0) || a.ordem - b.ordem);

  // ── Partes (Karatê): o KIHON tem muito mais técnicas que KATA e KUMITE,
  // então o equilíbrio se mede em AULAS onde a parte apareceu, não em registros.
  const partes = ['KIHON', 'KATA', 'KUMITE'].filter((p) => linhas.some((t) => t.parte === p)).map((nome) => {
    const prog = programa.filter((t) => t.parte === nome);
    return {
      nome, aulas: partesNaAula[nome] || 0, pct_aulas: pct(partesNaAula[nome] || 0, registradas.length),
      no_programa: prog.length, dadas: prog.filter((t) => t.vezes > 0).length,
    };
  });

  // ── Categorias: comparadas dentro da mesma parte ──
  const categorias = [...new Set(linhas.map((t) => t.categoria))].map((nome) => {
    const ts = linhas.filter((t) => t.categoria === nome);
    const prog = programa.filter((t) => t.categoria === nome);
    const vezes = ts.reduce((s, t) => s + t.vezes, 0);
    const parte = ts[0].parte || null;
    const daParte = (t) => (t.parte || null) === parte;
    const totalParte = linhas.filter(daParte).reduce((s, t) => s + t.vezes, 0);
    return {
      nome, parte, vezes, aulas: categoriasNaAula[nome] || 0,
      pct_aulas: pct(categoriasNaAula[nome] || 0, registradas.length),
      pct_registros: pct(vezes, totalParte), pct_programa: pct(prog.length, programa.filter(daParte).length),
      no_programa: prog.length, dadas: prog.filter((t) => t.vezes > 0).length,
    };
  });

  // ── Turmas: cobertura do programa das faixas matriculadas hoje ──
  const linhasTurmas = turmas.map((tu) => {
    const as = realizadas.filter((a) => a.turma_id === tu.id);
    const reg = as.filter((a) => a.registrada);
    const mats = alunos.filter((a) => a.turma_ids.includes(tu.id));
    const prog = mats.length ? tecnicas.filter((t) => t.ativa && mats.some((a) => serveParaFaixa(t, a.faixa_id))) : [];
    const dadas = new Set(reg.flatMap((a) => a.tecnicas));
    return {
      id: tu.id, nome: tu.nome, alunos: mats.length, realizadas: as.length, registradas: reg.length,
      tecnicas_distintas: dadas.size, media_por_aula: reg.length ? Math.round((reg.reduce((s, a) => s + a.tecnicas.length, 0) / reg.length) * 10) / 10 : null,
      programa: prog.length, programa_dado: prog.filter((t) => dadas.has(t.id)).length,
      cobertura: pct(prog.filter((t) => dadas.has(t.id)).length, prog.length),
    };
  }).filter((t) => t.realizadas || t.alunos);

  // ── Alunos: do programa da faixa atual, quanto cada um já viu em aula ──
  const linhasAlunos = alunos.map((al) => {
    const prog = tecnicas.filter((t) => t.ativa && serveParaFaixa(t, al.faixa_id));
    const vistas = vistasPorAluno.get(al.id) || new Map();
    const faltam = prog.filter((t) => !vistas.has(t.id));
    return {
      id: al.id, nome: al.nome, faixa_id: al.faixa_id, turma_ids: al.turma_ids,
      presencas: realizadas.filter((a) => a.presentes.includes(al.id)).length,
      presencas_registradas: registradas.filter((a) => a.presentes.includes(al.id)).length,
      programa: prog.length, visto: prog.length - faltam.length,
      cobertura: pct(prog.length - faltam.length, prog.length),
      faltam: faltam.map((t) => t.nome),
    };
  });

  // ── Meses do período ──
  const meses = [];
  for (let [a, m] = inicio.split('-').map(Number); `${a}-${String(m).padStart(2, '0')}` <= referencia.slice(0, 7) && meses.length < 60; m === 12 ? (a += 1, m = 1) : (m += 1)) {
    const mes = `${a}-${String(m).padStart(2, '0')}`;
    const doMes = realizadas.filter((x) => x.data.startsWith(mes));
    meses.push({ mes, realizadas: doMes.length, registradas: doMes.filter((x) => x.registrada).length });
  }

  const indicadores = {
    aulas_realizadas: realizadas.length, aulas_registradas: registradas.length,
    primeiro_registro: primeiro, aulas_desde_primeiro: desdePrimeiro.length,
    pct_registro: pct(registradas.length, desdePrimeiro.length),
    tecnicas_programa: programa.length, tecnicas_programa_dadas: programa.filter((t) => t.vezes > 0).length,
    cobertura: pct(programa.filter((t) => t.vezes > 0).length, programa.length),
    media_por_aula: registradas.length ? Math.round((totalRegistros / registradas.length) * 10) / 10 : null,
    nunca_dadas: programa.filter((t) => t.vezes === 0).length,
    esquecidas: programa.filter((t) => t.vezes > 0 && t.dias_sem >= DIAS_ESQUECIDA).length,
    total_registros: totalRegistros, alunos: alunos.length,
  };

  const resultado = { indicadores, partes, categorias, niveis, meses, tecnicas: linhas, lacunas, turmas: linhasTurmas, alunos: linhasAlunos };
  return { ...resultado, alertas: gerarAlertas(resultado, focado) };
}

const lista = (nomes, max = 3) => nomes.slice(0, max).join('; ') + (nomes.length > max ? `; e mais ${nomes.length - max}` : '');

// Leitura em texto dos vieses e lacunas. tipo: 'dados' | 'lacuna' | 'vies' | 'ok'
function gerarAlertas({ indicadores: i, partes, categorias, niveis, lacunas, tecnicas, turmas, alunos }, focado) {
  const out = [];
  const add = (tipo, titulo, detalhe) => out.push({ tipo, titulo, detalhe });
  if (!i.aulas_registradas) {
    add('dados', 'Nenhuma técnica registrada neste recorte', 'Abra uma aula em Chamadas e marque as técnicas dadas. As análises aparecem conforme os registros entram.');
    return out;
  }
  if (i.aulas_registradas < MIN_AULAS_ANALISE) {
    add('dados', `Só ${i.aulas_registradas} aula(s) com técnicas registradas`, `A leitura de vieses começa a partir de ${MIN_AULAS_ANALISE} aulas registradas.`);
    return out;
  }
  if (i.pct_registro < 70) {
    add('dados', `${100 - i.pct_registro}% das aulas estão sem técnicas registradas`, `Desde o primeiro registro, ${i.aulas_desde_primeiro - i.aulas_registradas} de ${i.aulas_desde_primeiro} aulas ficaram em branco. Uma lacuna abaixo pode ser só falta de registro.`);
  }
  const nunca = lacunas.filter((t) => t.vezes === 0);
  if (nunca.length) add('lacuna', `${nunca.length} de ${i.tecnicas_programa} técnicas do nível dos seus alunos ainda não foram dadas`, lista(nunca.map((t) => t.nome)));
  const esquecidas = lacunas.filter((t) => t.vezes > 0).sort((a, b) => b.dias_sem - a.dias_sem);
  if (esquecidas.length) add('lacuna', `${esquecidas.length} técnica(s) sem aparecer há ${DIAS_ESQUECIDA} dias ou mais`, lista(esquecidas.map((t) => `${t.nome} (${t.dias_sem} dias)`)));

  if (!focado && partes.length > 1) {
    const maior = Math.max(...partes.map((p) => p.pct_aulas));
    for (const p of partes.filter((x) => x.no_programa > 0 && x.pct_aulas <= maior / 3)) {
      const outra = partes.find((x) => x.pct_aulas === maior);
      add('vies', p.aulas ? `${p.nome} apareceu em só ${p.pct_aulas}% das aulas registradas` : `${p.nome} não apareceu em nenhuma das ${i.aulas_registradas} aulas registradas`,
        `${outra.nome} esteve em ${outra.pct_aulas}%.`);
    }
  }
  if (focado !== 'tudo') {
    const zeradas = categorias.filter((x) => x.no_programa > 0 && x.vezes === 0 && x.pct_programa < 100);
    if (zeradas.length) {
      add('lacuna', `${zeradas.length} categoria(s) sem aparecer nenhuma vez em ${i.aulas_registradas} aulas registradas`,
        lista(zeradas.map((c) => `${c.nome} (${c.no_programa} no programa)`), 12));
    }
    for (const c of categorias.filter((x) => x.vezes > 0 && x.no_programa > 0)) {
      const dif = c.pct_registros - c.pct_programa;
      const onde = c.parte ? ` do ${c.parte}` : '';
      if (dif >= 10 && c.pct_registros >= 1.5 * c.pct_programa) add('vies', `${c.nome} aparece mais do que o peso no programa`, `${c.pct_registros}% do que você registrou${onde}, contra ${c.pct_programa}% das técnicas do programa${onde}.`);
      if ((dif <= -10 && c.pct_registros <= 0.5 * c.pct_programa) || (dif <= -5 && c.pct_registros <= c.pct_programa / 3)) add('vies', `${c.nome} aparece menos do que o peso no programa`, `${c.pct_registros}% do que você registrou${onde}, contra ${c.pct_programa}% das técnicas do programa${onde}.`);
    }
    const usadas = tecnicas.filter((t) => t.vezes).sort((a, b) => b.vezes - a.vezes);
    const top = usadas.slice(0, 5);
    const conc = pct(top.reduce((s, t) => s + t.vezes, 0), i.total_registros);
    if (usadas.length > 10 && conc >= 50) add('vies', `5 técnicas concentram ${conc}% dos registros`, lista(top.map((t) => `${t.nome} (${t.vezes}×)`), 5));
    const nv = niveis.turma + niveis.revisao + niveis.avancado;
    if (nv && pct(niveis.avancado, nv) >= 25) add('vies', `${pct(niveis.avancado, nv)}% do conteúdo está acima da faixa dos presentes`, 'Confira se a base do nível atual não está ficando para trás.');
    if (nv && pct(niveis.revisao, nv) >= 50) add('vies', `${pct(niveis.revisao, nv)}% do conteúdo é revisão de faixas anteriores`, 'O programa da faixa atual dos alunos está com menos espaço.');
  }

  const semRegistro = turmas.filter((t) => t.realizadas >= 3 && !t.registradas);
  if (semRegistro.length) add('dados', `${semRegistro.length} turma(s) sem nenhuma técnica registrada`, lista(semRegistro.map((t) => t.nome)));
  const comp = turmas.filter((t) => t.registradas >= MIN_AULAS_ANALISE && t.cobertura != null).sort((a, b) => a.cobertura - b.cobertura);
  if (comp.length > 1 && comp[comp.length - 1].cobertura - comp[0].cobertura >= 25) {
    const [pior, melhor] = [comp[0], comp[comp.length - 1]];
    add('vies', 'As turmas estão em ritmos diferentes', `${melhor.nome} viu ${melhor.cobertura}% do próprio programa; ${pior.nome}, ${pior.cobertura}%.`);
  }
  const ativos = alunos.filter((a) => a.presencas_registradas > 0 && a.cobertura != null);
  const media = ativos.length ? ativos.reduce((s, a) => s + a.cobertura, 0) / ativos.length : 0;
  const atras = ativos.filter((a) => a.cobertura < media / 2).sort((a, b) => a.cobertura - b.cobertura);
  if (atras.length) add('lacuna', `${atras.length} aluno(s) viram menos da metade da média do grupo`, lista(atras.map((a) => `${a.nome} (${a.cobertura}%)`)));

  if (!out.length) add('ok', 'Nenhum desequilíbrio relevante neste recorte', 'Conteúdo distribuído de acordo com o programa dos seus alunos.');
  return out;
}

module.exports = { periodoDoCiclo, faixaNaData, nivelDaTecnica, tecnicasValidas, analisar };
