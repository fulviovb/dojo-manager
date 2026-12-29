import React from 'react';

// Estilos e utilitários compartilhados pelas abas do Financeiro
export const estiloInput = { width: '100%', padding: '8px 10px', border: '1px solid #ddd', borderRadius: 4, fontSize: 14, boxSizing: 'border-box' };
export const btnPrimario = { background: '#1e2a38', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 4, cursor: 'pointer', fontSize: 13 };
export const btnVerde = { background: '#2e7d32', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
export const btnAzul = { background: '#1565c0', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
export const btnPerigo = { background: '#c62828', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
export const btnCinza = { background: 'none', border: '1px solid #ddd', padding: '6px 14px', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
export const cardEstilo = { background: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' };
export const thEstilo = { padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 };
export const tdEstilo = { padding: '10px 16px', fontSize: 13 };
export const rotulo = { display: 'block', fontSize: 13, marginBottom: 4 };
export const dica = { fontSize: 11, color: '#888', marginTop: 3 };

export const FORMA_RECEBIMENTO_LABEL = {
  repasse: 'A · recebo tudo e repasso',
  liquido: 'B · recebo já descontado',
};
export const TIPO_DIVISAO_LABEL = { percentual: 'Percentual', valor_fixo: 'Valor fixo por mês' };

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatData(iso) {
  return iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';
}

export function formatarMoeda(v) {
  return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "40% da instituição" / "R$ 20,00 da instituição"
export function descreverRegra(tipo, valor) {
  if (!tipo || valor === null || valor === undefined || valor === '') return '—';
  return tipo === 'percentual'
    ? `${Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
    : formatarMoeda(valor);
}

export function Modal({ titulo, onFechar, children, largura = 440 }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 8, padding: 24, width: largura, maxWidth: '94%', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>{titulo}</h3>
          <button onClick={onFechar} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Tipo + valor da parte da instituição. textoVazio: rótulo da opção "sem
// regra própria" (ex.: "A da instituição"); sem ele, a regra é obrigatória.
export function CampoRegra({ tipo, valor, onChange, textoVazio }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <select value={tipo || ''} onChange={e => onChange({ tipo_divisao: e.target.value, valor_divisao: e.target.value ? valor : '' })} style={{ ...estiloInput, flex: 1 }}>
        {textoVazio && <option value="">{textoVazio}</option>}
        {Object.entries(TIPO_DIVISAO_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {tipo && (
        <div style={{ position: 'relative', width: 130 }}>
          <input type="number" step="0.01" min="0" max={tipo === 'percentual' ? 100 : undefined} required
            value={valor ?? ''} onChange={e => onChange({ tipo_divisao: tipo, valor_divisao: e.target.value })}
            style={{ ...estiloInput, paddingRight: 30 }} />
          <span style={{ position: 'absolute', right: 10, top: 9, fontSize: 13, color: '#888' }}>{tipo === 'percentual' ? '%' : 'R$'}</span>
        </div>
      )}
    </div>
  );
}

// RE-19: depois de salvar um cadastro que muda N faturas em aberto, pergunta
// se aplica também a elas. Faturas pagas nunca mudam.
export function PerguntaAplicarEmAberto({ quantidade, onAplicar, onFechar }) {
  const [aplicando, setAplicando] = React.useState(false);
  const [erro, setErro] = React.useState('');
  return (
    <Modal titulo="Faturas em aberto" onFechar={onFechar} largura={420}>
      <p style={{ fontSize: 14, marginTop: 0 }}>
        Cadastro salvo. Aplicar também às <strong>{quantidade}</strong> fatura{quantidade !== 1 ? 's' : ''} em aberto?
      </p>
      <p style={{ fontSize: 12, color: '#888' }}>Faturas pagas ou canceladas nunca mudam. Sem aplicar, só as próximas faturas seguem o cadastro novo.</p>
      {erro && <p style={{ color: 'red', fontSize: 13 }}>{erro}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button onClick={onFechar} style={btnCinza}>Não, só as próximas</button>
        <button disabled={aplicando} style={btnPrimario} onClick={async () => {
          setAplicando(true); setErro('');
          try { await onAplicar(); onFechar(); } catch (ex) { setErro(ex.response?.data?.erro || 'Erro ao aplicar'); setAplicando(false); }
        }}>{aplicando ? 'Aplicando...' : `Sim, aplicar às ${quantidade}`}</button>
      </div>
    </Modal>
  );
}
