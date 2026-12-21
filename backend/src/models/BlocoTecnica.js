const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Bloco: atalho que inclui várias técnicas de uma vez na aula ("KIHON Faixa
// Branca"). A aula guarda as técnicas, não o bloco — editar ou apagar um
// bloco nunca muda o histórico.
const BlocoTecnica = sequelize.define('BlocoTecnica', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  arte_marcial_id: { type: DataTypes.UUID, allowNull: false },
  faixa_id: { type: DataTypes.UUID },
  nome: { type: DataTypes.STRING(120), allowNull: false },
  descricao: { type: DataTypes.STRING },
  ordem: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'blocos_tecnicas', indexes: [{ unique: true, name: 'uq_bloco_arte_nome', fields: ['arte_marcial_id', 'nome'] }] });

module.exports = BlocoTecnica;
