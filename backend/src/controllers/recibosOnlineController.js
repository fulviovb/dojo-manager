// Recibos de terceiros (o tesoureiro da FTPK) validados no satélite
// `recibos-online/` (ftpk.duckdns.org/recibos). O sistema local NÃO valida,
// recusa nem assina — isso é exclusivo do signatário, logado lá. Aqui:
//   POST /sincronizar  puxa do satélite e atualiza a cópia local (ReciboOnline)
//   GET  /             lista a cópia local
//   GET  /impressao    dados para imprimir (cópia local)
//   GET  /novo         próximo número e modelos de texto, para a tela "Novo recibo"
//   POST /emitir       monta um recibo (CPF do cadastro, nº seguinte) e envia
//                      ao satélite como PENDENTE — quem valida é o signatário
//   DELETE /?numero=   retira do satélite um recibo ainda não validado
//
// Um satélite por entidade emissora (?emissor=ftpk|nataraja, padrão ftpk).
// .env por emissor (prefixo RECIBOS_ONLINE_ para a FTPK, RECIBOS_NATARAJA_
// para a Associação Nataraja): _URL, _API_KEY, _ESCOLA_ID (a escola dona
// desses recibos — isolamento por escola_id; a Nataraja usa a da FTPK se
// não tiver a sua) e, opcional, _SIMULACAO=1 (impressão sai marcada).
const crypto = require('crypto');
const { ReciboOnline, Usuario } = require('../models');
const { dataLocalISO } = require('../utils/data');

// Mesmo cálculo de recibos-online/src/seguranca.js (JSON compacto, campos
// nesta ordem). Na sincronização, confere que o conteúdo validado é íntegro.
const CAMPOS = ['numero', 'nome', 'cpf', 'cidade', 'valor', 'valor_extenso', 'referente_prefixo', 'referente_texto', 'emissao'];
const hashConteudo = (c) => crypto.createHash('sha256')
  .update(JSON.stringify(Object.fromEntries(CAMPOS.map((k) => [k, c[k]]))), 'utf8').digest('hex');

// Layout do recibo impresso (mesmo modelo para todos; muda cabeçalho, emblema e rodapé).
const EMISSORES = {
  ftpk: {
    env: 'RECIBOS_ONLINE', nome: 'FTPK', logo: 'ftpk', mandato: '2024-2027', cidadeEmissao: 'Ibaiti', numeracao: 'sequencial',
    cabecalho: ['Rua Vereador Humberto Moacyr Schenna nº 621 A, Centro – Ibaiti / PR.', 'CNPJ: 23.792.086/0001-38', 'E-mail: tesoureiroftpk@gmail.com', 'Fone: (43) 3546-3765'],
    rodape: ['Juliano de Campos.', 'Tesoureiro FTPK.', 'Portaria de Nomeação 003/2024.'],
  },
  nataraja: {
    env: 'RECIBOS_NATARAJA', nome: 'Nataraja', logo: 'nataraja', logoGrande: true, mandato: '', cidadeEmissao: 'Curitiba', numeracao: 'por_ano',
    cabecalho: ['Associação Nataraja de Karatê Shotokan', 'Rua Prefeito Ambrósio Bini, 57 – Capão Raso – Curitiba / PR.', 'CEP 81020-660', 'CNPJ: 82.379.876/0001-55'],
    rodape: ['Juliano de Campos.', 'Tesoureiro da Associação Nataraja de Karatê Shotokan.', 'CNPJ 82.379.876/0001-55.'],
  },
};

const erro = (status, msg) => Object.assign(new Error(msg), { status });

// Emissor pedido + configuração dele; confere .env e escola.
const exigirConfig = (req) => {
  const chave = String(req.query.emissor || req.body?.emissor || 'ftpk');
  const em = EMISSORES[chave];
  if (!em) throw erro(400, 'Emissor de recibos desconhecido');
  const v = (k) => process.env[`${em.env}_${k}`];
  const url = v('URL'); const apiKey = v('API_KEY'); const escolaId = v('ESCOLA_ID') || process.env.RECIBOS_ONLINE_ESCOLA_ID;
  if (!url || !apiKey || !escolaId) throw erro(503, `Recibos ${em.nome} não configurados no .env`);
  if (req.usuario.escola_id !== escolaId) throw erro(403, 'Acesso negado a estes recibos');
  return { chave, ...em, origem: url.replace(/\/$/, ''), apiKey, simulacao: v('SIMULACAO') === '1' };
};

const layout = (cfg) => ({ chave: cfg.chave, nome: cfg.nome, logo: cfg.logo, logoGrande: !!cfg.logoGrande, mandato: cfg.mandato, cabecalho: cfg.cabecalho, rodape: cfg.rodape });

// "0.0039" → 39; "12/2026" → 2026·10⁵ + 12 (ordem numérica, não alfabética)
const ordemNumero = (n) => { const m = String(n).match(/^(\d+)\/(\d{4})$/); return m ? Number(m[2]) * 1e5 + Number(m[1]) : Number(String(n).replace(/\D/g, '')); };

async function satelite(cfg, caminho, { method = 'GET', corpo } = {}) {
  let r;
  try {
    r = await fetch(`${cfg.origem}/recibos/api/sync${caminho}`, {
      method,
      headers: { Authorization: `Bearer ${cfg.apiKey}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) { throw erro(502, 'Não foi possível falar com o satélite de recibos'); }
  if (!r.ok) {
    const msg = await r.json().then((j) => j.erro).catch(() => null);
    throw erro(r.status === 409 || r.status === 404 ? r.status : 502, msg || `O satélite de recibos respondeu ${r.status}`);
  }
  return r.json();
}

// ── Valor por extenso (reais inteiros, como no cliente recibos.py) ──
const UN = ['', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Onze', 'Doze', 'Treze', 'Quatorze', 'Quinze', 'Dezesseis', 'Dezessete', 'Dezoito', 'Dezenove'];
const DZ = ['', '', 'Vinte', 'Trinta', 'Quarenta', 'Cinquenta', 'Sessenta', 'Setenta', 'Oitenta', 'Noventa'];
const CT = ['', 'Cento', 'Duzentos', 'Trezentos', 'Quatrocentos', 'Quinhentos', 'Seiscentos', 'Setecentos', 'Oitocentos', 'Novecentos'];
function extenso(n) {
  if (n >= 1000) {
    const mil = Math.floor(n / 1000); const resto = n % 1000;
    const t = mil === 1 ? 'Mil' : `${extenso(mil)} Mil`;
    if (!resto) return t;
    return `${t}${resto < 100 || resto % 100 === 0 ? ' e ' : ' '}${extenso(resto)}`;
  }
  if (n === 100) return 'Cem';
  const p = [];
  if (n >= 100) { p.push(CT[Math.floor(n / 100)]); n %= 100; }
  if (n >= 20) { p.push(DZ[Math.floor(n / 10)]); n %= 10; }
  if (n) p.push(UN[n]);
  return p.join(' e ');
}
const valorExtenso = (v) => `${extenso(v)} ${v === 1 ? 'Real' : 'Reais'}`;

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
// "Curitiba, 10 de Dezembro de 2.026." — o formato dos recibos já emitidos
const textoEmissao = (cidade, iso) => { const [a, m, d] = iso.split('-'); return `${cidade}, ${d} de ${MESES[Number(m) - 1]} de ${a[0]}.${a.slice(1)}.`; };
const cpfFormatado = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : null; };

// Próximo número, olhando o SATÉLITE (inclui retirados? não: só os que existem)
// e a cópia local (validados nunca saem dela) — nunca reaproveita um número.
function proximoNumero(cfg, numeros, iso) {
  if (cfg.numeracao === 'por_ano') {
    const ano = iso.slice(0, 4);
    const max = numeros.map((n) => String(n).match(/^(\d+)\/(\d{4})$/)).filter((m) => m && m[2] === ano).reduce((x, m) => Math.max(x, Number(m[1])), 0);
    return `${max + 1}/${ano}`;
  }
  const max = numeros.map((n) => String(n).match(/^0\.(\d+)$/)).filter(Boolean).reduce((x, m) => Math.max(x, Number(m[1])), 0);
  return `0.${String(max + 1).padStart(4, '0')}`;
}

const responderErro = (res, e) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ erro: e.status ? e.message : 'Erro interno' });
};

const doUsuario = (req, cfg) => ({ escola_id: req.usuario.escola_id, origem: cfg.origem });

const serializar = (r, comAssinatura = false) => ({
  numero: r.numero, status: r.status, conteudo: r.conteudo, hash: r.hash,
  codigo: r.codigo, validado_em: r.validado_em,
  recusa: r.status === 'recusado' ? { comentario: r.recusa_comentario, em: r.recusado_em } : null,
  sincronizado_em: r.sincronizado_em,
  ...(comAssinatura && r.status === 'validado' ? {
    validacao: { em: r.validado_em, codigo: r.codigo },
    signatario: { nome: r.signatario_nome, cargo: r.signatario_cargo },
    assinatura_png_base64: r.assinatura_png_base64,
  } : {}),
});

// POST /api/recibos-online/sincronizar
const sincronizar = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    res.json(await sincronizarCom(req, cfg));
  } catch (e) { responderErro(res, e); }
};

async function sincronizarCom(req, cfg) {
  {
    const [todos, validados] = await Promise.all([satelite(cfg, '/recibos'), satelite(cfg, '/validados')]);
    const porNumero = new Map(validados.map((v) => [v.numero, v]));
    const locais = new Map((await ReciboOnline.findAll({ where: doUsuario(req, cfg) })).map((r) => [r.numero, r]));
    const agora = new Date();
    const resumo = { novos: 0, novos_validados: [], novos_recusados: [], voltaram_pendente: [], inalterados: 0, integridade_falhou: [] };

    for (const s of todos) {
      const v = porNumero.get(s.numero);
      if (s.status === 'validado' && (!v || v.hash !== s.hash || hashConteudo(v.conteudo) !== v.hash)) {
        resumo.integridade_falhou.push(s.numero);
        continue; // não grava validação que não confere
      }
      const dados = {
        conteudo: s.conteudo, hash: s.hash, status: s.status,
        codigo: v?.validacao.codigo || null, validado_em: v ? new Date(v.validacao.em) : null, validacao_ip: v?.validacao.ip || null,
        signatario_nome: v?.signatario.nome || null, signatario_cargo: v?.signatario.cargo || null,
        assinatura_png_base64: v?.assinatura_png_base64 || null,
        recusa_comentario: s.recusa?.comentario || null, recusado_em: s.recusa?.em ? new Date(s.recusa.em) : null,
        sincronizado_em: agora,
      };
      const local = locais.get(s.numero);
      if (!local) {
        await ReciboOnline.create({ ...doUsuario(req, cfg), numero: s.numero, ...dados, historico: [{ em: agora, de: null, para: s.status, codigo: dados.codigo }] });
        resumo.novos++;
        if (s.status === 'validado') resumo.novos_validados.push(s.numero);
        if (s.status === 'recusado') resumo.novos_recusados.push(s.numero);
        continue;
      }
      const mudou = local.status !== s.status || local.hash !== s.hash || local.codigo !== dados.codigo;
      if (!mudou) { await local.update({ sincronizado_em: agora }); resumo.inalterados++; continue; }
      if (s.status === 'validado') resumo.novos_validados.push(s.numero);
      else if (s.status === 'recusado') resumo.novos_recusados.push(s.numero);
      else if (local.status !== 'pendente') resumo.voltaram_pendente.push(s.numero);
      await local.update({ ...dados, historico: [...(local.historico || []), { em: agora, de: local.status, para: s.status, codigo: dados.codigo }] });
    }
    // Retirados no satélite (emitidos por engano, nunca validados): saem da
    // cópia local. Validado local nunca é apagado, mesmo que suma de lá.
    const noSatelite = new Set(todos.map((s) => s.numero));
    resumo.retirados = [];
    for (const [numero, local] of locais) {
      if (noSatelite.has(numero)) continue;
      if (local.status === 'validado') { resumo.integridade_falhou.push(`${numero} (sumiu do satélite)`); continue; }
      await local.destroy();
      resumo.retirados.push(numero);
    }
    return { ...resumo, total: todos.length, sincronizado_em: agora };
  }
}

// Números já usados: o que está no satélite e o que a cópia local guarda
async function numerosUsados(req, cfg) {
  const [todos, locais] = await Promise.all([
    satelite(cfg, '/recibos'),
    ReciboOnline.findAll({ where: doUsuario(req, cfg), attributes: ['numero', 'conteudo'] }),
  ]);
  return { numeros: [...todos.map((r) => r.numero), ...locais.map((r) => r.numero)], locais, todos };
}

// GET /api/recibos-online/novo?emissor=&data=AAAA-MM-DD
const novo = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    const data = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.data || '')) ? req.query.data : dataLocalISO(new Date());
    const { numeros, locais } = await numerosUsados(req, cfg);
    // Modelos: os textos já usados, do mais recente para o mais antigo
    const vistos = new Map();
    [...locais].sort((a, b) => ordemNumero(b.numero) - ordemNumero(a.numero)).forEach((r) => {
      const k = `${r.conteudo.referente_prefixo}|${r.conteudo.referente_texto}`;
      if (!vistos.has(k)) vistos.set(k, { prefixo: r.conteudo.referente_prefixo, texto: r.conteudo.referente_texto, valor: Number(r.conteudo.valor), exemplo: r.numero });
    });
    res.json({ numero: proximoNumero(cfg, numeros, data), cidade_emissao: cfg.cidadeEmissao, modelos: [...vistos.values()].slice(0, 15), emissor: layout(cfg) });
  } catch (e) { responderErro(res, e); }
};

// Monta o conteúdo do recibo a partir do cadastro (nome, CPF) e do pedido
async function montarConteudo(req, cfg, numero) {
  const b = req.body || {};
  const aluno = await Usuario.findOne({ where: { id: b.aluno_id, escola_id: req.usuario.escola_id }, attributes: ['id', 'nome', 'cpf', 'cidade'] });
  if (!aluno) throw erro(404, 'Aluno não encontrado');
  const cpf = cpfFormatado(aluno.cpf);
  if (!cpf) throw erro(422, `${aluno.nome} está sem CPF válido no cadastro. Complete o cadastro antes de emitir o recibo.`);
  const valor = Number(b.valor);
  if (!Number.isInteger(valor) || valor < 1 || valor > 999999) throw erro(400, 'Valor em reais inteiros (o modelo do recibo não tem centavos)');
  const prefixo = String(b.prefixo || '').trim();
  const texto = String(b.texto || '').replace(/\s+/g, ' ').trim();
  if (!prefixo || !texto) throw erro(400, 'Informe a que se refere o recibo');
  const data = String(b.data_emissao || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw erro(400, 'Data de emissão inválida');
  const cidade = String(b.cidade || '').trim() || 'Curitiba';
  return {
    aluno,
    conteudo: {
      numero, nome: aluno.nome.trim(), cpf, cidade, valor, valor_extenso: valorExtenso(valor),
      referente_prefixo: prefixo, referente_texto: ` ${texto}`, emissao: textoEmissao(cfg.cidadeEmissao, data),
    },
  };
}

// POST /api/recibos-online/emitir  { emissor, aluno_id, valor, prefixo, texto, data_emissao, cidade, simular? }
const emitir = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    const data = String(req.body?.data_emissao || '');
    const { numeros } = await numerosUsados(req, cfg);
    const numero = proximoNumero(cfg, numeros, /^\d{4}-/.test(data) ? data : dataLocalISO(new Date()));
    const { conteudo } = await montarConteudo(req, cfg, numero);
    if (req.body?.simular) return res.json({ previa: true, conteudo });
    const r = await satelite(cfg, '/recibos', { method: 'POST', corpo: { lote: `sistema-${dataLocalISO(new Date())}`, recibos: [conteudo] } });
    if (!r.novos) throw erro(409, `O número ${numero} já existia no satélite. Sincronize e tente de novo.`);
    const sync = await sincronizarCom(req, cfg);
    res.status(201).json({ numero, conteudo, url_validacao: `${cfg.origem}/recibos`, sincronizacao: sync });
  } catch (e) { responderErro(res, e); }
};

// DELETE /api/recibos-online?emissor=&numero= — só não validados (o satélite recusa os validados)
const retirar = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    const numero = String(req.query.numero || '');
    if (!numero) return res.status(400).json({ erro: 'Informe o número' });
    const local = await ReciboOnline.findOne({ where: { ...doUsuario(req, cfg), numero } });
    if (local?.status === 'validado') return res.status(409).json({ erro: 'Recibo já validado — não pode ser retirado' });
    await satelite(cfg, `/recibos/${encodeURIComponent(numero)}`, { method: 'DELETE' });
    await sincronizarCom(req, cfg);
    res.json({ ok: true, numero });
  } catch (e) { responderErro(res, e); }
};

// GET /api/recibos-online — cópia local (sem assinaturas).
const listar = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    const recibos = (await ReciboOnline.findAll({ where: doUsuario(req, cfg) })).sort((a, b) => ordemNumero(a.numero) - ordemNumero(b.numero));
    const ultima = recibos.reduce((m, r) => (!m || r.sincronizado_em > m ? r.sincronizado_em : m), null);
    res.json({ simulacao: cfg.simulacao, url_publica: cfg.origem, emissor: layout(cfg), ultima_sincronizacao: ultima, recibos: recibos.map((r) => serializar(r)) });
  } catch (e) { responderErro(res, e); }
};

// GET /api/recibos-online/impressao?numeros=0.0039,0.0040 — validados com
// assinatura e trilha; os demais só com o conteúdo (impressos como PRÉVIA).
const impressao = async (req, res) => {
  try {
    const cfg = exigirConfig(req);
    const pedidos = String(req.query.numeros || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!pedidos.length) return res.status(400).json({ erro: 'Informe os números' });
    const recibos = await ReciboOnline.findAll({ where: { ...doUsuario(req, cfg), numero: pedidos } });
    const porNumero = new Map(recibos.map((r) => [r.numero, r]));
    const itens = pedidos.map((n) => porNumero.get(n)).filter(Boolean).map((r) => serializar(r, true));
    res.json({ simulacao: cfg.simulacao, url_publica: cfg.origem, emissor: layout(cfg), itens });
  } catch (e) { responderErro(res, e); }
};

module.exports = { sincronizar, listar, impressao, novo, emitir, retirar, extenso, proximoNumero, textoEmissao };
