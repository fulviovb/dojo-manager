const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Zeragem manual da contagem (mapa de calor e período padrão do dashboard).
// Em 01/01 a contagem zera sozinha, sem registro aqui. Zerar NÃO apaga nada:
// só move o início da contagem; apagar o registro desfaz.
const CicloPedagogico = sequelize.define('CicloPedagogico', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  arte_marcial_id: { type: DataTypes.UUID, allowNull: false },
  data_inicio: { type: DataTypes.DATEONLY, allowNull: false },
}, { tableName: 'ciclos_pedagogicos' });

module.exports = CicloPedagogico;
