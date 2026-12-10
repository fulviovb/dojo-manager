import axios from 'axios';

// Baixa um arquivo grande pelo próprio navegador (vai direto pro disco), sem
// ler a resposta na página: no Chrome, fetch/XHR de respostas grandes (> ~5–12 MB)
// caem com erro de rede de forma intermitente. Pede um ticket de 60 s amarrado ao
// caminho e abre a URL num iframe oculto (o servidor responde como anexo).
// Resolve quando o download foi disparado; rejeita se o servidor devolver erro.
export async function baixarDireto(caminho) {
  const { data } = await axios.post('/downloads/ticket', { caminho });
  const sep = caminho.includes('?') ? '&' : '?';
  const url = `${axios.defaults.baseURL}${caminho}${sep}dl_ticket=${encodeURIComponent(data.ticket)}`;
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    let fim = false;
    const acabar = (erro) => {
      if (fim) return; fim = true;
      setTimeout(() => iframe.remove(), 60000);
      erro ? reject(new Error(erro)) : resolve();
    };
    // Um anexo não dispara "load"; uma resposta de erro (JSON) dispara.
    iframe.onload = () => acabar('O servidor não conseguiu montar o arquivo');
    iframe.src = url;
    document.body.appendChild(iframe);
    setTimeout(() => acabar(null), 8000);
  });
}
