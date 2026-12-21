const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const BlocoTecnicaItem = sequelize.define('BlocoTecnicaItem', {
  bloco_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
  tecnica_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
  ordem: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'blocos_tecnicas_itens', timestamps: false });

module.exports = BlocoTecnicaItem;
