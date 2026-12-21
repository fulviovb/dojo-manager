import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { AmostraFaixa } from '../../utils/faixaCores';
import {
  btnClaro, btnLink, cardEstilo, estiloInput, formatarData, mensagemErro, porCategoria, rotuloCategoria, semAcento, PARTES,
  corCalor, LegendaCalor, FaixasDaTecnica, ModalBloco, ModalTecnica,
} from './comum';

// Técnicas dadas numa aula (dentro da chamada). Cada toque salva na hora; os
// pedidos saem em fila, então cliques rápidos nunca chegam fora de ordem.

const GRUPOS = [
  { id: 'turma', titulo: 'Do nível da turma', niveis: ['turma', 'livre'], aberto: true },
  { id: 'revisao', titulo: 'Base e revisão', niveis: ['revisao'], aberto: false },
  { id: 'avancado', titulo: 'Avançadas para esta turma', niveis: ['avancado'], aberto: false },
];

function CartaoTecnica({ t, faixas, marcada, campo, maximo, onAlternar }) {
  const vezes = t[campo];
  const cor = corCalor(vezes, maximo);
  return (
    <button onClick={() => onAlternar(t.id)} aria-pressed={marcada}
      title={`${t.nome}\n${t.vezes_turma}× nesta turma${t.ultima_turma ? ` (última em ${formatarData(t.ultima_turma)})` : ''} · ${t.vezes_total}× em todas as turmas`}
      style={{
        ...cor, display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', padding: '8px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 13, minHeight: 44, width: '100%',
        border: vezes ? '1px solid transparent' : '1px dashed #999',
        boxShadow: marcada ? '0 0 0 2px #fff, 0 0 0 4px #1e2a38' : 'none',
      }}>
      <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 4, flexShrink: 0, background: marcada ? '#1e2a38' : '#fff', border: '1px solid #1e2a38', color: '#fff', fontSize: 12, lineHeight: '17px', textAlign: 'center' }}>{marcada ? '✓' : ''}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        {t.nome}
        <span style={{ display: 'block', marginTop: 3 }}><FaixasDaTecnica ids={t.faixas} faixas={faixas} /></span>
      </span>
      <strong style={{ fontSize: 13 }}>{vezes}×</strong>
    </button>
  );
}

export default function TecnicasAula({ aulaId, semCartao }) {
  const [dados, setDados] = useState(null);
  const [marcadas, setMarcadas] = useState([]);
  const [busca, setBusca] = useState('');
  const [parte, setParte] = useState('');
  const [campo, setCampo] = useState('vezes_turma');
  const [abertos, setAbertos] = useState(() => Object.fromEntries(GRUPOS.map((g) => [g.id, g.aberto])));
  const [pendentes, setPendentes] = useState(0);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState(null); // { texto, ids } — última inclusão em lote
  const [modal, setModal] = useState(null); // 'tecnica' | 'bloco'
  const fila = useRef(Promise.resolve());

  const carregar = useCallback(() => axios.get(`/pedagogico/aulas/${aulaId}`)
    .then((r) => { setDados(r.data); setMarcadas(r.data.selecionadas); })
    .catch((e) => setErro(mensagemErro(e, 'Não foi possível carregar as técnicas'))), [aulaId]);
  useEffect(() => { carregar(); }, [carregar]);

  if (!dados) return <div style={semCartao ? {} : { ...cardEstilo, padding: 16, marginTop: 16 }}><span style={{ fontSize: 13, color: '#666' }}>{erro || 'Carregando técnicas...'}</span></div>;

  const { tecnicas, faixas, blocos } = dados;

  const alterar = (adicionar, remover) => {
    setErro('');
    setMarcadas((v) => [...v.filter((id) => !remover.includes(id)), ...adicionar.filter((id) => !v.includes(id))]);
    const delta = (id) => (adicionar.includes(id) ? 1 : 0) - (remover.includes(id) ? 1 : 0);
    setDados((d) => ({ ...d, tecnicas: d.tecnicas.map((t) => (delta(t.id) ? { ...t, vezes_turma: t.vezes_turma + delta(t.id), vezes_total: t.vezes_total + delta(t.id) } : t)) }));
    setPendentes((n) => n + 1);
    fila.current = fila.current
      .then(() => axios.put(`/pedagogico/aulas/${aulaId}`, { adicionar, remover }))
      .catch(async (e) => { await carregar(); setErro(`${mensagemErro(e, 'Falha ao salvar')}. A lista voltou ao que está gravado; marque de novo.`); })
      .finally(() => setPendentes((n) => n - 1));
  };
  const alternar = (id) => { setAviso(null); if (marcadas.includes(id)) alterar([], [id]); else alterar([id], []); };
  const incluirBloco = (b) => {
    const ativos = b.tecnica_ids.filter((id) => tecnicas.some((t) => t.id === id));
    const novos = ativos.filter((id) => !marcadas.includes(id));
    if (novos.length) alterar(novos, []);
    setAviso({ texto: novos.length ? `${b.nome}: ${novos.length} técnica(s) incluída(s). Remova acima o que não aplicou.` : `Todas as técnicas de ${b.nome} já estavam na aula.`, ids: novos });
  };

  const maximo = Math.max(0, ...tecnicas.map((t) => t[campo]));
  const filtro = semAcento(busca.trim());
  const visiveis = tecnicas.filter((t) => (!parte || t.parte === parte) && (!filtro || semAcento(`${t.nome} ${rotuloCategoria(t)}`).includes(filtro)));
  const temPartes = tecnicas.some((t) => t.parte);
  const naTurma = new Set(dados.faixas_turma.map((f) => f.id));
  // Um bloco pode servir a mais de uma faixa (KIHON Roxa e Marrom): faixa sem
  // bloco próprio acompanha o bloco da faixa logo abaixo, se treina o KIHON dele.
  const comBloco = new Set(blocos.map((b) => b.faixa_id).filter(Boolean));
  const grupoDe = (faixaId) => {
    const i = faixas.findIndex((f) => f.id === faixaId);
    if (i < 0) return [];
    const kihon = tecnicas.filter((t) => blocos.some((b) => b.faixa_id === faixaId && b.tecnica_ids.includes(t.id)));
    const grupo = [faixas[i]];
    for (const f of faixas.slice(i + 1)) {
      if (comBloco.has(f.id) || !kihon.some((t) => t.faixas.includes(f.id))) break;
      grupo.push(f);
    }
    return grupo;
  };
  const grupoNaTurma = (faixaId) => grupoDe(faixaId).some((f) => naTurma.has(f.id));
  const blocosOrdenados = [...blocos].sort((a, b) => (grupoNaTurma(b.faixa_id) ? 1 : 0) - (grupoNaTurma(a.faixa_id) ? 1 : 0) || a.ordem - b.ordem);
  // Karatê: uma linha por programa de faixa, com as três partes lado a lado.
  const programas = temPartes ? faixas.map((f) => ({
    faixa: f, grupo: grupoDe(f.id), blocos: blocosOrdenados.filter((b) => b.faixa_id === f.id),
    itens: ['KATA', 'KUMITE'].flatMap((p) => tecnicas.filter((t) => t.parte === p && grupoDe(f.id).some((g) => t.faixas.includes(g.id)))),
  })).filter((p) => p.blocos.length).sort((a, b) => (grupoNaTurma(b.faixa.id) ? 1 : 0) - (grupoNaTurma(a.faixa.id) ? 1 : 0)) : [];
  const blocosSoltos = temPartes ? blocosOrdenados.filter((b) => !b.faixa_id) : blocosOrdenados;
  const botaoBloco = (b) => {
    const completo = b.tecnica_ids.length > 0 && b.tecnica_ids.every((id) => marcadas.includes(id));
    const faixa = faixas.find((f) => f.id === b.faixa_id);
    return (
      <button key={b.id} onClick={() => incluirBloco(b)} title={b.descricao || ''}
        style={{ ...btnClaro, display: 'inline-flex', alignItems: 'center', gap: 6, background: completo ? '#e8f5e9' : '#fff', fontWeight: grupoNaTurma(b.faixa_id) ? 700 : 400 }}>
        {completo ? '✓' : '+'} {faixa && <AmostraFaixa faixa={faixa} />} {b.nome} ({b.tecnica_ids.length})
      </button>
    );
  };
  const selecionadas = tecnicas.filter((t) => marcadas.includes(t.id));

  return (
    <div style={semCartao ? {} : { ...cardEstilo, padding: 16, marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong style={{ fontSize: 14 }}>🥋 Técnicas da aula ({selecionadas.length})</strong>
        <span role="status" style={{ fontSize: 12, color: '#555' }}>{pendentes > 0 ? 'Salvando...' : selecionadas.length > 0 ? '✓ Salvo' : ''}</span>
      </div>
      {dados.faixas_turma.length > 0 && (
        <div style={{ fontSize: 12, color: '#555', marginTop: 6, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          Faixas da turma: {dados.faixas_turma.map((f) => <span key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><AmostraFaixa faixa={f} /> {f.nome} ({f.alunos})</span>)}
        </div>
      )}
      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}

      {selecionadas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0' }}>
          {selecionadas.map((t) => (
            <span key={t.id} style={{ display: 'inline-flex', alignItems: 'center', background: '#1e2a38', color: '#fff', borderRadius: 4, fontSize: 12, paddingLeft: 10 }}>
              {t.nome}
              <button onClick={() => alternar(t.id)} aria-label={`Remover ${t.nome}`} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '7px 10px', fontSize: 13 }}>✕</button>
            </span>
          ))}
        </div>
      )}

      <div style={{ margin: '14px 0 6px', fontSize: 13, fontWeight: 700 }}>{temPartes ? 'Programa de cada faixa: KIHON, KATA e KUMITE' : 'Incluir um bloco inteiro'}</div>
      {programas.map((p) => (
        <div key={p.faixa.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '6px 0', borderTop: '1px solid #f0f0f0' }}>
          {p.blocos.map(botaoBloco)}
          {p.itens.map((t) => {
            const marcada = marcadas.includes(t.id);
            return (
              <button key={t.id} onClick={() => alternar(t.id)} aria-pressed={marcada} style={{ ...btnClaro, background: marcada ? '#e8f5e9' : '#fff' }}>
                {marcada ? '✓' : '+'} <strong style={{ fontSize: 11 }}>{t.parte}</strong> {t.nome}
                {!p.grupo.every((g) => t.faixas.includes(g.id)) && <span style={{ marginLeft: 6 }}><FaixasDaTecnica ids={t.faixas} faixas={faixas} /></span>}
              </button>
            );
          })}
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {blocosSoltos.map(botaoBloco)}
        <button onClick={() => setModal('bloco')} style={{ ...btnLink, padding: '7px 8px' }}>
          {selecionadas.length ? 'Salvar a seleção como bloco' : 'Criar bloco'}
        </button>
      </div>
      {aviso && (
        <div role="status" style={{ fontSize: 13, marginTop: 8, background: '#f3f6fa', padding: '8px 10px', borderRadius: 4 }}>
          {aviso.texto} {aviso.ids.length > 0 && <button style={btnLink} onClick={() => { alterar([], aviso.ids); setAviso(null); }}>Desfazer</button>}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '18px 0 10px' }}>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar técnica..." aria-label="Buscar técnica" style={{ ...estiloInput, flex: '1 1 200px', maxWidth: 320 }} />
        <select value={campo} onChange={(e) => setCampo(e.target.value)} aria-label="Base do mapa de calor" style={estiloInput}>
          <option value="vezes_turma">Calor: esta turma</option>
          <option value="vezes_total">Calor: todas as turmas</option>
        </select>
        <LegendaCalor maximo={maximo} />
        <button onClick={() => setModal('tecnica')} style={{ ...btnClaro, marginLeft: 'auto' }}>+ Nova técnica</button>
      </div>
      {temPartes && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          {['', ...PARTES].map((p) => (
            <button key={p || 'todas'} onClick={() => setParte(p)} aria-pressed={parte === p}
              style={{ ...btnClaro, ...(parte === p ? { background: '#1e2a38', color: '#fff', borderColor: '#1e2a38' } : {}) }}>{p || 'Tudo'}</button>
          ))}
        </div>
      )}
      <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>Contagem desde {formatarData(dados.ciclo.inicio)}.</div>

      {GRUPOS.map((g) => {
        const itens = visiveis.filter((t) => g.niveis.includes(t.nivel));
        if (!itens.length) return null;
        const aberto = filtro ? true : abertos[g.id];
        return (
          <div key={g.id} style={{ borderTop: '1px solid #eee', padding: '4px 0' }}>
            <button onClick={() => setAbertos((v) => ({ ...v, [g.id]: !v[g.id] }))} aria-expanded={aberto}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700, padding: '10px 0', width: '100%', textAlign: 'left', color: '#1e2a38' }}>
              {aberto ? '▾' : '▸'} {g.titulo} ({itens.length})
            </button>
            {aberto && porCategoria(itens).map(([cat, ts]) => (
              <div key={cat} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, color: '#555', fontWeight: 700, marginBottom: 6 }}>{cat}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 270px), 1fr))', gap: 8 }}>
                  {[...ts].sort((a, b) => b.alunos_no_nivel - a.alunos_no_nivel || a.ordem - b.ordem).map((t) => (
                    <CartaoTecnica key={t.id} t={t} faixas={faixas} marcada={marcadas.includes(t.id)} campo={campo} maximo={maximo} onAlternar={alternar} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      })}
      {visiveis.length === 0 && (
        <p style={{ fontSize: 13, color: '#555' }}>
          {tecnicas.length ? 'Nenhuma técnica encontrada com essa busca.' : 'Esta modalidade ainda não tem técnicas cadastradas.'} Use “+ Nova técnica” para cadastrar.
        </p>
      )}

      {modal === 'tecnica' && (
        <ModalTecnica arteId={dados.arte.id} faixas={faixas} tecnicas={tecnicas}
          onFechar={() => setModal(null)}
          onSalvo={async (t) => { setModal(null); await fila.current; await carregar(); alterar([t.id], []); }} />
      )}
      {modal === 'bloco' && (
        <ModalBloco arteId={dados.arte.id} faixas={faixas} tecnicas={tecnicas} iniciais={marcadas}
          onFechar={() => setModal(null)} onSalvo={(b) => { setModal(null); setDados((d) => ({ ...d, blocos: [...d.blocos, b] })); }} />
      )}
    </div>
  );
}
