// Script one-off: completa os 26 katas do Shotokan + Kitei nas técnicas de
// Karatê. Idempotente: kata que já existe (pelo nome) não é tocado.
//   docker compose exec backend node src/scripts/2026-12-katas-shotokan.js
const sequelize = require('../config/database');
const { ArteMarcial, Faixa, Tecnica, TecnicaFaixa } = require('../models');
const { KATAS, FAIXA_KATAS_SUPERIORES } = require('../constants/curriculoTecnico');

async function main() {
  for (const arte of (await ArteMarcial.findAll()).filter((a) => /karat/i.test(a.nome))) {
    const faixa = await Faixa.findOne({ where: { arte_marcial_id: arte.id, nome: FAIXA_KATAS_SUPERIORES } });
    if (!faixa) { console.log(`⚠ ${arte.nome}: sem faixa ${FAIXA_KATAS_SUPERIORES}, nada feito`); continue; }
    let ordem = (await Tecnica.max('ordem', { where: { arte_marcial_id: arte.id } })) || 0;
    const novos = [];
    await sequelize.transaction(async (transaction) => {
      for (const nome of KATAS) {
        const [t, criada] = await Tecnica.findOrCreate({
          where: { arte_marcial_id: arte.id, nome },
          defaults: { escola_id: arte.escola_id, parte: 'KATA', categoria: 'Kata', ordem: ordem + 1 }, transaction,
        });
        if (!criada) continue;
        ordem += 1; novos.push(nome);
        await TecnicaFaixa.create({ tecnica_id: t.id, faixa_id: faixa.id }, { transaction });
      }
    });
    const total = await Tecnica.count({ where: { arte_marcial_id: arte.id, nome: KATAS } });
    console.log(`✓ ${arte.nome}: ${novos.length} incluído(s), ${total} de ${KATAS.length} na lista\n  ${novos.join(', ')}`);
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
