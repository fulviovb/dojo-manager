// Script one-off: tecnicas.parte (KIHON | KATA | KUMITE) — as três partes dos
// programas de exame do Karatê. Jiu-Jitsu fica nulo. Idempotente: só preenche
// técnica sem parte, em modalidade de Karatê.
//   docker compose exec backend node src/scripts/2026-12-tecnica-parte.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function main() {
  const qi = sequelize.getQueryInterface();
  if ((await qi.describeTable('tecnicas')).parte) console.log('· parte já existe');
  else { await qi.addColumn('tecnicas', 'parte', { type: DataTypes.STRING(10), allowNull: true }); console.log('✓ parte adicionada'); }
  const { ArteMarcial, Tecnica } = require('../models');
  const artes = (await ArteMarcial.findAll()).filter((a) => /karat/i.test(a.nome));
  for (const t of await Tecnica.findAll({ where: { arte_marcial_id: artes.map((a) => a.id), parte: null } })) {
    await t.update({ parte: { Kata: 'KATA', Kumite: 'KUMITE' }[t.categoria] || 'KIHON' });
  }
  for (const parte of ['KIHON', 'KATA', 'KUMITE']) console.log(`  ${parte}: ${await Tecnica.count({ where: { parte } })}`);
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
