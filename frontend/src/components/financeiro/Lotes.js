import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { baixarDireto } from '../../utils/baixarDireto';
import {
  estiloInput, btnPrimario, btnPerigo, btnCinza, btnAzul, cardEstilo, thEstilo, tdEstilo, rotulo, dica,
  formatarMoeda, formatData, hojeISO, Modal,
} from './comum';

const FORMAS = { transferencia: 'Transferência', pix: 'Pix', dinheiro: 'Dinheiro', cartao_debito: 'Cartão de débito', cartao_credito: 'Cartão de crédito' };
const MOTIVOS = { desconto: 'Desconto', ajuste: 'Ajuste', arredondamento: 'Arredondamento', outro: 'Outro' };

function mesAnterior() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const mesBR = (m) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '');

// ─── Receber em lote (RE-05 a RE-10, RE-12) e leitura do demonstrativo ─────
// (Etapa 2B: RE-26 a RE-33, RE-37)

const cent = (v) => Math.round(Number(v || 0) * 100);
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const AJUSTE = { subtotal: 'pelo subtotal do bloco', proporcao: 'pela proporção das outras linhas', regra: 'pela regra do aluno' };
const corBadge = (fundo, cor) => ({ display: 'inline-block', padding: '1px 7px', borderRadius: 10, fontSize: 11, fontWeight: 600, background: fundo, color: cor, marginRight: 4 });

export function ModalReceberLote({ onFechar, onConfirmado }) {
  const [instituicoes, setInstituicoes] = useState([]);
  const [instituicaoId, setInstituicaoId] = useState('');
  const [mes, setMes] = useState(mesAnterior());
  const [data, setData] = useState(hojeISO());
  const [forma, setForma] = useState('transferencia');
  const [valor, setValor] = useState('');
  const [arquivos, setArquivos] = useState([]);
  const [lista, setLista] = useState(null); // { do_mes, atrasadas }
  const [marcadas, setMarcadas] = useState(new Set());
  const [verAtrasadas, setVerAtrasadas] = useState(false);
  const [leitura, setLeitura] = useState(null); // resposta de /ler-demonstrativo
  const [lendo, setLendo] = useState(false);
  const [conf, setConf] = useState({}); // indice → { mensalidade_id ('' | 'nao' | id), confirmada, repasse, situacao }
  const [totalDoc, setTotalDoc] = useState('');
  const [calculo, setCalculo] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [motivoTexto, setMotivoTexto] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const seq = useRef(0);
  const inputArquivo = useRef(null);

  useEffect(() => {
    axios.get('/instituicoes').then(r => {
      const b = r.data.filter(i => i.forma_recebimento === 'liquido');
      setInstituicoes(b);
      if (b.length === 1) setInstituicaoId(b[0].id);
    });
  }, []);

  useEffect(() => {
    setLeitura(null); setConf({});
    if (!instituicaoId || !mes) { setLista(null); return; }
    setLista(null); setErro(''); setCalculo(null);
    axios.get(`/lotes-recebimento/em-aberto?instituicao_id=${instituicaoId}&mes=${mes}`).then(r => {
      setLista(r.data);
      setMarcadas(new Set(r.data.do_mes.map(m => m.id)));
      setVerAtrasadas(false);
    }).catch(ex => setErro(ex.response?.data?.erro || 'Erro ao carregar as mensalidades'));
  }, [instituicaoId, mes]);

  // Ctrl+V com print: entra como mais um arquivo (RE-27)
  useEffect(() => {
    const colar = (e) => {
      const imagens = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
      if (!imagens.length) return;
      e.preventDefault();
      setArquivos(a => [...a, ...imagens.map((f, k) => new File([f], `print-${a.length + k + 1}.png`, { type: f.type || 'image/png' }))]);
    };
    document.addEventListener('paste', colar);
    return () => document.removeEventListener('paste', colar);
  }, []);
  useEffect(() => { setLeitura(null); setConf({}); }, [arquivos]);

  const todas = lista ? [...lista.do_mes, ...lista.atrasadas] : [];
  const porId = new Map(todas.map(m => [m.id, m]));

  // Linhas do documento que viram baixa: pagas, não repetidas, com aluno
  const linhasDoc = leitura ? leitura.linhas.map(l => ({ ...l, ...conf[l.indice] })) : [];
  const conta = (l) => l.situacao === 'pago' && !l.repetida;
  const baixas = linhasDoc.filter(l => conta(l) && l.mensalidade_id && l.mensalidade_id !== 'nao');
  const pendentes = linhasDoc.filter(l => !l.repetida && (l.situacao === 'perguntar' || (l.situacao === 'pago' && (!l.mensalidade_id || (l.mensalidade_id !== 'nao' && !l.confirmada)))));
  const itensDoLote = leitura
    ? baixas.map(l => ({ mensalidade_id: l.mensalidade_id, valor_liquido: l.repasse }))
    : todas.filter(m => marcadas.has(m.id)).map(m => ({ mensalidade_id: m.id }));

  const corpo = () => ({
    instituicao_id: instituicaoId, mes_referencia: `${mes}-01`, data_recebimento: data, forma_pagamento: forma,
    valor_recebido: valor, itens: itensDoLote,
    motivo_diferenca: motivo || null, motivo_texto: motivoTexto,
    ...(leitura ? {
      origem: leitura.origem,
      total_documento: totalDoc === '' ? null : totalDoc,
      relacoes: baixas.map(l => ({ mensalidade_id: l.mensalidade_id, nome: l.nome, responsavel: l.responsavel, bloco: l.bloco })),
    } : {}),
  });
  const chaveItens = JSON.stringify(itensDoLote);

  // Recalcula no servidor a cada mudança (o servidor é a fonte do cálculo)
  useEffect(() => {
    if (!lista || !itensDoLote.length || !(Number(valor) > 0)) { setCalculo(null); return; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      axios.post('/lotes-recebimento/simular', corpo()).then(r => { if (n === seq.current) { setCalculo(r.data); setErro(''); } })
        .catch(ex => { if (n === seq.current) { setCalculo(null); setErro(ex.response?.data?.erro || 'Erro ao calcular'); } });
    }, 250);
    return () => clearTimeout(t);
  }, [lista, chaveItens, valor]); // eslint-disable-line react-hooks/exhaustive-deps

  const lerDocumento = async () => {
    setLendo(true); setErro(''); setLeitura(null);
    try {
      const f = new FormData();
      f.append('instituicao_id', instituicaoId);
      f.append('mes', mes);
      arquivos.forEach(a => f.append('anexos', a));
      const r = await axios.post('/lotes-recebimento/ler-demonstrativo', f);
      const d = r.data;
      setLista({ do_mes: d.do_mes, atrasadas: d.atrasadas });
      const c = {};
      for (const l of d.linhas) {
        c[l.indice] = {
          mensalidade_id: l.mensalidade_id || '',
          confirmada: !!l.mensalidade_id && ['memorizada', 'exata'].includes(l.confianca),
          repasse: l.repasse ?? '',
          situacao: l.situacao,
        };
      }
      setConf(c);
      setTotalDoc(d.totais.geral ?? '');
      if (!valor) setValor(String(d.totais.geral ?? d.totais.soma_pagas ?? ''));
      setLeitura(d);
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao ler o demonstrativo'); }
    setLendo(false);
  };
  const mudar = (indice, campos) => setConf(c => ({ ...c, [indice]: { ...c[indice], ...campos } }));

  const alternar = (id) => setMarcadas(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const marcadasLista = todas.filter(m => marcadas.has(m.id));
  const somaBruto = (leitura ? baixas.map(l => porId.get(l.mensalidade_id)).filter(Boolean) : marcadasLista).reduce((s, m) => s + cent(m.bruto), 0);
  const somaLiquido = marcadasLista.reduce((s, m) => s + cent(m.liquido), 0);
  const diferenca = calculo ? Number(calculo.diferenca) : null;

  // Quatro totais (RE-31): linhas do documento, total do documento, depósito, baixas
  const somaLinhas = linhasDoc.filter(conta).reduce((s, l) => s + cent(l.repasse), 0);
  const somaBaixas = baixas.reduce((s, l) => s + cent(l.repasse), 0);
  const deposito = cent(valor);
  const docInformado = totalDoc !== '';
  const totaisBatem = !leitura || ((!docInformado || (cent(totalDoc) === somaLinhas && cent(totalDoc) === somaBaixas)) && somaLinhas === somaBaixas && somaBaixas === deposito);
  const temDiferenca = (diferenca !== null && diferenca !== 0) || (leitura && calculo && !totaisBatem);
  const podeConfirmar = calculo && calculo.pode_distribuir && data && !pendentes.length
    && (!temDiferenca || (motivo && (motivo !== 'outro' || motivoTexto.trim()))) && !salvando;

  const confirmar = async () => {
    setSalvando(true); setErro('');
    try {
      let r;
      if (arquivos.length) {
        const f = new FormData();
        f.append('dados', JSON.stringify(corpo()));
        arquivos.forEach(a => f.append('anexos', a));
        r = await axios.post('/lotes-recebimento', f);
      } else r = await axios.post('/lotes-recebimento', corpo());
      onConfirmado(r.data);
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao confirmar o lote'); setSalvando(false); }
  };

  const Linha = ({ m, mostrarMes }) => {
    const marcada = marcadas.has(m.id);
    return (
      <tr style={{ borderTop: '1px solid #f0f0f0', opacity: marcada ? 1 : 0.55 }}>
        <td style={{ ...tdEstilo, width: 30 }}><input type="checkbox" checked={marcada} onChange={() => alternar(m.id)} /></td>
        <td style={tdEstilo}>{m.aluno.nome}<div style={dica}>{m.descricao}{mostrarMes ? ` · ref. ${mesBR(m.mes_referencia)}` : ''}</div></td>
        <td style={{ ...tdEstilo, textAlign: 'right' }}>{formatarMoeda(m.bruto)}</td>
        <td style={{ ...tdEstilo, textAlign: 'right', color: '#888' }}>{marcada ? formatarMoeda(m.instituicao) : ''}</td>
        <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{marcada ? formatarMoeda(m.liquido) : <span style={{ fontWeight: 400, color: '#888', fontSize: 12 }}>fica em aberto</span>}</td>
      </tr>
    );
  };

  // ── conferência ──
  const usadas = new Map(); // mensalidade_id → indice da linha
  for (const l of linhasDoc) if (l.mensalidade_id && l.mensalidade_id !== 'nao') usadas.set(l.mensalidade_id, l.indice);
  const foraDoDocumento = lista ? lista.do_mes.filter(m => !usadas.has(m.id)) : [];
  const alertasDa = (l) => {
    const m = porId.get(l.mensalidade_id);
    const a = [];
    if (m && cent(l.repasse) !== cent(m.liquido)) {
      const pct = l.valor_cheio ? ` (${Math.round((cent(l.repasse) / cent(l.valor_cheio)) * 1000) / 10}% do valor cheio)` : '';
      a.push(`Repasse diferente da regra: esperado ${formatarMoeda(m.liquido)}${pct}`);
    }
    if (m && l.valor_cheio !== null && l.valor_cheio !== undefined && cent(l.valor_cheio) !== cent(m.bruto)) a.push(`Valor cheio ${formatarMoeda(l.valor_cheio)} no documento, ${formatarMoeda(m.bruto)} no cadastro`);
    if (l.data_fora && l.data?.mes) a.push(`Data em ${MESES_ABREV[l.data.mes - 1]}, fora do mês das demais linhas`);
    if (m && m.mes_referencia < `${mes}-01`) a.push(`Baixa a mensalidade atrasada de ${mesBR(m.mes_referencia)}`);
    return a;
  };
  const divergentes = linhasDoc.filter(l => conta(l) && alertasDa(l).length);
  const naoPagos = linhasDoc.filter(l => l.situacao === 'nao_pago');
  const relacionados = linhasDoc.filter(l => conta(l) && l.mensalidade_id && l.mensalidade_id !== 'nao' && l.confirmada);

  const opcoesMensalidade = (l) => {
    const sugeridas = todas.filter(m => (l.candidatos || []).includes(m.aluno.id));
    const resto = todas.filter(m => !(l.candidatos || []).includes(m.aluno.id));
    const op = (m) => (
      <option key={m.id} value={m.id} disabled={usadas.has(m.id) && usadas.get(m.id) !== l.indice}>
        {m.aluno.nome} · {mesBR(m.mes_referencia)} · {formatarMoeda(m.liquido)}
      </option>
    );
    return (
      <>
        <option value="">{todas.length === 0 ? 'Nenhuma mensalidade em aberto' : l.confianca === 'nenhuma' ? 'Não encontrado: escolha o aluno...' : 'Escolha o aluno...'}</option>
        <option value="nao">— Não baixar esta linha —</option>
        {sugeridas.length > 0 && <optgroup label="Sugeridos">{sugeridas.map(op)}</optgroup>}
        <optgroup label="Todos em aberto nesta instituição">{resto.map(op)}</optgroup>
      </>
    );
  };

  // Função (não componente): o campo de repasse não perde o foco ao digitar
  const linhaDoc = (l) => {
    const alertas = conta(l) ? alertasDa(l) : [];
    const precisa = !l.repetida && l.situacao === 'pago' && (!l.mensalidade_id || (l.mensalidade_id !== 'nao' && !l.confirmada));
    const apagada = l.repetida || l.situacao === 'nao_pago' || l.mensalidade_id === 'nao';
    return (
      <tr key={l.indice} style={{ borderTop: '1px solid #f0f0f0', background: precisa || l.situacao === 'perguntar' ? '#fffbea' : undefined, opacity: apagada ? 0.6 : 1 }}>
        <td style={{ ...tdEstilo, fontSize: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{l.nome}</div>
          {l.responsavel && <div style={dica}>resp. {l.responsavel}</div>}
          <div style={dica}>{[l.bloco, leitura.paginas.length > 1 ? leitura.paginas[l.pagina] : null].filter(Boolean).join(' · ')}</div>
        </td>
        <td style={tdEstilo}>
          {l.repetida ? <span style={corBadge('#eee', '#666')}>Repetida em outro print: não conta</span>
            : l.situacao === 'nao_pago' ? <span style={corBadge('#ffebee', '#c62828')}>Em vermelho: não pagou, segue em aberto</span>
            : (
              <>
                {l.situacao === 'perguntar' && (
                  <select value="" onChange={e => mudar(l.indice, { situacao: e.target.value })} style={{ ...estiloInput, marginBottom: 4, borderColor: '#f9a825' }}>
                    <option value="">Cor diferente: pagou?</option>
                    <option value="pago">Pagou</option>
                    <option value="nao_pago">Não pagou</option>
                  </select>
                )}
                {l.situacao === 'pago' && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <select value={l.mensalidade_id} onChange={e => mudar(l.indice, { mensalidade_id: e.target.value, confirmada: true })}
                      style={{ ...estiloInput, borderColor: precisa ? '#f9a825' : undefined }}>
                      {opcoesMensalidade(l)}
                    </select>
                    {precisa && l.mensalidade_id && (
                      <button type="button" onClick={() => mudar(l.indice, { confirmada: true })} style={{ ...btnCinza, whiteSpace: 'nowrap' }} title="Confirmar a sugestão">✔ É este</button>
                    )}
                  </div>
                )}
                <div style={{ marginTop: 2 }}>
                  {l.confianca === 'memorizada' && <span style={corBadge('#e8f5e9', '#2e7d32')}>memorizado</span>}
                  {l.confianca === 'aproximada' && !l.confirmada && <span style={corBadge('#fff8e1', '#b26a00')}>nome parecido: confirme</span>}
                  {l.confianca === 'ambigua' && !l.confirmada && <span style={corBadge('#fff8e1', '#b26a00')}>mais de um possível: escolha</span>}
                </div>
              </>
            )}
        </td>
        <td style={{ ...tdEstilo, textAlign: 'right', fontSize: 12, color: '#666' }}>{l.valor_cheio !== null && l.valor_cheio !== undefined ? formatarMoeda(l.valor_cheio) : '—'}</td>
        <td style={{ ...tdEstilo, textAlign: 'right', width: 110 }}>
          <input type="number" step="0.01" min="0" value={l.repasse} onChange={e => mudar(l.indice, { repasse: e.target.value })}
            style={{ ...estiloInput, textAlign: 'right', padding: '4px 6px', fontWeight: 600, borderColor: l.leitura_ajustada ? '#f9a825' : undefined }} />
        </td>
        <td style={{ ...tdEstilo, fontSize: 12 }}>
          {l.leitura_ajustada && <div style={{ color: '#b26a00' }}>Leitura incerta (lido {formatarMoeda(l.repasse_lido)}), ajustada {AJUSTE[l.leitura_ajustada]}. Confira no documento.</div>}
          {alertas.map(a => <div key={a} style={{ color: '#c62828' }}>! {a}</div>)}
        </td>
      </tr>
    );
  };

  const Total = ({ rotulo: r, valor: v, ok }) => (
    <span style={{ whiteSpace: 'nowrap' }}>{r} <strong style={{ color: ok === false ? '#c62828' : undefined }}>{formatarMoeda(v / 100)}</strong></span>
  );

  return (
    <Modal titulo="Receber em lote" onFechar={onFechar} largura={leitura ? 1080 : 820}>
      {instituicoes.length === 0 ? (
        <p style={{ fontSize: 13, color: '#888' }}>Nenhuma instituição ativa do tipo "recebo já descontado". Cadastre em Financeiro → Instituições.</p>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
            <div>
              <label style={rotulo}>Instituição</label>
              <select value={instituicaoId} onChange={e => setInstituicaoId(e.target.value)} style={estiloInput}>
                <option value="">Selecione...</option>
                {instituicoes.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
              </select>
            </div>
            <div>
              <label style={rotulo}>Mês de referência</label>
              <input type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} style={estiloInput} />
              <div style={dica}>O das mensalidades pagas. Depósito adiantado (ex.: em dezembro, as de janeiro): escolha o mês seguinte, e as mensalidades dele são geradas na hora.</div>
            </div>
            <div>
              <label style={rotulo}>Data do depósito</label>
              <input type="date" value={data} onChange={e => setData(e.target.value)} style={estiloInput} />
            </div>
            <div>
              <label style={rotulo}>Forma</label>
              <select value={forma} onChange={e => setForma(e.target.value)} style={estiloInput}>
                {Object.entries(FORMAS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'flex-start' }}>
            <div style={{ width: 200 }}>
              <label style={rotulo}>Valor depositado (R$)</label>
              <input type="number" step="0.01" min="0" value={valor} onChange={e => setValor(e.target.value)} style={{ ...estiloInput, fontWeight: 600 }} autoFocus />
              {leitura && <div style={dica}>Confira com o extrato do banco.</div>}
            </div>
            <div style={{ flex: 1, border: '1px dashed #ccc', borderRadius: 6, padding: 10 }}>
              <label style={rotulo}>Demonstrativo da instituição (opcional)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input ref={inputArquivo} type="file" multiple accept=".xlsx,.pdf,.jpg,.jpeg,.png" style={{ display: 'none' }}
                  onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; setArquivos(a => [...a, ...f]); }} />
                <button type="button" onClick={() => inputArquivo.current?.click()} style={btnCinza}>Escolher arquivo</button>
                <span style={{ fontSize: 12, color: '#888' }}>ou cole o print aqui com Ctrl+V</span>
                {arquivos.length > 0 && instituicaoId && (
                  <button type="button" onClick={lerDocumento} disabled={lendo} style={{ ...btnAzul, marginLeft: 'auto', opacity: lendo ? 0.6 : 1 }}>
                    {lendo ? 'Lendo...' : leitura ? '↻ Ler de novo' : 'Ler demonstrativo'}
                  </button>
                )}
              </div>
              {arquivos.length > 0 && (
                <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {arquivos.map((a, i) => (
                    <span key={i} style={{ ...corBadge('#f0f0f0', '#333'), fontWeight: 400, fontSize: 12 }}>
                      {a.name} <button type="button" onClick={() => setArquivos(l => l.filter((_, k) => k !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#c62828', padding: 0 }}>×</button>
                    </span>
                  ))}
                </div>
              )}
              <div style={dica}>
                Excel (melhor: leitura exata), PDF ou prints, até 10 MB cada. No print, aumente o zoom da planilha para 200% e faça um print por coluna de blocos.
                {lendo && ' A leitura é feita aqui no servidor, sem enviar o documento para fora: pode levar alguns segundos por print.'}
                {' '}Fica guardado junto ao lote, fora da área pública.
              </div>
            </div>
          </div>

          {!lista ? (instituicaoId && !erro && <p style={{ color: '#888' }}>Carregando...</p>) : leitura ? (
            <>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, marginBottom: 8 }}>
                <span style={{ color: '#2e7d32' }}>✔ {relacionados.length} relacionado{relacionados.length !== 1 ? 's' : ''}</span>
                {pendentes.length > 0 && <span style={{ color: '#b26a00', fontWeight: 600 }}>? {pendentes.length} para confirmar</span>}
                {divergentes.length > 0 && <span style={{ color: '#c62828' }}>! {divergentes.length} com divergência</span>}
                {naoPagos.length > 0 && <span style={{ color: '#c62828' }}>✖ {naoPagos.length} em vermelho (não pagaram)</span>}
                <span style={{ color: '#666' }}>○ {foraDoDocumento.length} em aberto fora do documento</span>
              </div>
              {todas.length === 0 && (
                <div style={{ background: '#ffebee', color: '#b71c1c', padding: '8px 10px', borderRadius: 6, fontSize: 13, marginBottom: 6 }}>
                  Não há nenhuma mensalidade em aberto desta instituição até {mesBR(mes)}, por isso a lista de alunos está vazia.
                  Se o depósito é adiantado (as do mês seguinte), troque o mês de referência. Se essas mensalidades já foram
                  baixadas uma a uma em Faturas, não há o que baixar aqui. Dá para escolher até o mês seguinte ao atual.
                </div>
              )}
              {leitura.avisos.map(a => <div key={a} style={{ background: '#fff8e1', color: '#8a5a00', padding: '6px 10px', borderRadius: 6, fontSize: 13, marginBottom: 6 }}>{a}</div>)}
              <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee', maxHeight: '44vh', overflow: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#fafafa' }}>
                      <th style={thEstilo}>No documento</th>
                      <th style={{ ...thEstilo, width: 330 }}>Aluno no sistema</th>
                      <th style={{ ...thEstilo, textAlign: 'right' }}>Valor cheio</th>
                      <th style={{ ...thEstilo, textAlign: 'right' }}>Repasse</th>
                      <th style={thEstilo}>Conferência</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhasDoc.length === 0 && (
                      <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#aaa', fontSize: 13 }}>Nenhuma linha de aluno encontrada no documento.</td></tr>
                    )}
                    {linhasDoc.map(linhaDoc)}
                    {foraDoDocumento.length > 0 && (
                      <tr><td colSpan={5} style={{ ...tdEstilo, background: '#fafafa', fontSize: 12, color: '#666' }}>
                        <strong>Em aberto e fora do documento</strong> (seguem em aberto): {foraDoDocumento.map(m => m.aluno.nome).join(', ')}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee', maxHeight: '42vh', overflow: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#fafafa' }}>
                    <th style={thEstilo}></th>
                    <th style={thEstilo}>Aluno</th>
                    <th style={{ ...thEstilo, textAlign: 'right' }}>Bruto</th>
                    <th style={{ ...thEstilo, textAlign: 'right' }}>Instituição</th>
                    <th style={{ ...thEstilo, textAlign: 'right' }}>Líquido</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.do_mes.length === 0 && (
                    <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#aaa', fontSize: 13 }}>Nenhuma mensalidade em aberto desta instituição em {mesBR(mes)}.</td></tr>
                  )}
                  {lista.do_mes.map(m => <Linha key={m.id} m={m} />)}
                  {lista.atrasadas.length > 0 && (
                    <tr><td colSpan={5} style={{ padding: '8px 16px', borderTop: '1px solid #f0f0f0' }}>
                      <button onClick={() => setVerAtrasadas(v => !v)} style={btnCinza}>
                        {verAtrasadas ? '− Ocultar' : '+ Incluir'} atrasadas de outros meses ({lista.atrasadas.length})
                      </button>
                    </td></tr>
                  )}
                  {verAtrasadas && lista.atrasadas.map(m => <Linha key={m.id} m={m} mostrarMes />)}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ marginTop: 12, padding: 12, background: '#fafafa', borderRadius: 6, fontSize: 13 }}>
            {leitura ? (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <Total rotulo="Linhas" valor={somaLinhas} ok={!docInformado || cent(totalDoc) === somaLinhas} />
                <span>{!docInformado || cent(totalDoc) === somaLinhas ? '=' : '≠'}</span>
                <span style={{ whiteSpace: 'nowrap' }}>Documento{' '}
                  <input type="number" step="0.01" min="0" value={totalDoc} onChange={e => setTotalDoc(e.target.value)} placeholder="sem total"
                    style={{ ...estiloInput, width: 110, display: 'inline-block', padding: '3px 6px', fontWeight: 600 }} />
                </span>
                <span>{!docInformado || cent(totalDoc) === somaBaixas ? '=' : '≠'}</span>
                <Total rotulo="Baixas" valor={somaBaixas} ok={somaBaixas === somaLinhas} />
                <span>{somaBaixas === deposito ? '=' : '≠'}</span>
                <Total rotulo="Depósito" valor={deposito} ok={somaBaixas === deposito} />
                <span style={{ color: '#888' }}>· {baixas.length} mensalidade{baixas.length !== 1 ? 's' : ''} · bruto {formatarMoeda(somaBruto / 100)}</span>
                {calculo && totaisBatem && !temDiferenca && <span style={{ color: '#2e7d32', fontWeight: 700 }}>✔ tudo bate</span>}
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
                <span><strong>{marcadas.size}</strong> mensalidade{marcadas.size !== 1 ? 's' : ''}</span>
                <span>Bruto {formatarMoeda(somaBruto / 100)}</span>
                <span>Esperado <strong>{formatarMoeda(calculo ? calculo.esperado : somaLiquido / 100)}</strong></span>
                {calculo && (
                  <span style={{ color: diferenca !== 0 ? '#c62828' : '#2e7d32', fontWeight: 700 }}>
                    Diferença {formatarMoeda(calculo.diferenca)} {diferenca !== 0 ? '' : '✔'}
                  </span>
                )}
              </div>
            )}
            {leitura && pendentes.length > 0 && (
              <div style={{ marginTop: 8, color: '#b26a00' }}>Resolva as linhas destacadas em amarelo: escolha o aluno, confirme a sugestão ou marque "não baixar".</div>
            )}
            {temDiferenca && (
              <div style={{ marginTop: 10 }}>
                <div style={{ color: '#c62828', marginBottom: 8 }}>
                  {leitura
                    ? (somaLinhas !== somaBaixas ? 'Há linhas pagas no documento que não vão virar baixa. ' : '')
                      + (docInformado && cent(totalDoc) !== somaLinhas ? 'As linhas não somam o total do documento (falta um print ou a leitura errou um valor). ' : '')
                      + (somaBaixas !== deposito ? 'O depósito é diferente da soma das baixas. ' : '')
                      + 'Corrija as linhas ou informe o motivo.'
                    : diferenca < 0 && calculo.faltam_alunos
                      ? `Falta o equivalente a ${calculo.faltam_alunos} mensalidade${calculo.faltam_alunos > 1 ? 's' : ''}. Desmarque quem não pagou ou informe o motivo.`
                      : diferenca < 0 ? 'O valor recebido é menor que o esperado. Desmarque quem não pagou ou informe o motivo.'
                        : 'O valor recebido é maior que o esperado. Confira o valor ou informe o motivo.'}
                </div>
                {!calculo.pode_distribuir && <div style={{ color: '#c62828', marginBottom: 8 }}>A diferença não cabe nas mensalidades marcadas.</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <select value={motivo} onChange={e => setMotivo(e.target.value)} style={{ ...estiloInput, width: 200 }}>
                    <option value="">Motivo da diferença...</option>
                    {Object.entries(MOTIVOS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <input value={motivoTexto} onChange={e => setMotivoTexto(e.target.value)} placeholder={motivo === 'outro' ? 'Descreva o motivo (obrigatório)' : 'Detalhe (opcional)'} style={estiloInput} />
                </div>
                {diferenca !== 0 && <div style={dica}>Com motivo, a diferença entre depósito e baixas é distribuída entre as mensalidades na proporção do valor de cada uma.</div>}
              </div>
            )}
          </div>
        </>
      )}

      {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button onClick={onFechar} style={btnCinza}>Cancelar</button>
        <button onClick={confirmar} disabled={!podeConfirmar} style={{ ...btnPrimario, opacity: podeConfirmar ? 1 : 0.5 }}>
          {salvando ? 'Confirmando...' : `Confirmar lote${itensDoLote.length ? ` (${itensDoLote.length})` : ''}`}
        </button>
      </div>
    </Modal>
  );
}

// ─── Detalhe e desfazer (RE-11) ─────────────────────────────────────────────

export function ModalDetalheLote({ loteId, onFechar, onDesfeito }) {
  const [lote, setLote] = useState(null);
  const [erro, setErro] = useState('');
  const [desfazendo, setDesfazendo] = useState(false);
  const [motivo, setMotivo] = useState('');

  const carregar = () => axios.get(`/lotes-recebimento/${loteId}`).then(r => setLote(r.data)).catch(ex => setErro(ex.response?.data?.erro || 'Erro ao carregar'));
  useEffect(() => { carregar(); }, [loteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const desfazer = async () => {
    setErro('');
    try {
      await axios.post(`/lotes-recebimento/${loteId}/desfazer`, { motivo });
      setDesfazendo(false); carregar(); onDesfeito?.();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao desfazer'); }
  };

  return (
    <Modal titulo="Lote de recebimento" onFechar={onFechar} largura={720}>
      {!lote ? <p style={{ color: '#888' }}>{erro || 'Carregando...'}</p> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, fontSize: 13, marginBottom: 12 }}>
            <div><div style={dica}>INSTITUIÇÃO</div>{lote.Instituicao?.nome}</div>
            <div><div style={dica}>REFERÊNCIA</div>{mesBR(lote.mes_referencia)}</div>
            <div><div style={dica}>DEPÓSITO</div>{formatData(lote.data_recebimento)} · {FORMAS[lote.forma_pagamento]}</div>
            <div><div style={dica}>REGISTRADO POR</div>{lote.RegistradoPor?.nome}</div>
            <div><div style={dica}>RECEBIDO</div><strong>{formatarMoeda(lote.valor_recebido)}</strong></div>
            <div><div style={dica}>ESPERADO</div>{formatarMoeda(lote.valor_esperado)}</div>
            <div><div style={dica}>BRUTO</div>{formatarMoeda(lote.valor_bruto)}</div>
            <div><div style={dica}>DIFERENÇA</div>{formatarMoeda(lote.diferenca)}{lote.motivo_diferenca && <div style={dica}>{lote.motivo_diferenca}</div>}</div>
            {lote.origem !== 'manual' && <div><div style={dica}>ORIGEM</div>Lido do demonstrativo ({lote.origem === 'xlsx' ? 'Excel' : 'imagem'})</div>}
            {lote.total_documento !== null && lote.total_documento !== undefined && <div><div style={dica}>TOTAL DO DOCUMENTO</div>{formatarMoeda(lote.total_documento)}</div>}
          </div>
          {lote.desfeito_em && (
            <div style={{ background: '#ffebee', color: '#c62828', padding: 10, borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
              Desfeito em {formatData(lote.desfeito_em)} por {lote.DesfeitoPor?.nome}: {lote.motivo_desfazer}. As mensalidades voltaram a ficar em aberto.
            </div>
          )}
          <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee', maxHeight: '40vh', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: '#fafafa' }}>
                <th style={thEstilo}>Aluno</th><th style={thEstilo}>Ref.</th>
                <th style={{ ...thEstilo, textAlign: 'right' }}>Bruto</th><th style={{ ...thEstilo, textAlign: 'right' }}>Instituição</th><th style={{ ...thEstilo, textAlign: 'right' }}>Líquido</th>
              </tr></thead>
              <tbody>
                {lote.itens.map(i => (
                  <tr key={i.mensalidade_id} style={{ borderTop: '1px solid #f0f0f0' }}>
                    <td style={tdEstilo}>{i.aluno}</td>
                    <td style={tdEstilo}>{mesBR(i.mes_referencia)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right' }}>{formatarMoeda(i.bruto)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right', color: '#888' }}>{formatarMoeda(i.instituicao)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda(i.liquido)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
          {desfazendo && (
            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo para desfazer o lote inteiro (obrigatório)" style={estiloInput} autoFocus />
              <button onClick={desfazer} disabled={!motivo.trim()} style={{ ...btnPerigo, opacity: motivo.trim() ? 1 : 0.5 }}>Desfazer as {lote.itens.length}</button>
              <button onClick={() => setDesfazendo(false)} style={btnCinza}>Voltar</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            {(lote.anexos || []).map(a => (
              <button key={a.indice} onClick={() => baixarDireto(`/lotes-recebimento/${lote.id}/anexo/${a.indice}`)} style={btnAzul} title={a.nome}>
                {lote.anexos.length > 1 ? `Demonstrativo ${a.indice + 1}` : 'Ver demonstrativo'}
              </button>
            ))}
            {!lote.desfeito_em && !desfazendo && <button onClick={() => setDesfazendo(true)} style={btnPerigo}>↺ Desfazer lote</button>}
            <button onClick={onFechar} style={btnCinza}>Fechar</button>
          </div>
        </>
      )}
    </Modal>
  );
}

// ─── Histórico de lotes de uma instituição ──────────────────────────────────

export function ModalHistoricoLotes({ instituicao, onFechar }) {
  const [lotes, setLotes] = useState(null);
  const [aberto, setAberto] = useState(null);
  const carregar = () => axios.get(`/lotes-recebimento?instituicao_id=${instituicao.id}`).then(r => setLotes(r.data));
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal titulo={`Lotes recebidos · ${instituicao.nome}`} onFechar={onFechar} largura={760}>
      {!lotes ? <p style={{ color: '#888' }}>Carregando...</p> : lotes.length === 0 ? (
        <p style={{ fontSize: 13, color: '#888' }}>Nenhum lote registrado. Use Faturas → Receber em lote.</p>
      ) : (
        <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Depósito</th><th style={thEstilo}>Ref.</th><th style={thEstilo}>Mensalidades</th>
              <th style={{ ...thEstilo, textAlign: 'right' }}>Recebido</th><th style={thEstilo}>Situação</th><th style={thEstilo}></th>
            </tr></thead>
            <tbody>
              {lotes.map(l => (
                <tr key={l.id} style={{ borderTop: '1px solid #f0f0f0', color: l.desfeito_em ? '#aaa' : undefined }}>
                  <td style={tdEstilo}>{formatData(l.data_recebimento)}</td>
                  <td style={tdEstilo}>{mesBR(l.mes_referencia)}</td>
                  <td style={tdEstilo}>{l.quantidade}</td>
                  <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda(l.valor_recebido)}</td>
                  <td style={{ ...tdEstilo, fontSize: 12 }}>{l.desfeito_em ? 'Desfeito' : Number(l.diferenca) !== 0 ? `Com diferença (${formatarMoeda(l.diferenca)})` : 'Confirmado'}</td>
                  <td style={tdEstilo}><button onClick={() => setAberto(l.id)} style={btnCinza}>Ver</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {aberto && <ModalDetalheLote loteId={aberto} onFechar={() => setAberto(null)} onDesfeito={carregar} />}
    </Modal>
  );
}
