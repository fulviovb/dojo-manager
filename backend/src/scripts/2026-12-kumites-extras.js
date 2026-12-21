// Script one-off: Jyu Ippon, Shiai e Ko-go Kumite nas técnicas de Karatê.
// Idempotente: o que já existe (pelo nome) não é tocado.
//   docker compose exec backend node src/scripts/2026-12-kumites-extras.js
const sequelize = require('../config/database');
const { ArteMarcial, Faixa, Tecnica, TecnicaFaixa } = require('../models');
const { KUMITES_EXTRAS, FAIXA_KATAS_SUPERIORES } = require('../constants/curriculoTecnico');

async function main() {
  for (const arte of (await ArteMarcial.findAll()).filter((a) => /karat/i.test(a.nome))) {
    const faixa = await Faixa.findOne({ where: { arte_marcial_id: arte.id, nome: FAIXA_KATAS_SUPERIORES } });
    if (!faixa) { console.log(`⚠ ${arte.nome}: sem faixa ${FAIXA_KATAS_SUPERIORES}, nada feito`); continue; }
    let ordem = (await Tecnica.max('ordem', { where: { arte_marcial_id: arte.id } })) || 0;
    await sequelize.transaction(async (transaction) => {
      for (const nome of KUMITES_EXTRAS) {
        const [t, criada] = await Tecnica.findOrCreate({
          where: { arte_marcial_id: arte.id, nome },
          defaults: { escola_id: arte.escola_id, parte: 'KUMITE', categoria: 'Kumite', ordem: ordem + 1 }, transaction,
        });
        if (criada) { ordem += 1; await TecnicaFaixa.create({ tecnica_id: t.id, faixa_id: faixa.id }, { transaction }); }
        console.log(`${criada ? '✓ incluído' : '· já existe'}: ${nome}`);
      }
    });
    const todos = await Tecnica.findAll({ where: { arte_marcial_id: arte.id, parte: 'KUMITE' }, order: [['ordem', 'ASC']] });
    console.log(`${arte.nome} — KUMITE (${todos.length}): ${todos.map((t) => t.nome).join('; ')}`);
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
