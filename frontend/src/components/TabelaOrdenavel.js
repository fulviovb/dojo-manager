import React, { useMemo, useState } from 'react';

// Ordenação por clique no cabeçalho, para as tabelas do Incentivo ao Esporte.
//
// colunas: [{ rotulo, valor: (linha) => número | texto | data ISO | boolean, estilo? }]
// Coluna sem `valor` (ex.: a de botões) não ordena. Clique alterna ▲ crescente /
// ▼ decrescente. Vazios (null, '', undefined) ficam sempre no fim; empate mantém
// a ordem original (a que veio do servidor).
//
//   const { ordenados, ordem, ordenarPor } = useOrdenacao(lista, COLUNAS);
//   <thead><CabecalhoOrdenavel colunas={COLUNAS} ordem={ordem} onOrdenar={ordenarPor} estiloTh={thEstilo} /></thead>
//   <tbody>{ordenados.map(...)}</tbody>

const vazio = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));

export function comparar(a, b) {
  if (typeof a === 'boolean') a = a ? 1 : 0;
  if (typeof b === 'boolean') b = b ? 1 : 0;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function useOrdenacao(lista, colunas, inicial = {}) {
  const [ordem, setOrdem] = useState({ coluna: inicial.coluna ?? null, desc: !!inicial.desc });
  const col = colunas.find((c) => c.rotulo === ordem.coluna && c.valor);
  const ordenados = useMemo(() => {
    if (!col) return lista;
    return lista
      .map((linha, i) => ({ linha, i, v: col.valor(linha) }))
      .sort((x, y) => {
        const vx = vazio(x.v); const vy = vazio(y.v);
        if (vx || vy) return vx === vy ? x.i - y.i : (vx ? 1 : -1);
        const c = comparar(x.v, y.v);
        return (ordem.desc ? -c : c) || x.i - y.i;
      })
      .map((x) => x.linha);
  }, [lista, col, ordem.desc]);
  const ordenarPor = (rotulo) => setOrdem((o) => ({ coluna: rotulo, desc: o.coluna === rotulo ? !o.desc : false }));
  return { ordenados, ordem, ordenarPor };
}

export function CabecalhoOrdenavel({ colunas, ordem, onOrdenar, estiloTh = {}, estiloTr = { background: '#fafafa' } }) {
  return (
    <tr style={estiloTr}>
      {colunas.map((c, i) => {
        const ativa = ordem.coluna === c.rotulo;
        if (!c.valor) return <th key={c.rotulo || `_${i}`} style={{ ...estiloTh, ...c.estilo }}>{c.rotulo}</th>;
        return (
          <th key={c.rotulo} onClick={() => onOrdenar(c.rotulo)} title="Clique para ordenar"
            style={{ ...estiloTh, ...c.estilo, cursor: 'pointer', userSelect: 'none', ...(ativa ? { color: '#1e2a38' } : {}) }}>
            {c.rotulo}{'\u00a0'}<span style={{ fontSize: 10, opacity: ativa ? 1 : 0.3 }}>{ativa ? (ordem.desc ? '▼' : '▲') : '↕'}</span>
          </th>
        );
      })}
    </tr>
  );
}
