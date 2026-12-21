const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Faixa de QUEM TREINA a técnica (o aluno Branca treina o programa Branca → Cinza).
const TecnicaFaixa = sequelize.define('TecnicaFaixa', {
  tecnica_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
  faixa_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
}, { tableName: 'tecnicas_faixas', timestamps: false });

module.exports = TecnicaFaixa;
