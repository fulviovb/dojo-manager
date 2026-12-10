const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { BolsaIncentivo, DivulgacaoBolsaIncentivo } = require('../models');

// Prints de postagem em rede social (e demais contrapartidas) de cada bolsa
// recebida. Vários arquivos por envio: cada um vira um registro com os mesmos
// dados (data, rede, link, descrição).

const PASTA = path.join(__dirname, '..', '..', 'uploads', 'incentivo-esporte', 'divulgacoes-bolsa');
fs.mkdirSync(PASTA, { recursive: true });
const URL_BASE = '/uploads/incentivo-esporte/divulgacoes-bolsa/';
const TIPOS = ['divulgacao_rede_social', 'exposicao_banner', 'campanha_doacao'];

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, PASTA),
    filename: (req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype)) {
      return cb(new Error('Formato não suportado (use JPEG, PNG, WEBP ou PDF)'));
    }
    cb(null, true);
  },
  limits: { fileSize: 10 * 1024 * 1024, files: 30 },
}).array('arquivos', 30);

const apagar = (url) => { if (url?.startsWith(URL_BASE)) fs.unlink(path.join(__dirname, '..', '..', url), () => {}); };
const texto = (v, max) => (String(v ?? '').trim().slice(0, max) || null);
const dataOk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null);

const doBody = (b) => ({
  tipo: TIPOS.includes(b.tipo) ? b.tipo : 'divulgacao_rede_social',
  data: dataOk(b.data), rede: texto(b.rede, 40), link: texto(b.link, 500), descricao: texto(b.descricao, 255),
});

const buscarDaBolsa = (req) => DivulgacaoBolsaIncentivo.findOne({
  where: { id: req.params.divulgacaoId, bolsa_id: req.params.id, escola_id: req.usuario.escola_id },
});

const listar = async (req, res) => {
  try {
    const bolsa = await BolsaIncentivo.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
    if (!bolsa) return res.status(404).json({ erro: 'Bolsa não encontrada' });
    res.json(await DivulgacaoBolsaIncentivo.findAll({
      where: { bolsa_id: bolsa.id, escola_id: req.usuario.escola_id }, order: [['data', 'ASC'], ['created_at', 'ASC']],
    }));
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const criar = (req, res) => {
  upload(req, res, async (err) => {
    const arquivos = (req.files || []).map(f => URL_BASE + f.filename);
    if (err) { arquivos.forEach(apagar); return res.status(400).json({ erro: err.message || 'Erro no upload' }); }
    try {
      const bolsa = await BolsaIncentivo.findOne({ where: { id: req.params.id, escola_id: req.usuario.escola_id } });
      if (!bolsa) { arquivos.forEach(apagar); return res.status(404).json({ erro: 'Bolsa não encontrada' }); }
      if (!arquivos.length) return res.status(400).json({ erro: 'Envie ao menos um print' });
      const dados = doBody(req.body);
      const criados = await DivulgacaoBolsaIncentivo.bulkCreate(arquivos.map(u => ({
        ...dados, escola_id: req.usuario.escola_id, bolsa_id: bolsa.id, arquivo_url: u,
      })));
      res.status(201).json(criados);
    } catch (e) { arquivos.forEach(apagar); console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
  });
};

const atualizar = async (req, res) => {
  try {
    const d = await buscarDaBolsa(req);
    if (!d) return res.status(404).json({ erro: 'Print não encontrado' });
    await d.update(doBody({ ...d.toJSON(), ...req.body }));
    res.json(d);
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

const remover = async (req, res) => {
  try {
    const d = await buscarDaBolsa(req);
    if (!d) return res.status(404).json({ erro: 'Print não encontrado' });
    const url = d.arquivo_url;
    await d.destroy();
    apagar(url);
    res.json({ mensagem: 'Print removido' });
  } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
};

module.exports = { listar, criar, atualizar, remover };
