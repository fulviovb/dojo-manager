import axios from 'axios';

// Baixa um arquivo grande pelo próprio navegador (vai direto pro disco), sem
// ler a resposta na página: no Chrome, fetch/XHR de respostas grandes (> ~5–12 MB)
// caem com erro de rede de forma intermitente. Pede um ticket de 60 s amarrado ao
// caminho e abre a URL numa aba nova a partir do clique: o servidor responde como
// anexo, o Chrome baixa e fecha a aba sozinho; se der erro, a mensagem aparece na aba.
// (Não usar iframe oculto: o Chrome bloqueia, sem aviso, download iniciado em iframe
// de outra origem — :3000 → :5000.)
// Chame direto do onClick (o ticket leva milissegundos; a aba precisa abrir dentro
// da janela de ativação do clique, senão o bloqueador de pop-up segura).
export async function baixarDireto(caminho) {
  const { data } = await axios.post('/downloads/ticket', { caminho });
  const sep = caminho.includes('?') ? '&' : '?';
  const url = `${axios.defaults.baseURL}${caminho}${sep}dl_ticket=${encodeURIComponent(data.ticket)}`;
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
