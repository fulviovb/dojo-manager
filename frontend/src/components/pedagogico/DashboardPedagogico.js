import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { AmostraFaixa } from '../../utils/faixaCores';
import { useOrdenacao, CabecalhoOrdenavel } from '../TabelaOrdenavel';
import { btnLink, cardEstilo, estiloInput, formatarData, mensagemErro, porCategoria, rotuloCategoria, PARTES, tdEstilo, thEstilo, corCalor, LegendaCalor } from './comum';

// Cores de série (paleta validada da skill dataviz, ordem fixa).
const AZUL = '#257de0'; const LARANJA = '#f47230'; const VERDE_AGUA = '#00b894'; const NEUTRO = '#d3d8de';
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const rotuloMes = (m) => `${MESES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const VAZIO = { periodo: 'ciclo', inicio: '', fim: '', turma_id: '', aluno_id: '', faixa_id: '', tecnica_id: '', parte: '', categoria: '' };

function limites(f, ciclo) {
  const hoje = new Date(); const ano = hoje.getFullYear();
  const atras = (n) => { const d = new Date(); d.setDate(d.getDate() - n + 1); return iso(d); };
  if (f.periodo === '30' || f.periodo === '90') return { inicio: atras(Number(f.periodo)), fim: iso(hoje) };
  if (f.periodo === 'ano') return { inicio: `${ano}-01-01`, fim: iso(hoje) };
  if (f.periodo === 'anterior') return { inicio: `${ano - 1}-01-01`, fim: `${ano - 1}-12-31` };
  if (f.periodo === 'livre') return { inicio: f.inicio, fim: f.fim };
  return { inicio: ciclo.inicio, fim: iso(hoje) };
}

function Cartao({ titulo, nota, acoes, children }) {
  return (
    <section style={{ ...cardEstilo, padding: 16, marginBottom: 16, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>{titulo}</h3>{acoes}
      </div>
      {nota && <p style={{ margin: '4px 0 12px', fontSize: 12, color: '#666', maxWidth: 760 }}>{nota}</p>}
      {children}
    </section>
  );
}
const Chave = ({ cor, children }) => <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#444' }}><span style={{ width: 11, height: 11, borderRadius: 2, background: cor }} />{children}</span>;

function Indicador({ titulo, valor, detalhe }) {
  return (
    <div style={{ ...cardEstilo, padding: '12px 14px' }}>
      <div style={{ fontSize: 12, color: '#555' }}>{titulo}</div>
      <div style={{ fontSize: 25, fontWeight: 700, color: '#1e2a38', margin: '2px 0' }}>{valor}</div>
      <div style={{ fontSize: 12, color: '#666' }}>{detalhe}</div>
    </div>
  );
}

const TIPOS = {
  lacuna: { rotulo: 'Lacuna', icone: '○', cor: '#a63a00' }, vies: { rotulo: 'Viés', icone: '⇅', cor: '#1757ac' },
  dados: { rotulo: 'Registro', icone: 'ℹ', cor: '#555' }, ok: { rotulo: 'Tudo certo', icone: '✓', cor: '#006c10' },
};
function Alertas({ alertas }) {
  return (
    <Cartao titulo="Vieses e lacunas encontrados">
      {alertas.map((a, i) => {
        const t = TIPOS[a.tipo];
        return (
          <div key={i} style={{ display: 'flex', gap: 12, borderTop: '1px solid #f0f0f0', padding: '10px 0', fontSize: 13, marginTop: i ? 0 : 10 }}>
            <span style={{ color: t.cor, fontWeight: 700, width: 82, flexShrink: 0 }}>{t.icone} {t.rotulo}</span>
            <span style={{ minWidth: 0 }}><strong>{a.titulo}</strong><br /><span style={{ color: '#555' }}>{a.detalhe}</span></span>
          </div>
        );
      })}
    </Cartao>
  );
}

// Equilíbrio entre as três partes do programa de Karatê.
function Partes({ partes }) {
  return (
    <Cartao titulo="KIHON, KATA e KUMITE nas suas aulas" nota="Em quantas das aulas registradas cada parte apareceu. Uma aula pode ter as três.">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20 }}>
        {partes.map((p) => (
          <div key={p.nome}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><strong style={{ fontSize: 13 }}>{p.nome}</strong><span style={{ fontSize: 22, fontWeight: 700, color: '#1e2a38' }}>{p.pct_aulas ?? 0}%</span></div>
            <div style={{ height: 10, margin: '4px 0', background: '#f1f3f5' }}><div style={{ width: `${p.pct_aulas || 0}%`, height: '100%', background: AZUL, borderRadius: '0 4px 4px 0' }} /></div>
            <div style={{ fontSize: 12, color: '#555' }}>{p.aulas} aula(s) · {p.dadas} de {p.no_programa} do programa já dadas</div>
          </div>
        ))}
      </div>
    </Cartao>
  );
}

function BarrasCategorias({ categorias: todas }) {
  // Com as três partes, só o KIHON tem categorias para comparar entre si.
  const noKihon = todas.some((c) => c.parte === 'KIHON');
  const categorias = todas.filter((c) => !noKihon || c.parte === 'KIHON');
  const max = Math.max(1, ...categorias.flatMap((c) => [c.pct_registros || 0, c.pct_programa || 0]));
  const barra = (v, cor) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 13 }}>
      <div style={{ width: `${((v || 0) / max) * 82}%`, minWidth: v ? 2 : 0, height: 10, background: cor, borderRadius: '0 4px 4px 0' }} />
      <span style={{ fontSize: 11, color: '#444' }}>{v ?? 0}%</span>
    </div>
  );
  return (
    <Cartao titulo={noKihon ? 'Dentro do KIHON: o que você ensina × o que o programa pede' : 'O que você ensina × o que o programa pede'}
      nota="Se a barra azul passa muito da laranja, a categoria está tomando espaço das outras. Se fica muito abaixo, está em falta.">
      <div style={{ display: 'flex', gap: 14, marginBottom: 10 }}><Chave cor={AZUL}>do que foi registrado</Chave><Chave cor={LARANJA}>das técnicas do programa dos alunos</Chave></div>
      {categorias.map((c) => (
        <div key={c.nome} title={`${c.nome}: apareceu em ${c.aulas} aula(s) (${c.pct_aulas ?? 0}% das registradas); ${c.dadas} de ${c.no_programa} técnicas do programa já dadas`}
          style={{ display: 'grid', gridTemplateColumns: 'minmax(100px, 34%) 1fr', gap: 10, alignItems: 'center', padding: '5px 0' }}>
          <span style={{ fontSize: 12 }}>{c.nome}<br /><span style={{ color: '#666', fontSize: 11 }}>em {c.pct_aulas ?? 0}% das aulas</span></span>
          <div>{barra(c.pct_registros, AZUL)}{barra(c.pct_programa, LARANJA)}</div>
        </div>
      ))}
    </Cartao>
  );
}

function BarrasMeses({ meses }) {
  const max = Math.max(1, ...meses.map((m) => m.realizadas));
  return (
    <Cartao titulo="Aulas por mês" nota="Aulas com presença. A parte cinza não tem técnicas registradas.">
      <div style={{ display: 'flex', gap: 14, marginBottom: 10 }}><Chave cor={AZUL}>com técnicas</Chave><Chave cor={NEUTRO}>sem técnicas</Chave></div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, minWidth: meses.length * 34 }}>
          {meses.map((m) => (
            <div key={m.mes} title={`${rotuloMes(m.mes)}: ${m.registradas} de ${m.realizadas} aulas com técnicas`} style={{ flex: 1, textAlign: 'center', maxWidth: 60 }}>
              <div style={{ fontSize: 11, color: '#444' }}>{m.registradas}/{m.realizadas}</div>
              <div style={{ height: 130, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2, padding: '0 15%' }}>
                <div style={{ height: `${((m.realizadas - m.registradas) / max) * 100}%`, background: NEUTRO, borderRadius: '4px 4px 0 0' }} />
                <div style={{ height: `${(m.registradas / max) * 100}%`, background: AZUL, borderRadius: m.registradas === m.realizadas ? '4px 4px 0 0' : 0 }} />
              </div>
              <div style={{ fontSize: 11, color: '#555', borderTop: '1px solid #ccc', paddingTop: 3 }}>{rotuloMes(m.mes)}</div>
            </div>
          ))}
        </div>
      </div>
    </Cartao>
  );
}

function Niveis({ niveis }) {
  const itens = [['Nível da faixa dos presentes', niveis.turma, AZUL], ['Revisão de faixas anteriores', niveis.revisao, LARANJA], ['Acima da faixa dos presentes', niveis.avancado, VERDE_AGUA]];
  const total = itens.reduce((s, x) => s + x[1], 0);
  return (
    <Cartao titulo="Nível do conteúdo dado" nota="Cada técnica registrada, comparada com a faixa que os presentes tinham no dia.">
      {!total && <p style={{ fontSize: 13, color: '#666' }}>Sem registros no período.</p>}
      {total > 0 && itens.map(([nome, v, cor]) => (
        <div key={nome} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span>{nome}</span><strong>{Math.round((v / total) * 100)}% ({v})</strong></div>
          <div style={{ height: 10, marginTop: 3, background: '#f1f3f5' }}><div style={{ width: `${(v / total) * 100}%`, height: '100%', background: cor, borderRadius: '0 4px 4px 0' }} /></div>
        </div>
      ))}
    </Cartao>
  );
}

function MapaCalor({ dados, onTecnica }) {
  const [eixo, setEixo] = useState('mes');
  const [soLacunas, setSoLacunas] = useState(false);
  const idsLacuna = useMemo(() => new Set(dados.lacunas.map((t) => t.id)), [dados]);
  const turmas = dados.turmas.filter((t) => t.realizadas);
  const colunas = eixo === 'mes' ? dados.meses.map((m) => ({ id: m.mes, rotulo: rotuloMes(m.mes), titulo: rotuloMes(m.mes) }))
    : turmas.map((t) => ({ id: t.id, rotulo: t.nome, titulo: t.nome }));
  const campo = eixo === 'mes' ? 'por_mes' : 'por_turma';
  const linhas = dados.tecnicas.filter((t) => !soLacunas || idsLacuna.has(t.id));
  const max = Math.max(0, ...dados.tecnicas.flatMap((t) => Object.values(t[campo])));
  const maxTotal = Math.max(0, ...dados.tecnicas.map((t) => t.vezes));
  const fixa = { position: 'sticky', left: 0, background: '#fff', zIndex: 1 };
  return (
    <Cartao titulo="Mapa de calor das técnicas" nota="Quantas vezes cada técnica foi dada. Clique no nome para ver só ela."
      acoes={(
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: 13 }}><input type="checkbox" checked={soLacunas} onChange={(e) => setSoLacunas(e.target.checked)} /> Só lacunas</label>
          <select value={eixo} onChange={(e) => setEixo(e.target.value)} aria-label="Colunas do mapa de calor" style={{ ...estiloInput, padding: '6px 8px' }}><option value="mes">Por mês</option><option value="turma">Por turma</option></select>
          <LegendaCalor maximo={max} />
        </div>
      )}>
      <div style={{ overflow: 'auto', maxHeight: 620 }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 2, fontSize: 12, width: '100%' }}>
          <thead><tr>
            <th style={{ ...fixa, top: 0, zIndex: 3, textAlign: 'left', minWidth: 170 }}>Técnica</th>
            <th style={{ position: 'sticky', top: 0, background: '#fff', zIndex: 2, padding: '0 6px' }}>Total</th>
            {colunas.map((c) => <th key={c.id} title={c.titulo} style={{ position: 'sticky', top: 0, background: '#fff', zIndex: 2, fontWeight: 600, minWidth: eixo === 'mes' ? 40 : 90, maxWidth: 120, verticalAlign: 'bottom', fontSize: 11 }}>{c.rotulo}</th>)}
          </tr></thead>
          <tbody>
            {porCategoria(linhas).map(([cat, ts]) => (
              <React.Fragment key={cat}>
                <tr><th style={{ ...fixa, textAlign: 'left', paddingTop: 10, color: '#555' }}>{cat}</th><td colSpan={colunas.length + 1} /></tr>
                {ts.map((t) => (
                  <tr key={t.id}>
                    <td style={{ ...fixa, maxWidth: 320 }}><button onClick={() => onTecnica(t.id)} style={{ ...btnLink, fontSize: 12, textAlign: 'left' }}>{t.nome}</button>{!t.ativa && ' (desativada)'}</td>
                    {[{ id: '_t', titulo: 'Total', v: t.vezes, m: maxTotal }, ...colunas.map((c) => ({ ...c, v: t[campo][c.id] || 0, m: max }))].map((c) => (
                      <td key={c.id} title={`${t.nome}\n${c.titulo}: ${c.v}×`}
                        style={{ ...(c.id === '_t' ? { background: '#f1f3f5', color: '#222', fontWeight: 700 } : corCalor(c.v, c.m)), textAlign: 'center', height: 24, borderRadius: 2, border: c.v || c.id === '_t' ? 'none' : '1px dashed #ddd', boxSizing: 'border-box' }}>{c.v || (c.id === '_t' ? 0 : '')}</td>
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {linhas.length === 0 && <p style={{ fontSize: 13, color: '#555' }}>Nenhuma lacuna neste recorte.</p>}
      </div>
    </Cartao>
  );
}

function Tabela({ colunas, linhas, inicial, celulas, vazio, limite = 15 }) {
  const { ordenados, ordem, ordenarPor } = useOrdenacao(linhas, colunas, inicial);
  const [tudo, setTudo] = useState(false);
  const vis = tudo ? ordenados : ordenados.slice(0, limite);
  if (!linhas.length) return <p style={{ fontSize: 13, color: '#555' }}>{vazio}</p>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><CabecalhoOrdenavel colunas={colunas} ordem={ordem} onOrdenar={ordenarPor} estiloTh={thEstilo} /></thead>
        <tbody>{vis.map((l) => <tr key={l.id} style={{ borderTop: '1px solid #f0f0f0' }}>{celulas(l).map((c, i) => <td key={i} style={tdEstilo}>{c}</td>)}</tr>)}</tbody>
      </table>
      {ordenados.length > limite && <button onClick={() => setTudo(!tudo)} style={{ ...btnLink, padding: 10 }}>{tudo ? 'Mostrar menos' : `Mostrar todos (${ordenados.length})`}</button>}
    </div>
  );
}

const Cobertura = ({ valor, dado, total }) => (valor == null ? <span style={{ color: '#666' }}>sem programa cadastrado</span> : (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
    <span style={{ width: 90, height: 8, background: '#e6eaee', display: 'inline-block' }}><span style={{ display: 'block', width: `${valor}%`, height: '100%', background: AZUL }} /></span>
    {valor}% <span style={{ color: '#666' }}>({dado}/{total})</span>
  </span>
));

const COL_LACUNAS = [
  { rotulo: 'Técnica', valor: (t) => t.nome }, { rotulo: 'Categoria', valor: rotuloCategoria },
  { rotulo: 'Situação', valor: (t) => (t.vezes ? t.dias_sem : 99999) }, { rotulo: 'Alunos no nível', valor: (t) => t.alunos_no_nivel }, { rotulo: 'Nunca viram', valor: (t) => t.alunos_nunca_viram },
];
const COL_TURMAS = [
  { rotulo: 'Turma', valor: (t) => t.nome }, { rotulo: 'Alunos', valor: (t) => t.alunos }, { rotulo: 'Aulas registradas', valor: (t) => t.registradas },
  { rotulo: 'Técnicas por aula', valor: (t) => t.media_por_aula }, { rotulo: 'Programa já dado', valor: (t) => t.cobertura },
];

export default function DashboardPedagogico({ catalogo, onVerAluno }) {
  const { arte, turmas, alunos, faixas, tecnicas, ciclo } = catalogo;
  const [f, setF] = useState(VAZIO);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const mudar = (campo) => (e) => setF((v) => ({ ...v, [campo]: e.target.value, ...(campo === 'categoria' ? { tecnica_id: '' } : campo === 'parte' ? { tecnica_id: '', categoria: '' } : {}) }));
  const { inicio, fim } = limites(f, ciclo);

  useEffect(() => {
    if (!inicio || !fim) return undefined;
    let atual = true; // descarta resposta de filtro antigo
    setCarregando(true); setErro('');
    const params = { arte_marcial_id: arte.id, inicio, fim };
    ['turma_id', 'aluno_id', 'faixa_id', 'tecnica_id', 'parte', 'categoria'].forEach((c) => { if (f[c]) params[c] = f[c]; });
    axios.get('/pedagogico/dashboard', { params })
      .then((r) => { if (atual) setDados(r.data); })
      .catch((e) => { if (atual) setErro(mensagemErro(e, 'Não foi possível carregar o dashboard')); })
      .finally(() => { if (atual) setCarregando(false); });
    return () => { atual = false; };
  }, [arte.id, inicio, fim, f.turma_id, f.aluno_id, f.faixa_id, f.tecnica_id, f.parte, f.categoria]); // eslint-disable-line react-hooks/exhaustive-deps

  const nomeFaixa = (id) => faixas.find((x) => x.id === id);
  const colAlunos = [
    { rotulo: 'Aluno', valor: (a) => a.nome }, { rotulo: 'Faixa', valor: (a) => nomeFaixa(a.faixa_id)?.ordem }, { rotulo: 'Presenças', valor: (a) => a.presencas },
    { rotulo: 'Com técnicas', valor: (a) => a.presencas_registradas }, { rotulo: 'Programa da faixa já visto', valor: (a) => a.cobertura }, { rotulo: 'Ainda não viu', valor: (a) => a.faltam.length },
  ];
  const seletor = (rot, campo, opcoes) => (
    <label style={{ fontSize: 12, color: '#555', flex: '1 1 150px', minWidth: 0 }}>{rot}
      <select value={f[campo]} onChange={mudar(campo)} style={{ ...estiloInput, display: 'block', width: '100%', marginTop: 3 }}>{opcoes}</select>
    </label>
  );
  const temPartes = tecnicas.some((t) => t.parte);
  const doFiltro = tecnicas.filter((t) => !f.parte || t.parte === f.parte);
  const i = dados?.indicadores;
  const ativos = Object.keys(VAZIO).some((k) => f[k] !== VAZIO[k]);

  return (
    <div>
      <div style={{ ...cardEstilo, padding: 14, marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          {seletor('Período', 'periodo', <>
            <option value="ciclo">Contagem atual</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option>
            <option value="ano">Ano corrente inteiro</option><option value="anterior">Ano anterior</option><option value="livre">Escolher datas</option></>)}
          {seletor('Turma', 'turma_id', <><option value="">Todas</option>{turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}{t.ativa || t.tipo !== 'regular' ? '' : ' (inativa)'}</option>)}</>)}
          {seletor('Aluno', 'aluno_id', <><option value="">Todos</option>{alunos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</>)}
          {seletor('Faixa', 'faixa_id', <><option value="">Todas</option>{faixas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</>)}
          {temPartes && seletor('Parte', 'parte', <><option value="">Todas</option>{PARTES.map((p) => <option key={p} value={p}>{p}</option>)}</>)}
          {seletor('Categoria', 'categoria', <><option value="">Todas</option>{porCategoria(doFiltro).map(([c, ts]) => <option key={c} value={ts[0].categoria}>{c}</option>)}</>)}
          {seletor('Técnica', 'tecnica_id', <><option value="">Todas</option>{porCategoria(doFiltro.filter((t) => !f.categoria || t.categoria === f.categoria)).map(([c, ts]) => <optgroup key={c} label={c}>{ts.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</optgroup>)}</>)}
        </div>
        {f.periodo === 'livre' && (
          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12, color: '#555' }}>De <input type="date" value={f.inicio} onChange={mudar('inicio')} style={estiloInput} /></label>
            <label style={{ fontSize: 12, color: '#555' }}>até <input type="date" value={f.fim} onChange={mudar('fim')} style={estiloInput} /></label>
          </div>
        )}
        {ativos && <button onClick={() => setF(VAZIO)} style={{ ...btnLink, marginTop: 10 }}>Limpar filtros</button>}
        {(f.aluno_id || f.faixa_id) && (
          <p style={{ fontSize: 12, color: '#555', margin: '8px 0 0' }}>
            {f.aluno_id && 'Mostrando só as aulas em que o aluno esteve presente. '}
            {f.faixa_id && 'Mostrando as aulas com algum presente que tinha essa faixa no dia; a comparação é com o programa dela.'}
          </p>
        )}
      </div>

      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}
      {!dados && carregando && <p style={{ color: '#555' }}>Carregando...</p>}
      {dados && (
        <div aria-busy={carregando} style={{ opacity: carregando ? 0.55 : 1 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 12, marginBottom: 16 }}>
            <Indicador titulo="Aulas com técnicas" valor={i.aulas_registradas} detalhe={i.primeiro_registro ? `de ${i.aulas_desde_primeiro} desde ${formatarData(i.primeiro_registro)}` : `de ${i.aulas_realizadas} aulas no período`} />
            <Indicador titulo="Programa já dado" valor={i.cobertura == null ? '—' : `${i.cobertura}%`} detalhe={`${i.tecnicas_programa_dadas} de ${i.tecnicas_programa} técnicas`} />
            <Indicador titulo="Nunca dadas" valor={i.nunca_dadas} detalhe="do nível dos seus alunos" />
            <Indicador titulo="Esquecidas" valor={i.esquecidas} detalhe="sem aparecer há 45 dias ou mais" />
            <Indicador titulo="Técnicas por aula" valor={i.media_por_aula == null ? '—' : String(i.media_por_aula).replace('.', ',')} detalhe="média das aulas registradas" />
            <Indicador titulo="Alunos" valor={i.alunos} detalhe="matriculados neste recorte" />
          </div>
          <Alertas alertas={dados.alertas} />
          {dados.partes.length > 0 && <Partes partes={dados.partes} />}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', columnGap: 16, alignItems: 'start' }}>
            <BarrasCategorias categorias={dados.categorias} />
            <div style={{ minWidth: 0 }}><BarrasMeses meses={dados.meses} />{tecnicas.some((t) => t.faixas.length) && <Niveis niveis={dados.niveis} />}</div>
          </div>
          <MapaCalor dados={dados} onTecnica={(id) => setF((v) => ({ ...v, tecnica_id: id, parte: '', categoria: '' }))} />
          <Cartao titulo="Técnicas para retomar" nota="Do programa da faixa atual dos alunos: nunca dadas no período ou sem aparecer há 45 dias ou mais. As que atingem mais alunos vêm primeiro.">
            <Tabela colunas={COL_LACUNAS} linhas={dados.lacunas} vazio="Nenhuma técnica pendente neste recorte."
              celulas={(t) => [t.nome, rotuloCategoria(t), t.vezes ? `${t.vezes}×, há ${t.dias_sem} dias` : <strong>Nunca dada</strong>, t.alunos_no_nivel, t.alunos_nunca_viram]} />
          </Cartao>
          <Cartao titulo="Turmas" nota="Programa já dado: das técnicas das faixas matriculadas na turma, quantas já apareceram nas aulas dela.">
            <Tabela colunas={COL_TURMAS} linhas={dados.turmas} inicial={{ coluna: 'Programa já dado' }} vazio="Nenhuma turma neste recorte."
              celulas={(t) => [<button style={{ ...btnLink, textAlign: 'left' }} onClick={() => setF((v) => ({ ...v, turma_id: t.id }))}>{t.nome}</button>, t.alunos, `${t.registradas} de ${t.realizadas}`,
                t.media_por_aula == null ? '—' : String(t.media_por_aula).replace('.', ','), <Cobertura valor={t.cobertura} dado={t.programa_dado} total={t.programa} />]} />
          </Cartao>
          <Cartao titulo="Alunos" nota="Considera a faixa atual e só as aulas em que o aluno esteve presente. Em aula por graduação, conta apenas o que era da faixa dele no dia. Quem trocou de faixa há pouco começa com número baixo.">
            <Tabela colunas={colAlunos} linhas={dados.alunos} inicial={{ coluna: 'Programa da faixa já visto' }} vazio="Nenhum aluno matriculado neste recorte."
              celulas={(a) => [<button style={{ ...btnLink, textAlign: 'left' }} onClick={() => onVerAluno?.(a.id)}>{a.nome}</button>,
                nomeFaixa(a.faixa_id) ? <span style={{ whiteSpace: 'nowrap' }}><AmostraFaixa faixa={nomeFaixa(a.faixa_id)} /> {nomeFaixa(a.faixa_id).nome}</span> : '—', a.presencas, a.presencas_registradas,
                <Cobertura valor={a.cobertura} dado={a.visto} total={a.programa} />,
                a.faltam.length ? <details><summary style={{ cursor: 'pointer' }}>{a.faltam.length} técnica(s)</summary><ul style={{ margin: '6px 0', paddingLeft: 18 }}>{a.faltam.map((n) => <li key={n}>{n}</li>)}</ul></details> : '—']} />
          </Cartao>
        </div>
      )}
    </div>
  );
}
