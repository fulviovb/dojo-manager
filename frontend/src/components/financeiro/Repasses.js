import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { baixarDireto } from '../../utils/baixarDireto';
import {
  estiloInput, btnPrimario, btnPerigo, btnCinza, btnAzul, cardEstilo, thEstilo, tdEstilo, rotulo, dica,
  formatarMoeda, formatData, hojeISO, Modal,
} from './comum';

const FORMAS = { pix: 'Pix', transferencia: 'Transferência', dinheiro: 'Dinheiro', cartao_debito: 'Cartão de débito', cartao_credito: 'Cartão de crédito' };
const mesBR = (m) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '');
const abrirDemonstrativo = (id) => window.open(`/repasse/${id}/demonstrativo`, '_blank');

// ─── Repasses de uma instituição (RE-13, RE-14, RE-15) ──────────────────────
// A repassar até a data escolhida, com os pagamentos que o compõem, e o
// histórico de repasses (ver, demonstrativo, desfazer).

export function ModalRepasses({ instituicao, onFechar, onMudou }) {
  const [ate, setAte] = useState(hojeISO());
  const [pendente, setPendente] = useState(null);
  const [historico, setHistorico] = useState(null);
  const [registrando, setRegistrando] = useState(false);
  const [dataRepasse, setDataRepasse] = useState(hojeISO());
  const [forma, setForma] = useState('pix');
  const [observacao, setObservacao] = useState('');
  const [comprovante, setComprovante] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [aberto, setAberto] = useState(null);
  const seq = useRef(0);

  const carregar = () => {
    const n = ++seq.current;
    axios.get(`/repasses/pendentes?instituicao_id=${instituicao.id}&ate=${ate}`)
      .then(r => { if (n === seq.current) setPendente(r.data.instituicoes[0]); })
      .catch(ex => setErro(ex.response?.data?.erro || 'Erro ao carregar'));
    axios.get(`/repasses?instituicao_id=${instituicao.id}`).then(r => setHistorico(r.data));
  };
  useEffect(() => { if (ate) carregar(); }, [ate]); // eslint-disable-line react-hooks/exhaustive-deps

  const registrar = async () => {
    setSalvando(true); setErro(''); setMsg('');
    const dados = {
      instituicao_id: instituicao.id, ate, data_repasse: dataRepasse, forma_pagamento: forma, observacao,
      pagamento_ids: pendente.pagamentos.map(p => p.pagamento_id),
    };
    try {
      let r;
      if (comprovante) {
        const f = new FormData();
        f.append('dados', JSON.stringify(dados));
        f.append('comprovante', comprovante);
        r = await axios.post('/repasses', f);
      } else r = await axios.post('/repasses', dados);
      setMsg(`Repasse de ${formatarMoeda(r.data.valor)} registrado (${r.data.quantidade} pagamento${r.data.quantidade !== 1 ? 's' : ''}).`);
      setRegistrando(false); setComprovante(null); setObservacao('');
      carregar(); onMudou?.();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao registrar o repasse'); }
    setSalvando(false);
  };

  const total = pendente ? Number(pendente.total) : 0;
  return (
    <Modal titulo={`Repasses · ${instituicao.nome}`} onFechar={onFechar} largura={820}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 12 }}>
        <div style={{ width: 180 }}>
          <label style={rotulo}>Pagamentos até</label>
          <input type="date" value={ate} onChange={e => setAte(e.target.value)} style={estiloInput} />
        </div>
        <div style={{ flex: 1, fontSize: 14 }}>
          A repassar: <strong style={{ fontSize: 18, color: total > 0 ? '#ad1457' : '#2e7d32' }}>{formatarMoeda(total)}</strong>
          {pendente && <span style={{ color: '#888', fontSize: 12 }}> · {pendente.quantidade} pagamento{pendente.quantidade !== 1 ? 's' : ''}</span>}
        </div>
        {total > 0 && !registrando && <button onClick={() => setRegistrando(true)} style={btnPrimario}>Registrar repasse</button>}
      </div>
      {instituicao.forma_recebimento === 'liquido' && (
        <div style={{ ...dica, marginBottom: 8 }}>Esta instituição deposita já descontado: aqui entram só as mensalidades que o responsável pagou direto a você. O que veio em lote nunca gera repasse.</div>
      )}

      {pendente && pendente.pagamentos.length > 0 && (
        <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee', maxHeight: '30vh', overflow: 'auto', marginBottom: 12 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Pago em</th><th style={thEstilo}>Aluno</th><th style={thEstilo}>Ref.</th>
              <th style={{ ...thEstilo, textAlign: 'right' }}>Pago</th><th style={{ ...thEstilo, textAlign: 'right' }}>Parte da instituição</th>
            </tr></thead>
            <tbody>
              {pendente.pagamentos.map(p => (
                <tr key={p.pagamento_id} style={{ borderTop: '1px solid #f0f0f0' }}>
                  <td style={tdEstilo}>{formatData(p.data_pagamento)}</td>
                  <td style={tdEstilo}>{p.aluno}<div style={dica}>{p.descricao}{p.recebido_direto ? ' · recebido direto do responsável' : ''}</div></td>
                  <td style={tdEstilo}>{mesBR(p.mes_referencia)}</td>
                  <td style={{ ...tdEstilo, textAlign: 'right' }}>{formatarMoeda(p.valor_pago)}</td>
                  <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda(p.valor_instituicao)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {registrando && (
        <div style={{ padding: 12, background: '#fafafa', borderRadius: 6, marginBottom: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: 12 }}>
            <div>
              <label style={rotulo}>Data do repasse</label>
              <input type="date" value={dataRepasse} onChange={e => setDataRepasse(e.target.value)} style={estiloInput} />
            </div>
            <div>
              <label style={rotulo}>Forma</label>
              <select value={forma} onChange={e => setForma(e.target.value)} style={estiloInput}>
                {Object.entries(FORMAS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label style={rotulo}>Comprovante (opcional)</label>
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setComprovante(e.target.files?.[0] || null)} style={{ fontSize: 13 }} />
              <div style={dica}>PDF, JPG ou PNG, até 10 MB. Fica fora da área pública.</div>
            </div>
          </div>
          <div style={{ marginTop: 8 }}>
            <label style={rotulo}>Observação</label>
            <input value={observacao} onChange={e => setObservacao(e.target.value)} style={estiloInput} />
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
            <button onClick={() => setRegistrando(false)} style={btnCinza}>Voltar</button>
            <button onClick={registrar} disabled={salvando || !dataRepasse} style={btnPrimario}>
              {salvando ? 'Registrando...' : `Registrar repasse de ${formatarMoeda(total)}`}
            </button>
          </div>
        </div>
      )}
      {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
      {msg && <p style={{ color: '#2e7d32', fontSize: 13 }}>{msg}</p>}

      <h4 style={{ margin: '16px 0 8px', fontSize: 14 }}>Repasses registrados</h4>
      {!historico ? <p style={{ color: '#888' }}>Carregando...</p> : historico.length === 0 ? (
        <p style={{ fontSize: 13, color: '#888' }}>Nenhum repasse registrado.</p>
      ) : (
        <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Data</th><th style={thEstilo}>Até</th><th style={thEstilo}>Pagamentos</th>
              <th style={{ ...thEstilo, textAlign: 'right' }}>Valor</th><th style={thEstilo}>Situação</th><th style={thEstilo}></th>
            </tr></thead>
            <tbody>
              {historico.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid #f0f0f0', color: r.desfeito_em ? '#aaa' : undefined }}>
                  <td style={tdEstilo}>{formatData(r.data_repasse)}</td>
                  <td style={tdEstilo}>{formatData(r.ate)}</td>
                  <td style={tdEstilo}>{r.quantidade}</td>
                  <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda(r.valor)}</td>
                  <td style={{ ...tdEstilo, fontSize: 12 }}>{r.desfeito_em ? 'Desfeito' : 'Pago'}</td>
                  <td style={tdEstilo}><button onClick={() => setAberto(r.id)} style={btnCinza}>Ver</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {aberto && <ModalDetalheRepasse repasseId={aberto} onFechar={() => setAberto(null)} onDesfeito={() => { carregar(); onMudou?.(); }} />}
    </Modal>
  );
}

export function ModalDetalheRepasse({ repasseId, onFechar, onDesfeito }) {
  const [r, setR] = useState(null);
  const [erro, setErro] = useState('');
  const [desfazendo, setDesfazendo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const carregar = () => axios.get(`/repasses/${repasseId}`).then(x => setR(x.data)).catch(ex => setErro(ex.response?.data?.erro || 'Erro ao carregar'));
  useEffect(() => { carregar(); }, [repasseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const desfazer = async () => {
    setErro('');
    try {
      await axios.post(`/repasses/${repasseId}/desfazer`, { motivo });
      setDesfazendo(false); carregar(); onDesfeito?.();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao desfazer'); }
  };

  return (
    <Modal titulo="Repasse" onFechar={onFechar} largura={720}>
      {!r ? <p style={{ color: '#888' }}>{erro || 'Carregando...'}</p> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, fontSize: 13, marginBottom: 12 }}>
            <div><div style={dica}>INSTITUIÇÃO</div>{r.Instituicao?.nome}</div>
            <div><div style={dica}>DATA</div>{formatData(r.data_repasse)} · {FORMAS[r.forma_pagamento]}</div>
            <div><div style={dica}>PAGAMENTOS ATÉ</div>{formatData(r.ate)}</div>
            <div><div style={dica}>VALOR</div><strong>{formatarMoeda(r.valor)}</strong></div>
            <div><div style={dica}>REGISTRADO POR</div>{r.RegistradoPor?.nome}</div>
            {r.observacao && <div style={{ gridColumn: 'span 3' }}><div style={dica}>OBSERVAÇÃO</div>{r.observacao}</div>}
          </div>
          {r.desfeito_em && (
            <div style={{ background: '#ffebee', color: '#c62828', padding: 10, borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
              Desfeito em {formatData(r.desfeito_em)} por {r.DesfeitoPor?.nome}: {r.motivo_desfazer}. Os pagamentos voltaram para "a repassar".
            </div>
          )}
          <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee', maxHeight: '40vh', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: '#fafafa' }}>
                <th style={thEstilo}>Pago em</th><th style={thEstilo}>Aluno</th><th style={thEstilo}>Ref.</th>
                <th style={{ ...thEstilo, textAlign: 'right' }}>Pago</th><th style={{ ...thEstilo, textAlign: 'right' }}>Instituição</th>
              </tr></thead>
              <tbody>
                {r.itens.map(i => (
                  <tr key={i.pagamento_id} style={{ borderTop: '1px solid #f0f0f0' }}>
                    <td style={tdEstilo}>{formatData(i.data_pagamento)}</td>
                    <td style={tdEstilo}>{i.aluno}</td>
                    <td style={tdEstilo}>{mesBR(i.mes_referencia)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right' }}>{formatarMoeda(i.valor_pago)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda(i.valor_instituicao)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
          {desfazendo && (
            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo para desfazer o repasse (obrigatório)" style={estiloInput} autoFocus />
              <button onClick={desfazer} disabled={!motivo.trim()} style={{ ...btnPerigo, opacity: motivo.trim() ? 1 : 0.5 }}>Desfazer</button>
              <button onClick={() => setDesfazendo(false)} style={btnCinza}>Voltar</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button onClick={() => abrirDemonstrativo(r.id)} style={btnAzul}>🖨 Demonstrativo</button>
            {r.tem_comprovante && <button onClick={() => baixarDireto(`/repasses/${r.id}/comprovante`)} style={btnAzul}>Ver comprovante</button>}
            {!r.desfeito_em && !desfazendo && <button onClick={() => setDesfazendo(true)} style={btnPerigo}>↺ Desfazer repasse</button>}
            <button onClick={onFechar} style={btnCinza}>Fechar</button>
          </div>
        </>
      )}
    </Modal>
  );
}
