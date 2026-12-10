#!/usr/bin/env python3
"""Cliente local do recibos-online (satélite ftpk.duckdns.org/recibos).

Uso:
  python3 -I recibos.py enviar  <dados.json>             envia/atualiza os recibos para validação
  python3 -I recibos.py convite "<Nome>" "<Cargo>"        cria link de convite para o signatário
  python3 -I recibos.py status                            situação de cada recibo no satélite
  python3 -I recibos.py gerar   <dados.json> <pasta>      gera PDFs SÓ dos recibos validados
  python3 -I recibos.py previa  <dados.json> <pasta>      gera PDFs sem assinatura (marca "PRÉVIA")
  python3 -I recibos.py retirar <numero> [...]            retira recibo AINDA NÃO validado (emitido por engano)

config.json (ao lado deste arquivo, fora do git): {"url": "https://ftpk.duckdns.org", "api_key": "..."}
O layout reproduz o modelo Recibo_Fulvio_Estadual-2025_0.006.pdf da FTPK. Outra entidade (ex.: Associação
Nataraja) usa o mesmo layout: o dados.json traz "emitente" (cabeçalho, logo, mandato) e, em vez de
atletas × eventos, uma lista "recibos" já numerada. RECIBOS_CONFIG=config-nataraja.json aponta o satélite.
"""
import sys, os, json, html, base64, hashlib, subprocess, shutil, unicodedata, urllib.request, urllib.parse, urllib.error, datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '_vendor'))  # segno (QR Code, BSD) vem junto, funciona com python3 -I
try:  # QR Code de verificação (sem a biblioteca, sai só o código e o link)
    import segno
except ImportError:
    segno = None

def qr_verificacao(url):
    return segno.make(url, error='m').svg_data_uri(scale=4, border=0) if segno else None
EMITENTE_FTPK = {
    'cabecalho': ['Rua Vereador Humberto Moacyr Schenna nº 621 A, Centro – Ibaiti / PR.', 'CNPJ: 23.792.086/0001-38',
                  'E-mail: tesoureiroftpk@gmail.com', 'Fone: (43) 3546-3765'],
    'logo': 'logo-ftpk.jpg', 'mandato': '2024-2027', 'sigla': 'FTPK',
}

def emitente(dados):
    e = {**EMITENTE_FTPK, **(dados.get('emitente') or {})}
    arq = os.path.join(AQUI, e['logo'])
    mime = 'image/png' if arq.lower().endswith('.png') else 'image/jpeg'
    e['logo_src'] = f"data:{mime};base64," + base64.b64encode(open(arq, 'rb').read()).decode()
    return e
CAMPOS = ['numero', 'nome', 'cpf', 'cidade', 'valor', 'valor_extenso', 'referente_prefixo', 'referente_texto', 'emissao']

# ── Conteúdo ────────────────────────────────────────────────────────────
UN = ['', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Onze', 'Doze', 'Treze',
      'Quatorze', 'Quinze', 'Dezesseis', 'Dezessete', 'Dezoito', 'Dezenove']
DZ = ['', '', 'Vinte', 'Trinta', 'Quarenta', 'Cinquenta', 'Sessenta', 'Setenta', 'Oitenta', 'Noventa']
CT = ['', 'Cento', 'Duzentos', 'Trezentos', 'Quatrocentos', 'Quinhentos', 'Seiscentos', 'Setecentos', 'Oitocentos', 'Novecentos']

def extenso(n):  # inteiros 1..999999
    if n >= 1000:
        mil, resto = divmod(n, 1000)
        t = 'Mil' if mil == 1 else f'{extenso(mil)} Mil'
        if not resto: return t
        return f"{t}{' e ' if resto < 100 or resto % 100 == 0 else ' '}{extenso(resto)}"
    if n == 100: return 'Cem'
    p = []
    if n >= 100: p.append(CT[n // 100]); n %= 100
    if n >= 20: p.append(DZ[n // 10]); n %= 10
    if n: p.append(UN[n])
    return ' e '.join(p)

moeda = lambda v: f'{v:,}'.replace(',', '.') + ',00'

sem_acento = lambda t: unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode()

def montar(dados):
    """Lista de recibos na ordem: por item (dados['ordem']), atletas em ordem alfabética.
    Com dados['recibos'] (lista já numerada, com emissão própria), usa a lista como está."""
    if 'recibos' in dados:
        return [{
            'numero': r['numero'], 'nome': r['nome'], 'cpf': r['cpf'], 'cidade': r['cidade'],
            'valor': r['valor'], 'valor_extenso': f"{extenso(r['valor'])} Reais",
            'referente_prefixo': r['prefixo'], 'referente_texto': r['texto'], 'emissao': r['emissao'],
            '_arquivo': r['arquivo'],
        } for r in dados['recibos']]
    seq, saida = dados['numero_inicial'], []
    for item in dados['ordem']:
        for a in sorted(dados['atletas'], key=lambda a: sem_acento(a['nome']).lower()):
            if item not in a['itens']: continue
            ev = dados['eventos'][item]
            valor = a['itens'][item]
            nome = a['nome']
            saida.append({
                'numero': f'0.{seq:04d}', 'nome': nome, 'cpf': a['cpf'], 'cidade': a['cidade'],
                'valor': valor, 'valor_extenso': f'{extenso(valor)} Reais',
                'referente_prefixo': ev['prefixo'], 'referente_texto': ev['texto'], 'emissao': dados['emissao'],
                '_arquivo': sem_acento(f"{seq:03d}_Recibo_FTPK_{dados['rotulos'][item]}_{nome.split()[0]}_{nome.split()[-1]}.pdf"),
            })
            seq += 1
    return saida

def hash_conteudo(r):  # mesmo cálculo de src/seguranca.js (JSON compacto, campos na ordem CAMPOS)
    obj = {c: r[c] for c in CAMPOS}
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')).hexdigest()

# ── Satélite ────────────────────────────────────────────────────────────
def config():  # RECIBOS_CONFIG aponta para outro arquivo (ex.: instância de simulação)
    return json.load(open(os.environ.get('RECIBOS_CONFIG') or os.path.join(AQUI, 'config.json')))

def chamar(metodo, caminho, corpo=None):
    c = config()
    req = urllib.request.Request(c['url'].rstrip('/') + '/recibos/api/sync' + caminho, method=metodo,
                                 data=json.dumps(corpo).encode() if corpo is not None else None,
                                 headers={'Authorization': 'Bearer ' + c['api_key'], 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

# ── PDF ─────────────────────────────────────────────────────────────────
CSS = '''
@page { size: 842pt 596pt; margin: 0 }
* { margin: 0; padding: 0 }
body { font-family: Carlito, Calibri, sans-serif; color: #000 }
.pg { position: relative; width: 842pt; height: 596pt; overflow: hidden; page-break-after: always }
.pg > * { position: absolute; line-height: 1.2 }
.pg, .pg * { -webkit-print-color-adjust: exact; print-color-adjust: exact }
.cab { left: 0; width: 842pt; top: 38.8pt; text-align: center; font-size: 12pt; line-height: 14.6pt }
.mand { left: 49pt; top: 96pt; font-size: 12pt; font-weight: bold }
.num { right: 67pt; top: 94.5pt; font-size: 12pt; font-weight: bold; background: #808080; padding: 1pt 0 }
.logo { left: 37.5pt; top: 119.5pt; width: 74.5pt; height: 85.5pt; object-fit: contain }
.logo.grande { left: 30pt; top: 102pt; width: 128pt; height: 128pt }
.tit { left: 177pt; top: 236pt; font-size: 28pt; font-weight: bold }
.caixa { left: 324pt; top: 217pt; min-width: 108pt; white-space: nowrap; box-sizing: content-box; background: #808080; font-size: 28pt; font-weight: bold; line-height: 58pt; padding-top: 7.2pt; height: 50.8pt }
.receb { left: 36pt; top: 290.2pt; font-family: 'Liberation Serif', 'Times New Roman', serif; font-size: 12pt; line-height: 15pt; width: 760pt }
.tr { font-size: 16pt }
.nm { text-decoration: underline }
.imp { left: 36pt; top: 344.2pt; font-size: 16pt }
.imp .u, .ref .u { font-size: 11pt; text-decoration: underline }
.ref { left: 36pt; top: 364.6pt; width: 770pt; font-size: 11pt; line-height: 17pt }
.ref .rot { font-size: 16pt }
.quit { left: 36pt; top: 406.7pt; font-size: 11pt; font-weight: bold }
.data { right: 42.3pt; top: 428.9pt; font-size: 11pt }
.assin-img { left: 341pt; top: 449pt; width: 160pt; height: 46pt; object-fit: contain; object-position: center bottom }
.assin { left: 365pt; top: 496pt; width: 112pt; border-top: 0.5pt solid #999 }
.ass1, .ass2, .ass3 { left: 0; width: 842pt; text-align: center; font-size: 11pt; font-weight: bold }
.ass1 { left: -1pt; top: 510.5pt } .ass2 { top: 533.5pt } .ass3 { left: -1pt; top: 555.5pt }
.qr { right: 46pt; top: 462pt; width: 70pt; height: 70pt }
.qr-leg { right: 34pt; top: 534pt; width: 94pt; text-align: center; font-size: 7pt; line-height: 8pt; color: #333 }
.carimbo { left: 0; width: 842pt; top: 576pt; text-align: center; font-size: 8pt; color: #333 }
.previa { left: 0; width: 842pt; top: 250pt; text-align: center; font-size: 90pt; font-weight: bold; color: rgba(200,0,0,.15); transform: rotate(-12deg) }
'''

e = html.escape

def pagina(r, rodape, emit, assinatura_b64=None, carimbo=None, previa=False, qr_src=None):
    return f'''<section class="pg">
<div class="cab">{'<br>'.join(e(l) for l in emit['cabecalho'])}</div>
<div class="mand">{e(emit.get('mandato') or '')}</div>
<div class="num">RECIBO N°: {e(r['numero'])}</div>
<img class="logo{' grande' if emit.get('logo_grande') else ''}" src="{emit['logo_src']}">
<div class="tit">RECIBO</div>
<div class="caixa">R${moeda(r['valor'])}</div>
<div class="receb"><b class="tr">Recebi (emos) de (a/o): </b><b class="nm">{e(r['nome'])}</b>, Morador (a) na cidade de {e(r['cidade'])} Paraná.<br>Inscrito sob o CPF:{e(r['cpf'])}</div>
<div class="imp"><b class="rot">A importância de: </b><b class="u">{e(r['valor_extenso'])}</b>.</div>
<div class="ref"><b class="rot">Referente à:&nbsp; </b><b class="u">{e(r['referente_prefixo'])}</b>{e(r['referente_texto'])}</div>
<div class="quit">Do que damos para fins de efeito de direitos firmamos o presente pagamento, dando plena quitação do valor.</div>
<div class="data">{e(r['emissao'])}</div>
{f'<img class="assin-img" src="data:image/png;base64,{assinatura_b64}">' if assinatura_b64 else ''}
<div class="assin"></div>
<div class="ass1">{e(rodape[0])}</div>
<div class="ass2">{e(rodape[1])}</div>
<div class="ass3">{e(rodape[2])}</div>
{f'<img class="qr" src="{qr_src}"><div class="qr-leg">Aponte a câmera para<br>verificar a autenticidade</div>' if qr_src else ''}
{f'<div class="carimbo">{e(carimbo)}</div>' if carimbo else ''}
{'<div class="previa">PRÉVIA</div>' if previa else ''}
</section>'''

def imprimir(paginas_html, destino, pasta_tmp):
    doc = f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{paginas_html}</body></html>'
    tmp = os.path.join(pasta_tmp, '_tmp.html'); open(tmp, 'w').write(doc)
    subprocess.run(['google-chrome', '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
                    '--user-data-dir=' + os.path.join(pasta_tmp, '_chrome'), f'--print-to-pdf={destino}', 'file://' + tmp],
                   check=True, capture_output=True)

def limpar_tmp(pasta):
    for p in ('_tmp.html',):
        if os.path.exists(os.path.join(pasta, p)): os.remove(os.path.join(pasta, p))
    shutil.rmtree(os.path.join(pasta, '_chrome'), ignore_errors=True)

def fmt_data_hora(iso):
    dt = datetime.datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=-3)))
    return dt.strftime('%d/%m/%Y às %H:%M')

# ── Comandos ────────────────────────────────────────────────────────────
def cmd_enviar(arq_dados):
    recibos = montar(json.load(open(arq_dados)))
    corpo = {'lote': os.path.basename(arq_dados), 'recibos': [{c: r[c] for c in CAMPOS} for r in recibos]}
    print(json.dumps(chamar('POST', '/recibos', corpo), ensure_ascii=False))

def cmd_status():
    lista = chamar('GET', '/recibos')
    cont = {}
    for r in lista:
        cont[r['status']] = cont.get(r['status'], 0) + 1
        extra = r['codigo'] or (r['recusa'] or {}).get('comentario') or ''
        print(f"{r['numero']}  {r['status']:9}  {extra}")
    print(cont)

def cmd_gerar(arq_dados, pasta, previa=False):
    pasta = os.path.abspath(pasta); os.makedirs(pasta, exist_ok=True)
    dados = json.load(open(arq_dados))
    locais = {r['numero']: r for r in montar(dados)}
    rodape = dados['rodape']
    emit = emitente(dados)
    gerados, pulados = [], []
    if previa:
        alvo = [(r, None) for r in locais.values()]
    else:
        alvo = []
        for v in chamar('GET', '/validados'):
            local = locais.get(v['numero'])
            if not local: pulados.append((v['numero'], 'não existe nos dados locais')); continue
            if hash_conteudo(local) != v['hash'] or hash_conteudo(v['conteudo']) != v['hash']:
                pulados.append((v['numero'], 'conteúdo local difere do que foi validado — reenvie e peça nova validação')); continue
            if v['signatario']['nome'].rstrip('.') != rodape[0].rstrip('.'):
                pulados.append((v['numero'], f"validado por {v['signatario']['nome']}, mas o rodapé é de {rodape[0]}")); continue
            alvo.append((local, v))
    for r, v in alvo:
        if v:
            carimbo = (f"Assinado eletronicamente por {v['signatario']['nome']} ({v['signatario']['cargo']}) em {fmt_data_hora(v['validacao']['em'])}"
                       f" · Código de verificação: {v['validacao']['codigo']} · Confira em {config()['url'].rstrip('/')}/recibos/verificar")
            base = config()['url'].rstrip('/')
            qr = qr_verificacao(f"{base}/recibos/verificar?codigo={urllib.parse.quote(v['validacao']['codigo'])}")
            html_pg = pagina(r, rodape, emit, v['assinatura_png_base64'], carimbo, qr_src=qr)
        else:
            html_pg = pagina(r, rodape, emit, previa=True)
        if config().get('simulacao'):
            html_pg = html_pg.replace('</section>', '<div class="previa">SIMULAÇÃO</div></section>')
        destino = os.path.join(pasta, r['_arquivo'])
        imprimir(html_pg, destino, pasta)
        gerados.append(destino)
    limpar_tmp(pasta)
    print(f'{len(gerados)} recibo(s) gerado(s) em {pasta}')
    for n, motivo in pulados: print(f'  ✕ {n}: {motivo}')
    pendentes = sorted(set(locais) - {r['numero'] for r, _ in alvo})
    if not previa and pendentes: print(f'  {len(pendentes)} ainda não validado(s): {", ".join(pendentes)}')

if __name__ == '__main__':
    args = sys.argv[1:]
    if not args: print(__doc__); sys.exit(1)
    cmd = args[0]
    if cmd == 'enviar': cmd_enviar(args[1])
    elif cmd == 'convite': print(json.dumps(chamar('POST', '/convite', {'nome': args[1], 'cargo': args[2]}), ensure_ascii=False))
    elif cmd == 'status': cmd_status()
    elif cmd == 'retirar':
        for n in args[1:]:
            try: print(json.dumps(chamar('DELETE', '/recibos/' + urllib.parse.quote(n, safe=''))))
            except urllib.error.HTTPError as ex: print(n, ex.code, ex.read().decode())
    elif cmd == 'gerar': cmd_gerar(args[1], args[2])
    elif cmd == 'previa': cmd_gerar(args[1], args[2], previa=True)
    else: print(__doc__); sys.exit(1)
