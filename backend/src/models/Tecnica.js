const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Técnica / tópico do conteúdo de aula (módulo Pedagógico). As faixas de quem
// treina a técnica ficam em TecnicaFaixa; sem nenhuma = vale para todas.
// Técnica já usada em aula nunca é apagada, só desativada (`ativa`).
const Tecnica = sequelize.define('Tecnica', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  arte_marcial_id: { type: DataTypes.UUID, allowNull: false },
  nome: { type: DataTypes.STRING(160), allowNull: false },
  // Parte do programa de Karatê: KIHON, KATA ou KUMITE (a categoria detalha o
  // KIHON: Zuki, Uke, Geri...). Nulo em modalidade sem essa divisão (Jiu-Jitsu).
  parte: { type: DataTypes.STRING(10) },
  categoria: { type: DataTypes.STRING(80), allowNull: false },
  ordem: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  ativa: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'tecnicas', indexes: [{ unique: true, name: 'uq_tecnica_arte_nome', fields: ['arte_marcial_id', 'nome'] }] });

module.exports = Tecnica;
