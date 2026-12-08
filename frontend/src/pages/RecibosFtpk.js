import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { estiloInput, btnCinza, btnAzul, cardEstilo, thEstilo } from './IncentivoEsporte';

// Aba "Recibos FTPK" (Incentivo ao Esporte): acompanha os recibos que o
// tesoureiro da FTPK valida no satélite recibos-online. Só leitura — validar,
// recusar e assinar é exclusivo dele, logado lá.

const STATUS = {
  pendente: { label: 'Pendente', cor: '#ef6c00', bg: '#fff3e0' },
  validado: { label: 'Validado', cor: '#2e7d32', bg: '#e8f5e9' },
  recusado: { label: 'Recusado', cor: '#c62828', bg: '#ffebee' },
};
const formatarMoeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const td = { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid #f0f0f0', verticalAlign: 'top' };
const normalizar = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function abrirImpressaoFtpk(numeros) {
  window.open(`${window.location.origin}/incentivo/recibos-ftpk?numeros=${encodeURIComponent(numeros.join(','))}`, '_blank');
}

// "Inscrição do(a) atleta no IX Campeonato ..." → "IX Campeonato ..." (curto, para a tabela)
const resumoReferente = (c) => (c.referente_prefixo.startsWith('Filiação') ? 'Filiação 2026' : c.referente_texto.replace(/^\s*(no|na)\s+/, '').split(',')[0]);

export default function RecibosFtpk() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [busca, setBusca] = useState('');

  const carregar = useCallback(() => {
    setErro('');
    axios.get('/recibos-online')
      .then((r) => setDados(r.data))
      .catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível carregar os recibos.'));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro) return <div style={{ ...cardEstilo, color: '#c62828' }}>{erro} <button onClick={carregar} style={{ ...btnCinza, marginLeft: 8 }}>Tentar de novo</button></div>;
  if (!dados) return <p style={{ color: '#888' }}>Carregando...</p>;

  const recibos = dados.recibos;
  const soma = (lista) => lista.reduce((s, r) => s + Number(r.conteudo.valor), 0);
  const por = (st) => recibos.filter((r) => r.status === st);
  const termo = normalizar(busca.trim());
  const visiveis = recibos.filter((r) => (filtro === 'todos' || r.status === filtro) && (!termo || normalizar(r.conteudo.nome).includes(termo)));
  const validadosVisiveis = visiveis.filter((r) => r.status === 'validado');

  return (
    <div>
      {dados.simulacao && (
        <div style={{ background: '#c62828', color: '#fff', fontWeight: 700, padding: '8px 12px', borderRadius: 4, marginBottom: 12, fontSize: 13 }}>
          SIMULAÇÃO — o sistema está ligado à instância de teste ({dados.url_publica}). Nada aqui tem validade.
        </div>
      )}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        {[['todos', 'Total', recibos], ['validado', 'Validados', por('validado')], ['pendente', 'Pendentes', por('pendente')], ['recusado', 'Recusados', por('recusado')]].map(([k, titulo, lista]) => (
          <button key={k} onClick={() => setFiltro(k)}
            style={{ ...cardEstilo, flex: '1 1 160px', textAlign: 'left', cursor: 'pointer', border: filtro === k ? '2px solid #1e2a38' : '2px solid transparent', padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase' }}>{titulo}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: STATUS[k]?.cor || '#1e2a38' }}>{lista.length}</div>
            <div style={{ fontSize: 12, color: '#555' }}>{formatarMoeda(soma(lista))}</div>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="🔍 Filtrar por atleta" style={{ ...estiloInput, width: 260 }} />
        <button onClick={carregar} style={btnCinza}>↻ Atualizar</button>
        <button onClick={() => abrirImpressaoFtpk(validadosVisiveis.map((r) => r.numero))} disabled={!validadosVisiveis.length}
          style={{ ...btnAzul, marginLeft: 'auto', opacity: validadosVisiveis.length ? 1 : 0.5 }}>
          🖨 Imprimir validados ({validadosVisiveis.length})
        </button>
      </div>

      <div style={{ ...cardEstilo, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
          <thead>
            <tr style={{ background: '#fafafa' }}>
              {['Nº', 'Atleta', 'Referente', 'Valor', 'Situação', 'Código / motivo', ''].map((h) => <th key={h} style={{ ...thEstilo, padding: '8px 10px' }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((r) => {
              const st = STATUS[r.status];
              return (
                <tr key={r.numero}>
                  <td style={{ ...td, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.numero}</td>
                  <td style={td}>{r.conteudo.nome}</td>
                  <td style={td}>{resumoReferente(r.conteudo)}</td>
                  <td style={{ ...td, whiteSpace: 'nowrap', textAlign: 'right' }}>{formatarMoeda(r.conteudo.valor)}</td>
                  <td style={td}><span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10, color: st.cor, background: st.bg }}>{st.label}</span></td>
                  <td style={{ ...td, fontSize: 12 }}>
                    {r.status === 'validado' && <><strong style={{ fontFamily: 'monospace' }}>{r.codigo}</strong><div style={{ color: '#888' }}>{new Date(r.validado_em).toLocaleString('pt-BR')}</div></>}
                    {r.status === 'recusado' && <span style={{ color: '#c62828' }}>{r.recusa?.comentario}</span>}
                  </td>
                  <td style={{ ...td, whiteSpace: 'nowrap' }}>
                    <button onClick={() => abrirImpressaoFtpk([r.numero])} style={{ ...btnCinza, padding: '4px 10px', fontSize: 12 }}>
                      {r.status === 'validado' ? 'Ver recibo' : 'Prévia'}
                    </button>
                  </td>
                </tr>
              );
            })}
            {!visiveis.length && <tr><td colSpan={7} style={{ ...td, color: '#888', textAlign: 'center', padding: 20 }}>Nenhum recibo.</td></tr>}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: '#888', marginTop: 10 }}>
        A validação e a assinatura são feitas pelo tesoureiro em {String(dados.url_publica).replace(/^https?:\/\//, '')}/recibos. Recibos não validados só abrem como prévia, sem assinatura.
      </p>
    </div>
  );
}
