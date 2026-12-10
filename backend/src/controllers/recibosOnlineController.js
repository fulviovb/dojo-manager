// Recibos de terceiros (o tesoureiro da FTPK) validados no satélite
// `recibos-online/` (ftpk.duckdns.org/recibos). O sistema local NÃO valida,
// recusa nem assina — isso é exclusivo do signatário, logado lá. Aqui:
//   POST /sincronizar  puxa do satélite e atualiza a cópia local (ReciboOnline)
//   GET  /             lista a cópia local
//   GET  /impressao    dados para imprimir (cópia local)
//
// Um satélite por entidade emissora (?emissor=ftpk|nataraja, padrão ftpk).
// .env por emissor (prefixo RECIBOS_ONLINE_ para a FTPK, RECIBOS_NATARAJA_
// para a Associação Nataraja): _URL, _API_KEY, _ESCOLA_ID (a escola dona
// desses recibos — isolamento por escola_id; a Nataraja usa a da FTPK se
// não tiver a sua) e, opcional, _SIMULACAO=1 (impressão sai marcada).
const crypto = require('crypto');
const { ReciboOnline } = require('../models');

// Mesmo cálculo de recibos-online/src/seguranca.js (JSON compacto, campos
// nesta ordem). Na sincronização, confere que o conteúdo validado é íntegro.
const CAMPOS = ['numero', 'nome', 'cpf', 'cidade', 'valor', 'valor_extenso', 'referente_prefixo', 'referente_texto', 'emissao'];
const hashConteudo = (c) => crypto.createHash('sha256')
  .update(JSON.stringify(Object.fromEntries(CAMPOS.map((k) => [k, c[k]]))), 'utf8').digest('hex');

// Layout do recibo impresso (mesmo modelo para todos; muda cabeçalho, emblema e rodapé).
const EMISSORES = {
  ftpk: {
    env: 'RECIBOS_ONLINE', nome: 'FTPK', logo: 'ftpk', mandato: '2024-2027',
    cabecalho: ['Rua Vereador Humberto Moacyr Schenna nº 621 A, Centro – Ibaiti / PR.', 'CNPJ: 23.792.086/0001-38', 'E-mail: tesoureiroftpk@gmail.com', 'Fone: (43) 3546-3765'],
    rodape: ['Juliano de Campos.', 'Tesoureiro FTPK.', 'Portaria de Nomeação 003/2024.'],
  },
  nataraja: {
    env: 'RECIBOS_NATARAJA', nome: 'Nataraja', logo: 'nataraja', logoGrande: true, mandato: '',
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

async function satelite(cfg, caminho) {
  let r;
  try {
    r = await fetch(`${cfg.origem}/recibos/api/sync${caminho}`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) { throw erro(502, 'Não foi possível falar com o satélite de recibos'); }
  if (!r.ok) throw erro(502, `O satélite de recibos respondeu ${r.status}`);
  return r.json();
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
    res.json({ ...resumo, total: todos.length, sincronizado_em: agora });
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

module.exports = { sincronizar, listar, impressao };
