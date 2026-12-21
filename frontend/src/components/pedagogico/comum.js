import React, { useState } from 'react';
import axios from 'axios';
import { AmostraFaixa } from '../../utils/faixaCores';

// Peças compartilhadas do módulo Pedagógico (chamada, dashboard, catálogo).

export const estiloInput = { padding: '8px 10px', border: '1px solid #ddd', borderRadius: 4, fontSize: 14, boxSizing: 'border-box', background: '#fff', maxWidth: '100%' };
export const btnPrimario = { background: '#1e2a38', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 4, cursor: 'pointer', fontSize: 13 };
export const btnClaro = { background: '#fff', color: '#333', border: '1px solid #ddd', padding: '7px 14px', borderRadius: 4, cursor: 'pointer', fontSize: 13 };
export const btnLink = { background: 'none', border: 'none', color: '#1565c0', cursor: 'pointer', fontSize: 13, padding: 0 };
export const cardEstilo = { background: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' };
export const thEstilo = { padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: 0.4 };
export const tdEstilo = { padding: '8px 12px', fontSize: 13 };

export const formatarData = (d) => (d ? d.split('-').reverse().join('/') : '—');
export const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const mensagemErro = (e, padrao) => e.response?.data?.erro || padrao;

export const PARTES = ['KIHON', 'KATA', 'KUMITE'];
// "KIHON · Uke (defesas)"; em KATA e KUMITE a categoria só repetiria a parte.
export const rotuloCategoria = (t) => (!t.parte ? t.categoria : semAcento(t.categoria) === t.parte.toLowerCase() ? t.parte : `${t.parte} · ${t.categoria}`);

// Agrupa mantendo a ordem de aparição: [[rótulo, [itens]]]
export function porCategoria(itens) {
  const m = new Map();
  itens.forEach((t) => { const r = rotuloCategoria(t); if (!m.has(r)) m.set(r, []); m.get(r).push(t); });
  return [...m.entries()];
}

// ── Mapa de calor: um só matiz, claro → escuro; branco = nunca dada ─────────
const RAMPA = ['#fde6d8', '#fac9ae', '#f5a57b', '#e97f47', '#c45a20', '#8f3b0f'];
export function corCalor(vezes, maximo) {
  if (!vezes) return { background: '#fff', color: '#555' };
  const i = Math.max(0, Math.ceil((vezes / Math.max(maximo, 1)) * RAMPA.length) - 1);
  return { background: RAMPA[i], color: i >= 4 ? '#fff' : '#2b1a10' };
}
export function LegendaCalor({ maximo }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#555' }}>
      <span style={{ width: 16, height: 12, border: '1px dashed #999', boxSizing: 'border-box', background: '#fff' }} /> nunca
      <span style={{ display: 'inline-flex', marginLeft: 6 }}>{RAMPA.map((c) => <span key={c} style={{ width: 16, height: 12, background: c }} />)}</span>
      mais dada{maximo ? ` (${maximo}×)` : ''}
    </span>
  );
}

export function FaixasDaTecnica({ ids, faixas, tamanho = 10 }) {
  if (!ids.length) return <span style={{ fontSize: 11, opacity: 0.8 }}>todas as faixas</span>;
  const lista = faixas.filter((f) => ids.includes(f.id));
  return (
    <span title={`Programa de: ${lista.map((f) => f.nome).join(', ')}`} style={{ display: 'inline-flex', gap: 2, flexWrap: 'wrap' }}>
      {lista.map((f) => <AmostraFaixa key={f.id} faixa={f} tamanho={tamanho} />)}
    </span>
  );
}

export function Modal({ titulo, onFechar, children, largura = 520 }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div role="dialog" aria-label={titulo} style={{ background: '#fff', borderRadius: 8, padding: 20, width: largura, maxWidth: '94%', maxHeight: '92vh', overflow: 'auto', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>{titulo}</h3>
          <button onClick={onFechar} aria-label="Fechar" style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const rotulo = { display: 'block', fontSize: 13, margin: '0 0 4px' };
function Rodape({ onFechar, onSalvar, salvando, erro }) {
  return (
    <>
      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13, margin: '10px 0 0' }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button onClick={onFechar} style={btnClaro}>Cancelar</button>
        <button onClick={onSalvar} disabled={salvando} style={btnPrimario}>{salvando ? 'Salvando...' : 'Salvar'}</button>
      </div>
    </>
  );
}

export function ModalTecnica({ arteId, tecnica, tecnicas, faixas, onFechar, onSalvo }) {
  const temPartes = tecnicas.some((t) => t.parte);
  const [parte, setParte] = useState(tecnica?.parte || '');
  const categorias = [...new Set(tecnicas.filter((t) => !temPartes || t.parte === parte).map((t) => t.categoria))];
  const [nome, setNome] = useState(tecnica?.nome || '');
  const [categoria, setCategoria] = useState(tecnica?.categoria || '');
  const [faixaIds, setFaixaIds] = useState(tecnica?.faixas || []);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const alternar = (id) => setFaixaIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  const salvar = async () => {
    setErro(''); setSalvando(true);
    const corpo = { arte_marcial_id: arteId, nome, parte: parte || null, categoria, faixa_ids: faixaIds };
    try {
      const r = tecnica ? await axios.put(`/pedagogico/tecnicas/${tecnica.id}`, corpo) : await axios.post('/pedagogico/tecnicas', corpo);
      onSalvo(r.data);
    } catch (e) { setErro(mensagemErro(e, 'Erro ao salvar a técnica')); setSalvando(false); }
  };

  return (
    <Modal titulo={tecnica ? 'Editar técnica' : 'Nova técnica'} onFechar={onFechar}>
      <label style={rotulo}>Nome
        <input autoFocus value={nome} maxLength={160} onChange={(e) => setNome(e.target.value)} style={{ ...estiloInput, width: '100%', margin: '4px 0 12px' }} />
      </label>
      {temPartes && (
        <fieldset style={{ border: 'none', padding: 0, margin: '0 0 12px' }}>
          <legend style={rotulo}>Parte do programa</legend>
          <div style={{ display: 'flex', gap: 14 }}>
            {PARTES.map((p) => (
              <label key={p} style={{ fontSize: 13, cursor: 'pointer' }}>
                <input type="radio" name="parte-tecnica" checked={parte === p} onChange={() => { setParte(p); setCategoria({ KATA: 'Kata', KUMITE: 'Kumite' }[p] || (tecnica?.parte === p ? tecnica.categoria : '')); }} /> {p}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label style={rotulo}>Categoria (escolha ou digite uma nova)
        <input list="categorias-tecnica" value={categoria} maxLength={80} onChange={(e) => setCategoria(e.target.value)} style={{ ...estiloInput, width: '100%', margin: '4px 0 12px' }} />
      </label>
      <datalist id="categorias-tecnica">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
      <div style={rotulo}>Faixa de quem treina esta técnica {faixaIds.length === 0 && <span style={{ color: '#666' }}>(nenhuma marcada = todas)</span>}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
        {faixas.map((f) => (
          <label key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, padding: '4px 8px', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer', background: faixaIds.includes(f.id) ? '#e3f2fd' : '#fff' }}>
            <input type="checkbox" checked={faixaIds.includes(f.id)} onChange={() => alternar(f.id)} />
            <AmostraFaixa faixa={f} /> {f.nome}
          </label>
        ))}
      </div>
      <Rodape onFechar={onFechar} onSalvar={salvar} salvando={salvando} erro={erro} />
    </Modal>
  );
}

export function ModalBloco({ arteId, bloco, tecnicas, faixas, iniciais = [], onFechar, onSalvo }) {
  const [nome, setNome] = useState(bloco?.nome || '');
  const [descricao, setDescricao] = useState(bloco?.descricao || '');
  const [faixaId, setFaixaId] = useState(bloco?.faixa_id || '');
  const [ids, setIds] = useState(bloco?.tecnica_ids || iniciais);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const alternar = (id) => setIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const visiveis = tecnicas.filter((t) => (t.ativa || ids.includes(t.id)) && semAcento(`${t.nome} ${rotuloCategoria(t)}`).includes(semAcento(busca)));

  const salvar = async () => {
    setErro(''); setSalvando(true);
    const corpo = { arte_marcial_id: arteId, nome, descricao, faixa_id: faixaId || null, tecnica_ids: ids };
    try {
      const r = bloco ? await axios.put(`/pedagogico/blocos/${bloco.id}`, corpo) : await axios.post('/pedagogico/blocos', corpo);
      onSalvo(r.data);
    } catch (e) { setErro(mensagemErro(e, 'Erro ao salvar o bloco')); setSalvando(false); }
  };

  return (
    <Modal titulo={bloco ? 'Editar bloco' : 'Novo bloco'} onFechar={onFechar} largura={620}>
      <label style={rotulo}>Nome do bloco
        <input autoFocus value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} style={{ ...estiloInput, width: '100%', margin: '4px 0 12px' }} />
      </label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <label style={{ ...rotulo, flex: '2 1 220px' }}>Descrição (opcional)
          <input value={descricao} maxLength={255} onChange={(e) => setDescricao(e.target.value)} style={{ ...estiloInput, width: '100%', margin: '4px 0 12px' }} />
        </label>
        <label style={{ ...rotulo, flex: '1 1 140px' }}>Faixa (opcional)
          <select value={faixaId} onChange={(e) => setFaixaId(e.target.value)} style={{ ...estiloInput, width: '100%', margin: '4px 0 12px' }}>
            <option value="">Nenhuma</option>
            {faixas.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </label>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <strong style={{ fontSize: 13 }}>Técnicas ({ids.length})</strong>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar técnica..." aria-label="Buscar técnica" style={{ ...estiloInput, padding: '6px 10px' }} />
      </div>
      <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #eee', borderRadius: 4, padding: '4px 10px' }}>
        {porCategoria(visiveis).map(([cat, itens]) => (
          <div key={cat}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#666', margin: '8px 0 2px' }}>{cat}</div>
            {itens.map((t) => (
              <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '4px 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={ids.includes(t.id)} onChange={() => alternar(t.id)} />
                <span style={{ flex: 1 }}>{t.nome}{!t.ativa && ' (desativada)'}</span>
                <FaixasDaTecnica ids={t.faixas} faixas={faixas} />
              </label>
            ))}
          </div>
        ))}
        {visiveis.length === 0 && <p style={{ fontSize: 13, color: '#666' }}>Nenhuma técnica encontrada.</p>}
      </div>
      <Rodape onFechar={onFechar} onSalvar={salvar} salvando={salvando} erro={erro} />
    </Modal>
  );
}
