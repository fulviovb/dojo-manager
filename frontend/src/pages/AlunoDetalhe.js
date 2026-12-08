import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { SITUACAO, moeda } from '../utils/gestaoExame';
import { SERVER_ORIGIN } from '../components/Avatar';
import { EvolucaoAluno } from '../components/EvolucaoInfantil';

// ── Cores das faixas ──────────────────────────────────────────────────────────

const COR_FAIXA = {
  preta: '#1a1a1a', marrom: '#6D4C41', roxa: '#7B1FA2',
  verde: '#2E7D32', laranja: '#E65100', vermelha: '#C62828',
  amarela: '#F9A825', azul: '#1565C0', cinza: '#757575',
  branca: '#FFFFFF',
};

function corDaFaixa(nome = '') {
  const n = nome.toLowerCase();
  const ordem = ['preta', 'marrom', 'roxa', 'verde', 'laranja', 'vermelha', 'amarela', 'azul', 'cinza'];
  const cor = ordem.find(c => n.startsWith(c) || n.includes(` ${c}`)) || 'branca';
  return COR_FAIXA[cor] || '#FFFFFF';
}

// Faixa meio a meio pelo nome "Cor1/Cor2" (ex: Branca/Cinza): Cor1 na
// metade de cima, Cor2 na de baixo. null se o nome não tiver "/".
function fundoMeioAMeio(nome = '') {
  const partes = nome.split('/').map(p => p.trim()).filter(Boolean);
  if (partes.length !== 2) return null;
  return `linear-gradient(to bottom, ${corDaFaixa(partes[0])} 50%, ${corDaFaixa(partes[1])} 50%)`;
}

function corTexto(cor) {
  if (!cor || cor === '#FFFFFF') return '#333';
  const r = parseInt(cor.slice(1, 3), 16);
  const g = parseInt(cor.slice(3, 5), 16);
  const b = parseInt(cor.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128 ? '#333' : '#fff';
}

function FaixaChip({ nome, size = 'sm' }) {
  const bg = corDaFaixa(nome);
  const fg = corTexto(bg);
  const isWhite = bg === '#FFFFFF';
  const nomeLower = nome.toLowerCase();
  const temStripe = nomeLower.includes('- preta') || nomeLower.includes('- branca');
  const stripeCor = nomeLower.includes('- preta') ? '#1a1a1a' : '#ffffff';

  const h = size === 'lg' ? 32 : 22;
  const fontSize = size === 'lg' ? 13 : 11;
  const px = size === 'lg' ? 14 : 10;
  const stripeW = temStripe ? h + 4 : 0;

  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center',
      height: h, borderRadius: 4, overflow: 'hidden',
      border: isWhite ? '1px solid #ccc' : '1px solid rgba(0,0,0,0.18)',
      boxShadow: '0 2px 5px rgba(0,0,0,0.18)',
      fontWeight: 700, fontSize,
    }}>
      <div style={{ background: fundoMeioAMeio(nome) || bg, color: fg, paddingLeft: px, paddingRight: temStripe ? 4 : px, height: '100%', display: 'flex', alignItems: 'center' }}>
        {nome}
      </div>
      {temStripe && (
        <div style={{ width: stripeW, height: '100%', background: stripeCor, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
      )}
    </div>
  );
}

function BeltBar({ nome, size = 'md' }) {
  const bg = corDaFaixa(nome);
  const isWhite = bg === '#FFFFFF' || !!fundoMeioAMeio(nome);
  const n = nome.toLowerCase();
  const temPreta = n.includes('- preta');
  const temBranca = n.includes('- branca') && !n.startsWith('branca');
  const graus = (n.match(/(\d+) grau/) || [])[1];
  const numGraus = graus ? parseInt(graus) : 0;

  const W = size === 'lg' ? 90 : 60;
  const H = size === 'lg' ? 28 : 20;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{
        width: W, height: H, position: 'relative', borderRadius: 4,
        overflow: 'hidden',
        border: isWhite ? '1.5px solid #bbb' : '1.5px solid rgba(0,0,0,0.2)',
        boxShadow: '0 3px 8px rgba(0,0,0,0.25)',
      }}>
        {/* Corpo da faixa */}
        <div style={{ position: 'absolute', inset: 0, background: fundoMeioAMeio(nome) || bg }} />
        {/* Costura central */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: '48%', height: 1, background: 'rgba(0,0,0,0.08)' }} />
        {/* Ponta preta (Cinza-Preta etc) */}
        {temPreta && <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: W * 0.28, background: '#1a1a1a' }} />}
        {/* Ponta branca (Cinza-Branca etc) */}
        {temBranca && <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: W * 0.28, background: '#f5f5f5', borderLeft: '1px solid #ccc' }} />}
        {/* Graus (listras brancas) */}
        {numGraus > 0 && Array.from({ length: numGraus }).map((_, i) => (
          <div key={i} style={{
            position: 'absolute', right: 6 + i * 7, top: 3, bottom: 3,
            width: 4, background: 'rgba(255,255,255,0.85)', borderRadius: 1,
          }} />
        ))}
      </div>
      <div style={{ fontSize: 11, fontWeight: 600, color: '#444', textAlign: 'center' }}>{nome}</div>
    </div>
  );
}

// ── Helpers de layout ─────────────────────────────────────────────────────────

const card = (extra = {}) => ({
  background: '#fff', borderRadius: 8,
  boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
  marginBottom: 16, ...extra,
});
const cardHeader = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  padding: '12px 18px', borderBottom: '1px solid #f0f0f0',
};
const cardTitle = { fontWeight: 700, fontSize: 15, color: '#1e2a38' };
const btnVerde = { background: '#2e7d32', color: '#fff', border: 'none', padding: '5px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12, fontWeight: 600 };
const btnAzul = { background: '#1565c0', color: '#fff', border: 'none', padding: '5px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12, fontWeight: 600 };
const btnCinza = { background: 'none', border: '1px solid #ccc', padding: '5px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
const btnPerigo = { background: '#c62828', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: 4, cursor: 'pointer', fontSize: 11 };
const estiloInput = { width: '100%', padding: '7px 10px', border: '1px solid #ddd', borderRadius: 4, fontSize: 13, boxSizing: 'border-box' };

function formatData(d) {
  if (!d) return '—';
  const [y, m, dia] = d.split('-');
  return `${dia}/${m}/${y}`;
}

function formatMes(d) {
  if (!d) return '—';
  const [y, m] = d.split('-');
  const meses = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${meses[parseInt(m)]}/${y}`;
}

// ── Modal genérico ─────────────────────────────────────────────────────────────

function Modal({ titulo, onFechar, largura = 500, children }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 2000, padding: '32px 16px', overflowY: 'auto' }}>
      <div style={{ background: '#fff', borderRadius: 8, width: largura, maxWidth: '100%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid #f0f0f0' }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{titulo}</h3>
          <button onClick={onFechar} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', lineHeight: 1, color: '#888' }}>×</button>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
      </div>
    </div>
  );
}

// ── Seção: Graduação ──────────────────────────────────────────────────────────

function SecaoGraduacao({ dadosGraduacao, alunoId, escolaId, onRefresh }) {
  const [modalHistId, setModalHistId] = useState(null);
  const [modalNovaArteId, setModalNovaArteId] = useState(null);
  const [faixas, setFaixas] = useState([]);
  const [formGrad, setFormGrad] = useState({ faixa_id: '', data_inicio: '', observacao: '' });
  const [salvando, setSalvando] = useState(false);
  // Indicação ao próximo exame de faixa
  const [processandoArte, setProcessandoArte] = useState(null);
  const [erroIndicacao, setErroIndicacao] = useState('');
  const [modalAprovar, setModalAprovar] = useState(null); // { arte, indicacao }
  const [formAprovar, setFormAprovar] = useState({ data: '', observacao: '' });

  const [escolhaFaixa, setEscolhaFaixa] = useState(null); // { arte, opcoes } — próxima faixa é opcional

  const indicarExame = async (arte, faixaPretendidaId) => {
    setProcessandoArte(arte.id); setErroIndicacao('');
    try {
      await axios.post('/indicacoes-exame', { aluno_id: alunoId, arte_marcial_id: arte.id, faixa_pretendida_id: faixaPretendidaId });
      setEscolhaFaixa(null);
      onRefresh();
    } catch (ex) {
      // próxima faixa é opcional (ex: Cinza, Marrom 3): pergunta pra qual é o exame
      if (ex.response?.status === 409 && ex.response.data?.escolher_faixa) {
        setEscolhaFaixa({ arte, opcoes: ex.response.data.opcoes });
      } else {
        setErroIndicacao(ex.response?.data?.erro || 'Não foi possível indicar o aluno ao exame.');
      }
    } finally { setProcessandoArte(null); }
  };

  const cancelarIndicacao = async (arteId, indicacaoId) => {
    setProcessandoArte(arteId); setErroIndicacao('');
    try {
      await axios.delete(`/indicacoes-exame/${indicacaoId}`);
      onRefresh();
    } catch (ex) {
      setErroIndicacao(ex.response?.data?.erro || 'Não foi possível cancelar a indicação.');
    } finally { setProcessandoArte(null); }
  };

  const abrirAprovar = (arte, indicacao) => {
    setFormAprovar({ data: new Date().toLocaleDateString('sv-SE'), observacao: '' });
    setErroIndicacao('');
    setModalAprovar({ arte, indicacao });
  };

  const confirmarAprovacao = async () => {
    setSalvando(true); setErroIndicacao('');
    try {
      await axios.post(`/indicacoes-exame/${modalAprovar.indicacao.id}/aprovar`, formAprovar);
      setModalAprovar(null);
      onRefresh();
    } catch (ex) {
      setErroIndicacao(ex.response?.data?.erro || 'Não foi possível registrar a aprovação.');
    } finally { setSalvando(false); }
  };

  const abrirNovaGrad = (arteId) => {
    axios.get('/faixas').then(r => {
      setFaixas(r.data.filter(f => f.arte_marcial_id === arteId));
    });
    setFormGrad({ faixa_id: '', data_inicio: new Date().toISOString().slice(0, 10), observacao: '' });
    setModalNovaArteId(arteId);
  };

  const salvarGrad = async () => {
    setSalvando(true);
    try {
      await axios.post('/graduacoes', {
        aluno_id: alunoId,
        arte_marcial_id: modalNovaArteId,
        faixa_id: formGrad.faixa_id,
        data_inicio: formGrad.data_inicio,
        observacao: formGrad.observacao,
        atual: true,
      });
      setModalNovaArteId(null);
      onRefresh();
    } finally { setSalvando(false); }
  };

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Graduação Marcial</span>
      </div>
      <div style={{ padding: '4px 0' }}>
        {erroIndicacao && !modalAprovar && !escolhaFaixa && <div style={{ color: '#c62828', fontSize: 12, padding: '8px 18px 0' }}>{erroIndicacao}</div>}
        {dadosGraduacao.map(({ arte, atual, historico, aulasDesdeGraduacao, indicacao_exame: indicacao }) => (
          <div key={arte.id} style={{ display: 'flex', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid #f5f5f5', gap: 16, flexWrap: 'wrap' }}>
            {/* Arte marcial */}
            <div style={{ minWidth: 180, fontWeight: 600, fontSize: 13, color: '#1e2a38' }}>{arte.nome}</div>

            {/* Faixa atual */}
            {atual ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1 }}>
                <BeltBar nome={atual.Faixa?.nome || ''} size="lg" />
                {/* Barra de progresso */}
                <div style={{ flex: 1, minWidth: 120 }}>
                  <div style={{ fontSize: 11, color: '#888', marginBottom: 3 }}>
                    {atual.min_aulas
                      ? <>{aulasDesdeGraduacao} de {atual.min_aulas} aulas ({atual.percentual_carencia}% da carência pro exame)</>
                      : <>{aulasDesdeGraduacao} aula{aulasDesdeGraduacao !== 1 ? 's' : ''} desde a graduação (carência não cadastrada)</>}
                  </div>
                  <div style={{ height: 8, background: '#e0e0e0', borderRadius: 4, overflow: 'hidden', maxWidth: 180 }}>
                    <div style={{
                      height: '100%',
                      width: `${atual.min_aulas ? atual.percentual_carencia : Math.min(100, (aulasDesdeGraduacao / 40) * 100)}%`,
                      background: corDaFaixa(atual.Faixa?.nome || ''),
                      borderRadius: 4,
                      minWidth: aulasDesdeGraduacao > 0 ? 4 : 0,
                      transition: 'width 0.4s',
                    }} />
                  </div>
                </div>
              </div>
            ) : (
              <span style={{ color: '#aaa', fontSize: 13, fontStyle: 'italic', flex: 1 }}>Sem graduação</span>
            )}

            {/* Ações */}
            <div style={{ display: 'flex', gap: 6 }}>
              {historico.length > 0 && (
                <button style={btnAzul} onClick={() => setModalHistId(arte.id)}>Ver Histórico</button>
              )}
              {!indicacao && (
                <button style={btnCinza} disabled={processandoArte === arte.id} onClick={() => indicarExame(arte)}
                  title="Sinaliza que o aluno vai prestar o próximo exame de faixa (aparece no relatório Exame de Faixa)">
                  {processandoArte === arte.id ? '...' : 'Indicar p/ exame'}
                </button>
              )}
              <button style={btnVerde} onClick={() => abrirNovaGrad(arte.id)}>+ Graduação</button>
            </div>

            {/* Indicação ativa ao próximo exame */}
            {indicacao && (
              <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#fff8e1', border: '1px solid #ffe082', borderRadius: 6, padding: '8px 12px' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#8d6e00' }}>INDICADO AO PRÓXIMO EXAME</span>
                <span style={{ fontSize: 12, color: '#555', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  → <FaixaChip nome={indicacao.FaixaPretendida?.nome || ''} />
                  <span style={{ color: '#888' }}>desde {formatData(indicacao.data_indicacao)}</span>
                </span>
                {indicacao.exame && (
                  <span style={{ fontSize: 12, color: '#555', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {indicacao.exame.nome} ({formatData(indicacao.exame.data)}) · taxa:
                    <strong style={{ color: SITUACAO[indicacao.exame.pagamento.situacao].cor }}>{SITUACAO[indicacao.exame.pagamento.situacao].label}</strong>
                    {indicacao.exame.pagamento.saldo > 0 && <>(falta {moeda(indicacao.exame.pagamento.saldo)})</>}
                  </span>
                )}
                {indicacao.exame ? (
                  <span style={{ fontSize: 11, color: '#8d6e00', marginLeft: 'auto' }}>Resultado e desistência: registre pelo exame.</span>
                ) : <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                  <button style={btnCinza} disabled={processandoArte === arte.id} onClick={() => cancelarIndicacao(arte.id, indicacao.id)}>Cancelar indicação</button>
                  <button style={btnVerde} disabled={processandoArte === arte.id} onClick={() => abrirAprovar(arte, indicacao)}>✓ Aprovado</button>
                </div>}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Modal histórico */}
      {modalHistId && (() => {
        const grupo = dadosGraduacao.find(g => g.arte.id === modalHistId);
        return (
          <Modal titulo={`Histórico — ${grupo?.arte.nome}`} onFechar={() => setModalHistId(null)} largura={500}>
            <div>
              {[...grupo.historico].reverse().map((h, i) => (
                <div key={h.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
                  borderBottom: i < grupo.historico.length - 1 ? '1px solid #f0f0f0' : 'none',
                }}>
                  <BeltBar nome={h.Faixa?.nome || ''} size="md" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{h.Faixa?.nome}</div>
                    <div style={{ fontSize: 11, color: '#888' }}>
                      {formatData(h.data_inicio)}{h.data_fim ? ` → ${formatData(h.data_fim)}` : ' → atual'}
                      {' · '}{h.aulas_presentes} aula{h.aulas_presentes !== 1 ? 's' : ''} presente{h.aulas_presentes !== 1 ? 's' : ''}
                      {h.min_aulas ? ` (${h.percentual_carencia}% da carência de ${h.min_aulas})` : ''}
                    </div>
                    {h.observacao && <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>{h.observacao}</div>}
                  </div>
                  {h.atual && <span style={{ background: '#e8f5e9', color: '#2e7d32', fontSize: 11, padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>ATUAL</span>}
                </div>
              ))}
            </div>
          </Modal>
        );
      })()}

      {/* Modal escolha da faixa pretendida (próxima faixa é opcional) */}
      {escolhaFaixa && (
        <Modal titulo={`Exame para qual faixa? — ${escolhaFaixa.arte.nome}`} onFechar={() => setEscolhaFaixa(null)} largura={420}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, color: '#555', margin: 0 }}>
              {(() => {
                const ops = escolhaFaixa.opcoes.filter(f => f.opcional).map(f => f.nome);
                return ops.length > 1 ? `As faixas ${ops.slice(0, -1).join(', ')} e ${ops[ops.length - 1]} são opcionais.` : `A faixa ${ops[0]} é opcional.`;
              })()} O exame será para qual graduação?
            </p>
            {escolhaFaixa.opcoes.map(f => (
              <button key={f.id} disabled={processandoArte === escolhaFaixa.arte.id} onClick={() => indicarExame(escolhaFaixa.arte, f.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: '1px solid #ddd', borderRadius: 6, background: '#fff', cursor: 'pointer', textAlign: 'left' }}>
                <BeltBar nome={f.nome} size="md" />
                <span style={{ fontSize: 13, fontWeight: 600 }}>{f.nome}</span>
                <span style={{ fontSize: 11, color: '#888', marginLeft: 'auto' }}>{f.opcional ? 'faixa opcional' : `pula ${escolhaFaixa.opcoes.filter(o => o.opcional).map(o => o.nome).join(' e ')}`}</span>
              </button>
            ))}
            {erroIndicacao && <div style={{ color: '#c62828', fontSize: 12 }}>{erroIndicacao}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button style={btnCinza} onClick={() => setEscolhaFaixa(null)}>Cancelar</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal aprovação no exame */}
      {modalAprovar && (
        <Modal titulo={`Aprovado no exame — ${modalAprovar.arte.nome}`} onFechar={() => setModalAprovar(null)} largura={420}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, marginBottom: 6 }}>Nova graduação</div>
              <BeltBar nome={modalAprovar.indicacao.FaixaPretendida?.nome || ''} size="lg" />
              <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{modalAprovar.indicacao.FaixaPretendida?.nome}</div>
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Data do exame / graduação</label>
              <input type="date" value={formAprovar.data} onChange={e => setFormAprovar(p => ({ ...p, data: e.target.value }))} style={estiloInput} />
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Observação</label>
              <input type="text" value={formAprovar.observacao} onChange={e => setFormAprovar(p => ({ ...p, observacao: e.target.value }))} style={estiloInput} placeholder="Padrão: Aprovado em exame de faixa" />
            </div>
            <p style={{ fontSize: 11, color: '#888', margin: 0 }}>A faixa atual é encerrada nesta data e a nova passa a ser a graduação atual do aluno (a carência recomeça a contar).</p>
            {erroIndicacao && <div style={{ color: '#c62828', fontSize: 12 }}>{erroIndicacao}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button style={btnCinza} onClick={() => setModalAprovar(null)}>Cancelar</button>
              <button style={btnVerde} disabled={!formAprovar.data || salvando} onClick={confirmarAprovacao}>
                {salvando ? 'Salvando...' : 'Confirmar Aprovação'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal nova graduação */}
      {modalNovaArteId && (
        <Modal titulo="Registrar Graduação" onFechar={() => setModalNovaArteId(null)} largura={420}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Faixa *</label>
              <select value={formGrad.faixa_id} onChange={e => setFormGrad(p => ({ ...p, faixa_id: e.target.value }))} style={estiloInput}>
                <option value="">Selecione...</option>
                {faixas.map(f => (
                  <option key={f.id} value={f.id}>{f.nome}</option>
                ))}
              </select>
              {/* Preview da faixa selecionada */}
              {formGrad.faixa_id && (() => {
                const f = faixas.find(x => x.id === formGrad.faixa_id);
                return f ? <div style={{ marginTop: 8 }}><BeltBar nome={f.nome} size="lg" /></div> : null;
              })()}
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Data de graduação</label>
              <input type="date" value={formGrad.data_inicio} onChange={e => setFormGrad(p => ({ ...p, data_inicio: e.target.value }))} style={estiloInput} />
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Observação</label>
              <input type="text" value={formGrad.observacao} onChange={e => setFormGrad(p => ({ ...p, observacao: e.target.value }))} style={estiloInput} placeholder="Opcional..." />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button style={btnCinza} onClick={() => setModalNovaArteId(null)}>Cancelar</button>
              <button style={btnVerde} disabled={!formGrad.faixa_id || salvando} onClick={salvarGrad}>
                {salvando ? 'Salvando...' : 'Confirmar Graduação'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Seção: Turmas ─────────────────────────────────────────────────────────────

function ModalMatricular({ alunoId, turmasJaMatriculadas, graduacoes, onFechar, onSalvo }) {
  const [turmas, setTurmas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [matriculando, setMatriculando] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    axios.get('/turmas', { params: { ativa: 'true' } })
      .then(r => setTurmas(r.data))
      .finally(() => setCarregando(false));
  }, []);

  const termo = busca.toLowerCase();
  const disponiveis = turmas
    .filter(t => !turmasJaMatriculadas.includes(t.id))
    .filter(t => t.nome.toLowerCase().includes(termo) || (t.ArteMarcial?.nome || '').toLowerCase().includes(termo));

  const matricular = async (turma) => {
    setErro('');
    setMatriculando(turma.id);
    try {
      const graduacaoAtual = graduacoes.find(g => g.arte.id === turma.arte_marcial_id)?.atual;
      await axios.post('/matriculas', {
        aluno_id: alunoId,
        turma_id: turma.id,
        graduacao_atual_faixa_id: graduacaoAtual?.Faixa?.id || null,
      });
      onSalvo();
    } catch (e) {
      setErro(e.response?.data?.erro || 'Erro ao matricular aluno nesta turma');
      setMatriculando(null);
    }
  };

  return (
    <Modal titulo="Matricular em Turma" onFechar={onFechar} largura={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input placeholder="Buscar turma ou arte marcial..." value={busca}
          onChange={e => setBusca(e.target.value)} style={estiloInput} />
        {erro && <p style={{ color: 'red', fontSize: 12, margin: 0 }}>{erro}</p>}
        <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
          {carregando ? (
            <p style={{ color: '#888', fontSize: 13, margin: '8px 0' }}>Carregando turmas...</p>
          ) : disponiveis.length === 0 ? (
            <p style={{ color: '#aaa', fontSize: 13, margin: '8px 0' }}>
              {turmas.length === 0 ? 'Nenhuma turma ativa cadastrada.' : 'Nenhuma turma disponível para matrícula.'}
            </p>
          ) : (
            disponiveis.map(t => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 2px', borderBottom: '1px solid #f5f5f5' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{t.nome}</div>
                  <div style={{ fontSize: 11, color: '#888' }}>
                    {t.ArteMarcial?.nome || '—'}{t.Professor?.nome ? ` · Prof. ${t.Professor.nome}` : ''}
                  </div>
                </div>
                <button style={btnVerde} disabled={matriculando === t.id} onClick={() => matricular(t)}>
                  {matriculando === t.id ? 'Matriculando...' : 'Matricular'}
                </button>
              </div>
            ))
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button style={btnCinza} onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </Modal>
  );
}

function SecaoTurmas({ matriculas, alunoId, graduacoes, onRefresh }) {
  const [modalAberto, setModalAberto] = useState(false);
  const turmasJaMatriculadas = matriculas.map(m => m.turma_id || m.Turma?.id).filter(Boolean);

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Turmas Matriculadas</span>
        <button style={btnVerde} onClick={() => setModalAberto(true)}>+ Matricular</button>
      </div>
      <div style={{ padding: '8px 18px 12px' }}>
        {matriculas.length === 0 ? (
          <p style={{ color: '#aaa', fontSize: 13, margin: '8px 0' }}>Não matriculado em nenhuma turma.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #f0f0f0' }}>
                {['Turma', 'Arte Marcial', 'Faixa Atual', 'Desde'].map(h => (
                  <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, color: '#555', fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matriculas.map(m => (
                <tr key={m.id} style={{ borderBottom: '1px solid #f9f9f9' }}>
                  <td style={{ padding: '8px 8px' }}>{m.Turma?.nome}</td>
                  <td style={{ padding: '8px 8px', color: '#666' }}>{m.Turma?.ArteMarcial?.nome || '—'}</td>
                  <td style={{ padding: '8px 8px' }}>
                    {m.FaixaAtual ? <FaixaChip nome={m.FaixaAtual.nome} /> : <span style={{ color: '#aaa', fontSize: 12 }}>—</span>}
                  </td>
                  <td style={{ padding: '8px 8px', color: '#888', fontSize: 12 }}>{formatData(m.data_matricula)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalAberto && (
        <ModalMatricular
          alunoId={alunoId}
          turmasJaMatriculadas={turmasJaMatriculadas}
          graduacoes={graduacoes}
          onFechar={() => setModalAberto(false)}
          onSalvo={() => { setModalAberto(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ── Seção: Frequência ─────────────────────────────────────────────────────────

function SecaoFrequencia({ frequencia }) {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const POR_PAG = 10;

  const filtradas = frequencia.filter(f => {
    const turma = f.turma || '';
    return turma.toLowerCase().includes(busca.toLowerCase()) || (f.data || '').includes(busca);
  });
  const total = filtradas.length;
  const paginas = Math.ceil(total / POR_PAG);
  const slice = filtradas.slice((pagina - 1) * POR_PAG, pagina * POR_PAG);

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Histórico de Frequências</span>
        <span style={{ fontSize: 12, color: '#888' }}>{total} aulas</span>
      </div>
      <div style={{ padding: '10px 18px 14px' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
          <input placeholder="Pesquise por turma ou data..." value={busca}
            onChange={e => { setBusca(e.target.value); setPagina(1); }}
            style={{ ...estiloInput, maxWidth: 260 }} />
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #eee' }}>
              {['Data', 'Status', 'Turma'].map(h => (
                <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, color: '#555', fontSize: 12 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 16, textAlign: 'center', color: '#aaa' }}>Nenhum registro encontrado.</td></tr>
            )}
            {slice.map((f, i) => (
              <tr key={f.aula_id} style={{ borderBottom: '1px solid #f5f5f5', background: i % 2 ? '#fafafa' : '#fff' }}>
                <td style={{ padding: '7px 8px', fontWeight: 500 }}>{formatData(f.data)}</td>
                <td style={{ padding: '7px 8px' }}>
                  {f.presente ? (
                    <span style={{ background: '#e8f5e9', color: '#2e7d32', fontSize: 11, padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
                      Presente
                    </span>
                  ) : (
                    <span style={{ background: '#ffebee', color: '#c62828', fontSize: 11, padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
                      Ausente
                    </span>
                  )}
                </td>
                <td style={{ padding: '7px 8px', color: '#555' }}>{f.turma || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {paginas > 1 && (
          <div style={{ display: 'flex', gap: 4, marginTop: 10, alignItems: 'center' }}>
            <button style={btnCinza} disabled={pagina === 1} onClick={() => setPagina(p => p - 1)}>‹</button>
            <span style={{ fontSize: 12, color: '#666' }}>Pág. {pagina} de {paginas}</span>
            <button style={btnCinza} disabled={pagina === paginas} onClick={() => setPagina(p => p + 1)}>›</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Seção: Conquistas ──────────────────────────────────────────────────────────

const NIVEL_LABEL = { municipal: 'Municipal', estadual: 'Estadual', nacional: 'Nacional', internacional: 'Internacional', panamericano: 'Panamericano', mundial: 'Mundial' };
const NIVEL_COR = { municipal: '#607d8b', estadual: '#1565c0', nacional: '#2e7d32', internacional: '#6a1b9a', panamericano: '#ef6c00', mundial: '#c62828' };
const MEDALHA = { 1: '🥇', 2: '🥈', 3: '🥉' };

function localCompeticao(c) {
  return [c.cidade, c.estado, c.pais && c.pais !== 'Brasil' ? c.pais : null].filter(Boolean).join(' / ');
}

function ModalConquista({ alunoId, alunoNome, conquista, onFechar, onSalvo }) {
  const [competicoes, setCompeticoes] = useState([]);
  const [artes, setArtes] = useState([]);
  const [faixas, setFaixas] = useState([]);
  const [novaCompeticao, setNovaCompeticao] = useState(!conquista);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const [form, setForm] = useState({
    competicao_id: conquista?.competicao_id || '',
    arte_marcial_id: conquista?.arte_marcial_id || '',
    faixa_id: conquista?.faixa_id || '',
    colocacao: conquista?.colocacao ?? '',
    modalidade: conquista?.modalidade || '',
    categoria: conquista?.categoria || '',
  });
  const [formComp, setFormComp] = useState({
    ano: new Date().getFullYear(), nome: '', etapa: '', nivel: 'estadual',
    entidade: '', cidade: '', estado: '', pais: 'Brasil',
  });

  useEffect(() => {
    axios.get('/conquistas/competicoes').then(r => setCompeticoes(r.data));
    axios.get('/artes-marciais').then(r => setArtes(r.data));
  }, []);

  useEffect(() => {
    if (!form.arte_marcial_id) { setFaixas([]); return; }
    axios.get('/faixas', { params: { arte_marcial_id: form.arte_marcial_id } }).then(r => setFaixas(r.data));
  }, [form.arte_marcial_id]);

  const salvar = async () => {
    setErro('');
    if (!form.modalidade.trim()) { setErro('Informe a modalidade'); return; }
    setSalvando(true);
    try {
      let competicaoId = form.competicao_id;
      if (novaCompeticao) {
        if (!formComp.nome.trim() || !formComp.ano) { setErro('Preencha ano e nome da competição'); setSalvando(false); return; }
        const r = await axios.post('/conquistas/competicoes', formComp);
        competicaoId = r.data.id;
      }
      if (!competicaoId) { setErro('Selecione ou cadastre uma competição'); setSalvando(false); return; }

      const payload = {
        aluno_id: alunoId,
        competicao_id: competicaoId,
        nome_atleta: conquista?.nome_atleta || alunoNome,
        arte_marcial_id: form.arte_marcial_id || null,
        faixa_id: form.faixa_id || null,
        colocacao: form.colocacao === '' ? null : parseInt(form.colocacao, 10),
        modalidade: form.modalidade.trim(),
        categoria: form.categoria.trim() || null,
      };

      if (conquista) {
        await axios.put(`/conquistas/${conquista.id}`, payload);
      } else {
        await axios.post('/conquistas', payload);
      }
      onSalvo();
    } catch (e) {
      setErro(e.response?.data?.erro || 'Erro ao salvar');
    } finally { setSalvando(false); }
  };

  return (
    <Modal titulo={conquista ? 'Editar Conquista' : 'Nova Conquista'} onFechar={onFechar} largura={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <label style={{ fontSize: 12 }}>Competição *</label>
            <button type="button" style={{ ...btnCinza, fontSize: 11, padding: '2px 8px' }}
              onClick={() => setNovaCompeticao(v => !v)}>
              {novaCompeticao ? 'Usar existente' : '+ Nova competição'}
            </button>
          </div>

          {!novaCompeticao ? (
            <select value={form.competicao_id} onChange={e => setForm(f => ({ ...f, competicao_id: e.target.value }))} style={estiloInput}>
              <option value="">Selecione...</option>
              {competicoes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.ano} — {c.nome}{c.etapa ? ` (${c.etapa})` : ''} — {localCompeticao(c) || NIVEL_LABEL[c.nivel]}
                </option>
              ))}
            </select>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#f9f9f9', padding: 10, borderRadius: 6 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" placeholder="Ano *" value={formComp.ano} onChange={e => setFormComp(f => ({ ...f, ano: e.target.value }))} style={{ ...estiloInput, width: 90 }} />
                <select value={formComp.nivel} onChange={e => setFormComp(f => ({ ...f, nivel: e.target.value }))} style={estiloInput}>
                  {Object.entries(NIVEL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <input placeholder="Nome da competição *" value={formComp.nome} onChange={e => setFormComp(f => ({ ...f, nome: e.target.value }))} style={estiloInput} />
              <div style={{ display: 'flex', gap: 8 }}>
                <input placeholder="Etapa (opcional)" value={formComp.etapa} onChange={e => setFormComp(f => ({ ...f, etapa: e.target.value }))} style={estiloInput} />
                <input placeholder="Entidade (opcional)" value={formComp.entidade} onChange={e => setFormComp(f => ({ ...f, entidade: e.target.value }))} style={estiloInput} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input placeholder="Cidade" value={formComp.cidade} onChange={e => setFormComp(f => ({ ...f, cidade: e.target.value }))} style={estiloInput} />
                <input placeholder="UF" value={formComp.estado} onChange={e => setFormComp(f => ({ ...f, estado: e.target.value }))} style={{ ...estiloInput, width: 60 }} />
                <input placeholder="País" value={formComp.pais} onChange={e => setFormComp(f => ({ ...f, pais: e.target.value }))} style={estiloInput} />
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Arte marcial</label>
            <select value={form.arte_marcial_id} onChange={e => setForm(f => ({ ...f, arte_marcial_id: e.target.value, faixa_id: '' }))} style={estiloInput}>
              <option value="">—</option>
              {artes.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Graduação na época</label>
            <select value={form.faixa_id} onChange={e => setForm(f => ({ ...f, faixa_id: e.target.value }))} style={estiloInput} disabled={!form.arte_marcial_id}>
              <option value="">—</option>
              {faixas.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 2 }}>
            <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Modalidade *</label>
            <input value={form.modalidade} onChange={e => setForm(f => ({ ...f, modalidade: e.target.value }))} style={estiloInput} placeholder="Ex: Kata Individual" />
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Colocação</label>
            <input type="number" min={1} value={form.colocacao} onChange={e => setForm(f => ({ ...f, colocacao: e.target.value }))} style={estiloInput} placeholder="1" />
          </div>
        </div>

        <div>
          <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Categoria</label>
          <input value={form.categoria} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))} style={estiloInput} placeholder="Ex: 12-13 anos" />
        </div>

        {erro && <p style={{ color: 'red', fontSize: 12, margin: 0 }}>{erro}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button style={btnCinza} onClick={onFechar}>Cancelar</button>
          <button style={btnVerde} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </div>
    </Modal>
  );
}

function SecaoConquistas({ conquistas, alunoId, alunoNome, onRefresh }) {
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState(null);

  const remover = async (id) => {
    if (!window.confirm('Remover esta conquista?')) return;
    await axios.delete(`/conquistas/${id}`);
    onRefresh();
  };

  const ordenadas = [...conquistas].sort((a, b) => (b.Competicao?.ano || 0) - (a.Competicao?.ano || 0));

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Conquistas em Competições</span>
        <button style={btnVerde} onClick={() => { setEditando(null); setModalAberto(true); }}>+ Nova</button>
      </div>
      <div style={{ padding: '4px 0' }}>
        {ordenadas.length === 0 ? (
          <p style={{ color: '#aaa', fontSize: 13, margin: '12px 18px' }}>Nenhuma conquista registrada.</p>
        ) : (
          ordenadas.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 18px', borderBottom: '1px solid #f5f5f5' }}>
              <div style={{ fontSize: 22, width: 30, textAlign: 'center', flexShrink: 0 }}>
                {MEDALHA[c.colocacao] || (c.colocacao ? `${c.colocacao}º` : '—')}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: '#1e2a38' }}>
                  {c.Competicao?.nome}{c.Competicao?.etapa ? ` — ${c.Competicao.etapa}` : ''}
                </div>
                <div style={{ fontSize: 12, color: '#666', marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>{c.Competicao?.ano}</span>
                  {c.Competicao?.nivel && (
                    <span style={{ background: NIVEL_COR[c.Competicao.nivel] + '20', color: NIVEL_COR[c.Competicao.nivel], padding: '1px 7px', borderRadius: 10, fontWeight: 700, fontSize: 11 }}>
                      {NIVEL_LABEL[c.Competicao.nivel]}
                    </span>
                  )}
                  {localCompeticao(c.Competicao || {}) && <span>· {localCompeticao(c.Competicao)}</span>}
                </div>
                <div style={{ fontSize: 12, color: '#444', marginTop: 3, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>{c.modalidade}</span>
                  {c.categoria && <span style={{ color: '#888' }}>· {c.categoria}</span>}
                  {(c.Faixa?.nome || c.faixa_nome_livre) && <FaixaChip nome={c.Faixa?.nome || c.faixa_nome_livre} />}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button style={btnAzul} onClick={() => { setEditando(c); setModalAberto(true); }}>✎</button>
                <button style={btnPerigo} onClick={() => remover(c.id)}>✕</button>
              </div>
            </div>
          ))
        )}
      </div>

      {modalAberto && (
        <ModalConquista
          alunoId={alunoId}
          alunoNome={alunoNome}
          conquista={editando}
          onFechar={() => setModalAberto(false)}
          onSalvo={() => { setModalAberto(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ── Sidebar: Dados Pessoais ───────────────────────────────────────────────────

const CAMPOS_COMPLETOS = [
  { k: 'matricula', l: 'Matrícula' },
  { k: 'email', l: 'Email' },
  { k: 'data_nascimento', l: 'Nascimento', fmt: formatData },
  { k: 'data_ingresso', l: 'Ingresso', fmt: formatData },
  { k: 'telefone', l: 'Telefone' },
  { k: 'cpf', l: 'CPF' },
  { k: 'rg', l: 'RG' },
  { k: 'genero', l: 'Gênero' },
  { k: 'naturalidade', l: 'Naturalidade' },
  { k: 'profissao', l: 'Profissão' },
];

const CAMPOS_ENDERECO = [
  { k: 'endereco', l: 'Endereço' }, { k: 'bairro', l: 'Bairro' },
  { k: 'cidade', l: 'Cidade' }, { k: 'estado', l: 'UF' }, { k: 'cep', l: 'CEP' },
];

const CAMPOS_FILIACAO = [{ k: 'mae', l: 'Mãe' }, { k: 'pai', l: 'Pai' }];

function LinhaInfo({ label, valor }) {
  if (!valor) return null;
  return (
    <div style={{ display: 'flex', gap: 6, marginBottom: 6, fontSize: 13 }}>
      <span style={{ color: '#888', minWidth: 80 }}>{label}:</span>
      <span style={{ color: '#222', fontWeight: 500, wordBreak: 'break-word' }}>{valor}</span>
    </div>
  );
}

function SecaoDadosPessoais({ aluno, onEditar }) {
  const [expandido, setExpandido] = useState(false);

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Dados Pessoais</span>
        <button style={btnAzul} onClick={onEditar}>✎ Editar</button>
      </div>
      <div style={{ padding: '12px 18px' }}>
        <LinhaInfo label="Matrícula" valor={aluno.matricula} />
        <LinhaInfo label="Email" valor={aluno.email} />
        <LinhaInfo label="Nascimento" valor={formatData(aluno.data_nascimento)} />
        <LinhaInfo label="Telefone" valor={aluno.telefone} />
        {(aluno.cpf || aluno.rg) && (
          <LinhaInfo label="Documentos" valor={[aluno.cpf, aluno.rg].filter(Boolean).join(' · ')} />
        )}

        {!expandido && (
          <button onClick={() => setExpandido(true)} style={{ ...btnCinza, marginTop: 8, fontSize: 11 }}>
            Ver dados completos ▾
          </button>
        )}

        {expandido && (
          <>
            <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0', margin: '10px 0' }} />
            {CAMPOS_COMPLETOS.filter(c => !['matricula', 'email', 'data_nascimento', 'telefone', 'cpf', 'rg'].includes(c.k)).map(c => (
              <LinhaInfo key={c.k} label={c.l} valor={c.fmt ? c.fmt(aluno[c.k]) : aluno[c.k]} />
            ))}
            {CAMPOS_ENDERECO.some(c => aluno[c.k]) && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: 1, margin: '8px 0 4px' }}>Endereço</div>
                {CAMPOS_ENDERECO.map(c => <LinhaInfo key={c.k} label={c.l} valor={aluno[c.k]} />)}
              </>
            )}
            {(aluno.mae || aluno.pai) && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: 1, margin: '8px 0 4px' }}>Filiação</div>
                {CAMPOS_FILIACAO.map(c => <LinhaInfo key={c.k} label={c.l} valor={aluno[c.k]} />)}
              </>
            )}
            {aluno.observacoes && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: 1, margin: '8px 0 4px' }}>Observações</div>
                <div style={{ fontSize: 13, color: '#444', background: '#f9f9f9', padding: 8, borderRadius: 4 }}>{aluno.observacoes}</div>
              </>
            )}
            <button onClick={() => setExpandido(false)} style={{ ...btnCinza, marginTop: 10, fontSize: 11 }}>
              Recolher ▴
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Sidebar: Planos vinculados (Assinaturas) e Faturas ────────────────────────

const STATUS_ASSINATURA_LABEL = { ativa: 'Ativa', pausada: 'Pausada', finalizada: 'Finalizada' };
const STATUS_ASSINATURA_COR = { ativa: '#2e7d32', pausada: '#ef6c00', finalizada: '#888' };
const PERIODICIDADE_LABEL = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual' };

function SecaoMensalidades({ assinaturas = [], mensalidades, alunoId, onRefresh }) {
  const [modalAberto, setModalAberto] = useState(false);
  const [planos, setPlanos] = useState([]);
  const [form, setForm] = useState({ plano_id: '', dia_vencimento: 5, data_inicio: '' });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const abrirModal = () => {
    axios.get('/planos').then(r => setPlanos(r.data));
    setForm({ plano_id: '', dia_vencimento: 5, data_inicio: new Date().toISOString().slice(0, 10) });
    setErro('');
    setModalAberto(true);
  };

  const salvar = async () => {
    setSalvando(true); setErro('');
    try {
      await axios.post('/assinaturas', { aluno_id: alunoId, ...form });
      setModalAberto(false);
      onRefresh();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao salvar'); }
    finally { setSalvando(false); }
  };

  const pausar = async (a) => { await axios.put(`/assinaturas/${a.id}/pausar`); onRefresh(); };
  const reativar = async (a) => { await axios.put(`/assinaturas/${a.id}/reativar`); onRefresh(); };
  const finalizar = async (a) => { await axios.put(`/assinaturas/${a.id}/finalizar`); onRefresh(); };

  const statusCor = { pago: '#2e7d32', pendente: '#e65100', cancelado: '#c62828' };
  const statusBg = { pago: '#e8f5e9', pendente: '#fff3e0', cancelado: '#ffebee' };

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Planos de Pagamento</span>
        <button style={btnVerde} onClick={abrirModal}>+ Nova Assinatura</button>
      </div>
      <div style={{ padding: '8px 18px 12px' }}>
        {assinaturas.length === 0 ? (
          <p style={{ color: '#aaa', fontSize: 13, margin: '6px 0' }}>Sem plano de pagamento vinculado.</p>
        ) : (
          assinaturas.map(a => (
            <div key={a.id} style={{ padding: '8px 0', borderBottom: '1px solid #f5f5f5' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{a.Plano?.nome}</div>
                  <div style={{ fontSize: 11, color: '#888' }}>
                    {PERIODICIDADE_LABEL[a.Plano?.periodicidade]} · vence dia {a.dia_vencimento} · R$ {parseFloat(a.Plano?.valor || 0).toFixed(2)}
                  </div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: STATUS_ASSINATURA_COR[a.status] }}>
                  {STATUS_ASSINATURA_LABEL[a.status]}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                {a.status === 'ativa' && <button onClick={() => pausar(a)} style={{ ...btnCinza, color: '#ef6c00', borderColor: '#ef6c00', fontSize: 11, padding: '3px 8px' }}>Pausar</button>}
                {a.status === 'pausada' && <button onClick={() => reativar(a)} style={{ ...btnVerde, fontSize: 11, padding: '3px 8px' }}>Reativar</button>}
                {a.status !== 'finalizada' && <button onClick={() => finalizar(a)} style={{ ...btnPerigo, fontSize: 11, padding: '3px 8px' }}>Finalizar</button>}
              </div>
            </div>
          ))
        )}
      </div>

      <div style={{ ...cardHeader, borderTop: '1px solid #f0f0f0', borderBottom: 'none' }}>
        <span style={{ ...cardTitle, fontSize: 13 }}>Últimas Faturas</span>
      </div>
      <div style={{ padding: '4px 18px 12px' }}>
        {mensalidades.length === 0 ? (
          <p style={{ color: '#aaa', fontSize: 13, margin: '6px 0' }}>Nenhuma fatura gerada.</p>
        ) : (
          mensalidades.slice(0, 6).map(m => (
            <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f5f5f5' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{formatMes(m.data_vencimento || m.mes_referencia)}</div>
                <div style={{ fontSize: 11, color: '#888' }}>{m.descricao || m.Plano?.nome || 'Fatura avulsa'}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>R$ {parseFloat(m.valor).toFixed(2)}</span>
                <span style={{ background: statusBg[m.status], color: statusCor[m.status], fontSize: 10, padding: '2px 7px', borderRadius: 10, fontWeight: 700, textTransform: 'uppercase' }}>
                  {m.status}
                </span>
              </div>
            </div>
          ))
        )}
        {mensalidades.length > 6 && (
          <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>+ {mensalidades.length - 6} anteriores — veja todas em Financeiro → Faturas</div>
        )}
      </div>

      {modalAberto && (
        <Modal titulo="Nova Assinatura" onFechar={() => setModalAberto(false)} largura={380}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Plano</label>
              <select value={form.plano_id} onChange={e => setForm(f => ({ ...f, plano_id: e.target.value }))} style={estiloInput}>
                <option value="">Selecione...</option>
                {planos.map(p => <option key={p.id} value={p.id}>{p.nome} — R$ {parseFloat(p.valor).toFixed(2)} ({PERIODICIDADE_LABEL[p.periodicidade]})</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Dia de vencimento</label>
              <input type="number" min={1} max={31} value={form.dia_vencimento} onChange={e => setForm(f => ({ ...f, dia_vencimento: e.target.value }))} style={estiloInput} />
            </div>
            <div>
              <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Início</label>
              <input type="date" value={form.data_inicio} onChange={e => setForm(f => ({ ...f, data_inicio: e.target.value }))} style={estiloInput} />
            </div>
            {erro && <p style={{ color: 'red', fontSize: 12 }}>{erro}</p>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button style={btnCinza} onClick={() => setModalAberto(false)}>Cancelar</button>
              <button style={btnVerde} disabled={salvando || !form.plano_id} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Sidebar: Ocorrências ──────────────────────────────────────────────────────

function SecaoOcorrencias({ ocorrencias, alunoId, onRefresh }) {
  const [modalAberto, setModalAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    if (!texto.trim()) return;
    setSalvando(true);
    try {
      await axios.post('/ocorrencias', { aluno_id: alunoId, texto });
      setModalAberto(false);
      setTexto('');
      onRefresh();
    } finally { setSalvando(false); }
  };

  const remover = async (id) => {
    if (!window.confirm('Remover esta ocorrência?')) return;
    await axios.delete(`/ocorrencias/${id}`);
    onRefresh();
  };

  return (
    <div style={card()}>
      <div style={cardHeader}>
        <span style={cardTitle}>Ocorrências</span>
        <button style={btnVerde} onClick={() => { setTexto(''); setModalAberto(true); }}>✎ Nova</button>
      </div>
      <div style={{ padding: '8px 18px 12px' }}>
        {ocorrencias.length === 0 ? (
          <p style={{ color: '#aaa', fontSize: 13, margin: '6px 0' }}>Sem notas ou ocorrências registradas.</p>
        ) : (
          ocorrencias.map(o => (
            <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px solid #f5f5f5' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1, marginRight: 8 }}>
                  <div style={{ fontSize: 13, color: '#222', lineHeight: 1.5 }}>{o.texto}</div>
                  <div style={{ fontSize: 11, color: '#aaa', marginTop: 3 }}>
                    {o.Professor?.nome} · {new Date(o.created_at).toLocaleDateString('pt-BR')}
                  </div>
                </div>
                <button onClick={() => remover(o.id)} style={btnPerigo} title="Remover">✕</button>
              </div>
            </div>
          ))
        )}
      </div>

      {modalAberto && (
        <Modal titulo="Nova Ocorrência" onFechar={() => setModalAberto(false)} largura={420}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4}
              placeholder="Descreva a ocorrência, observação ou anotação sobre o aluno..."
              style={{ ...estiloInput, resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button style={btnCinza} onClick={() => setModalAberto(false)}>Cancelar</button>
              <button style={btnVerde} disabled={!texto.trim() || salvando} onClick={salvar}>
                {salvando ? 'Salvando...' : 'Registrar'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Modal edição de dados pessoais ────────────────────────────────────────────

const FORM_EDIT_CAMPOS = [
  ['Identificação', [
    { k: 'nome', l: 'Nome completo', req: true },
    { k: 'apelido', l: 'Apelido' }, { k: 'matricula', l: 'Matrícula' },
    { k: 'cpf', l: 'CPF' }, { k: 'rg', l: 'RG' },
    { k: 'genero', l: 'Gênero', tipo: 'select', opts: ['', 'Masculino', 'Feminino', 'Outro'] },
    { k: 'data_nascimento', l: 'Nascimento', tipo: 'date' },
    { k: 'naturalidade', l: 'Naturalidade' }, { k: 'profissao', l: 'Profissão' },
  ]],
  ['Contato', [
    { k: 'email', l: 'Email', tipo: 'email' }, { k: 'telefone', l: 'Telefone' },
    { k: 'data_ingresso', l: 'Data de ingresso', tipo: 'date' },
  ]],
  ['Endereço', [
    { k: 'endereco', l: 'Endereço' }, { k: 'bairro', l: 'Bairro' },
    { k: 'cidade', l: 'Cidade' }, { k: 'estado', l: 'UF' }, { k: 'cep', l: 'CEP' },
  ]],
  ['Filiação', [{ k: 'mae', l: 'Mãe' }, { k: 'pai', l: 'Pai' }]],
  ['Obs.', [{ k: 'observacoes', l: 'Observações', tipo: 'textarea' }]],
];

function ModalEditarAluno({ aluno, onFechar, onSalvo }) {
  const [form, setForm] = useState({ ...aluno });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const salvar = async () => {
    setSalvando(true);
    setErro('');
    try {
      await axios.put(`/usuarios/${aluno.id}`, form);
      onSalvo();
    } catch (e) {
      setErro(e.response?.data?.erro || 'Erro ao salvar');
    } finally { setSalvando(false); }
  };

  return (
    <Modal titulo="Editar Dados do Aluno" onFechar={onFechar} largura={640}>
      <div style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 }}>
        {FORM_EDIT_CAMPOS.map(([secao, campos]) => (
          <div key={secao} style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#aaa', marginBottom: 8, borderBottom: '1px solid #f0f0f0', paddingBottom: 4 }}>{secao}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {campos.map(c => (
                <div key={c.k} style={{ gridColumn: ['nome', 'endereco', 'observacoes'].includes(c.k) ? 'span 2' : undefined }}>
                  <label style={{ fontSize: 12, display: 'block', marginBottom: 3, color: '#555' }}>{c.l}{c.req ? ' *' : ''}</label>
                  {c.tipo === 'select' ? (
                    <select value={form[c.k] || ''} onChange={e => setForm(f => ({ ...f, [c.k]: e.target.value }))} style={estiloInput}>
                      {c.opts.map(o => <option key={o} value={o}>{o || '—'}</option>)}
                    </select>
                  ) : c.tipo === 'textarea' ? (
                    <textarea rows={3} value={form[c.k] || ''} onChange={e => setForm(f => ({ ...f, [c.k]: e.target.value }))} style={{ ...estiloInput, resize: 'vertical' }} />
                  ) : (
                    <input type={c.tipo || 'text'} value={form[c.k] || ''} onChange={e => setForm(f => ({ ...f, [c.k]: e.target.value }))} style={estiloInput} />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {erro && <p style={{ color: 'red', fontSize: 13, margin: '8px 0 0' }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16, paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
        <button style={btnCinza} onClick={onFechar}>Cancelar</button>
        <button style={btnAzul} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button>
      </div>
    </Modal>
  );
}

// ── Página principal ──────────────────────────────────────────────────────────

export default function AlunoDetalhe({ alunoId, onVoltar }) {
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [editando, setEditando] = useState(false);

  const carregar = useCallback(() => {
    setCarregando(true);
    axios.get(`/usuarios/${alunoId}/perfil`)
      .then(r => setDados(r.data))
      .catch(() => setDados(null))
      .finally(() => setCarregando(false));
  }, [alunoId]);

  useEffect(() => { carregar(); }, [carregar]);

  if (carregando) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: '#888' }}>
      Carregando...
    </div>
  );
  if (!dados) return (
    <div style={{ padding: 24, color: '#c00' }}>Erro ao carregar dados do aluno.</div>
  );

  const { aluno, graduacoes, matriculas, frequencia, mensalidades, ocorrencias, assinaturas, conquistas } = dados;
  // Um aluno pode ter graduação atual em mais de uma arte marcial (ex: Vermelha
  // no Karatê e Branca no Jiu-Jitsu) — mostra uma faixa por arte, não só a primeira.
  // Fichas de Evolução só para quem está matriculado em turma de educação
  // infantil (o perfil já traz só matrículas ativas).
  const turmasInfantis = matriculas.filter(m => m.Turma?.educacao_infantil).map(m => ({ id: m.Turma.id, nome: m.Turma.nome }));
  const faixasAtuais = graduacoes
    .filter(g => g.atual)
    .map(g => ({ arteNome: g.arte.nome, faixa: g.atual.Faixa }));

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <button onClick={onVoltar} style={{ ...btnCinza, marginBottom: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          ← Voltar para lista
        </button>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 26, color: '#1e2a38' }}>{aluno.nome}</h1>
            </div>
            <div style={{ color: '#888', fontSize: 14, marginTop: 4 }}>
              {[aluno.matricula, aluno.email].filter(Boolean).join(' · ')}
            </div>
          </div>
          {/* Avatar: foto real quando existir, senão iniciais + gradiente da faixa */}
          {aluno.foto_url ? (
            <img src={`${SERVER_ORIGIN}${aluno.foto_url}`} alt={aluno.nome} style={{
              width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', flexShrink: 0,
              boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
            }} />
          ) : (
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: `linear-gradient(135deg, ${corDaFaixa(faixasAtuais[0]?.faixa?.nome || '')} 0%, #1e2a38 100%)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontWeight: 700, fontSize: 22, flexShrink: 0,
              boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
            }}>
              {aluno.nome[0].toUpperCase()}
            </div>
          )}
        </div>
      </div>

      {/* Layout 2 colunas */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20, alignItems: 'start' }}>

        {/* Coluna principal */}
        <div>
          <SecaoGraduacao dadosGraduacao={graduacoes} alunoId={alunoId} onRefresh={carregar} />
          <SecaoTurmas matriculas={matriculas} alunoId={alunoId} graduacoes={graduacoes} onRefresh={carregar} />
          {turmasInfantis.length > 0 && <EvolucaoAluno aluno={aluno} turmas={turmasInfantis} />}
          <SecaoConquistas conquistas={conquistas} alunoId={alunoId} alunoNome={aluno.nome} onRefresh={carregar} />
          <SecaoFrequencia frequencia={frequencia} />
        </div>

        {/* Sidebar */}
        <div>
          <SecaoDadosPessoais aluno={aluno} onEditar={() => setEditando(true)} />
          <SecaoMensalidades assinaturas={assinaturas} mensalidades={mensalidades} alunoId={alunoId} onRefresh={carregar} />
          <SecaoOcorrencias ocorrencias={ocorrencias} alunoId={alunoId} onRefresh={carregar} />
        </div>
      </div>

      {editando && (
        <ModalEditarAluno
          aluno={aluno}
          onFechar={() => setEditando(false)}
          onSalvo={() => { setEditando(false); carregar(); }}
        />
      )}
    </div>
  );
}
