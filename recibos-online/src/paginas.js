// Páginas HTML (sem build): login, convite, painel do signatário e
// verificação pública. Pensadas para celular.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1e2a38}
.topo{background:#1e2a38;color:#fff;padding:14px 18px;display:flex;align-items:center;gap:12px}.topo b{font-size:16px}.topo small{opacity:.75}
.wrap{max-width:860px;margin:0 auto;padding:16px}.card{background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:16px;margin-bottom:14px}
h1{font-size:20px;margin:0 0 12px}h2{font-size:16px;margin:0 0 10px}label{display:block;font-size:13px;margin:10px 0 4px;color:#555}
input,textarea{width:100%;padding:10px;border:1px solid #ccd;border-radius:6px;font-size:15px}
button{border:none;border-radius:6px;padding:10px 16px;font-size:14px;cursor:pointer;font-weight:600}
.verde{background:#2e7d32;color:#fff}.azul{background:#1e2a38;color:#fff}.cinza{background:#fff;color:#444;border:1px solid #ccc}.vermelho{background:#fff;color:#c62828;border:1px solid #f0b4b4}
button:disabled{opacity:.5;cursor:default}.erro{color:#c62828;font-size:13px;margin-top:8px}.ok{color:#2e7d32}
.chip{display:inline-block;font-size:12px;font-weight:700;padding:3px 9px;border-radius:10px}
.st-pendente{background:#fff3e0;color:#ef6c00}.st-validado{background:#e8f5e9;color:#2e7d32}.st-recusado{background:#ffebee;color:#c62828}
.filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.filtros button{background:#fff;border:1px solid #ccd;color:#333;font-weight:500;padding:7px 12px}.filtros button.ativo{background:#1e2a38;color:#fff;border-color:#1e2a38}
.recibo{border:1px solid #e3e6ea;border-radius:8px;padding:14px;margin-bottom:12px;background:#fff}
.recibo .cab{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}
.texto{font-size:14px;line-height:1.55;background:#fafbfc;border-left:3px solid #1e2a38;padding:10px 12px;border-radius:4px}
.acoes{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
canvas{border:1px dashed #99a;border-radius:6px;background:#fff;touch-action:none;width:100%;height:180px}
.assin-img{max-height:70px;background:#fff;border-bottom:1px solid #999}
.aviso{background:#fffde7;border:1px solid #f3e28a;border-radius:6px;padding:10px 12px;font-size:13px}
`;

const pagina = (titulo, corpo, script = '') => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>${CSS}</style></head>
<body>${corpo}${script ? `<script>${script}</script>` : ''}</body></html>`;

// AMBIENTE_TESTE=1: faixa vermelha em todas as páginas (instância de simulação).
const faixaTeste = () => (process.env.AMBIENTE_TESTE === '1'
  ? '<div style="background:#c62828;color:#fff;text-align:center;font-weight:700;padding:6px;font-size:13px">SIMULAÇÃO — ambiente de teste, nada aqui tem validade</div>' : '');
// Uma instância por entidade emissora (FTPK, Associação Nataraja…):
// ENTIDADE = sigla nos títulos; ENTIDADE_RECEBEDORA = como aparece no aviso ("a FTPK").
const ENT = () => esc(process.env.ENTIDADE || 'FTPK');
const RECEBEDORA = () => esc(process.env.ENTIDADE_RECEBEDORA || `a ${process.env.ENTIDADE || 'FTPK'}`);
const topo = (sub = '') => `${faixaTeste()}<div class="topo"><b>Recibos ${ENT()}</b><small>${esc(sub)}</small></div>`;

const JS_POST = `
async function api(url, corpo, metodo){
  const r = await fetch(url,{method:metodo||'POST',headers:{'Content-Type':'application/json'},body:corpo?JSON.stringify(corpo):undefined,credentials:'same-origin'});
  const j = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.erro||('Erro '+r.status));
  return j;
}`;

function login() {
  return pagina(`Entrar — Recibos ${ENT()}`, `${topo('Validação de recibos')}<div class="wrap"><div class="card" style="max-width:420px;margin:30px auto">
<h1>Entrar</h1><form id="f"><label>Usuário</label><input name="login" autocomplete="username" autocapitalize="none" required>
<label>Senha</label><input name="senha" type="password" autocomplete="current-password" required>
<div style="margin-top:14px"><button class="azul" style="width:100%">Entrar</button></div><div class="erro" id="e"></div></form></div></div>`,
  `${JS_POST}
document.getElementById('f').onsubmit=async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);
try{await api('/recibos/api/login',{login:f.get('login'),senha:f.get('senha')});location.href='/recibos/';}catch(e){document.getElementById('e').textContent=e.message;}};`);
}

function convite(token) {
  return pagina(`Criar acesso — Recibos ${ENT()}`, `${topo('Criar acesso')}<div class="wrap"><div class="card" style="max-width:460px;margin:30px auto">
<h1>Criar seu acesso</h1><p style="font-size:14px;color:#555">Escolha um usuário e uma senha. <b>Só você vai saber a senha</b> — ela não é enviada a ninguém.</p>
<form id="f"><label>Usuário (ex.: juliano)</label><input name="login" autocapitalize="none" autocomplete="username" required>
<label>Senha (mínimo 8 caracteres)</label><input name="senha" type="password" autocomplete="new-password" required minlength="8">
<label>Repita a senha</label><input name="senha2" type="password" autocomplete="new-password" required>
<div style="margin-top:14px"><button class="verde" style="width:100%">Criar acesso</button></div><div class="erro" id="e"></div></form></div></div>`,
  `${JS_POST}
document.getElementById('f').onsubmit=async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);const e=document.getElementById('e');
if(f.get('senha')!==f.get('senha2')){e.textContent='As senhas não conferem';return;}
try{await api('/recibos/api/convite/${encodeURIComponent(token)}',{login:f.get('login'),senha:f.get('senha')});location.href='/recibos/';}catch(x){e.textContent=x.message;}};`);
}

function painel() {
  return pagina(`Recibos ${ENT()}`, `${topo('')}<div class="wrap">
<div class="card" id="cardAssin"><h2>Sua assinatura</h2><div id="assinArea">Carregando...</div></div>
<div class="card"><h2>Recibos</h2>
<div class="aviso">Confira cada recibo. Ao clicar em <b>Validar</b>, você declara que ${RECEBEDORA()} recebeu o valor descrito; o recibo é emitido com a sua assinatura e um código de verificação. Se algo estiver errado, clique em <b>Recusar</b> e explique.</div>
<div class="filtros" id="filtros" style="margin-top:12px"></div><div id="lista"></div></div>
<div style="text-align:center;margin:20px"><button class="cinza" onclick="sair()">Sair</button></div></div>`,
  `${JS_POST}
let recibos=[],filtro='pendente',eu=null;
const brl=v=>'R$ '+Number(v).toFixed(2).replace('.',',');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function carregar(){
  try{eu=await api('/recibos/api/eu',null,'GET');recibos=await api('/recibos/api/recibos',null,'GET');}
  catch(e){location.href='/recibos/login';return;}
  document.querySelector('.topo small').textContent=eu.nome+' — '+eu.cargo;
  desenharAssin();render();
}
function desenharAssin(){
  const a=document.getElementById('assinArea');
  if(eu.assinatura){a.innerHTML='<img class="assin-img" src="data:image/png;base64,'+eu.assinatura.png_base64+'"><div style="font-size:12px;color:#777;margin:6px 0 10px">Definida em '+new Date(eu.assinatura.criada_em).toLocaleString('pt-BR')+'. É usada nos recibos que você validar.</div><button class="cinza" onclick="abrirPad()">Alterar assinatura</button>';}
  else{a.innerHTML='<p style="font-size:14px">Você ainda não desenhou sua assinatura. Ela é necessária para validar os recibos.</p><button class="azul" onclick="abrirPad()">Desenhar assinatura</button>';}
}
function abrirPad(){
  const a=document.getElementById('assinArea');
  a.innerHTML='<p style="font-size:13px;color:#555;margin-top:0">Assine com o dedo ou o mouse dentro do quadro.</p><canvas id="cv"></canvas><div class="acoes"><button class="cinza" onclick="limpar()">Limpar</button><button class="cinza" onclick="desenharAssin()">Cancelar</button><button class="verde" id="salvarAssin" disabled onclick="salvarAssin()">Salvar assinatura</button></div><div class="erro" id="ea"></div>';
  const cv=document.getElementById('cv');const r=cv.getBoundingClientRect();const dpr=window.devicePixelRatio||1;
  cv.width=r.width*dpr;cv.height=r.height*dpr;const ctx=cv.getContext('2d');ctx.scale(dpr,dpr);ctx.lineWidth=2.2;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#1a3a8a';
  let d=false;const p=e=>{const b=cv.getBoundingClientRect();const t=e.touches?e.touches[0]:e;return[t.clientX-b.left,t.clientY-b.top]};
  const ini=e=>{e.preventDefault();d=true;const[x,y]=p(e);ctx.beginPath();ctx.moveTo(x,y)};
  const mov=e=>{if(!d)return;e.preventDefault();const[x,y]=p(e);ctx.lineTo(x,y);ctx.stroke();document.getElementById('salvarAssin').disabled=false};
  const fim=()=>{d=false};
  cv.onmousedown=ini;cv.onmousemove=mov;window.onmouseup=fim;cv.ontouchstart=ini;cv.ontouchmove=mov;cv.ontouchend=fim;
}
function limpar(){const cv=document.getElementById('cv');cv.getContext('2d').clearRect(0,0,cv.width,cv.height);document.getElementById('salvarAssin').disabled=true;}
function recortar(cv){
  const ctx=cv.getContext('2d');const {width:w,height:h}=cv;const px=ctx.getImageData(0,0,w,h).data;
  let x0=w,y0=h,x1=0,y1=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(px[(y*w+x)*4+3]>0){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
  const m=8;x0=Math.max(0,x0-m);y0=Math.max(0,y0-m);x1=Math.min(w-1,x1+m);y1=Math.min(h-1,y1+m);
  const o=document.createElement('canvas');o.width=x1-x0+1;o.height=y1-y0+1;o.getContext('2d').drawImage(cv,x0,y0,o.width,o.height,0,0,o.width,o.height);return o.toDataURL('image/png');
}
async function salvarAssin(){
  try{await api('/recibos/api/assinatura',{png_base64:recortar(document.getElementById('cv'))},'PUT');eu=await api('/recibos/api/eu',null,'GET');desenharAssin();}
  catch(e){document.getElementById('ea').textContent=e.message;}
}
function render(){
  const cont={pendente:0,validado:0,recusado:0};recibos.forEach(r=>cont[r.status]++);
  const nomes={pendente:'Pendentes',validado:'Validados',recusado:'Recusados',todos:'Todos'};
  document.getElementById('filtros').innerHTML=Object.keys(nomes).map(k=>'<button class="'+(filtro===k?'ativo':'')+'" onclick="filtro=\\''+k+'\\';render()">'+nomes[k]+' ('+(k==='todos'?recibos.length:cont[k])+')</button>').join('');
  const vis=recibos.filter(r=>filtro==='todos'||r.status===filtro);
  document.getElementById('lista').innerHTML=vis.length?vis.map(card).join(''):'<p style="color:#777">Nenhum recibo aqui.</p>';
}
function card(r){
  const c=r.conteudo;
  const st={pendente:'Pendente',validado:'Validado',recusado:'Recusado'}[r.status];
  let acoes='';
  if(r.status==='validado')acoes='<div style="font-size:13px" class="ok">✓ Validado em '+new Date(r.validado_em).toLocaleString('pt-BR')+' — código <b>'+r.codigo+'</b></div>';
  else acoes=(r.recusa?'<div class="erro">Recusado: '+esc(r.recusa.comentario)+'</div>':'')+(r.revalidar?'<div class="aviso" style="margin-top:8px">O texto deste recibo foi corrigido depois da última análise — confira de novo.</div>':'')+'<div class="acoes"><button class="verde" onclick="validar(\\''+r.numero+'\\')">Validar</button><button class="vermelho" onclick="recusar(\\''+r.numero+'\\')">Recusar</button></div>';
  return '<div class="recibo"><div class="cab"><b>Recibo nº '+esc(c.numero)+' — '+brl(c.valor)+'</b><span class="chip st-'+r.status+'">'+st+'</span></div>'+
   '<div class="texto"><b>Recebi (emos) de (a/o):</b> '+esc(c.nome)+', Morador (a) na cidade de '+esc(c.cidade)+' Paraná. Inscrito sob o CPF: '+esc(c.cpf)+'<br><b>A importância de:</b> '+esc(c.valor_extenso)+'.<br><b>Referente à:</b> '+esc(c.referente_prefixo)+esc(c.referente_texto)+'<br><span style="color:#666">'+esc(c.emissao)+'</span></div>'+acoes+'</div>';
}
async function validar(n){
  if(!eu.assinatura){alert('Desenhe sua assinatura antes de validar.');document.getElementById('cardAssin').scrollIntoView();return;}
  const r=recibos.find(x=>x.numero===n);
  try{await api('/recibos/api/recibos/'+encodeURIComponent(n)+'/validar',{hash:r.hash});recibos=await api('/recibos/api/recibos',null,'GET');render();}catch(e){alert(e.message);}
}
async function recusar(n){
  const motivo=prompt('O que está errado no recibo nº '+n+'?');if(!motivo)return;
  try{await api('/recibos/api/recibos/'+encodeURIComponent(n)+'/recusar',{comentario:motivo});recibos=await api('/recibos/api/recibos',null,'GET');render();}catch(e){alert(e.message);}
}
async function sair(){await api('/recibos/api/logout');location.href='/recibos/login';}
carregar();`);
}

const mascararCpf = (cpf) => String(cpf).replace(/^(\d{3})\.(\d{3})\.(\d{3})-(\d{2})$/, '***.$2.$3-**');

function verificar(codigo, r, signatario, integro) {
  let corpo;
  if (!codigo) {
    corpo = '<p>Digite o código de verificação impresso no recibo.</p>';
  } else if (!r) {
    corpo = `<p class="erro" style="font-size:15px">✕ Nenhum recibo validado com o código <b>${esc(codigo)}</b>.</p>`;
  } else {
    const c = r.conteudo;
    corpo = `<p class="${integro ? 'ok' : 'erro'}" style="font-size:16px;font-weight:700">${integro ? '✓ Recibo autêntico' : '✕ Conteúdo não confere com o que foi validado'}</p>
<div class="texto"><b>Recibo nº:</b> ${esc(c.numero)}<br><b>Recebido de:</b> ${esc(c.nome)} (CPF ${esc(mascararCpf(c.cpf))})<br>
<b>Valor:</b> R$ ${Number(c.valor).toFixed(2).replace('.', ',')} (${esc(c.valor_extenso)})<br><b>Referente à:</b> ${esc(c.referente_prefixo)}${esc(c.referente_texto)}<br>
<b>Emissão:</b> ${esc(c.emissao)}</div>
<p style="font-size:14px;margin-top:12px">Assinado eletronicamente por <b>${esc(signatario.nome)}</b> (${esc(signatario.cargo)}) em ${new Date(r.validacao.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.</p>
<p style="font-size:12px;color:#777;word-break:break-all">Hash SHA-256 do conteúdo: ${esc(r.hash)}</p>`;
  }
  return pagina(`Verificar recibo — ${ENT()}`, `${topo('Verificação de autenticidade')}<div class="wrap"><div class="card" style="max-width:640px;margin:20px auto">
<h1>Verificar recibo</h1><form method="get" action="/recibos/verificar" style="display:flex;gap:8px;margin-bottom:14px">
<input name="codigo" placeholder="Ex.: K7Q2-9FDX" value="${esc(codigo || '')}" autocapitalize="characters"><button class="azul">Verificar</button></form>${corpo}</div></div>`);
}

module.exports = { login, convite, painel, verificar };
