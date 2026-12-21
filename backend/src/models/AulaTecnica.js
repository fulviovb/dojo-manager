const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Técnica dada numa aula. Quem a recebeu = quem tem Chamada na mesma aula.
const AulaTecnica = sequelize.define('AulaTecnica', {
  aula_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
  tecnica_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
}, { tableName: 'aulas_tecnicas', updatedAt: false });

module.exports = AulaTecnica;
