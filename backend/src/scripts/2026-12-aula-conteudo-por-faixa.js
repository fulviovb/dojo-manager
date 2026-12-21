// Script one-off: aulas.conteudo_por_faixa — a aula respeitou a grade de cada
// graduação (cada aluno só leva o conteúdo da própria faixa). Idempotente.
//   docker compose exec backend node src/scripts/2026-12-aula-conteudo-por-faixa.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function main() {
  const qi = sequelize.getQueryInterface();
  if ((await qi.describeTable('aulas')).conteudo_por_faixa) console.log('· coluna já existe');
  else {
    await qi.addColumn('aulas', 'conteudo_por_faixa', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
    console.log('✓ aulas.conteudo_por_faixa adicionada');
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
