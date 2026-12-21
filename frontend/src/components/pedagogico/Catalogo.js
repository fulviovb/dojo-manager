import React, { useState } from 'react';
import axios from 'axios';
import { AmostraFaixa } from '../../utils/faixaCores';
import { btnClaro, btnLink, cardEstilo, estiloInput, mensagemErro, porCategoria, semAcento, FaixasDaTecnica, ModalBloco, ModalTecnica } from './comum';

// Cadastro de técnicas e blocos de uma modalidade.
export default function Catalogo({ catalogo, onAlterado }) {
  const { arte, tecnicas, blocos, faixas } = catalogo;
  const [busca, setBusca] = useState('');
  const [modal, setModal] = useState(null); // { tipo, item }
  const [erro, setErro] = useState('');
  const fechar = () => setModal(null);
  const salvo = () => { fechar(); onAlterado(); };
  const visiveis = tecnicas.filter((t) => semAcento(`${t.nome} ${t.categoria}`).includes(semAcento(busca)));

  const executar = async (acao) => { setErro(''); try { await acao(); onAlterado(); } catch (e) { setErro(mensagemErro(e, 'Não foi possível concluir')); } };
  const removerTecnica = (t) => {
    if (window.confirm(`Remover "${t.nome}"?\n\nSe ela já foi dada em alguma aula, será só desativada e o histórico continua.`)) executar(() => axios.delete(`/pedagogico/tecnicas/${t.id}`));
  };
  const removerBloco = (b) => {
    if (window.confirm(`Remover o bloco "${b.nome}"?\n\nAs técnicas e o histórico das aulas continuam.`)) executar(() => axios.delete(`/pedagogico/blocos/${b.id}`));
  };

  return (
    <div>
      {erro && <p role="alert" style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}
      <div style={{ ...cardEstilo, padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Blocos ({blocos.length})</h3>
          <button style={btnClaro} onClick={() => setModal({ tipo: 'bloco' })}>+ Novo bloco</button>
        </div>
        {blocos.map((b) => {
          const faixa = faixas.find((f) => f.id === b.faixa_id);
          return (
            <details key={b.id} style={{ borderTop: '1px solid #f0f0f0', padding: '8px 0', fontSize: 13 }}>
              <summary style={{ cursor: 'pointer' }}>
                {faixa && <AmostraFaixa faixa={faixa} style={{ marginRight: 6 }} />}<strong>{b.nome}</strong> · {b.tecnica_ids.length} técnica(s)
                {b.descricao && <span style={{ color: '#666' }}> · {b.descricao}</span>}
              </summary>
              <ul style={{ margin: '8px 0', paddingLeft: 24, lineHeight: 1.7 }}>
                {b.tecnica_ids.map((id) => tecnicas.find((t) => t.id === id)).filter(Boolean).map((t) => <li key={t.id}>{t.nome}{!t.ativa && ' (desativada)'}</li>)}
              </ul>
              <button style={btnLink} onClick={() => setModal({ tipo: 'bloco', item: b })}>Editar</button>
              <button style={{ ...btnLink, color: '#c62828', marginLeft: 16 }} onClick={() => removerBloco(b)}>Remover</button>
            </details>
          );
        })}
      </div>

      <div style={{ ...cardEstilo, padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Técnicas ({tecnicas.filter((t) => t.ativa).length})</h3>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar técnica..." aria-label="Buscar técnica" style={{ ...estiloInput, flex: '0 1 280px' }} />
          <button style={btnClaro} onClick={() => setModal({ tipo: 'tecnica' })}>+ Nova técnica</button>
        </div>
        {porCategoria(visiveis).map(([cat, itens]) => (
          <div key={cat} style={{ marginTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#555', marginBottom: 2 }}>{cat} ({itens.length})</div>
            {itens.map((t) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid #f3f3f3', padding: '7px 0', fontSize: 13, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 260px', color: t.ativa ? '#222' : '#777' }}>{t.nome}{!t.ativa && ' (desativada)'}</span>
                <FaixasDaTecnica ids={t.faixas} faixas={faixas} tamanho={12} />
                <button style={btnLink} onClick={() => setModal({ tipo: 'tecnica', item: t })}>Editar</button>
                {t.ativa
                  ? <button style={{ ...btnLink, color: '#c62828' }} onClick={() => removerTecnica(t)}>Remover</button>
                  : <button style={btnLink} onClick={() => executar(() => axios.put(`/pedagogico/tecnicas/${t.id}`, { ativa: true }))}>Reativar</button>}
              </div>
            ))}
          </div>
        ))}
        {visiveis.length === 0 && <p style={{ fontSize: 13, color: '#555' }}>Nenhuma técnica encontrada.</p>}
      </div>

      {modal?.tipo === 'tecnica' && <ModalTecnica arteId={arte.id} tecnica={modal.item} faixas={faixas} categorias={[...new Set(tecnicas.map((t) => t.categoria))]} onFechar={fechar} onSalvo={salvo} />}
      {modal?.tipo === 'bloco' && <ModalBloco arteId={arte.id} bloco={modal.item} tecnicas={tecnicas} faixas={faixas} onFechar={fechar} onSalvo={salvo} />}
    </div>
  );
}
