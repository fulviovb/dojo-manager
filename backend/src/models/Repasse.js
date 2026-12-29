const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Pagamento do professor à instituição (forma A, e as baixas diretas da
// forma B, RE-20): quita a parte da instituição de vários pagamentos
// (RE-13, RE-14). Nunca é apagado: desfazer preenche desfeito_* (RN-13).
const Repasse = sequelize.define('Repasse', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  instituicao_id: { type: DataTypes.UUID, allowNull: false },
  data_repasse: { type: DataTypes.DATEONLY, allowNull: false },
  ate: { type: DataTypes.DATEONLY, allowNull: false }, // pagamentos até esta data
  valor: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  forma_pagamento: { type: DataTypes.ENUM('dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'transferencia'), allowNull: false, defaultValue: 'pix' },
  // Comprovante, em pasta privada (RT-05): { arquivo, nome, tipo, hash }
  anexo: { type: DataTypes.JSON },
  observacao: { type: DataTypes.TEXT },
  // Pagamentos repassados, para consulta mesmo depois de desfeito
  itens: { type: DataTypes.JSON, allowNull: false },
  registrado_por: { type: DataTypes.UUID, allowNull: false },
  desfeito_em: { type: DataTypes.DATE },
  desfeito_por: { type: DataTypes.UUID },
  motivo_desfazer: { type: DataTypes.STRING(300) },
}, {
  tableName: 'repasses',
  indexes: [{ name: 'repasses_escola_instituicao', fields: ['escola_id', 'instituicao_id'] }],
});

module.exports = Repasse;
