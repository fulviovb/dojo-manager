// Rotas do sistema local (API key). O sistema local envia os recibos a
// validar, cria convites e baixa os recibos validados. Ele NÃO consegue
// validar, recusar nem definir assinatura — isso só o próprio signatário,
// logado (routes/signatario.js).
const express = require('express');
const { ler, alterar, auditar } = require('../storage');
const { hashConteudo, tokenAleatorio, sha256, CAMPOS } = require('../seguranca');

const router = express.Router();
const VALIDADE_CONVITE_MS = 7 * 24 * 60 * 60 * 1000;

// POST /recibos/api/sync/recibos  { lote, recibos: [conteudo...] }
// Upsert por número. Se o conteúdo de um recibo já validado/recusado mudar,
// a validação anterior é anulada (volta a pendente) e fica no histórico —
// o signatário precisa validar de novo o texto novo.
router.post('/recibos', (req, res) => {
  const lista = req.body?.recibos;
  if (!Array.isArray(lista) || !lista.length) return res.status(400).json({ erro: 'Envie recibos: [...]' });
  try {
    const resumo = alterar((db) => {
      const r = { novos: 0, inalterados: 0, alterados: 0, validacoes_anuladas: 0 };
      for (const conteudo of lista) {
        const limpo = Object.fromEntries(CAMPOS.map((c) => [c, conteudo[c]]));
        const hash = hashConteudo(limpo);
        const existente = db.recibos.find((x) => x.numero === limpo.numero);
        if (!existente) {
          db.recibos.push({ numero: limpo.numero, lote: req.body.lote || null, conteudo: limpo, hash, status: 'pendente', historico: [], criado_em: new Date().toISOString() });
          r.novos++;
        } else if (existente.hash === hash) {
          r.inalterados++;
        } else {
          if (existente.status !== 'pendente') r.validacoes_anuladas++;
          existente.historico.push({ em: new Date().toISOString(), evento: 'conteudo_alterado', hash_anterior: existente.hash, status_anterior: existente.status, validacao: existente.validacao || null, recusa: existente.recusa || null });
          Object.assign(existente, { conteudo: limpo, hash, status: 'pendente', validacao: undefined, recusa: undefined });
          r.alterados++;
        }
      }
      return r;
    });
    auditar({ evento: 'sync_recibos', ...resumo });
    res.json(resumo);
  } catch (e) {
    res.status(400).json({ erro: e.message });
  }
});

// DELETE /recibos/api/sync/recibos/:numero — retira um recibo emitido por
// engano, SÓ se ainda não foi validado. Recibo validado nunca sai daqui.
// O conteúdo retirado fica na auditoria.
router.delete('/recibos/:numero', (req, res) => {
  const r = alterar((db) => {
    const i = db.recibos.findIndex((x) => x.numero === req.params.numero);
    if (i < 0) return { status: 404, erro: 'Recibo não encontrado' };
    const rec = db.recibos[i];
    if (rec.status === 'validado') return { status: 409, erro: 'Recibo já validado — não pode ser retirado' };
    db.recibos.splice(i, 1);
    return { status: 200, rec };
  });
  if (r.status !== 200) return res.status(r.status).json({ erro: r.erro });
  auditar({ evento: 'recibo_retirado', numero: r.rec.numero, status: r.rec.status, hash: r.rec.hash, conteudo: r.rec.conteudo });
  res.json({ ok: true, numero: r.rec.numero });
});

// GET /recibos/api/sync/recibos — situação e conteúdo de todos (sem assinaturas).
router.get('/recibos', (req, res) => {
  const db = ler();
  res.json(db.recibos.map((r) => ({
    numero: r.numero, status: r.status, hash: r.hash, conteudo: r.conteudo,
    validado_em: r.validacao?.em || null, codigo: r.validacao?.codigo || null,
    recusa: r.recusa || null,
  })));
});

// GET /recibos/api/sync/validados — recibos validados, com a assinatura que
// o signatário usava NO MOMENTO da validação e os dados da trilha.
router.get('/validados', (req, res) => {
  const db = ler();
  const validados = db.recibos.filter((r) => r.status === 'validado').map((r) => {
    const u = db.usuarios.find((x) => x.id === r.validacao.usuario_id);
    const a = db.assinaturas.find((x) => x.id === r.validacao.assinatura_id);
    return {
      numero: r.numero, conteudo: r.conteudo, hash: r.hash,
      validacao: { em: r.validacao.em, codigo: r.validacao.codigo, ip: r.validacao.ip },
      signatario: { nome: u.nome, cargo: u.cargo },
      assinatura_png_base64: a.png_base64,
    };
  });
  res.json(validados);
});

// POST /recibos/api/sync/convite { nome, cargo } → link de uso único (7 dias).
// O convidado define a própria senha — o sistema local nunca a conhece.
router.post('/convite', (req, res) => {
  const { nome, cargo } = req.body || {};
  if (!nome || !cargo) return res.status(400).json({ erro: 'Informe nome e cargo' });
  const token = tokenAleatorio();
  alterar((db) => {
    db.convites.push({ token_hash: sha256(token), nome, cargo, criado_em: new Date().toISOString(), expira_em: new Date(Date.now() + VALIDADE_CONVITE_MS).toISOString(), usado_em: null });
  });
  auditar({ evento: 'convite_criado', nome, cargo });
  const base = process.env.PUBLIC_URL || '';
  res.json({ link: `${base}/recibos/convite/${token}`, expira_em_dias: 7 });
});

module.exports = router;
