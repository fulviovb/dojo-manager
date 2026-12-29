import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useOrdenacao, CabecalhoOrdenavel } from '../components/TabelaOrdenavel';
import { estiloInput, btnCinza, btnAzul, cardEstilo, thEstilo } from './IncentivoEsporte';
import NovoReciboOnline from './NovoReciboOnline';

// Abas "Recibos FTPK" e "Recibos Nataraja" (Incentivo ao Esporte): acompanham
// os recibos que o tesoureiro valida no satélite recibos-online de cada
// entidade (prop `emissor`). Daqui se emite um recibo novo (fica pendente) e
// se retira um pendente enviado por engano — validar, recusar e assinar é
// exclusivo do tesoureiro, logado lá.

const STATUS = {
  pendente: { label: 'Pendente', cor: '#ef6c00', bg: '#fff3e0' },
  validado: { label: 'Validado', cor: '#2e7d32', bg: '#e8f5e9' },
  recusado: { label: 'Recusado', cor: '#c62828', bg: '#ffebee' },
};
const formatarMoeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const td = { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid #f0f0f0', verticalAlign: 'top' };
const normalizar = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function abrirImpressaoFtpk(numeros, emissor = 'ftpk') {
  window.open(`${window.location.origin}/incentivo/recibos-ftpk?emissor=${emissor}&numeros=${encodeURIComponent(numeros.join(','))}`, '_blank');
}

// "Inscrição do(a) atleta no IX Campeonato ..." → "IX Campeonato ..." (curto, para a tabela)
// "0.0039" (FTPK) → 39; "7/2026" (Nataraja) → 2026·100000 + 7.
const chaveNumero = (n) => { const m = /^(\d+)\/(\d{4})$/.exec(n || ''); return m ? Number(m[2]) * 100000 + Number(m[1]) : Math.round(parseFloat(n) * 10000); };
const ORDEM_STATUS = ['pendente', 'recusado', 'validado'];

const resumoReferente = (c) => (c.referente_prefixo.startsWith('Filiação') ? 'Filiação 2026' : c.referente_texto.replace(/^\s*(no|na)\s+/, '').split(',')[0]);

function ResumoSync({ r, onFechar }) {
  const linhas = [
    r.novos > 0 && `${r.novos} recibo(s) novo(s) na cópia local`,
    r.novos_validados.length > 0 && `✓ ${r.novos_validados.length} validado(s): ${r.novos_validados.join(', ')}`,
    r.novos_recusados.length > 0 && `✕ ${r.novos_recusados.length} recusado(s): ${r.novos_recusados.join(', ')}`,
    r.voltaram_pendente.length > 0 && `↺ ${r.voltaram_pendente.length} voltaram a pendente (texto corrigido, precisa validar de novo): ${r.voltaram_pendente.join(', ')}`,
    r.retirados?.length > 0 && `− ${r.retirados.length} retirado(s) do satélite (não validados): ${r.retirados.join(', ')}`,
    r.integridade_falhou.length > 0 && `⚠ ${r.integridade_falhou.length} com conteúdo que não confere com a validação — não gravados: ${r.integridade_falhou.join(', ')}`,
  ].filter(Boolean);
  const alerta = r.integridade_falhou.length > 0;
  return (
    <div style={{ fontSize: 13, background: alerta ? '#fff3e0' : '#e8f5e9', border: `1px solid ${alerta ? '#ffcc80' : '#a5d6a7'}`, borderRadius: 4, padding: '8px 12px', marginBottom: 10, display: 'flex', gap: 10 }}>
      <div style={{ flex: 1 }}>
        <strong>Sincronizado às {new Date(r.sincronizado_em).toLocaleTimeString('pt-BR')}</strong> — {r.total} recibo(s) no satélite.
        {linhas.length ? <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{linhas.map((l) => <li key={l}>{l}</li>)}</ul> : ' Nenhuma mudança desde a última sincronização.'}
      </div>
      <button onClick={onFechar} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#666' }}>×</button>
    </div>
  );
}

export default function RecibosFtpk({ emissor = 'ftpk' }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [busca, setBusca] = useState('');
  const [sincronizando, setSincronizando] = useState(false);
  const [resultado, setResultado] = useState(null); // resumo da última sincronização
  const [erroSync, setErroSync] = useState('');
  const [novo, setNovo] = useState(false);
  const [retirando, setRetirando] = useState(null); // nº aguardando a 2ª confirmação

  // Lista a CÓPIA LOCAL (não depende do satélite estar no ar).
  const carregar = useCallback(() => {
    setErro('');
    return axios.get('/recibos-online', { params: { emissor } })
      .then((r) => setDados(r.data))
      .catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível carregar os recibos.'));
  }, [emissor]);
  useEffect(() => { setDados(null); setResultado(null); setErroSync(''); carregar(); }, [carregar]);

  // Puxa do satélite o que foi validado/recusado e atualiza a cópia local.
  const sincronizar = async () => {
    setSincronizando(true); setErroSync(''); setResultado(null);
    try {
      const r = await axios.post('/recibos-online/sincronizar', { emissor });
      setResultado(r.data);
      await carregar();
    } catch (ex) {
      setErroSync(ex.response?.data?.erro || 'Não foi possível sincronizar.');
    } finally { setSincronizando(false); }
  };

  const retirar = async (numero) => {
    if (retirando !== numero) { setRetirando(numero); return; }
    setRetirando(null); setErroSync('');
    try { await axios.delete('/recibos-online', { params: { emissor, numero } }); await carregar(); }
    catch (ex) { setErroSync(ex.response?.data?.erro || 'Não foi possível retirar o recibo.'); }
  };

  // Lista visível + ordenação antes dos returns de erro/carregando (regra dos hooks).
  const termo = normalizar(busca.trim());
  const visiveis = (dados?.recibos || []).filter((r) => (filtro === 'todos' || r.status === filtro) && (!termo || normalizar(r.conteudo.nome).includes(termo)));
  const colunas = [
    { rotulo: 'Nº', valor: (r) => chaveNumero(r.numero) },
    { rotulo: 'Atleta', valor: (r) => r.conteudo.nome },
    { rotulo: 'Referente', valor: (r) => resumoReferente(r.conteudo) },
    { rotulo: 'Valor', valor: (r) => Number(r.conteudo.valor) },
    { rotulo: 'Situação', valor: (r) => ORDEM_STATUS.indexOf(r.status) },
    { rotulo: 'Código / motivo', valor: (r) => r.codigo || r.recusa?.comentario },
    { rotulo: '' },
  ];
  const { ordenados, ordem, ordenarPor } = useOrdenacao(visiveis, colunas);

  if (erro) return <div style={{ ...cardEstilo, color: '#c62828' }}>{erro} <button onClick={carregar} style={{ ...btnCinza, marginLeft: 8 }}>Tentar de novo</button></div>;
  if (!dados) return <p style={{ color: '#888' }}>Carregando...</p>;

  const recibos = dados.recibos;
  const soma = (lista) => lista.reduce((s, r) => s + Number(r.conteudo.valor), 0);
  const por = (st) => recibos.filter((r) => r.status === st);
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
        <button onClick={sincronizar} disabled={sincronizando} style={{ ...btnAzul, opacity: sincronizando ? 0.6 : 1 }}
          title="Traz do satélite o que o tesoureiro validou ou recusou">
          {sincronizando ? 'Sincronizando...' : '🔄 Sincronizar com o satélite'}
        </button>
        <span style={{ fontSize: 12, color: '#888' }}>
          {dados.ultima_sincronizacao ? `Última sincronização: ${new Date(dados.ultima_sincronizacao).toLocaleString('pt-BR')}` : 'Nunca sincronizado'}
        </span>
        <button onClick={() => setNovo(true)} style={{ ...btnAzul, marginLeft: 'auto', background: '#2e7d32', padding: '6px 14px' }}>＋ Novo recibo</button>
        <button onClick={() => abrirImpressaoFtpk(validadosVisiveis.map((r) => r.numero), emissor)} disabled={!validadosVisiveis.length}
          style={{ ...btnAzul, opacity: validadosVisiveis.length ? 1 : 0.5 }}>
          🖨 Imprimir validados ({validadosVisiveis.length})
        </button>
      </div>

      {erroSync && <div style={{ fontSize: 13, color: '#c62828', background: '#ffebee', border: '1px solid #f5c6c6', borderRadius: 4, padding: '8px 12px', marginBottom: 10 }}>✕ {erroSync} — a lista abaixo é a última cópia local.</div>}
      {resultado && <ResumoSync r={resultado} onFechar={() => setResultado(null)} />}

      <div style={{ ...cardEstilo, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
          <thead>
            <CabecalhoOrdenavel colunas={colunas} ordem={ordem} onOrdenar={ordenarPor} estiloTh={{ ...thEstilo, padding: '8px 10px' }} />
          </thead>
          <tbody>
            {ordenados.map((r) => {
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
                    <button onClick={() => abrirImpressaoFtpk([r.numero], emissor)} style={{ ...btnCinza, padding: '4px 10px', fontSize: 12 }}>
                      {r.status === 'validado' ? 'Ver recibo' : 'Prévia'}
                    </button>
                    {r.status !== 'validado' && (
                      <button onClick={() => retirar(r.numero)} onBlur={() => setRetirando(null)} title="Retira do satélite um recibo emitido por engano (só não validados)"
                        style={{ ...btnCinza, padding: '4px 10px', fontSize: 12, marginLeft: 6, color: '#c62828', borderColor: retirando === r.numero ? '#c62828' : '#ddd' }}>
                        {retirando === r.numero ? 'Confirmar retirada' : 'Retirar'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!visiveis.length && <tr><td colSpan={7} style={{ ...td, color: '#888', textAlign: 'center', padding: 20 }}>Nenhum recibo.</td></tr>}
          </tbody>
        </table>
      </div>
      {novo && <NovoReciboOnline emissor={emissor} onFechar={() => setNovo(false)} onEmitido={carregar} />}
      <p style={{ fontSize: 12, color: '#888', marginTop: 10 }}>
        A validação e a assinatura são feitas pelo tesoureiro em {String(dados.url_publica).replace(/^https?:\/\//, '')}/recibos. Esta lista é a cópia guardada no sistema — clique em Sincronizar para trazer o que ele validou desde a última vez. Recibos não validados só abrem como prévia, sem assinatura.
      </p>
    </div>
  );
}
