// Recibos de terceiros (o tesoureiro da FTPK) validados no satélite
// `recibos-online/` (ftpk.duckdns.org/recibos). O sistema local NÃO valida,
// recusa nem assina — isso é exclusivo do signatário, logado lá. Aqui:
//   POST /sincronizar  puxa do satélite e atualiza a cópia local (ReciboOnline)
//   GET  /             lista a cópia local
//   GET  /impressao    dados para imprimir (cópia local)
//
// .env: RECIBOS_ONLINE_URL, RECIBOS_ONLINE_API_KEY, RECIBOS_ONLINE_ESCOLA_ID
// (a escola dona desses recibos — isolamento por escola_id) e, opcional,
// RECIBOS_ONLINE_SIMULACAO=1 (instância de teste: impressão sai marcada).
const crypto = require('crypto');
const { ReciboOnline } = require('../models');

// Mesmo cálculo de recibos-online/src/seguranca.js (JSON compacto, campos
// nesta ordem). Na sincronização, confere que o conteúdo validado é íntegro.
const CAMPOS = ['numero', 'nome', 'cpf', 'cidade', 'valor', 'valor_extenso', 'referente_prefixo', 'referente_texto', 'emissao'];
const hashConteudo = (c) => crypto.createHash('sha256')
  .update(JSON.stringify(Object.fromEntries(CAMPOS.map((k) => [k, c[k]]))), 'utf8').digest('hex');

const origem = () => process.env.RECIBOS_ONLINE_URL.replace(/\/$/, '');
const simulacao = () => process.env.RECIBOS_ONLINE_SIMULACAO === '1';

const erro = (status, msg) => Object.assign(new Error(msg), { status });

const exigirConfig = (req) => {
  const { RECIBOS_ONLINE_URL, RECIBOS_ONLINE_API_KEY, RECIBOS_ONLINE_ESCOLA_ID } = process.env;
  if (!RECIBOS_ONLINE_URL || !RECIBOS_ONLINE_API_KEY || !RECIBOS_ONLINE_ESCOLA_ID) throw erro(503, 'Recibos online não configurado no .env');
  if (req.usuario.escola_id !== RECIBOS_ONLINE_ESCOLA_ID) throw erro(403, 'Acesso negado a estes recibos');
};

async function satelite(caminho) {
  let r;
  try {
    r = await fetch(`${origem()}/recibos/api/sync${caminho}`, {
      headers: { Authorization: `Bearer ${process.env.RECIBOS_ONLINE_API_KEY}` },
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

const doUsuario = (req) => ({ escola_id: req.usuario.escola_id, origem: origem() });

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
    exigirConfig(req);
    const [todos, validados] = await Promise.all([satelite('/recibos'), satelite('/validados')]);
    const porNumero = new Map(validados.map((v) => [v.numero, v]));
    const locais = new Map((await ReciboOnline.findAll({ where: doUsuario(req) })).map((r) => [r.numero, r]));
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
        await ReciboOnline.create({ ...doUsuario(req), numero: s.numero, ...dados, historico: [{ em: agora, de: null, para: s.status, codigo: dados.codigo }] });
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
    res.json({ ...resumo, total: todos.length, sincronizado_em: agora });
  } catch (e) { responderErro(res, e); }
};

// GET /api/recibos-online — cópia local (sem assinaturas).
const listar = async (req, res) => {
  try {
    exigirConfig(req);
    const recibos = await ReciboOnline.findAll({ where: doUsuario(req), order: [['numero', 'ASC']] });
    const ultima = recibos.reduce((m, r) => (!m || r.sincronizado_em > m ? r.sincronizado_em : m), null);
    res.json({ simulacao: simulacao(), url_publica: origem(), ultima_sincronizacao: ultima, recibos: recibos.map((r) => serializar(r)) });
  } catch (e) { responderErro(res, e); }
};

// GET /api/recibos-online/impressao?numeros=0.0039,0.0040 — validados com
// assinatura e trilha; os demais só com o conteúdo (impressos como PRÉVIA).
const impressao = async (req, res) => {
  try {
    exigirConfig(req);
    const pedidos = String(req.query.numeros || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!pedidos.length) return res.status(400).json({ erro: 'Informe os números' });
    const recibos = await ReciboOnline.findAll({ where: { ...doUsuario(req), numero: pedidos } });
    const porNumero = new Map(recibos.map((r) => [r.numero, r]));
    const itens = pedidos.map((n) => porNumero.get(n)).filter(Boolean).map((r) => serializar(r, true));
    res.json({ simulacao: simulacao(), url_publica: origem(), itens });
  } catch (e) { responderErro(res, e); }
};

module.exports = { sincronizar, listar, impressao };
