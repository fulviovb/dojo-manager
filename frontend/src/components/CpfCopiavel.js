import React, { useState } from 'react';
import { copiarTexto } from '../utils/gestaoExame';

// CPF (ou CNPJ) visível + botão de copiar, para as listas do Incentivo ao
// Esporte: o login do atleta no sistema da prefeitura é o CPF, então ele tem
// que estar à mão sem abrir a ficha. Copia só os dígitos (o campo de login
// aceita assim, com ou sem máscara); mostra formatado.

export const soDigitos = (t) => String(t || '').replace(/\D/g, '');

export const formatarDocumento = (t) => {
  const d = soDigitos(t);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return String(t || '').trim();
};

export default function CpfCopiavel({ valor, rotulo = 'CPF', vazio = 'sem CPF', estilo }) {
  const [copiado, setCopiado] = useState(false);
  if (!soDigitos(valor)) return <span style={{ fontSize: 11, color: '#ef6c00', ...estilo }}>{vazio}</span>;

  const copiar = async (e) => {
    e.stopPropagation(); // a linha da tabela abre a ficha no clique
    if (await copiarTexto(soDigitos(valor))) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    }
  };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, ...estilo }}>
      <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#333' }}>{rotulo ? `${rotulo} ` : ''}{formatarDocumento(valor)}</span>
      <button type="button" onClick={copiar} title={`Copiar ${rotulo || 'documento'} (só números)`}
        style={{ border: '1px solid #ddd', background: copiado ? '#e8f5e9' : '#fff', color: copiado ? '#2e7d32' : '#555',
          borderRadius: 4, padding: '1px 6px', fontSize: 11, cursor: 'pointer', whiteSpace: 'nowrap' }}>
        {copiado ? '✓ Copiado' : '📋 Copiar'}
      </button>
    </span>
  );
}
