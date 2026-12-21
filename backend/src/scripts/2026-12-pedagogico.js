// Script one-off: cria as tabelas do módulo Pedagógico e carrega o currículo
// inicial (constants/curriculoTecnico.js) nas modalidades de Karatê e
// Jiu-Jitsu. Modalidade que já tem técnica cadastrada é pulada — rodar de
// novo nunca desfaz edições do professor.
//   docker compose exec backend node src/scripts/2026-12-pedagogico.js
const sequelize = require('../config/database');
const { ArteMarcial, Faixa, Tecnica, TecnicaFaixa, BlocoTecnica, BlocoTecnicaItem, AulaTecnica, CicloPedagogico } = require('../models');
const { curriculoKarate, curriculoJiu } = require('../constants/curriculoTecnico');

const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function main() {
  await sequelize.authenticate();
  for (const m of [Tecnica, TecnicaFaixa, BlocoTecnica, BlocoTecnicaItem, AulaTecnica, CicloPedagogico]) await m.sync();
  for (const arte of await ArteMarcial.findAll()) {
    const curriculo = /karate/.test(norm(arte.nome)) ? curriculoKarate() : /jiu/.test(norm(arte.nome)) ? curriculoJiu() : null;
    if (!curriculo) { console.log(`· ${arte.nome}: sem currículo inicial`); continue; }
    if (await Tecnica.count({ where: { arte_marcial_id: arte.id } })) { console.log(`· ${arte.nome}: já tem técnicas, nada a fazer`); continue; }
    const faixas = Object.fromEntries((await Faixa.findAll({ where: { arte_marcial_id: arte.id } })).map((f) => [f.nome, f.id]));
    const ausentes = [...new Set(curriculo.tecnicas.flatMap((t) => t.faixas))].filter((f) => !faixas[f]);
    if (ausentes.length) console.log(`  ⚠ ${arte.nome}: faixas do currículo sem cadastro: ${ausentes.join(', ')}`);
    await sequelize.transaction(async (transaction) => {
      const ids = {};
      const chaves = { escola_id: arte.escola_id, arte_marcial_id: arte.id };
      for (const t of curriculo.tecnicas) {
        const nova = await Tecnica.create({ ...chaves, nome: t.nome, parte: t.parte || null, categoria: t.categoria, ordem: t.ordem }, { transaction });
        ids[t.nome] = nova.id;
        await TecnicaFaixa.bulkCreate(t.faixas.filter((f) => faixas[f]).map((f) => ({ tecnica_id: nova.id, faixa_id: faixas[f] })), { transaction });
      }
      for (const b of curriculo.blocos) {
        const novo = await BlocoTecnica.create({ ...chaves, nome: b.nome, descricao: b.descricao, faixa_id: faixas[b.faixa] || null, ordem: b.ordem }, { transaction });
        await BlocoTecnicaItem.bulkCreate(b.itens.map((n, i) => ({ bloco_id: novo.id, tecnica_id: ids[n], ordem: i + 1 })), { transaction });
      }
    });
    console.log(`✓ ${arte.nome}: ${curriculo.tecnicas.length} técnicas, ${curriculo.blocos.length} blocos`);
  }
  process.exit(0);
}

main().catch((e) => { console.error('Erro:', e); process.exit(1); });
