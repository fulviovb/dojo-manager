// Script one-off: escolas.cnpj — CNPJ (só dígitos) exibido nos recibos de
// mensalidade e de exame. Idempotente.
//   docker compose exec backend node src/scripts/2026-12-escola-cnpj.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function main() {
  await sequelize.authenticate();
  const qi = sequelize.getQueryInterface();
  const colunas = await qi.describeTable('escolas');
  if (colunas.cnpj) console.log('· cnpj já existe');
  else {
    await qi.addColumn('escolas', 'cnpj', { type: DataTypes.STRING(14), allowNull: true });
    console.log('✓ cnpj adicionada');
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
