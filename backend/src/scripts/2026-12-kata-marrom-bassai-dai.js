// Script one-off: o kata dos faixas marrons (1, 2 e 3) passa a ser Bassai Dai;
// Tekki Shodan fica só com a Roxa. Idempotente.
//   docker compose exec backend node src/scripts/2026-12-kata-marrom-bassai-dai.js
const sequelize = require('../config/database');
const { ArteMarcial, Faixa, Tecnica, TecnicaFaixa } = require('../models');

async function main() {
  for (const arte of (await ArteMarcial.findAll()).filter((a) => /karat/i.test(a.nome))) {
    const faixas = await Faixa.findAll({ where: { arte_marcial_id: arte.id }, order: [['ordem', 'ASC']] });
    const marrons = faixas.filter((f) => /^marrom/i.test(f.nome)).map((f) => f.id);
    const achar = (nome) => Tecnica.findOne({ where: { arte_marcial_id: arte.id, nome } });
    const [bassai, tekki] = [await achar('Bassai Dai'), await achar('Tekki Shodan')];
    if (!bassai || !tekki || !marrons.length) { console.log(`⚠ ${arte.nome}: kata ou faixa não encontrados, nada feito`); continue; }
    await sequelize.transaction(async (transaction) => {
      await TecnicaFaixa.destroy({ where: { tecnica_id: tekki.id, faixa_id: marrons }, transaction });
      await TecnicaFaixa.destroy({ where: { tecnica_id: bassai.id }, transaction });
      await TecnicaFaixa.bulkCreate(marrons.map((faixa_id) => ({ tecnica_id: bassai.id, faixa_id })), { transaction });
    });
    for (const t of [tekki, bassai]) {
      const ids = (await TecnicaFaixa.findAll({ where: { tecnica_id: t.id } })).map((v) => v.faixa_id);
      console.log(`✓ ${t.nome}: ${faixas.filter((f) => ids.includes(f.id)).map((f) => f.nome).join(', ')}`);
    }
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
