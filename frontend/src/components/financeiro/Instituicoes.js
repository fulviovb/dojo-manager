import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  estiloInput, btnPrimario, btnVerde, btnAzul, btnPerigo, btnCinza, cardEstilo, thEstilo, tdEstilo, rotulo, dica,
  FORMA_RECEBIMENTO_LABEL, formatarMoeda, formatData, descreverRegra, hojeISO, Modal, CampoRegra, PerguntaAplicarEmAberto,
} from './comum';
import { ModalHistoricoLotes } from './Lotes';
import { ModalRepasses } from './Repasses';

const MESES_PERIODICIDADE = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
const formVazio = { nome: '', forma_recebimento: 'repasse', tipo_divisao: 'percentual', valor_divisao: '', valor_divisao_matricula: '', dia_previsto: '' };

// Parte da instituição na taxa de matrícula: vazio = igual à mensalidade,
// 0 = a instituição não fica com nada, outro valor = regra própria
// "Só informa o repasse" (ex.: ACC): o valor cadastrado de cada aluno já é o
// repasse que o professor recebe; a parte da instituição é zero porque a
// mensalidade cheia não é conhecida. Gravado como percentual 0.
export const soRepasse = (i) => i?.forma_recebimento === 'liquido' && i.tipo_divisao === 'percentual' && Number(i.valor_divisao) === 0
  && i.valor_divisao !== '' && i.valor_divisao !== null && i.valor_divisao !== undefined;

const modoMatricula = (v) => (v === '' || v === null || v === undefined ? 'igual' : Number(v) === 0 ? 'sem' : 'propria');

// ─── Cadastro (RE-01) ───────────────────────────────────────────────────────

function ModalInstituicao({ instituicao, onFechar, onSalva }) {
  const [form, setForm] = useState(instituicao ? {
    nome: instituicao.nome, forma_recebimento: instituicao.forma_recebimento,
    tipo_divisao: instituicao.tipo_divisao, valor_divisao: instituicao.valor_divisao,
    valor_divisao_matricula: instituicao.valor_divisao_matricula ?? '', dia_previsto: instituicao.dia_previsto ?? '',
  } : formVazio);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [matricula, setMatricula] = useState(modoMatricula(instituicao?.valor_divisao_matricula));
  const [informa, setInforma] = useState(soRepasse(instituicao) ? 'repasse' : 'cheia');
  // Leitura do demonstrativo (RE-28, RE-37): colunas por letra e cores
  const modeloAtual = instituicao?.modelo_demonstrativo || {};
  const [colunasDoc, setColunasDoc] = useState({ aluno: '', responsavel: '', valor_cheio: '', repasse: '', data: '', ...(modeloAtual.colunas || {}) });
  const [cores, setCores] = useState(modeloAtual.usa_cores === true ? 'sim' : modeloAtual.usa_cores === false ? 'nao' : 'auto');
  const [verLeitura, setVerLeitura] = useState(!!instituicao?.modelo_demonstrativo);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const salvar = async (e) => {
    e.preventDefault(); setErro(''); setSalvando(true);
    const apenasRepasse = form.forma_recebimento === 'liquido' && informa === 'repasse';
    const dados = {
      ...form,
      ...(apenasRepasse ? { tipo_divisao: 'percentual', valor_divisao: 0 } : {}),
      valor_divisao_matricula: matricula === 'igual' ? '' : matricula === 'sem' ? 0 : form.valor_divisao_matricula,
      ...(form.forma_recebimento === 'liquido' ? {
        modelo_demonstrativo: { colunas: colunasDoc, usa_cores: cores === 'sim' ? true : cores === 'nao' ? false : null },
      } : {}),
    };
    try {
      const r = instituicao
        ? await axios.put(`/instituicoes/${instituicao.id}`, dados)
        : await axios.post('/instituicoes', dados);
      onSalva(r.data);
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao salvar'); setSalvando(false); }
  };

  const formaB = form.forma_recebimento === 'liquido';
  return (
    <Modal titulo={instituicao ? 'Editar instituição' : 'Nova instituição'} onFechar={onFechar} largura={480}>
      <form onSubmit={salvar}>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Nome</label>
          <input required value={form.nome} onChange={e => set('nome', e.target.value)} style={estiloInput} />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Forma de recebimento</label>
          <select value={form.forma_recebimento} onChange={e => set('forma_recebimento', e.target.value)} style={estiloInput}>
            {Object.entries(FORMA_RECEBIMENTO_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <div style={dica}>
            {formaB
              ? 'A instituição cobra os pais e deposita no começo do mês seguinte, já sem a parte dela.'
              : 'Você cobra os pais e repassa a parte da instituição no fim do mês.'}
          </div>
        </div>
        {formaB && (
          <div style={{ marginBottom: 12 }}>
            <label style={rotulo}>O que a instituição informa no demonstrativo</label>
            <select value={informa} onChange={e => setInforma(e.target.value)} style={estiloInput}>
              <option value="cheia">A mensalidade cheia e o repasse (ex.: Criança em Foco)</option>
              <option value="repasse">Só o repasse de cada aluno (ex.: Associação Copel)</option>
            </select>
            {informa === 'repasse' && (
              <div style={dica}>
                Em "Valores por aluno", cadastre o <strong>valor do repasse</strong> de cada aluno. É ele que o sistema compara com o depósito
                e com o demonstrativo. A parte da instituição fica zero, porque a mensalidade cheia não é conhecida.
              </div>
            )}
          </div>
        )}
        {!(formaB && informa === 'repasse') && <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Parte da instituição</label>
          <CampoRegra tipo={form.tipo_divisao} valor={form.valor_divisao}
            onChange={({ tipo_divisao, valor_divisao }) => setForm(f => ({ ...f, tipo_divisao: tipo_divisao || 'percentual', valor_divisao }))} />
          <div style={dica}>
            {formaB
              ? 'O depósito já vem descontado, mas a regra serve para o sistema conferir o valor recebido e o demonstrativo, aluno por aluno.'
              : 'Plano ou assinatura podem ter regra própria, que vale no lugar desta.'}
          </div>
        </div>}
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Dia previsto {formaB ? 'do depósito' : 'do repasse'}</label>
          <input type="number" min={1} max={31} required={formaB} value={form.dia_previsto} onChange={e => set('dia_previsto', e.target.value)} style={{ ...estiloInput, width: 120 }} />
          {formaB && <div style={dica}>A mensalidade só conta como vencida depois deste dia, no mês seguinte.</div>}
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Parte da instituição na taxa de matrícula</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={matricula} onChange={e => setMatricula(e.target.value)} style={{ ...estiloInput, flex: 1 }}>
              <option value="igual">Igual à da mensalidade</option>
              <option value="sem">Sem taxa: a instituição não fica com nada</option>
              <option value="propria">Outro {form.tipo_divisao === 'percentual' ? 'percentual' : 'valor'}</option>
            </select>
            {matricula === 'propria' && (
              <div style={{ position: 'relative', width: 130 }}>
                <input type="number" step="0.01" min="0.01" max={form.tipo_divisao === 'percentual' ? 100 : undefined} required
                  value={form.valor_divisao_matricula} onChange={e => set('valor_divisao_matricula', e.target.value)}
                  style={{ ...estiloInput, paddingRight: 30 }} />
                <span style={{ position: 'absolute', right: 10, top: 9, fontSize: 13, color: '#888' }}>{form.tipo_divisao === 'percentual' ? '%' : 'R$'}</span>
              </div>
            )}
          </div>
          <div style={dica}>O valor da taxa de matrícula continua sendo o cadastrado na turma.</div>
        </div>
        {formaB && (
          <div style={{ marginBottom: 12, border: '1px solid #eee', borderRadius: 6, padding: 10 }}>
            <button type="button" onClick={() => setVerLeitura(v => !v)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 600, fontSize: 13, color: '#333' }}>
              {verLeitura ? '▾' : '▸'} Leitura do demonstrativo (opcional)
            </button>
            {verLeitura && (
              <div style={{ marginTop: 8 }}>
                <div style={dica}>Deixe em branco para o sistema descobrir sozinho. Preencha só se a leitura errar de coluna: use a letra da coluna na planilha (no print, A é a primeira coluna da tabela).</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginTop: 8 }}>
                  {[['aluno', 'Aluno'], ['responsavel', 'Responsável'], ['valor_cheio', 'Valor cheio'], ['repasse', 'Repasse'], ['data', 'Data']].map(([k, l]) => (
                    <div key={k}>
                      <label style={{ ...rotulo, fontSize: 11 }}>{l}</label>
                      <input value={colunasDoc[k] || ''} maxLength={2} placeholder="auto"
                        onChange={e => setColunasDoc(c => ({ ...c, [k]: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') }))}
                        style={{ ...estiloInput, textAlign: 'center' }} />
                    </div>
                  ))}
                </div>
                <label style={{ ...rotulo, marginTop: 8 }}>Cor das linhas</label>
                <select value={cores} onChange={e => setCores(e.target.value)} style={estiloInput}>
                  <option value="auto">Automático: usa cores se o documento tiver verde ou vermelho</option>
                  <option value="sim">Verde é pago, vermelho não pagou, outra cor pergunta (ex.: Associação Copel)</option>
                  <option value="nao">Não usa cores: toda linha do documento é paga</option>
                </select>
              </div>
            )}
          </div>
        )}
        {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onFechar} style={btnCinza}>Cancelar</button>
          <button type="submit" disabled={salvando} style={btnPrimario}>{salvando ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Valores por aluno (RE-36) ──────────────────────────────────────────────

function proximoMes() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parteCent(valor, tipo, regra, periodicidade) {
  const bruto = Math.round(Number(valor || 0) * 100);
  if (!tipo || regra === '' || regra == null) return 0;
  if (tipo === 'percentual') return Math.round(bruto * Number(regra) / 100);
  return Math.min(Math.round(Number(regra) * 100) * (MESES_PERIODICIDADE[periodicidade] || 1), bruto);
}

function ModalValoresAlunos({ instituicao, onFechar }) {
  const [mes, setMes] = useState(proximoMes());
  const [linhas, setLinhas] = useState(null);
  const [originais, setOriginais] = useState({});
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = (manterMsg) => {
    setLinhas(null); if (!manterMsg) setMsg('');
    axios.get(`/instituicoes/${instituicao.id}/valores-alunos?mes=${mes}`).then(r => {
      const ls = r.data.alunos.map(l => ({
        ...l,
        valor_mensalidade: l.valor_mensalidade ?? '',
        tipo_divisao: l.tipo_divisao ?? '',
        valor_divisao: l.valor_divisao ?? '',
      }));
      setLinhas(ls);
      setOriginais(Object.fromEntries(ls.map(l => [l.assinatura_id, JSON.stringify([l.valor_mensalidade, l.tipo_divisao, l.valor_divisao])])));
    }).catch(ex => setErro(ex.response?.data?.erro || 'Erro ao carregar'));
  };
  useEffect(() => carregar(), [mes]); // eslint-disable-line react-hooks/exhaustive-deps

  const alterar = (id, campos) => setLinhas(ls => ls.map(l => (l.assinatura_id === id ? { ...l, ...campos } : l)));
  const alteradas = (linhas || []).filter(l => originais[l.assinatura_id] !== JSON.stringify([l.valor_mensalidade, l.tipo_divisao, l.valor_divisao]));

  const salvar = async () => {
    setSalvando(true); setErro(''); setMsg('');
    try {
      const r = await axios.put(`/instituicoes/${instituicao.id}/valores-alunos`, {
        mes_inicio: mes,
        itens: alteradas.map(l => ({ assinatura_id: l.assinatura_id, valor_mensalidade: l.valor_mensalidade, tipo_divisao: l.tipo_divisao, valor_divisao: l.valor_divisao })),
      });
      setMsg(`${r.data.alunos_alterados} aluno(s) com valores novos a partir de ${mes.split('-').reverse().join('/')}. ${r.data.mensalidades_atualizadas} fatura(s) em aberto atualizada(s).`);
      carregar(true);
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao salvar'); }
    finally { setSalvando(false); }
  };

  return (
    <Modal titulo={`Valores por aluno · ${instituicao.nome}`} onFechar={onFechar} largura={980}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <label style={rotulo}>Valem a partir de</label>
          <input type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} style={{ ...estiloInput, width: 170 }} />
        </div>
        <p style={{ fontSize: 12, color: '#666', margin: 0, flex: 1, minWidth: 260 }}>
          Mostra os valores que valem no mês escolhido. Ao salvar, eles passam a valer desse mês em diante, e as faturas em aberto desse mês
          em diante são atualizadas. Meses anteriores e faturas pagas não mudam. Campo vazio segue o plano ou a instituição.
        </p>
      </div>

      {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
      {msg && <p style={{ color: '#2e7d32', fontSize: 13 }}>{msg}</p>}
      {!linhas ? <p style={{ color: '#888' }}>Carregando...</p> : linhas.length === 0 ? (
        <p style={{ color: '#888', fontSize: 13 }}>Nenhum aluno com assinatura ativa nesta instituição. Vincule a instituição ao plano ou à assinatura.</p>
      ) : (
        <div style={{ ...cardEstilo, boxShadow: 'none', border: '1px solid #eee' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#fafafa' }}>
                <th style={thEstilo}>Aluno</th>
                <th style={thEstilo}>Plano</th>
                <th style={{ ...thEstilo, width: 130 }}>{soRepasse(instituicao) ? 'Valor do repasse' : 'Mensalidade'}</th>
                <th style={{ ...thEstilo, width: 300 }}>Parte da instituição</th>
                <th style={{ ...thEstilo, textAlign: 'right' }}>Instituição</th>
                <th style={{ ...thEstilo, textAlign: 'right' }}>Líquido</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(l => {
                const valor = l.valor_mensalidade !== '' ? l.valor_mensalidade : l.plano.valor;
                const tipo = l.tipo_divisao || l.regra_padrao.tipo_divisao;
                const regra = l.tipo_divisao ? l.valor_divisao : null;
                const inst = l.tipo_divisao
                  ? parteCent(valor, tipo, regra, l.plano.periodicidade)
                  : parteCent(valor, l.regra_padrao.tipo_divisao, l.regra_padrao.valor_divisao, 'mensal');
                const mudou = originais[l.assinatura_id] !== JSON.stringify([l.valor_mensalidade, l.tipo_divisao, l.valor_divisao]);
                return (
                  <tr key={l.assinatura_id} style={{ borderTop: '1px solid #f0f0f0', background: mudou ? '#fffde7' : undefined }}>
                    <td style={tdEstilo}>
                      {l.aluno.nome}
                      {l.mudancas_futuras.length > 0 && <div style={dica}>Muda de novo em {l.mudancas_futuras.map(d => formatData(d).slice(3)).join(', ')}</div>}
                    </td>
                    <td style={{ ...tdEstilo, fontSize: 12, color: '#666' }}>{l.plano.nome}<div style={dica}>{formatarMoeda(l.plano.valor)}</div></td>
                    <td style={tdEstilo}>
                      <input type="number" step="0.01" min="0" value={l.valor_mensalidade} placeholder={Number(l.plano.valor).toFixed(2)}
                        onChange={e => alterar(l.assinatura_id, { valor_mensalidade: e.target.value })} style={estiloInput} />
                    </td>
                    <td style={tdEstilo}>
                      <CampoRegra tipo={l.tipo_divisao} valor={l.valor_divisao} textoVazio={`Padrão (${descreverRegra(l.regra_padrao.tipo_divisao, l.regra_padrao.valor_divisao)})`}
                        onChange={c => alterar(l.assinatura_id, c)} />
                    </td>
                    <td style={{ ...tdEstilo, textAlign: 'right' }}>{formatarMoeda(inst / 100)}</td>
                    <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600 }}>{formatarMoeda((Math.round(Number(valor) * 100) - inst) / 100)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', marginTop: 16 }}>
        <span style={{ fontSize: 12, color: '#888', marginRight: 'auto' }}>{alteradas.length} aluno(s) alterado(s)</span>
        <button onClick={onFechar} style={btnCinza}>Fechar</button>
        <button onClick={salvar} disabled={salvando || alteradas.length === 0} style={btnPrimario}>
          {salvando ? 'Salvando...' : `Salvar a partir de ${mes.split('-').reverse().join('/')}`}
        </button>
      </div>
    </Modal>
  );
}

// ─── Lista ──────────────────────────────────────────────────────────────────

export default function ListaInstituicoes() {
  const [lista, setLista] = useState([]);
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [editando, setEditando] = useState(null); // null | 'nova' | instituição
  const [valores, setValores] = useState(null);
  const [perguntar, setPerguntar] = useState(null); // { instituicao, quantidade }
  const [lotes, setLotes] = useState(null);
  const [repasses, setRepasses] = useState(null);
  const [aRepassar, setARepassar] = useState({}); // instituicao_id → total

  const carregar = () => {
    axios.get(`/instituicoes?todas=${mostrarTodas}`).then(r => setLista(r.data));
    axios.get('/repasses/pendentes').then(r => setARepassar(Object.fromEntries(r.data.instituicoes.map(x => [x.instituicao.id, Number(x.total)])))).catch(() => {});
  };
  useEffect(carregar, [mostrarTodas]);

  const desativar = async (i) => { await axios.delete(`/instituicoes/${i.id}`); carregar(); };
  const ativar = async (i) => { await axios.put(`/instituicoes/${i.id}`, { ativa: true }); carregar(); };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#555' }}>
          <input type="checkbox" checked={mostrarTodas} onChange={e => setMostrarTodas(e.target.checked)} />
          Mostrar inativas
        </label>
        <button style={btnPrimario} onClick={() => setEditando('nova')}>+ Nova Instituição</button>
      </div>

      <div style={cardEstilo}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#fafafa' }}>
              <th style={thEstilo}>Nome</th>
              <th style={thEstilo}>Recebimento</th>
              <th style={thEstilo}>Parte da instituição</th>
              <th style={thEstilo}>Dia previsto</th>
              <th style={thEstilo}>Planos</th>
              <th style={{ ...thEstilo, textAlign: 'right' }}>A repassar</th>
              <th style={thEstilo}>Status</th>
              <th style={thEstilo}></th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr><td colSpan={8} style={{ padding: 32, textAlign: 'center', color: '#aaa' }}>Nenhuma instituição cadastrada.</td></tr>
            )}
            {lista.map(i => (
              <tr key={i.id} style={{ borderTop: '1px solid #f0f0f0' }}>
                <td style={{ ...tdEstilo, fontSize: 14 }}>{i.nome}</td>
                <td style={tdEstilo}>{FORMA_RECEBIMENTO_LABEL[i.forma_recebimento]}</td>
                <td style={tdEstilo}>
                  {soRepasse(i) ? 'Só informa o repasse' : <>{descreverRegra(i.tipo_divisao, i.valor_divisao)}{i.tipo_divisao === 'valor_fixo' ? ' por mês' : ''}</>}
                  {i.valor_divisao_matricula != null && (
                    <div style={dica}>Matrícula: {Number(i.valor_divisao_matricula) === 0 ? 'sem taxa' : descreverRegra(i.tipo_divisao, i.valor_divisao_matricula)}</div>
                  )}
                </td>
                <td style={tdEstilo}>{i.dia_previsto || '—'}</td>
                <td style={{ ...tdEstilo, fontSize: 12, color: '#555' }}>{i.planos.length ? i.planos.map(p => p.nome).join(', ') : <span style={{ color: '#c62828' }}>nenhum plano vinculado</span>}</td>
                <td style={{ ...tdEstilo, textAlign: 'right', fontWeight: 600, color: aRepassar[i.id] ? '#ad1457' : '#aaa' }}>{aRepassar[i.id] ? formatarMoeda(aRepassar[i.id]) : '—'}</td>
                <td style={{ ...tdEstilo, fontSize: 12 }}>
                  <span style={{ color: i.ativa ? '#2e7d32' : '#c62828', fontWeight: 700 }}>{i.ativa ? 'Ativa' : 'Inativa'}</span>
                </td>
                <td style={tdEstilo}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button onClick={() => setEditando(i)} style={btnAzul}>Editar</button>
                    <button onClick={() => setValores(i)} style={btnCinza}>Valores por aluno</button>
                    {i.forma_recebimento === 'liquido' && <button onClick={() => setLotes(i)} style={btnCinza}>Lotes</button>}
                    {(i.forma_recebimento === 'repasse' || aRepassar[i.id]) && <button onClick={() => setRepasses(i)} style={btnCinza}>Repasses</button>}
                    {i.ativa
                      ? <button onClick={() => desativar(i)} style={btnPerigo}>Desativar</button>
                      : <button onClick={() => ativar(i)} style={btnVerde}>Ativar</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: '#888', marginTop: 10 }}>
        Hoje é {formatData(hojeISO())}. Para vincular uma instituição, edite o plano (aba Planos) ou, como exceção, a assinatura do aluno.
      </p>

      {editando && (
        <ModalInstituicao instituicao={editando === 'nova' ? null : editando} onFechar={() => setEditando(null)}
          onSalva={(salva) => {
            setEditando(null); carregar();
            if (salva.em_aberto_afetadas > 0) setPerguntar({ instituicao: salva, quantidade: salva.em_aberto_afetadas });
          }} />
      )}
      {valores && <ModalValoresAlunos instituicao={valores} onFechar={() => setValores(null)} />}
      {lotes && <ModalHistoricoLotes instituicao={lotes} onFechar={() => setLotes(null)} />}
      {repasses && <ModalRepasses instituicao={repasses} onFechar={() => setRepasses(null)} onMudou={carregar} />}
      {perguntar && (
        <PerguntaAplicarEmAberto quantidade={perguntar.quantidade} onFechar={() => setPerguntar(null)}
          onAplicar={() => axios.post(`/instituicoes/${perguntar.instituicao.id}/aplicar-em-aberto`, {})} />
      )}
    </div>
  );
}
