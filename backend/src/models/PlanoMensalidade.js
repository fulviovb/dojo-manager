const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PlanoMensalidade = sequelize.define('PlanoMensalidade', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  nome: { type: DataTypes.STRING, allowNull: false },
  valor: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  periodicidade: { type: DataTypes.ENUM('mensal', 'trimestral', 'semestral', 'anual'), allowNull: false, defaultValue: 'mensal' },
  descricao: { type: DataTypes.TEXT },
  ativo: { type: DataTypes.BOOLEAN, defaultValue: true },
  // Instituição parceira e regra de divisão própria do plano (opcional,
  // com prioridade sobre a da instituição — RE-34)
  instituicao_id: { type: DataTypes.UUID },
  tipo_divisao: { type: DataTypes.ENUM('percentual', 'valor_fixo') },
  valor_divisao: { type: DataTypes.DECIMAL(10, 2) },
}, { tableName: 'planos_mensalidade' });

module.exports = PlanoMensalidade;
