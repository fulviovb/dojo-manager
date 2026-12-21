import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import Catalogo from '../components/pedagogico/Catalogo';
import DashboardPedagogico from '../components/pedagogico/DashboardPedagogico';
import { btnClaro, btnLink, btnPrimario, estiloInput, formatarData, mensagemErro, Modal } from '../components/pedagogico/comum';

function ModalZerar({ arte, onFechar, onZerado }) {
  const hoje = new Date();
  const [data, setData] = useState(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`);
  const [erro, setErro] = useState('');
  const zerar = async () => {
    try { await axios.post('/pedagogico/zeragens', { arte_marcial_id: arte.id, data_inicio: data }); onZerado(); } catch (e) { setErro(mensagemErro(e, 'Erro ao zerar')); }
  };
  return (
    <Modal titulo={`Zerar a contagem de ${arte.nome}`} onFechar={onFechar} largura={440}>
      <p style={{ fontSize: 13, marginTop: 0 }}>O mapa de calor e o dashboard passam a contar a partir da data abaixo. Nenhum registro é apagado e dá para desfazer. Em 1º de janeiro a contagem zera sozinha.</p>
      <label style={{ fontSize: 13 }}>Contar a partir de <input type="date" value={data} onChange={(e) => setData(e.target.value)} style={estiloInput} /></label>
      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}><button style={btnClaro} onClick={onFechar}>Cancelar</button><button style={btnPrimario} onClick={zerar}>Zerar contagem</button></div>
    </Modal>
  );
}

// Pedagógico: uma aba por modalidade; em cada uma, dashboard e cadastro.
export default function Pedagogico({ onVerAluno }) {
  const [artes, setArtes] = useState([]);
  const [arteId, setArteId] = useState(null);
  const [visao, setVisao] = useState('dashboard');
  const [catalogo, setCatalogo] = useState(null);
  const [erro, setErro] = useState('');
  const [zerando, setZerando] = useState(false);

  useEffect(() => {
    axios.get('/pedagogico/artes').then((r) => { setArtes(r.data); setArteId(r.data[0]?.id || null); })
      .catch((e) => setErro(mensagemErro(e, 'Não foi possível carregar as modalidades')));
  }, []);
  const carregar = useCallback(() => axios.get('/pedagogico/catalogo', { params: { arte_marcial_id: arteId } })
    .then((r) => setCatalogo(r.data)).catch((e) => setErro(mensagemErro(e, 'Não foi possível carregar o catálogo'))), [arteId]);
  useEffect(() => { if (arteId) carregar(); }, [arteId, carregar]);

  const pronto = catalogo?.arte.id === arteId;
  const desfazer = async () => {
    try { await axios.delete(`/pedagogico/zeragens/${catalogo.ciclo.zeragem_id}`); carregar(); } catch (e) { setErro(mensagemErro(e, 'Erro ao desfazer')); }
  };
  return (
    <div>
      <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '2px solid #1e2a38', marginBottom: 14 }}>
        {artes.map((a) => (
          <button key={a.id} role="tab" aria-selected={a.id === arteId} onClick={() => { setErro(''); setArteId(a.id); }}
            style={{ padding: '10px 20px', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer', fontSize: 14, fontWeight: 700, background: a.id === arteId ? '#1e2a38' : '#e3e7ec', color: a.id === arteId ? '#fff' : '#333' }}>{a.nome}</button>
        ))}
      </div>
      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}
      {pronto && (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
            {[['dashboard', 'Dashboard'], ['catalogo', 'Técnicas e blocos']].map(([id, r]) => (
              <button key={id} onClick={() => setVisao(id)} aria-pressed={visao === id} style={visao === id ? btnPrimario : btnClaro}>{r}</button>
            ))}
            <span style={{ marginLeft: 'auto', fontSize: 13, color: '#555' }}>
              Contando desde {formatarData(catalogo.ciclo.inicio)}{' · '}
              {catalogo.ciclo.zeragem_id && <><button style={btnLink} onClick={desfazer}>Desfazer zeragem</button>{' · '}</>}
              <button style={btnLink} onClick={() => setZerando(true)}>Zerar contagem</button>
            </span>
          </div>
          {visao === 'dashboard'
            ? <DashboardPedagogico key={`${arteId}-${catalogo.ciclo.inicio}`} catalogo={catalogo} onVerAluno={onVerAluno} />
            : <Catalogo key={arteId} catalogo={catalogo} onAlterado={carregar} />}
          {zerando && <ModalZerar arte={catalogo.arte} onFechar={() => setZerando(false)} onZerado={() => { setZerando(false); carregar(); }} />}
        </>
      )}
      {!pronto && !erro && <p style={{ color: '#555' }}>Carregando...</p>}
    </div>
  );
}
