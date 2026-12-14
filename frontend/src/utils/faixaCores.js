// Cores de exibição das faixas — fonte única para todas as telas.
//
// A verdade é o cadastro (Configurações → faixas): `cor` e, nas faixas de
// duas cores, `cor_secundaria`. Duas leituras da cor secundária:
//   - faixa de graus ("Branca 2 graus"): é a cor da ponteira, onde vão os graus;
//   - demais ("Amarela - Preta", "Branca/Cinza"): faixa meio a meio.
// O nome só serve de plano B: `cor` #808080 era o placeholder de faixa
// cadastrada sem cor (mas "Cinza" de verdade também é #808080 — o nome
// resolve as duas), ou quando o objeto veio sem as cores.
const COR_POR_NOME = {
  branca: '#f5f5f5', cinza: '#9e9e9e', azul: '#1565c0', amarela: '#fbc02d',
  vermelha: '#c62828', laranja: '#ef6c00', verde: '#2e7d32', roxa: '#6a1b9a',
  marrom: '#5d4037', preta: '#212121',
};

// Cores citadas no nome, na ordem em que aparecem ("Amarela - Preta" →
// [amarela, preta]). Procurar por ordem de posição — e não por uma lista
// fixa — é o que evita "preta" ganhar de "amarela".
function coresNoNome(nome) {
  const n = String(nome || '').toLowerCase();
  return Object.keys(COR_POR_NOME)
    .map(k => ({ k, pos: n.indexOf(k) }))
    .filter(x => x.pos >= 0)
    .sort((a, b) => a.pos - b.pos)
    .map(x => COR_POR_NOME[x.k]);
}

const temGraus = (nome) => /\d+\s*grau/i.test(String(nome || ''));
export const numGraus = (nome) => parseInt((String(nome || '').match(/(\d+)\s*grau/i) || [])[1] || '0', 10);

// { principal, secundaria (meio a meio) | null, ponteira (graus) | null }
export function coresDaFaixa(faixa) {
  if (!faixa) return { principal: '#cccccc', secundaria: null, ponteira: null };
  const { nome, cor, cor_secundaria: sec } = faixa;
  const doNome = coresNoNome(nome);
  const principal = cor && cor.toLowerCase() !== '#808080' ? cor : (doNome[0] || cor || '#808080');
  // Sem cor_secundaria no objeto (endpoint antigo / nome livre): o nome decide.
  const secundaria = sec !== undefined ? sec : (doNome.length > 1 ? doNome[1] : null);
  if (temGraus(nome)) return { principal, secundaria: null, ponteira: secundaria || null };
  return { principal, secundaria: secundaria || null, ponteira: null };
}

// Cor "dominante" (barras de progresso, bordas de chips).
export function corDaFaixa(nome, cor) {
  return coresDaFaixa({ nome, cor, cor_secundaria: null }).principal;
}

// Fundo CSS: meio a meio na horizontal (cima = principal, baixo = secundária),
// como a faixa é amarrada.
export function fundoDaFaixa(faixa) {
  const { principal, secundaria } = coresDaFaixa(faixa);
  return secundaria ? `linear-gradient(to bottom, ${principal} 50%, ${secundaria} 50%)` : principal;
}

export function ehClara(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return true;
  const r = parseInt(h.slice(0, 2), 16); const g = parseInt(h.slice(2, 4), 16); const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}

// Quadradinho da faixa (listas, relatórios).
export function AmostraFaixa({ faixa, tamanho = 11, style }) {
  const { principal, secundaria } = coresDaFaixa(faixa);
  return (
    <span style={{
      display: 'inline-block', width: tamanho, height: tamanho, borderRadius: 2, flexShrink: 0,
      background: fundoDaFaixa(faixa),
      border: ehClara(principal) || (secundaria && ehClara(secundaria)) ? '1px solid #bbb' : '1px solid rgba(0,0,0,0.2)',
      ...style,
    }} />
  );
}
