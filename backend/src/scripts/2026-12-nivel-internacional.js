// Novo nível de competição "internacional" (entre nacional e pan-americano)
// e reclassificação das competições Open. Idempotente.
// docker compose exec backend node src/scripts/2026-12-nivel-internacional.js
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { Competicao } = require('../models');

(async () => {
  const qi = sequelize.getQueryInterface();
  await qi.changeColumn('competicoes', 'nivel', {
    type: Competicao.rawAttributes.nivel.type, allowNull: Competicao.rawAttributes.nivel.allowNull,
  });
  const opens = await Competicao.findAll({ where: { nome: { [Op.like]: '%open%' }, nivel: { [Op.ne]: 'internacional' } } });
  for (const c of opens) { console.log(`${c.ano} ${c.nome}: ${c.nivel} → internacional`); await c.update({ nivel: 'internacional' }); }
  console.log(`${opens.length} competição(ões) reclassificada(s)`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
