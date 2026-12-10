// Limpa cidade "Selecione"/estado "SE" gravados pela importação do iDojo.
// CEP 80000-000 a 82999-999 é Curitiba → Curitiba/PR; sem CEP → NULL/NULL.
// Dry-run por padrão; --commit grava (uma transação). Imprime o antes em
// JSON no stderr para guardar como backup.
const { Op } = require('sequelize');
const m = require('../models');
m.Usuario.sequelize.options.logging = false;
const COMMIT = process.argv.includes('--commit');
(async () => {
  const us = await m.Usuario.findAll({ where: { cidade: { [Op.like]: 'Selecione%' } }, attributes: ['id', 'escola_id', 'nome', 'cep', 'cidade', 'estado'], raw: true });
  process.stderr.write(JSON.stringify(us) + '\n');
  const plano = us.map((u) => {
    const d = String(u.cep || '').replace(/\D/g, '');
    const curitiba = d.length === 8 && Number(d) >= 80000000 && Number(d) <= 82999999;
    return { u, cidade: curitiba ? 'Curitiba' : null, estado: curitiba ? 'PR' : (u.estado === 'SE' ? null : u.estado) };
  });
  const cont = plano.reduce((c, p) => { c[p.cidade || 'em branco'] = (c[p.cidade || 'em branco'] || 0) + 1; return c; }, {});
  console.log(us.length, 'cadastros:', cont);
  if (!COMMIT) { console.log('(dry-run)'); process.exit(); }
  await m.Usuario.sequelize.transaction(async (t) => {
    for (const p of plano) {
      await m.Usuario.update({ cidade: p.cidade, estado: p.estado }, { where: { id: p.u.id, escola_id: p.u.escola_id, cidade: p.u.cidade }, transaction: t });
    }
  });
  console.log('gravado');
  process.exit();
})().catch((e) => { console.error(e); process.exit(1); });
