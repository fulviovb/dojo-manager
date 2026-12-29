const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Instituição parceira onde as aulas acontecem e que fica com parte da
// mensalidade. forma_recebimento: 'repasse' = forma A (o professor recebe
// tudo e repassa no fim do mês); 'liquido' = forma B (a instituição cobra e
// deposita já descontado, no começo do mês seguinte).
const Instituicao = sequelize.define('Instituicao', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  nome: { type: DataTypes.STRING, allowNull: false },
  forma_recebimento: { type: DataTypes.ENUM('repasse', 'liquido'), allowNull: false, defaultValue: 'repasse' },
  tipo_divisao: { type: DataTypes.ENUM('percentual', 'valor_fixo'), allowNull: false, defaultValue: 'percentual' },
  // Parte da INSTITUIÇÃO: percentual de 0 a 100, ou reais por mês
  valor_divisao: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  // Taxa de matrícula: vazio = igual a valor_divisao (mesmo tipo)
  valor_divisao_matricula: { type: DataTypes.DECIMAL(10, 2) },
  // Dia do repasse (forma A) ou do depósito (forma B); limitado ao fim do mês
  dia_previsto: { type: DataTypes.INTEGER },
  modelo_demonstrativo: { type: DataTypes.JSON },
  ativa: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'instituicoes',
  indexes: [{ unique: true, fields: ['escola_id', 'nome'] }],
});

module.exports = Instituicao;
