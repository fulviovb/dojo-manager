// Conferência de titularidade do comprovante de gasto da bolsa: o CPF do
// bolsista aparece no recibo / nota? Leitura local (mesma extração de texto
// da leitura de nota: pdftotext; OCR pra foto/PDF escaneado).
//
// Não achou (ou não deu pra ler, ou o bolsista não tem CPF cadastrado) →
// o gasto fica com `revisar_cpf` ligado, pra análise individual.
const { extrairTexto } = require('./leituraComprovante');

const digitos = (s) => String(s || '').replace(/\D/g, '');

// Procura o CPF com ou sem pontuação, tolerando espaços que o OCR insere
// entre os grupos. Também aceita o CPF quebrado pelo layout do PDF
// ("261.043.695-" numa linha e "53" na de baixo): os 9 primeiros dígitos
// formatados, seguidos dos 2 verificadores logo adiante.
function cpfNoTexto(texto, cpf) {
  const d = digitos(cpf);
  if (d.length !== 11) return false;
  const t = String(texto || '');
  const sep = '[\\s.]*';
  const corpo = `${d.slice(0, 3)}${sep}${d.slice(3, 6)}${sep}${d.slice(6, 9)}`;
  if (new RegExp(`(?<!\\d)${corpo}[\\s-]*${d.slice(9)}(?!\\d)`).test(t)) return true;
  const quebrado = new RegExp(`(?<!\\d)${d.slice(0, 3)}\\.${d.slice(3, 6)}\\.${d.slice(6, 9)}-?\\s*$`, 'm');
  const m = quebrado.exec(t);
  if (!m) return false;
  return new RegExp(`(?<!\\d)${d.slice(9)}(?!\\d)`).test(t.slice(m.index + m[0].length, m.index + m[0].length + 300));
}

// true = CPF encontrado no arquivo. Falha de leitura conta como não achado.
async function cpfNoArquivo(caminho, cpf) {
  if (digitos(cpf).length !== 11) return false;
  try {
    const { texto } = await extrairTexto(caminho);
    return cpfNoTexto(texto, cpf);
  } catch (e) {
    console.error('Conferência de CPF do comprovante:', e.message);
    return false;
  }
}

module.exports = { cpfNoTexto, cpfNoArquivo };
