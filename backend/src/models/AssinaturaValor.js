const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Valores de uma assinatura a partir de um mês (RE-36, "Valores por aluno").
// Para a mensalidade do mês M vale a linha com o maior vigente_desde <= M;
// sem linha, valem as colunas da própria assinatura. Campo vazio = segue o
// plano / a instituição (RN-04, RN-16).
const AssinaturaValor = sequelize.define('AssinaturaValor', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  assinatura_id: { type: DataTypes.UUID, allowNull: false },
  vigente_desde: { type: DataTypes.DATEONLY, allowNull: false }, // sempre dia 1º
  valor_mensalidade: { type: DataTypes.DECIMAL(10, 2) },
  tipo_divisao: { type: DataTypes.ENUM('percentual', 'valor_fixo') },
  valor_divisao: { type: DataTypes.DECIMAL(10, 2) },
  registrado_por: { type: DataTypes.UUID },
}, {
  tableName: 'assinatura_valores',
  indexes: [{ unique: true, fields: ['assinatura_id', 'vigente_desde'] }],
});

module.exports = AssinaturaValor;
