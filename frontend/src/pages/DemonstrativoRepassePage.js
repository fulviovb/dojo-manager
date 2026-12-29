import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { SERVER_ORIGIN } from '../components/Avatar';

// Demonstrativo do repasse para a instituição (RE-15), no padrão do recibo:
// página própria, aberta em nova aba, para imprimir ou salvar em PDF.
const formatData = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
const formatarMoeda = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatarCnpj = (d) => (d ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : '');
const mesBR = (m) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '');
const FORMAS = { pix: 'Pix', transferencia: 'transferência', dinheiro: 'dinheiro', cartao_debito: 'cartão de débito', cartao_credito: 'cartão de crédito' };
const btnPrimario = { background: '#1e2a38', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 4, cursor: 'pointer', fontSize: 13 };
const th = { textAlign: 'left', padding: '6px 8px', borderBottom: '1px solid #ccc', fontSize: 12 };
const td = { padding: '5px 8px', borderBottom: '1px solid #eee', fontSize: 13 };

export default function DemonstrativoRepassePage({ repasseId }) {
  const [r, setR] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    axios.get(`/repasses/${repasseId}`).then(x => setR(x.data))
      .catch(ex => setErro(ex.response?.data?.erro || 'Não foi possível carregar o demonstrativo.'));
  }, [repasseId]);

  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f5', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 16px', fontFamily: 'sans-serif' }}>
      <style>{`@media print { .acoes-recibo { display: none; } body { background: #fff; } }`}</style>
      {erro && <p style={{ color: '#c62828' }}>{erro}</p>}
      {!erro && !r && <p style={{ color: '#888' }}>Carregando...</p>}
      {r && (
        <>
          <div style={{ background: '#fff', border: '1px solid #ddd', borderRadius: 6, padding: 32, width: 680, maxWidth: '100%', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
              <h2 style={{ margin: 0 }}>Demonstrativo de Repasse</h2>
              <span>Valor: <strong>{formatarMoeda(r.valor)}</strong></span>
            </div>
            {r.desfeito_em && <p style={{ color: '#c62828', fontWeight: 600 }}>REPASSE DESFEITO em {formatData(r.desfeito_em)}: {r.motivo_desfazer}</p>}
            <p style={{ lineHeight: 1.8, fontSize: 15 }}>
              Repassamos a <strong>{r.Instituicao?.nome}</strong> a quantia de <strong>{formatarMoeda(r.valor)}</strong>, correspondente à
              parte da instituição nas mensalidades abaixo, pagas até <strong>{formatData(r.ate)}</strong>.
            </p>
            <table style={{ width: '100%', borderCollapse: 'collapse', margin: '12px 0' }}>
              <thead><tr>
                <th style={th}>Aluno</th><th style={th}>Ref.</th><th style={th}>Pago em</th>
                <th style={{ ...th, textAlign: 'right' }}>Mensalidade</th><th style={{ ...th, textAlign: 'right' }}>Parte da instituição</th>
              </tr></thead>
              <tbody>
                {r.itens.map(i => (
                  <tr key={i.pagamento_id}>
                    <td style={td}>{i.aluno}</td>
                    <td style={td}>{mesBR(i.mes_referencia)}</td>
                    <td style={td}>{formatData(i.data_pagamento)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{formatarMoeda(i.valor_pago)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{formatarMoeda(i.valor_instituicao)}</td>
                  </tr>
                ))}
                <tr>
                  <td style={{ ...td, fontWeight: 700 }} colSpan={4}>Total ({r.itens.length} mensalidade{r.itens.length !== 1 ? 's' : ''})</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{formatarMoeda(r.valor)}</td>
                </tr>
              </tbody>
            </table>
            <p style={{ fontSize: 13, color: '#555' }}>Repasse em {formatData(r.data_repasse)} · {FORMAS[r.forma_pagamento] || r.forma_pagamento}{r.observacao ? ` · ${r.observacao}` : ''}</p>
            <div style={{ marginTop: 24, textAlign: 'right' }}>
              {r.escola?.assinatura_url && <img src={`${SERVER_ORIGIN}${r.escola.assinatura_url}`} alt="Assinatura" style={{ height: 100, display: 'inline-block' }} />}
              <div style={{ borderTop: '1px solid #ccc', paddingTop: 4, fontSize: 12, color: '#888' }}>{r.escola?.nome}</div>
              {r.escola?.cnpj && <div style={{ fontSize: 12, color: '#888' }}>CNPJ {formatarCnpj(r.escola.cnpj)}</div>}
            </div>
          </div>
          <div className="acoes-recibo" style={{ marginTop: 20 }}>
            <button onClick={() => window.print()} style={btnPrimario}>🖨 Imprimir / Salvar PDF</button>
          </div>
        </>
      )}
    </div>
  );
}
