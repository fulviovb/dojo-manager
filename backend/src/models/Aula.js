const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Aula = sequelize.define('Aula', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  turma_id: { type: DataTypes.UUID, allowNull: false },
  // Nullable: Treinos Extras (ver treinosExtrasController) não têm uma sala
  // fixa associada — são um registro direto de presença, sem QR Code.
  sala_id: { type: DataTypes.UUID },
  data: { type: DataTypes.DATEONLY, allowNull: false },
  hora_inicio: { type: DataTypes.TIME, allowNull: false },
  hora_fim: { type: DataTypes.TIME, allowNull: false },
  status: { type: DataTypes.ENUM('aberta', 'fechada'), defaultValue: 'aberta' },
  // Pedagógico: a aula respeitou a grade de cada graduação — cada presente só
  // leva, das técnicas registradas, as do programa da faixa que tinha no dia.
  conteudo_por_faixa: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'aulas' });

module.exports = Aula;
