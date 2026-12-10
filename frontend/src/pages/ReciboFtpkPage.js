import React, { useState, useEffect } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import logoFtpk from '../assets/logo-ftpk.jpg';
import logoNataraja from '../assets/logos/2-nataraja.png';

const LOGOS = { ftpk: logoFtpk, nataraja: logoNataraja };

// Impressão dos recibos FTPK (/incentivo/recibos-ftpk?numeros=...), no mesmo
// layout do modelo da federação (o mesmo de recibos-online/cliente/recibos.py,
// medido contra Recibo_Fulvio_Estadual-2025_0.006.pdf). Validados saem com a
// assinatura desenhada pelo tesoureiro + carimbo com código de verificação;
// os demais, sem assinatura e com marca PRÉVIA.

const CSS = `
@page { size: 842pt 596pt; margin: 0 }
.rf-fundo { background: #e9ecef; min-height: 100vh; padding: 20px 0 }
.rf-pg { position: relative; width: 842pt; height: 596pt; overflow: hidden; background: #fff; margin: 0 auto 20px; box-shadow: 0 2px 8px rgba(0,0,0,.15);
  font-family: Carlito, Calibri, sans-serif; color: #000; page-break-after: always }
.rf-pg > * { position: absolute; line-height: 1.2; margin: 0 }
/* sem isto o navegador some com o fundo cinza do número e do valor ao imprimir/salvar PDF */
.rf-pg, .rf-pg * { -webkit-print-color-adjust: exact; print-color-adjust: exact; color-adjust: exact }
.rf-cab { left: 0; width: 842pt; top: 38.8pt; text-align: center; font-size: 12pt; line-height: 14.6pt }
.rf-mand { left: 49pt; top: 96pt; font-size: 12pt; font-weight: bold }
.rf-num { right: 67pt; top: 94.5pt; font-size: 12pt; font-weight: bold; background: #808080; padding: 1pt 0 }
.rf-logo { left: 37.5pt; top: 119.5pt; width: 74.5pt; height: 85.5pt; object-fit: contain }
.rf-logo.grande { left: 30pt; top: 102pt; width: 128pt; height: 128pt }
.rf-tit { left: 177pt; top: 236pt; font-size: 28pt; font-weight: bold }
.rf-caixa { left: 324pt; top: 217pt; min-width: 108pt; white-space: nowrap; box-sizing: content-box; background: #808080; font-size: 28pt; font-weight: bold; line-height: 58pt; padding-top: 7.2pt; height: 50.8pt }
.rf-receb { left: 36pt; top: 290.2pt; font-family: 'Liberation Serif', 'Times New Roman', serif; font-size: 12pt; line-height: 15pt; width: 760pt }
.rf-receb .tr { font-size: 16pt } .rf-receb .nm { text-decoration: underline }
.rf-imp { left: 36pt; top: 344.2pt; font-size: 16pt }
.rf-imp .u, .rf-ref .u { font-size: 11pt; text-decoration: underline }
.rf-ref { left: 36pt; top: 364.6pt; width: 770pt; font-size: 11pt; line-height: 17pt }
.rf-ref .rot { font-size: 16pt }
.rf-quit { left: 36pt; top: 406.7pt; font-size: 11pt; font-weight: bold }
.rf-data { right: 42.3pt; top: 428.9pt; font-size: 11pt }
.rf-assin-img { left: 341pt; top: 449pt; width: 160pt; height: 46pt; object-fit: contain; object-position: center bottom }
.rf-assin { left: 365pt; top: 496pt; width: 112pt; border-top: 0.5pt solid #999 }
.rf-a1, .rf-a2, .rf-a3 { left: 0; width: 842pt; text-align: center; font-size: 11pt; font-weight: bold }
.rf-a1 { left: -1pt; top: 510.5pt } .rf-a2 { top: 533.5pt } .rf-a3 { left: -1pt; top: 555.5pt }
.rf-qr { right: 46pt; top: 462pt; width: 70pt; height: 70pt }
.rf-qr-leg { right: 34pt; top: 534pt; width: 94pt; text-align: center; font-size: 7pt; line-height: 8pt; color: #333 }
.rf-carimbo { left: 0; width: 842pt; top: 576pt; text-align: center; font-size: 8pt; color: #333 }
.rf-marca { left: 0; width: 842pt; top: 250pt; text-align: center; font-size: 90pt; font-weight: bold; color: rgba(200,0,0,.15); transform: rotate(-12deg) }
.rf-acoes { text-align: center; margin-bottom: 16px; font-family: sans-serif }
@media print { html, body { margin: 0 !important; padding: 0 !important } .rf-acoes { display: none } .rf-fundo { background: #fff; padding: 0; min-height: 0 } .rf-pg { margin: 0; box-shadow: none } .rf-pg:last-of-type { page-break-after: auto } }
`;


function dataHora(iso) {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
}

// QR Code que abre a verificação já com o código (mesmo do PDF do cliente recibos.py).
function QrVerificacao({ url }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 0, width: 400 }).then(setSrc).catch(() => setSrc(null));
  }, [url]);
  if (!src) return null;
  return (
    <>
      <img className="rf-qr" src={src} alt="QR Code de verificação" />
      <div className="rf-qr-leg">Aponte a câmera para<br />verificar a autenticidade</div>
    </>
  );
}

function Pagina({ item, simulacao, urlPublica, emissor }) {
  const RODAPE = emissor.rodape;
  const c = item.conteudo;
  const validado = item.status === 'validado';
  const marca = simulacao ? 'SIMULAÇÃO' : (!validado ? 'PRÉVIA' : null);
  return (
    <section className="rf-pg">
      <div className="rf-cab">{emissor.cabecalho.map((l, i) => <React.Fragment key={l}>{i > 0 && <br />}{l}</React.Fragment>)}</div>
      <div className="rf-mand">{emissor.mandato}</div>
      <div className="rf-num">RECIBO N°: {c.numero}</div>
      <img className={`rf-logo${emissor.logoGrande ? ' grande' : ''}`} src={LOGOS[emissor.logo]} alt="" />
      <div className="rf-tit">RECIBO</div>
      <div className="rf-caixa">R${Number(c.valor).toLocaleString('pt-BR')},00</div>
      <div className="rf-receb"><b className="tr">Recebi (emos) de (a/o): </b><b className="nm">{c.nome}</b>, Morador (a) na cidade de {c.cidade} Paraná.<br />Inscrito sob o CPF:{c.cpf}</div>
      <div className="rf-imp"><b>A importância de: </b><b className="u">{c.valor_extenso}</b>.</div>
      <div className="rf-ref"><b className="rot">Referente à:&nbsp; </b><b className="u">{c.referente_prefixo}</b>{c.referente_texto}</div>
      <div className="rf-quit">Do que damos para fins de efeito de direitos firmamos o presente pagamento, dando plena quitação do valor.</div>
      <div className="rf-data">{c.emissao}</div>
      {validado && <img className="rf-assin-img" src={`data:image/png;base64,${item.assinatura_png_base64}`} alt="" />}
      <div className="rf-assin" />
      <div className="rf-a1">{RODAPE[0]}</div>
      <div className="rf-a2">{RODAPE[1]}</div>
      <div className="rf-a3">{RODAPE[2]}</div>
      {validado && <QrVerificacao url={`${String(urlPublica).replace(/\/$/, '')}/recibos/verificar?codigo=${encodeURIComponent(item.validacao.codigo)}`} />}
      {validado && (
        <div className="rf-carimbo">
          Assinado eletronicamente por {item.signatario.nome} ({item.signatario.cargo}) em {dataHora(item.validacao.em)} · Código de verificação: {item.validacao.codigo} · Confira em {String(urlPublica).replace(/\/$/, '')}/recibos/verificar
        </div>
      )}
      {marca && <div className="rf-marca">{marca}</div>}
    </section>
  );
}

export default function ReciboFtpkPage() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const params = new URLSearchParams(window.location.search);
  const numeros = params.get('numeros') || '';
  const emissor = params.get('emissor') || 'ftpk';

  useEffect(() => {
    axios.get('/recibos-online/impressao', { params: { numeros, emissor } })
      .then((r) => setDados(r.data))
      .catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível carregar os recibos.'));
  }, [numeros, emissor]);

  useEffect(() => {
    if (dados?.itens.length === 1) document.title = `Recibo ${dados.emissor.nome} ${dados.itens[0].numero.replace('/', '-')} - ${dados.itens[0].conteudo.nome}`;
    else if (dados) document.title = `Recibos ${dados.emissor.nome} (${dados.itens.length})`;
  }, [dados]);

  return (
    <div className="rf-fundo">
      <style>{CSS}</style>
      {erro && <p style={{ color: '#c62828', textAlign: 'center', fontFamily: 'sans-serif' }}>{erro}</p>}
      {!erro && !dados && <p style={{ color: '#888', textAlign: 'center', fontFamily: 'sans-serif' }}>Carregando...</p>}
      {dados && (
        <>
          <div className="rf-acoes">
            <button onClick={() => window.print()} style={{ background: '#1e2a38', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 4, cursor: 'pointer', fontSize: 13 }}>
              🖨 Imprimir / Salvar PDF ({dados.itens.length} recibo{dados.itens.length > 1 ? 's' : ''})
            </button>
            <div style={{ fontSize: 12, color: '#666', marginTop: 6 }}>Na impressão, escolha papel A4 na orientação paisagem e margens "Nenhuma".</div>
          </div>
          {dados.itens.map((item) => <Pagina key={item.numero} item={item} simulacao={dados.simulacao} urlPublica={dados.url_publica} emissor={dados.emissor} />)}
        </>
      )}
    </div>
  );
}
