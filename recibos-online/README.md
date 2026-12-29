# recibos-online

Satélite para um terceiro (ex.: o tesoureiro da FTPK) **validar e assinar eletronicamente** recibos
que ele emite para nós. Roda em `https://ftpk.duckdns.org/recibos` (o Caddy encaminha só `/recibos*`;
o resto do domínio é o inscricao-online).

## Princípios
- Quem valida é o signatário, logado com senha que **só ele** definiu (convite de uso único, 7 dias).
- A assinatura é **desenhada por ele** no quadro da tela (sem upload de arquivo) e fica guardada até
  ele trocar. Cada validação registra a assinatura daquele momento, data/hora, IP, navegador e o
  hash SHA-256 do conteúdo.
- O sistema local (API key) **não** consegue validar, recusar nem definir assinatura.
- Se o conteúdo de um recibo mudar depois de validado, a validação é anulada e ele volta a pendente.
- `/recibos/verificar?codigo=...` é público: confirma autenticidade (CPF mascarado).
- `data/auditoria.log` é append-only.

## Emitir pelo sistema (forma recomendada)
No sistema da escola, Incentivo ao Esporte → aba Recibos FTPK ou Nataraja → "+ Novo recibo": numera,
pega nome e CPF do cadastro, mostra a prévia e envia como pendente (`POST /api/recibos-online/emitir`).
O cliente Python abaixo continua valendo para lotes grandes e para gerar os PDFs fora do sistema.

## Cliente local (`cliente/recibos.py`)
`cliente/config.json` (fora do git): `{"url": "https://ftpk.duckdns.org", "api_key": "<RECIBOS_API_KEY>"}`.
Os dados (CPFs, valores) ficam em `cliente/dados-*.json`, também fora do git.

```bash
python3 -I cliente/recibos.py enviar cliente/dados-ftpk-2026.json   # sobe/atualiza recibos
python3 -I cliente/recibos.py convite "Juliano de Campos" "Tesoureiro FTPK"
python3 -I cliente/recibos.py status
python3 -I cliente/recibos.py gerar  cliente/dados-ftpk-2026.json <pasta>   # só os validados
python3 -I cliente/recibos.py previa cliente/dados-ftpk-2026.json <pasta>   # sem assinatura, marca PRÉVIA
```
`gerar` confere o hash local × validado antes de gerar cada PDF.

## Deploy na VM (junto do checkin-online)
Em `~/dojo-manager/checkin-online/deploy/` (compose compartilhado com o Caddy):

`recibos.env` (não versionado):
```
API_KEY=<openssl rand -hex 32>
SESSION_SECRET=<openssl rand -hex 32>
PUBLIC_URL=https://ftpk.duckdns.org
```
`docker-compose.yml`, em `services:`:
```yaml
  recibos-online:
    build:
      context: ../../recibos-online
    restart: unless-stopped
    env_file:
      - recibos.env
    environment:
      - TZ=America/Sao_Paulo
    volumes:
      - recibos-data:/app/data
    expose:
      - "4200"
```
e `recibos-data:` em `volumes:`. No `Caddyfile`, dentro do bloco `{$DOMAIN_INSCRICAO}`, antes do
`reverse_proxy inscricao-online:4100`:
```
	handle /recibos* {
		reverse_proxy recibos-online:4200
	}
```
Depois: `git pull && docker compose up -d --build recibos-online && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`.

## QR Code de verificação
Todo recibo validado sai com um QR Code (canto inferior direito) que abre `<url>/recibos/verificar?codigo=<código>` e mostra na hora se o recibo é autêntico e íntegro. O código e o link continuam no rodapé (para quem vê o PDF na tela). O QR é só layout: não entra no hash, então não exige nova validação. No cliente Python o QR usa o `segno` (BSD), embutido em `cliente/_vendor/` para funcionar com `python3 -I`; na página de impressão do sistema, o pacote `qrcode` do frontend.
