// Script one-off: preenche tipo_documento/numero_documento dos gastos de
// bolsa que ainda não têm — lendo o comprovante (leituraNotaFiscal) e, nos
// recibos da FTPK lançados sem arquivo, pela observação "Recibo FTPK 0.00XX".
// Só preenche campo vazio; nunca sobrescreve. Idempotente.
//   docker compose exec backend node src/scripts/2026-12-despesa-bolsa-documento-preencher.js
const path = require('path');
const { Op } = require('sequelize');
const { DespesaBolsaIncentivo } = require('../models');
const { lerNotaFiscal } = require('../services/leituraNotaFiscal');

async function main() {
  const despesas = await DespesaBolsaIncentivo.findAll({ where: { [Op.or]: [{ tipo_documento: null }, { numero_documento: null }] } });
  let lidos = 0; let ftpk = 0;
  for (const d of despesas) {
    const dados = {};
    const recibo = /Recibo FTPK (\d\.\d{4})/.exec(d.observacao || '');
    if (recibo) {
      if (!d.tipo_documento) dados.tipo_documento = 'recibo';
      if (!d.numero_documento) dados.numero_documento = recibo[1];
      ftpk++;
    } else if (d.comprovante_url) {
      try {
        const r = await lerNotaFiscal(path.join(__dirname, '..', '..', d.comprovante_url));
        if (!d.tipo_documento && r.tipo_documento) dados.tipo_documento = r.tipo_documento;
        if (!d.numero_documento && r.numero_documento) dados.numero_documento = r.numero_documento;
        lidos++;
      } catch (e) { console.log(`! ${d.id}: ${e.message}`); }
    }
    if (Object.keys(dados).length) await d.update(dados);
  }
  console.log(`✓ ${despesas.length} gastos sem tipo/número: ${lidos} comprovantes lidos, ${ftpk} recibos FTPK`);
  const total = await DespesaBolsaIncentivo.count();
  const comTipo = await DespesaBolsaIncentivo.count({ where: { tipo_documento: { [Op.ne]: null } } });
  const comNum = await DespesaBolsaIncentivo.count({ where: { numero_documento: { [Op.ne]: null } } });
  console.log(`  agora: ${comTipo}/${total} com tipo, ${comNum}/${total} com número`);
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
