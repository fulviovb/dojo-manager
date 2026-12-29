import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Modal, estiloInput, btnPrimario, btnCinza, rotulo, dica, hojeISO } from '../components/financeiro/comum';

// "Novo recibo" nas abas Recibos FTPK / Nataraja: o sistema numera, pega
// nome e CPF do cadastro, monta o texto e envia ao satélite como PENDENTE.
// Quem valida e assina continua sendo só o tesoureiro, logado lá.
const normalizar = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function NovoReciboOnline({ emissor, onFechar, onEmitido }) {
  const [info, setInfo] = useState(null);
  const [alunos, setAlunos] = useState([]);
  const [aluno, setAluno] = useState(null);
  const [modelo, setModelo] = useState('');
  const [prefixo, setPrefixo] = useState('Taxa do(a) aluno(a)');
  const [texto, setTexto] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [cidade, setCidade] = useState('Curitiba');
  const [previa, setPrevia] = useState(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    axios.get('/recibos-online/novo', { params: { emissor, data } }).then((r) => setInfo(r.data)).catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível falar com o satélite de recibos.'));
  }, [emissor, data]);
  useEffect(() => {
    axios.get('/usuarios', { params: { role: 'aluno', ativo: 'todos' } }).then((r) => setAlunos(r.data));
  }, []);
  useEffect(() => { setPrevia(null); }, [aluno, prefixo, texto, valor, data, cidade]);

  const escolherModelo = (i) => {
    setModelo(i);
    const m = info?.modelos[i];
    if (!m) return;
    setPrefixo(m.prefixo); setTexto(m.texto.trim()); setValor(String(m.valor));
  };
  const ordenados = [...alunos].sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));
  const ativos = ordenados.filter((a) => a.ativo !== false);
  const inativos = ordenados.filter((a) => a.ativo === false);
  const corpo = { emissor, aluno_id: aluno?.id, valor: Number(valor), prefixo, texto, data_emissao: data, cidade };
  const completo = aluno && prefixo.trim() && texto.trim() && Number.isInteger(Number(valor)) && Number(valor) > 0 && data;

  const verPrevia = async () => {
    setErro('');
    try { setPrevia((await axios.post('/recibos-online/emitir', { ...corpo, simular: true })).data.conteudo); } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao montar o recibo'); }
  };
  const enviar = async () => {
    setEnviando(true); setErro('');
    try {
      const r = await axios.post('/recibos-online/emitir', corpo);
      setFeito(r.data); onEmitido?.();
    } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao enviar o recibo'); }
    setEnviando(false);
  };

  if (feito) {
    const aviso = `Olá, Juliano! Deixei o recibo nº ${feito.numero} (${feito.conteudo.nome}, R$ ${feito.conteudo.valor},00) para você validar em ${feito.url_validacao} . Obrigado!`;
    return (
      <Modal titulo="Recibo enviado" onFechar={onFechar} largura={560}>
        <p style={{ fontSize: 14 }}>✔ O recibo <strong>nº {feito.numero}</strong> foi enviado e está <strong>pendente</strong>, esperando o tesoureiro validar.</p>
        <label style={rotulo}>Mensagem para avisar o tesoureiro (WhatsApp, e-mail)</label>
        <textarea readOnly value={aviso} rows={3} style={{ ...estiloInput, fontSize: 13 }} />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
          <button onClick={() => { navigator.clipboard?.writeText(aviso); setCopiado(true); }} style={btnCinza}>{copiado ? '✔ Copiado' : 'Copiar mensagem'}</button>
          <button onClick={onFechar} style={btnPrimario}>Fechar</button>
        </div>
        <p style={dica}>Depois que ele validar, clique em "Sincronizar com o satélite" para o recibo assinado aparecer aqui, pronto para imprimir.</p>
      </Modal>
    );
  }

  return (
    <Modal titulo={`Novo recibo ${info?.emissor?.nome || ''}`} onFechar={onFechar} largura={640}>
      {!info && !erro && <p style={{ color: '#888' }}>Carregando...</p>}
      {info && (
        <>
          <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={rotulo}>Aluno(a)</label>
              <select value={aluno?.id || ''} onChange={(e) => setAluno(alunos.find((a) => a.id === e.target.value) || null)} style={estiloInput} autoFocus>
                <option value="">Selecione o(a) aluno(a)...</option>
                {ativos.length > 0 && <optgroup label="Ativos">{ativos.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.cpf ? '' : ' — sem CPF'}</option>)}</optgroup>}
                {inativos.length > 0 && <optgroup label="Inativos">{inativos.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.cpf ? '' : ' — sem CPF'}</option>)}</optgroup>}
              </select>
              <div style={dica}>Nome e CPF saem do cadastro.</div>
            </div>
            <div style={{ width: 120 }}>
              <label style={rotulo}>Número</label>
              <div style={{ fontSize: 18, fontWeight: 700, padding: '6px 0' }}>{info.numero}</div>
              <div style={dica}>o seguinte, automático</div>
            </div>
          </div>

          {info.modelos.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <label style={rotulo}>Usar o texto de um recibo anterior</label>
              <select value={modelo} onChange={(e) => escolherModelo(e.target.value)} style={estiloInput}>
                <option value="">— escrever um texto novo —</option>
                {info.modelos.map((m, i) => <option key={i} value={i}>{m.prefixo}{m.texto} (R$ {m.valor})</option>)}
              </select>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 12, marginBottom: 12 }}>
            <div>
              <label style={rotulo}>Referente à</label>
              <input value={prefixo} onChange={(e) => setPrefixo(e.target.value)} style={estiloInput} />
            </div>
            <div>
              <label style={rotulo}>&nbsp;</label>
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="no Exame de Graduação para a Faixa ... da Associação ..., em Curitiba-PR, no dia ..." style={estiloInput} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={rotulo}>Valor (R$)</label>
              <input type="number" min="1" step="1" value={valor} onChange={(e) => setValor(e.target.value)} style={estiloInput} />
              <div style={dica}>Reais inteiros, como no modelo</div>
            </div>
            <div>
              <label style={rotulo}>Data de emissão</label>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} style={estiloInput} />
              <div style={dica}>Nos anteriores: a data do pagamento</div>
            </div>
            <div>
              <label style={rotulo}>Cidade do(a) aluno(a)</label>
              <input value={cidade} onChange={(e) => setCidade(e.target.value)} style={estiloInput} />
            </div>
          </div>

          {previa && (
            <div style={{ marginTop: 14, padding: 12, background: '#fafafa', border: '1px solid #eee', borderRadius: 6, fontSize: 13, lineHeight: 1.7 }}>
              <div><strong>Recibo nº {previa.numero}</strong> — R$ {previa.valor},00</div>
              Recebemos de <strong>{previa.nome}</strong>, CPF {previa.cpf}, {previa.cidade}, a importância de <strong>{previa.valor_extenso}</strong>,
              referente à {previa.referente_prefixo}{previa.referente_texto}
              <div style={{ textAlign: 'right', color: '#555' }}>{previa.emissao}</div>
            </div>
          )}
        </>
      )}
      {erro && <p style={{ color: '#c62828', fontSize: 13 }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
        <button onClick={onFechar} style={btnCinza}>Cancelar</button>
        {!previa
          ? <button onClick={verPrevia} disabled={!completo} style={{ ...btnPrimario, opacity: completo ? 1 : 0.5 }}>Ver prévia</button>
          : <button onClick={enviar} disabled={enviando} style={{ ...btnPrimario, background: '#2e7d32' }}>{enviando ? 'Enviando...' : 'Enviar para o tesoureiro validar'}</button>}
      </div>
    </Modal>
  );
}
