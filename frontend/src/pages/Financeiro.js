import React, { useState, useEffect } from 'react';
import axios from 'axios';
import GraficoArea from '../components/GraficoArea';
import Avatar from '../components/Avatar';

import ListaInstituicoes from '../components/financeiro/Instituicoes';
import { ModalReceberLote, ModalDetalheLote } from '../components/financeiro/Lotes';
import {
  estiloInput, btnPrimario, btnVerde, btnAzul, btnPerigo, btnCinza, cardEstilo, thEstilo, rotulo, dica,
  hojeISO, formatData, formatarMoeda, descreverRegra, Modal, CampoRegra, PerguntaAplicarEmAberto,
} from '../components/financeiro/comum';

const PERIODICIDADE_LABEL = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual' };
const STATUS_ASSINATURA_LABEL = { ativa: 'Ativa', pausada: 'Pausada', finalizada: 'Finalizada' };

// Vencida = pendente com a data PREVISTA de recebimento já passada. Na forma
// B (instituição deposita no mês seguinte), antes disso a fatura está
// "Aguardando instituição", não vencida (RN-06, RE-16).
function statusFatura(f) {
  if (f.status !== 'pendente') return f.status;
  if ((f.data_prevista_recebimento || f.data_vencimento) < hojeISO()) return 'vencida';
  if (f.Instituicao?.forma_recebimento === 'liquido') return 'aguardando';
  return 'pendente';
}

const STATUS_FATURA_COR = { pendente: '#ef6c00', aguardando: '#6a1b9a', vencida: '#c62828', pago: '#2e7d32', cancelado: '#888' };
const STATUS_FATURA_BG = { pendente: '#fff3e0', aguardando: '#f3e5f5', vencida: '#ffebee', pago: '#e8f5e9', cancelado: '#f0f0f0' };
const STATUS_FATURA_LABEL = { pendente: 'Pendente', aguardando: 'Aguardando instituição', vencida: 'Vencida', pago: 'Pago', cancelado: 'Cancelado' };
const ORDEM_STATUS_FATURA = { vencida: 0, pendente: 1, aguardando: 2, pago: 3, cancelado: 4 };

function StatTile({ label, value, color, bg }) {
  return (
    <div style={{ background: bg, border: `1px solid ${color}33`, borderRadius: 8, padding: '16px 20px', flex: 1, minWidth: 150 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 'bold', color: '#1e2a38', marginTop: 6 }}>{value}</div>
    </div>
  );
}

// ─── Painel ──────────────────────────────────────────────────────────────────

function PainelFinanceiro() {
  const [dados, setDados] = useState(null);
  const [ano, setAno] = useState(new Date().getFullYear());

  useEffect(() => {
    axios.get(`/financeiro/painel?ano=${ano}`).then(r => setDados(r.data));
  }, [ano]);

  if (!dados) return <p style={{ color: '#888' }}>Carregando...</p>;

  const anoAtual = new Date().getFullYear();
  const anos = [anoAtual, anoAtual - 1, anoAtual - 2, anoAtual - 3, anoAtual - 4];

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatTile label="Em Aberto" value={dados.em_aberto} color="#ef6c00" bg="#fff3e0" />
        <StatTile label="Vencidas" value={dados.vencidas} color="#c62828" bg="#ffebee" />
        {dados.aguardando_instituicao > 0 && <StatTile label="Aguardando instituição" value={dados.aguardando_instituicao} color="#6a1b9a" bg="#f3e5f5" />}
        <StatTile label="Ganho líquido este mês" value={formatarMoeda(dados.ganhos_mes_atual)} color="#2e7d32" bg="#e8f5e9" />
        {Number(dados.instituicoes_mes_atual) > 0 && <StatTile label="Bruto este mês" value={formatarMoeda(dados.bruto_mes_atual)} color="#37474f" bg="#eceff1" />}
        {Number(dados.instituicoes_mes_atual) > 0 && <StatTile label="Parte das instituições" value={formatarMoeda(dados.instituicoes_mes_atual)} color="#6a1b9a" bg="#f3e5f5" />}
        {Number(dados.a_repassar) > 0 && <StatTile label="A repassar" value={formatarMoeda(dados.a_repassar)} color="#ad1457" bg="#fce4ec" />}
        <StatTile label="Ganho líquido mês passado" value={formatarMoeda(dados.ganhos_mes_passado)} color="#1565c0" bg="#e3f2fd" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: 16 }}>
        <div style={{ ...cardEstilo, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ fontSize: 14 }}>Resumo Faturas {ano}</strong>
            <div style={{ display: 'flex', gap: 4 }}>
              {anos.map(a => (
                <button key={a} onClick={() => setAno(a)}
                  style={{ padding: '4px 10px', fontSize: 12, borderRadius: 4, border: '1px solid #ddd', cursor: 'pointer',
                    background: ano === a ? '#1e2a38' : '#fff', color: ano === a ? '#fff' : '#555' }}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <GraficoArea serie={dados.serie} />
        </div>

        <div style={{ ...cardEstilo, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#1e2a38' }}>{dados.total_faturas}</div>
            <div style={{ fontSize: 12, color: '#888' }}>TOTAL FATURAS</div>
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#1e2a38' }}>{formatarMoeda(dados.total_ganho)}</div>
            <div style={{ fontSize: 12, color: '#888' }}>TOTAL GANHO</div>
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#1e2a38' }}>{dados.total_planos}</div>
            <div style={{ fontSize: 12, color: '#888' }}>PLANOS</div>
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#1e2a38' }}>{dados.total_assinaturas}</div>
            <div style={{ fontSize: 12, color: '#888' }}>ASSINATURAS ATIVAS</div>
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#1e2a38' }}>{dados.pct_pagas_em_atraso}%</div>
            <div style={{ fontSize: 12, color: '#888' }}>PAGAS EM ATRASO</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Planos ──────────────────────────────────────────────────────────────────

const formPlanoVazio = { nome: '', valor: '', periodicidade: 'mensal', descricao: '', instituicao_id: '', tipo_divisao: '', valor_divisao: '' };

// Instituições ativas da escola, para os selects de Planos e Assinaturas
function useInstituicoes() {
  const [lista, setLista] = useState([]);
  useEffect(() => { axios.get('/instituicoes?todas=true').then(r => setLista(r.data)).catch(() => setLista([])); }, []);
  return lista;
}

function ListaPlanos() {
  const [planos, setPlanos] = useState([]);
  const [mostrarTodos, setMostrarTodos] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(formPlanoVazio);
  const [erro, setErro] = useState('');
  const [perguntar, setPerguntar] = useState(null); // { plano_id, quantidade }
  const instituicoes = useInstituicoes();

  const carregar = () => { axios.get(`/planos?todos=${mostrarTodos}`).then(r => setPlanos(r.data)); };
  useEffect(carregar, [mostrarTodos]);

  const abrirNovo = () => { setEditandoId(null); setForm(formPlanoVazio); setModalAberto(true); setErro(''); };
  const abrirEdicao = (p) => {
    setEditandoId(p.id);
    setForm({
      nome: p.nome, valor: p.valor, periodicidade: p.periodicidade, descricao: p.descricao || '',
      instituicao_id: p.instituicao_id || '', tipo_divisao: p.tipo_divisao || '', valor_divisao: p.valor_divisao ?? '',
    });
    setModalAberto(true);
    setErro('');
  };

  const salvar = async (e) => {
    e.preventDefault(); setErro('');
    try {
      const dados = { ...form, ...(form.instituicao_id ? {} : { tipo_divisao: '', valor_divisao: '' }) };
      if (editandoId) {
        const r = await axios.put(`/planos/${editandoId}`, dados);
        if (r.data.em_aberto_afetadas > 0) setPerguntar({ plano_id: editandoId, quantidade: r.data.em_aberto_afetadas });
      } else await axios.post('/planos', dados);
      setModalAberto(false);
      carregar();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao salvar'); }
  };

  const desativar = async (p) => { await axios.delete(`/planos/${p.id}`); carregar(); };
  const ativar = async (p) => { await axios.put(`/planos/${p.id}`, { ativo: true }); carregar(); };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#555' }}>
          <input type="checkbox" checked={mostrarTodos} onChange={e => setMostrarTodos(e.target.checked)} />
          Mostrar inativos
        </label>
        <button style={btnPrimario} onClick={abrirNovo}>+ Novo Plano</button>
      </div>

      <div style={cardEstilo}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Nome</th>
              <th style={thEstilo}>Valor</th>
              <th style={thEstilo}>Ciclo de Pagamento</th>
              <th style={thEstilo}>Instituição</th>
              <th style={thEstilo}>Status</th>
              <th style={thEstilo}></th>
            </tr>
          </thead>
          <tbody>
            {planos.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#aaa' }}>Nenhum plano cadastrado.</td></tr>
            )}
            {planos.map(p => (
              <tr key={p.id} style={{ borderTop: '1px solid #f0f0f0' }}>
                <td style={{ padding: '10px 16px', fontSize: 14 }}>{p.nome}</td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>{formatarMoeda(p.valor)}</td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>{PERIODICIDADE_LABEL[p.periodicidade]}</td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>
                  {p.Instituicao?.nome || <span style={{ color: '#aaa' }}>—</span>}
                  {p.tipo_divisao && <div style={dica}>Regra própria: {descreverRegra(p.tipo_divisao, p.valor_divisao)}</div>}
                </td>
                <td style={{ padding: '10px 16px', fontSize: 12 }}>
                  <span style={{ color: p.ativo ? '#2e7d32' : '#c62828', fontWeight: 700 }}>{p.ativo ? 'Ativo' : 'Inativo'}</span>
                </td>
                <td style={{ padding: '10px 16px' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={() => abrirEdicao(p)} style={btnAzul}>Editar</button>
                    {p.ativo
                      ? <button onClick={() => desativar(p)} style={btnPerigo}>Desativar</button>
                      : <button onClick={() => ativar(p)} style={btnVerde}>Ativar</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalAberto && (
        <Modal titulo={editandoId ? 'Editar Plano' : 'Novo Plano de Pagamento'} onFechar={() => setModalAberto(false)}>
          <form onSubmit={salvar}>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Nome</label>
              <input required placeholder="Nome do plano" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} style={estiloInput} />
            </div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Valor (R$)</label>
                <input type="number" step="0.01" required value={form.valor} onChange={e => setForm(f => ({ ...f, valor: e.target.value }))} style={estiloInput} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Ciclo de pagamento</label>
                <select value={form.periodicidade} onChange={e => setForm(f => ({ ...f, periodicidade: e.target.value }))} style={estiloInput}>
                  {Object.entries(PERIODICIDADE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Descrição (opcional)</label>
              <input value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} style={estiloInput} />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={rotulo}>Instituição parceira</label>
              <select value={form.instituicao_id} onChange={e => setForm(f => ({ ...f, instituicao_id: e.target.value }))} style={estiloInput}>
                <option value="">Nenhuma (a mensalidade é toda do professor)</option>
                {instituicoes.filter(i => i.ativa || i.id === form.instituicao_id).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
              </select>
            </div>
            {form.instituicao_id && (
              <div style={{ marginBottom: 12 }}>
                <label style={rotulo}>Parte da instituição neste plano</label>
                <CampoRegra tipo={form.tipo_divisao} valor={form.valor_divisao}
                  textoVazio={(() => { const i = instituicoes.find(x => x.id === form.instituicao_id); return `A da instituição (${i ? descreverRegra(i.tipo_divisao, i.valor_divisao) : '—'})`; })()}
                  onChange={c => setForm(f => ({ ...f, ...c }))} />
              </div>
            )}
            {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" onClick={() => setModalAberto(false)} style={btnCinza}>Cancelar</button>
              <button type="submit" style={btnPrimario}>Salvar</button>
            </div>
          </form>
        </Modal>
      )}
      {perguntar && (
        <PerguntaAplicarEmAberto quantidade={perguntar.quantidade} onFechar={() => setPerguntar(null)}
          onAplicar={() => axios.post(`/planos/${perguntar.plano_id}/aplicar-em-aberto`)} />
      )}
    </div>
  );
}

// ─── Assinaturas ─────────────────────────────────────────────────────────────

const formAssinaturaVazio = {
  aluno_id: '', plano_id: '', dia_vencimento: 5, data_inicio: '', observacao: '',
  instituicao_id: '', valor_mensalidade: '', tipo_divisao: '', valor_divisao: '',
};

// Criar ou editar assinatura. Instituição, valor e regra vazios = os do plano
// (RE-02, RE-34, RE-35).
function ModalAssinatura({ assinatura, alunos, planos, instituicoes, onFechar, onSalva }) {
  const [form, setForm] = useState(assinatura ? {
    ...formAssinaturaVazio,
    aluno_id: assinatura.aluno_id, plano_id: assinatura.plano_id, dia_vencimento: assinatura.dia_vencimento,
    observacao: assinatura.observacao || '', instituicao_id: assinatura.instituicao_id || '',
    valor_mensalidade: assinatura.valor_mensalidade ?? '', tipo_divisao: assinatura.tipo_divisao || '', valor_divisao: assinatura.valor_divisao ?? '',
  } : { ...formAssinaturaVazio, data_inicio: hojeISO() });
  const [erro, setErro] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const plano = planos.find(p => p.id === form.plano_id);
  const instPlano = instituicoes.find(i => i.id === plano?.instituicao_id);
  const instEfetiva = instituicoes.find(i => i.id === (form.instituicao_id || plano?.instituicao_id));
  const regraPadrao = plano?.tipo_divisao && !form.instituicao_id
    ? descreverRegra(plano.tipo_divisao, plano.valor_divisao)
    : instEfetiva ? descreverRegra(instEfetiva.tipo_divisao, instEfetiva.valor_divisao) : '—';

  const salvar = async (e) => {
    e.preventDefault(); setErro('');
    try {
      const dados = { ...form, ...(instEfetiva ? {} : { tipo_divisao: '', valor_divisao: '' }) };
      const r = assinatura
        ? await axios.put(`/assinaturas/${assinatura.id}`, dados)
        : await axios.post('/assinaturas', dados);
      onSalva(r.data);
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao salvar'); }
  };

  return (
    <Modal titulo={assinatura ? `Editar assinatura · ${assinatura.Aluno?.nome}` : 'Nova Assinatura'} onFechar={onFechar} largura={480}>
      <form onSubmit={salvar}>
        {!assinatura && (
          <div style={{ marginBottom: 12 }}>
            <label style={rotulo}>Aluno</label>
            <select required value={form.aluno_id} onChange={e => set('aluno_id', e.target.value)} style={estiloInput}>
              <option value="">Selecione...</option>
              {alunos.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
        )}
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Plano</label>
          <select required value={form.plano_id} onChange={e => set('plano_id', e.target.value)} style={estiloInput}>
            <option value="">Selecione...</option>
            {planos.map(p => <option key={p.id} value={p.id}>{p.nome} — {formatarMoeda(p.valor)} ({PERIODICIDADE_LABEL[p.periodicidade]})</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
          <div style={{ flex: 1 }}>
            <label style={rotulo}>Dia de vencimento</label>
            <input type="number" min={1} max={31} required value={form.dia_vencimento} onChange={e => set('dia_vencimento', e.target.value)} style={estiloInput} />
          </div>
          {!assinatura && (
            <div style={{ flex: 1 }}>
              <label style={rotulo}>Início</label>
              <input type="date" required value={form.data_inicio} onChange={e => set('data_inicio', e.target.value)} style={estiloInput} />
            </div>
          )}
          <div style={{ flex: 1 }}>
            <label style={rotulo}>Valor da mensalidade</label>
            <input type="number" step="0.01" min="0" value={form.valor_mensalidade} placeholder={plano ? `${Number(plano.valor).toFixed(2)} (do plano)` : 'O do plano'}
              onChange={e => set('valor_mensalidade', e.target.value)} style={estiloInput} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Instituição parceira</label>
          <select value={form.instituicao_id} onChange={e => set('instituicao_id', e.target.value)} style={estiloInput}>
            <option value="">A do plano ({instPlano?.nome || 'nenhuma'})</option>
            {instituicoes.filter(i => i.ativa || i.id === form.instituicao_id).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
          </select>
        </div>
        {instEfetiva && (
          <div style={{ marginBottom: 12 }}>
            <label style={rotulo}>Parte da instituição para este aluno</label>
            <CampoRegra tipo={form.tipo_divisao} valor={form.valor_divisao} textoVazio={`Padrão (${regraPadrao})`}
              onChange={c => setForm(f => ({ ...f, ...c }))} />
            <div style={dica}>Para mudar valores de vários alunos a partir de um mês, use Instituições → Valores por aluno.</div>
          </div>
        )}
        {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onFechar} style={btnCinza}>Cancelar</button>
          <button type="submit" style={btnPrimario}>Salvar</button>
        </div>
      </form>
    </Modal>
  );
}

function ListaAssinaturas({ onVerAluno }) {
  const [assinaturas, setAssinaturas] = useState([]);
  const [filtro, setFiltro] = useState('ativa');
  const [alunos, setAlunos] = useState([]);
  const [planos, setPlanos] = useState([]);
  const [modal, setModal] = useState(null); // null | 'nova' | assinatura
  const [perguntar, setPerguntar] = useState(null); // { assinatura_id, quantidade }
  const instituicoes = useInstituicoes();

  const carregar = () => { axios.get(`/assinaturas?status=${filtro}`).then(r => setAssinaturas(r.data)); };
  useEffect(carregar, [filtro]);
  useEffect(() => {
    axios.get('/usuarios?role=aluno').then(r => setAlunos(r.data));
    axios.get('/planos').then(r => setPlanos(r.data));
  }, []);

  const pausar = async (a) => { await axios.put(`/assinaturas/${a.id}/pausar`); carregar(); };
  const reativar = async (a) => { await axios.put(`/assinaturas/${a.id}/reativar`); carregar(); };
  const finalizar = async (a) => { await axios.put(`/assinaturas/${a.id}/finalizar`); carregar(); };
  const gerarFatura = async (a) => {
    const r = await axios.post(`/assinaturas/${a.id}/gerar-fatura`);
    alert(r.data.criada
      ? `Fatura gerada para ${formatData(r.data.fatura.data_vencimento)}. Veja na aba Faturas.`
      : `Essa assinatura já tem uma fatura pendente (venc. ${formatData(r.data.fatura.data_vencimento)}).`);
    carregar();
  };
  const nomeInstituicao = (a) => a.Instituicao?.nome || instituicoes.find(i => i.id === a.Plano?.instituicao_id)?.nome;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, alignItems: 'center' }}>
        <div style={{ display: 'flex', border: '1px solid #ddd', borderRadius: 4, overflow: 'hidden' }}>
          {[['ativa', 'Ativas'], ['pausada', 'Pausadas'], ['finalizada', 'Finalizadas'], ['todas', 'Todas']].map(([v, l]) => (
            <button key={v} onClick={() => setFiltro(v)}
              style={{ padding: '7px 14px', border: 'none', cursor: 'pointer', fontSize: 13,
                background: filtro === v ? '#1e2a38' : '#fff', color: filtro === v ? '#fff' : '#555' }}>
              {l}
            </button>
          ))}
        </div>
        <button style={btnPrimario} onClick={() => setModal('nova')}>+ Nova Assinatura</button>
      </div>

      <div style={cardEstilo}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Nome</th>
              <th style={thEstilo}>Plano</th>
              <th style={thEstilo}>Mensalidade</th>
              <th style={thEstilo}>Instituição</th>
              <th style={thEstilo}>Dia Vencimento</th>
              <th style={thEstilo}>Status</th>
              <th style={thEstilo}></th>
            </tr>
          </thead>
          <tbody>
            {assinaturas.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 32, textAlign: 'center', color: '#aaa' }}>Nenhuma assinatura encontrada.</td></tr>
            )}
            {assinaturas.map(a => (
              <tr key={a.id} style={{ borderTop: '1px solid #f0f0f0' }}>
                <td style={{ padding: '10px 16px', fontSize: 14 }}>
                  <button onClick={() => onVerAluno?.(a.aluno_id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#1565c0', fontSize: 14 }}>
                    {a.Aluno?.nome}
                  </button>
                </td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>{a.Plano?.nome}</td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>
                  {formatarMoeda(a.valor_mensalidade ?? a.Plano?.valor)}
                  {a.valor_mensalidade != null && <div style={dica}>valor próprio</div>}
                </td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>
                  {nomeInstituicao(a) || <span style={{ color: '#aaa' }}>—</span>}
                  {a.instituicao_id && <div style={dica}>exceção da assinatura</div>}
                  {a.tipo_divisao && <div style={dica}>regra própria: {descreverRegra(a.tipo_divisao, a.valor_divisao)}</div>}
                </td>
                <td style={{ padding: '10px 16px', fontSize: 13 }}>{a.dia_vencimento}</td>
                <td style={{ padding: '10px 16px', fontSize: 12, fontWeight: 700, color: a.status === 'ativa' ? '#2e7d32' : a.status === 'pausada' ? '#ef6c00' : '#888' }}>
                  {STATUS_ASSINATURA_LABEL[a.status]}
                </td>
                <td style={{ padding: '10px 16px' }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {a.status !== 'finalizada' && <button onClick={() => setModal(a)} style={btnCinza}>Editar</button>}
                    {a.status === 'ativa' && <button onClick={() => gerarFatura(a)} style={btnAzul}>Gerar Fatura</button>}
                    {a.status === 'ativa' && <button onClick={() => pausar(a)} style={{ ...btnCinza, color: '#ef6c00', borderColor: '#ef6c00' }}>Pausar</button>}
                    {a.status === 'pausada' && <button onClick={() => reativar(a)} style={btnVerde}>Reativar</button>}
                    {a.status !== 'finalizada' && <button onClick={() => finalizar(a)} style={btnPerigo}>Finalizar</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <ModalAssinatura assinatura={modal === 'nova' ? null : modal} alunos={alunos} planos={planos} instituicoes={instituicoes}
          onFechar={() => setModal(null)}
          onSalva={(salva) => {
            setModal(null); carregar();
            if (salva.em_aberto_afetadas > 0) setPerguntar({ assinatura_id: salva.id, quantidade: salva.em_aberto_afetadas });
          }} />
      )}
      {perguntar && (
        <PerguntaAplicarEmAberto quantidade={perguntar.quantidade} onFechar={() => setPerguntar(null)}
          onAplicar={() => axios.post(`/assinaturas/${perguntar.assinatura_id}/aplicar-em-aberto`)} />
      )}
    </div>
  );
}

// ─── Faturas ─────────────────────────────────────────────────────────────────

function ModalPagarFatura({ fatura, onFechar, onPago }) {
  const [juros, setJuros] = useState(0);
  const [desconto, setDesconto] = useState(parseFloat(fatura.desconto) || 0);
  const [dataPagamento, setDataPagamento] = useState(hojeISO());
  const [formaPagamento, setFormaPagamento] = useState('pix');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  // Forma B: baixa individual só como exceção (RE-20)
  const formaB = fatura.Instituicao?.forma_recebimento === 'liquido';
  const [recebidoDireto, setRecebidoDireto] = useState(false);

  const totalDevido = parseFloat(fatura.valor) - (parseFloat(desconto) || 0) + (parseFloat(juros) || 0);
  const [valorPago, setValorPago] = useState(totalDevido);

  useEffect(() => { setValorPago(totalDevido); }, [juros, desconto]); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmar = async () => {
    setSalvando(true); setErro('');
    try {
      await axios.post('/pagamentos', {
        mensalidade_id: fatura.id, valor_pago: valorPago, data_pagamento: dataPagamento,
        forma_pagamento: formaPagamento, juros, desconto, recebido_direto: formaB ? recebidoDireto : undefined,
      });
      onPago();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao registrar pagamento'); }
    finally { setSalvando(false); }
  };

  return (
    <Modal titulo={`Pagar Fatura #${fatura.id.slice(0, 8).toUpperCase()}`} onFechar={onFechar}>
      <div style={{ display: 'flex', gap: 16, marginBottom: 12, fontSize: 13 }}>
        <div><div style={{ color: '#888', fontSize: 11 }}>VENCIMENTO</div>{formatData(fatura.data_vencimento)}</div>
        <div><div style={{ color: '#888', fontSize: 11 }}>VALOR ORIGINAL</div>{formatarMoeda(fatura.valor)}</div>
        <div><div style={{ color: '#888', fontSize: 11 }}>STATUS</div><span style={{ color: STATUS_FATURA_COR[statusFatura(fatura)] }}>{STATUS_FATURA_LABEL[statusFatura(fatura)]}</span></div>
      </div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Juros (R$)</label>
          <input type="number" step="0.01" value={juros} onChange={e => setJuros(e.target.value)} style={estiloInput} />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Desconto (R$)</label>
          <input type="number" step="0.01" value={desconto} onChange={e => setDesconto(e.target.value)} style={estiloInput} />
        </div>
      </div>
      <div style={{ marginBottom: 12, fontSize: 14 }}>
        <strong>Total Devido: {formatarMoeda(totalDevido)}</strong>
        {fatura.Instituicao && fatura.tipo_divisao && (() => {
          const bruto = Math.round((parseFloat(valorPago) || 0) * 100);
          const inst = fatura.tipo_divisao === 'percentual'
            ? Math.round(bruto * Math.round(parseFloat(fatura.valor_divisao) * 100) / 10000)
            : Math.min(Math.round(parseFloat(fatura.valor_divisao) * 100), bruto);
          return (
            <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
              {fatura.Instituicao.nome}: {formatarMoeda(inst / 100)} · Seu líquido: {formatarMoeda((bruto - inst) / 100)}
              {formaB && (
                <label style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 8, padding: 8, background: '#f3e5f5', borderRadius: 6, color: '#4a148c', cursor: 'pointer' }}>
                  <input type="checkbox" checked={recebidoDireto} onChange={e => setRecebidoDireto(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>
                    <strong>Recebido direto do responsável.</strong> {fatura.Instituicao.nome} recebe esta mensalidade e deposita em lote
                    (Faturas → Receber em lote). Marque só se a família pagou a você: a parte da instituição ({formatarMoeda(inst / 100)}) vai para "a repassar".
                  </span>
                </label>
              )}
            </div>
          );
        })()}
      </div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Data do Pagamento</label>
          <input type="date" value={dataPagamento} onChange={e => setDataPagamento(e.target.value)} style={estiloInput} />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Valor do Pagamento</label>
          <input type="number" step="0.01" value={valorPago} onChange={e => setValorPago(e.target.value)} style={estiloInput} />
        </div>
      </div>
      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Forma de pagamento</label>
        <select value={formaPagamento} onChange={e => setFormaPagamento(e.target.value)} style={estiloInput}>
          {['pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'transferencia'].map(f => (
            <option key={f} value={f}>{f.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>
      {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onFechar} style={btnCinza}>Cancelar</button>
        <button onClick={confirmar} disabled={salvando || (formaB && !recebidoDireto)} style={{ ...btnVerde, opacity: formaB && !recebidoDireto ? 0.5 : 1 }}>{salvando ? 'Pagando...' : '$ Pagar'}</button>
      </div>
    </Modal>
  );
}

function abrirReciboEmNovaAba(fatura) {
  window.open(`${window.location.origin}/recibo/${fatura.id}`, '_blank');
}

function ModalGerarAntecipada({ onFechar, onGerada }) {
  const [assinaturas, setAssinaturas] = useState([]);
  const [assinaturaId, setAssinaturaId] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    axios.get('/assinaturas?status=ativa').then(r => setAssinaturas([...r.data].sort((x, y) =>
      (x.Aluno?.nome || '').localeCompare(y.Aluno?.nome || '', 'pt-BR', { sensitivity: 'base' })
      || (x.Plano?.nome || '').localeCompare(y.Plano?.nome || '', 'pt-BR', { sensitivity: 'base' }))));
  }, []);

  const gerar = async () => {
    if (!assinaturaId) return;
    const r = await axios.post(`/assinaturas/${assinaturaId}/gerar-fatura`);
    setMsg(r.data.criada
      ? `Fatura gerada para ${formatData(r.data.fatura.data_vencimento)}.`
      : `Já existe uma fatura pendente (venc. ${formatData(r.data.fatura.data_vencimento)}).`);
    onGerada();
  };

  return (
    <Modal titulo="Gerar Fatura Antecipada" onFechar={onFechar} largura={400}>
      <p style={{ fontSize: 13, color: '#666', marginTop: 0 }}>Para quando alguém quer pagar antes do vencimento normal ser atingido.</p>
      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Assinatura</label>
        <select value={assinaturaId} onChange={e => { setAssinaturaId(e.target.value); setMsg(''); }} style={estiloInput}>
          <option value="">Selecione...</option>
          {assinaturas.map(a => <option key={a.id} value={a.id}>{a.Aluno?.nome} — {a.Plano?.nome}</option>)}
        </select>
      </div>
      {msg && <p style={{ color: '#2e7d32', fontSize: 13 }}>{msg}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button onClick={onFechar} style={btnCinza}>Fechar</button>
        <button onClick={gerar} disabled={!assinaturaId} style={btnPrimario}>Gerar</button>
      </div>
    </Modal>
  );
}

function ListaFaturas({ onVerAluno }) {
  const [faturas, setFaturas] = useState([]);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todas');
  const [filtroPlano, setFiltroPlano] = useState('todos');
  const [filtroInstituicao, setFiltroInstituicao] = useState('todas');
  const [pagina, setPagina] = useState(1);
  const [modalPagar, setModalPagar] = useState(null);
  const [modalGerar, setModalGerar] = useState(false);
  const [modalLote, setModalLote] = useState(false);
  const [loteAberto, setLoteAberto] = useState(null);
  const [aviso, setAviso] = useState('');
  const [sortCol, setSortCol] = useState('status');
  const [sortDir, setSortDir] = useState('asc');
  const POR_PAG = 10;

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('asc'); }
  };

  const carregar = () => { axios.get('/mensalidades').then(r => setFaturas(r.data)); };
  useEffect(carregar, []);

  const desfazerPagamento = async (f) => {
    const pagamentoId = f.Pagamentos?.[0]?.id;
    if (!pagamentoId) return;
    try { await axios.delete(`/pagamentos/${pagamentoId}`); }
    catch (ex) { alert(ex.response?.data?.erro || 'Não foi possível desfazer'); }
    carregar();
  };

  const cancelar = async (f) => { await axios.put(`/mensalidades/${f.id}/cancelar`); carregar(); };

  const filtradas = faturas.filter(f => {
    const st = statusFatura(f);
    if (filtroStatus !== 'todas' && st !== filtroStatus) return false;
    if (filtroPlano === 'avulsa' && f.plano_id) return false;
    if (filtroPlano !== 'todos' && filtroPlano !== 'avulsa' && f.plano_id !== filtroPlano) return false;
    if (filtroInstituicao === 'nenhuma' && f.instituicao_id) return false;
    if (filtroInstituicao !== 'todas' && filtroInstituicao !== 'nenhuma' && f.instituicao_id !== filtroInstituicao) return false;
    if (busca && !(f.Aluno?.nome || '').toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  });
  const SORT_ACCESSORES_FATURA = {
    numero: f => f.id,
    nome: f => f.Aluno?.nome || '',
    plano: f => f.descricao || f.Plano?.nome || '',
    instituicao: f => f.Instituicao?.nome || '',
    data_vencimento: f => f.data_vencimento || '',
    total_devido: f => parseFloat(f.valor) - parseFloat(f.desconto || 0) + parseFloat(f.juros || 0),
    data_pagamento: f => f.Pagamentos?.[0]?.data_pagamento || '',
    status: f => ORDEM_STATUS_FATURA[statusFatura(f)] ?? 99,
  };
  const ordenadas = [...filtradas].sort((a, b) => {
    const va = SORT_ACCESSORES_FATURA[sortCol](a);
    const vb = SORT_ACCESSORES_FATURA[sortCol](b);
    let cmp;
    if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
    else cmp = va.toString().toLowerCase().localeCompare(vb.toString().toLowerCase());
    // Dentro do mesmo status, desempata por vencimento (decrescente) e
    // depois por nome do aluno (crescente) — independe da direção da
    // coluna Status.
    if (cmp === 0 && sortCol === 'status') cmp = (b.data_vencimento || '').localeCompare(a.data_vencimento || '');
    if (cmp === 0 && sortCol === 'status') cmp = (a.Aluno?.nome || '').localeCompare(b.Aluno?.nome || '');
    return sortDir === 'asc' ? cmp : -cmp;
  });
  // Planos que aparecem nas faturas (inclui planos já desativados)
  const planosDasFaturas = Object.values(faturas.reduce((acc, f) => {
    if (f.plano_id && !acc[f.plano_id]) acc[f.plano_id] = { id: f.plano_id, nome: f.Plano?.nome || 'Plano sem nome' };
    return acc;
  }, {})).sort((a, b) => a.nome.localeCompare(b.nome));
  const temAvulsa = faturas.some(f => !f.plano_id);
  const instituicoesDasFaturas = Object.values(faturas.reduce((acc, f) => {
    if (f.Instituicao && !acc[f.Instituicao.id]) acc[f.Instituicao.id] = f.Instituicao;
    return acc;
  }, {})).sort((a, b) => a.nome.localeCompare(b.nome));
  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAG));
  const slice = ordenadas.slice((pagina - 1) * POR_PAG, pagina * POR_PAG);

  const COLUNAS_FATURA = [
    { key: 'numero', label: 'No.' },
    { key: 'nome', label: 'Nome' },
    { key: 'plano', label: 'Plano' },
    { key: 'instituicao', label: 'Instituição' },
    { key: 'data_vencimento', label: 'Vencimento' },
    { key: 'total_devido', label: 'Total Devido' },
    { key: 'data_pagamento', label: 'Pagamento' },
    { key: 'status', label: 'Status' },
    { key: null, label: '' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input placeholder="Pesquisar por aluno..." value={busca}
            onChange={e => { setBusca(e.target.value); setPagina(1); }}
            style={{ ...estiloInput, maxWidth: 240 }} />
          <select value={filtroStatus} onChange={e => { setFiltroStatus(e.target.value); setPagina(1); }} style={{ ...estiloInput, width: 150 }}>
            <option value="todas">Todos os status</option>
            {Object.entries(STATUS_FATURA_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={filtroPlano} onChange={e => { setFiltroPlano(e.target.value); setPagina(1); }} style={{ ...estiloInput, width: 200 }}>
            <option value="todos">Todos os planos</option>
            {planosDasFaturas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            {temAvulsa && <option value="avulsa">Avulsa (sem plano)</option>}
          </select>
          {instituicoesDasFaturas.length > 0 && (
            <select value={filtroInstituicao} onChange={e => { setFiltroInstituicao(e.target.value); setPagina(1); }} style={{ ...estiloInput, width: 200 }}>
              <option value="todas">Todas as instituições</option>
              {instituicoesDasFaturas.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
              <option value="nenhuma">Sem instituição</option>
            </select>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={btnPrimario} onClick={() => setModalLote(true)}>Receber em lote</button>
          <button style={btnVerde} onClick={() => setModalGerar(true)}>+ Gerar Antecipada</button>
        </div>
      </div>
      {aviso && <p style={{ color: '#2e7d32', fontSize: 13, marginTop: -6 }}>{aviso}</p>}

      <div style={cardEstilo}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#fafafa' }}>
              {COLUNAS_FATURA.map((c, i) => (
                <th key={i} onClick={() => c.key && handleSort(c.key)}
                  style={{ ...thEstilo, cursor: c.key ? 'pointer' : 'default', userSelect: 'none' }}>
                  {c.label}{c.key && sortCol === c.key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 && (
              <tr><td colSpan={9} style={{ padding: 32, textAlign: 'center', color: '#aaa' }}>Nenhuma fatura encontrada.</td></tr>
            )}
            {slice.map(f => {
              const st = statusFatura(f);
              const totalDevido = parseFloat(f.valor) - parseFloat(f.desconto || 0) + parseFloat(f.juros || 0);
              const pagamento = f.Pagamentos?.[0];
              return (
                <tr key={f.id} style={{ borderTop: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '10px 16px', fontSize: 12, color: '#888' }}>#{f.id.slice(0, 8).toUpperCase()}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Avatar fotoUrl={f.Aluno?.foto_url} nome={f.Aluno?.nome} tamanho={28} />
                      <button onClick={() => onVerAluno?.(f.aluno_id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#1565c0', fontSize: 13 }}>
                        {f.Aluno?.nome}
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>{f.descricao || f.Plano?.nome || 'Avulsa'}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>{f.Instituicao?.nome || <span style={{ color: '#aaa' }}>—</span>}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>
                    {formatData(f.data_vencimento)}
                    {st === 'aguardando' && <div style={dica}>depósito previsto {formatData(f.data_prevista_recebimento)}</div>}
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>{formatarMoeda(totalDevido)}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13 }}>{pagamento ? formatData(pagamento.data_pagamento) : '—'}</td>
                  <td style={{ padding: '10px 16px' }}>
                    <span style={{ background: STATUS_FATURA_BG[st], color: STATUS_FATURA_COR[st], fontSize: 11, padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>
                      {STATUS_FATURA_LABEL[st]}
                    </span>
                  </td>
                  <td style={{ padding: '10px 16px' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {f.status === 'pendente' && <button onClick={() => setModalPagar(f)} style={btnVerde}>$ Pagar</button>}
                      {f.status === 'pendente' && <button onClick={() => cancelar(f)} style={btnPerigo}>✕ Cancelar</button>}
                      {f.status === 'pago' && <button onClick={() => abrirReciboEmNovaAba(f)} style={btnAzul}>Recibo</button>}
                      {f.status === 'pago' && !pagamento?.lote_id && !pagamento?.repasse_id && <button onClick={() => desfazerPagamento(f)} style={btnPerigo}>↺ Desfazer</button>}
                      {f.status === 'pago' && pagamento?.lote_id && <button onClick={() => setLoteAberto(pagamento.lote_id)} title="Pago em lote: para desfazer, desfaça o lote inteiro" style={{ ...btnCinza, color: '#6a1b9a', borderColor: '#ce93d8' }}>Ver lote</button>}
                      {f.status === 'pago' && !pagamento?.lote_id && pagamento?.repasse_id && <span title="Já repassado à instituição: desfaça o repasse antes" style={{ fontSize: 11, color: '#888', alignSelf: 'center' }}>repassado</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', borderTop: '1px solid #f0f0f0', fontSize: 12, color: '#888' }}>
          <span>{filtradas.length} fatura{filtradas.length !== 1 ? 's' : ''}</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)} style={{ ...estiloInput, cursor: pagina <= 1 ? 'default' : 'pointer', opacity: pagina <= 1 ? 0.4 : 1 }}>‹</button>
            <span>{pagina} / {totalPaginas}</span>
            <button disabled={pagina >= totalPaginas} onClick={() => setPagina(p => p + 1)} style={{ ...estiloInput, cursor: pagina >= totalPaginas ? 'default' : 'pointer', opacity: pagina >= totalPaginas ? 0.4 : 1 }}>›</button>
          </div>
        </div>
      </div>

      {modalPagar && (
        <ModalPagarFatura fatura={modalPagar} onFechar={() => setModalPagar(null)} onPago={() => { setModalPagar(null); carregar(); }} />
      )}
      {modalGerar && <ModalGerarAntecipada onFechar={() => setModalGerar(false)} onGerada={carregar} />}
      {modalLote && (
        <ModalReceberLote onFechar={() => setModalLote(false)}
          onConfirmado={(l) => { setModalLote(false); setAviso(`Lote confirmado: ${l.quantidade} mensalidade(s) baixada(s), ${formatarMoeda(l.valor_recebido)} recebidos.`); carregar(); }} />
      )}
      {loteAberto && <ModalDetalheLote loteId={loteAberto} onFechar={() => setLoteAberto(null)} onDesfeito={carregar} />}
    </div>
  );
}

// ─── Página principal ────────────────────────────────────────────────────────

export default function Financeiro({ onVerAluno }) {
  const [aba, setAba] = useState('painel');

  const ABAS = [
    ['painel', 'Painel'],
    ['planos', 'Planos'],
    ['assinaturas', 'Assinaturas'],
    ['faturas', 'Faturas'],
    ['instituicoes', 'Instituições'],
  ];

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {ABAS.map(([v, l]) => (
          <button key={v} onClick={() => setAba(v)}
            style={{ padding: '8px 16px', borderRadius: 4, border: 'none', cursor: 'pointer', fontSize: 13,
              background: aba === v ? '#1e2a38' : '#e0e0e0', color: aba === v ? '#fff' : '#333' }}>
            {l}
          </button>
        ))}
      </div>

      {aba === 'painel' && <PainelFinanceiro />}
      {aba === 'planos' && <ListaPlanos />}
      {aba === 'assinaturas' && <ListaAssinaturas onVerAluno={onVerAluno} />}
      {aba === 'faturas' && <ListaFaturas onVerAluno={onVerAluno} />}
      {aba === 'instituicoes' && <ListaInstituicoes />}
    </div>
  );
}
