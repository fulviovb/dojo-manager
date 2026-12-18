// Script one-off: despesas_bolsa_incentivo.revisar_cpf — ligado quando o CPF
// do bolsista não aparece no comprovante (análise individual).
// Cria a coluna e, na criação, confere os comprovantes já enviados.
// Idempotente: rodar de novo não mexe nas flags (preserva as desmarcadas à
// mão); pra conferir tudo outra vez, passe --reconferir.
//   docker compose exec backend node src/scripts/2026-12-despesa-bolsa-revisar-cpf.js [--reconferir]
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function main() {
  await sequelize.authenticate();
  const qi = sequelize.getQueryInterface();
  const colunas = await qi.describeTable('despesas_bolsa_incentivo');
  let conferir = process.argv.includes('--reconferir');
  if (colunas.revisar_cpf) console.log('· revisar_cpf já existe');
  else {
    await qi.addColumn('despesas_bolsa_incentivo', 'revisar_cpf', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
    console.log('✓ revisar_cpf adicionada');
    conferir = true;
  }
  if (!conferir) return process.exit(0);

  const { BolsaIncentivo, DespesaBolsaIncentivo } = require('../models');
  const { precisaRevisarCpf } = require('../controllers/bolsasIncentivoController');
  const { Op } = require('sequelize');
  const despesas = await DespesaBolsaIncentivo.findAll({
    where: { comprovante_url: { [Op.ne]: null } }, include: [{ model: BolsaIncentivo }],
  });
  let marcadas = 0;
  for (const d of despesas) {
    const revisar = await precisaRevisarCpf(d.BolsaIncentivo, d.comprovante_url.split('/').pop());
    if (revisar !== d.revisar_cpf) await d.update({ revisar_cpf: revisar });
    if (revisar) { marcadas++; console.log(`  ⚑ ${d.BolsaIncentivo.nome} · ${d.data_despesa} · ${d.valor} · ${d.descricao || ''}`); }
  }
  console.log(`✓ ${despesas.length} comprovante(s) conferido(s), ${marcadas} com CPF a revisar`);
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
