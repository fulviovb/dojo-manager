// Script one-off: despesas_bolsa_incentivo.tipo_documento e numero_documento
// — campos do "Anexar Comprovante" da prestação de contas no Sistema
// Incentivo online (Tipo de Documento, Número do Documento). Idempotente.
//   docker compose exec backend node src/scripts/2026-12-despesa-bolsa-documento.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function main() {
  await sequelize.authenticate();
  const qi = sequelize.getQueryInterface();
  const colunas = await qi.describeTable('despesas_bolsa_incentivo');
  for (const [nome, def] of [['tipo_documento', DataTypes.STRING(40)], ['numero_documento', DataTypes.STRING(60)]]) {
    if (colunas[nome]) console.log(`· ${nome} já existe`);
    else { await qi.addColumn('despesas_bolsa_incentivo', nome, { type: def, allowNull: true }); console.log(`✓ ${nome} adicionada`); }
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
