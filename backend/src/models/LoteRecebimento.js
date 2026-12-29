const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Um depósito da instituição (forma B) que quita várias mensalidades de uma
// vez (RE-05 a RE-12). Nunca é apagado: desfazer preenche desfeito_* (RN-13).
const LoteRecebimento = sequelize.define('LoteRecebimento', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  instituicao_id: { type: DataTypes.UUID, allowNull: false },
  mes_referencia: { type: DataTypes.DATEONLY, allowNull: false }, // dia 1º
  data_recebimento: { type: DataTypes.DATEONLY, allowNull: false },
  forma_pagamento: { type: DataTypes.ENUM('dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'transferencia'), allowNull: false, defaultValue: 'transferencia' },
  valor_bruto: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  valor_esperado: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  valor_recebido: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  diferenca: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  motivo_diferenca: { type: DataTypes.STRING(300) },
  observacao: { type: DataTypes.TEXT },
  // Demonstrativo(s) da instituição — um Excel, ou vários prints — em pasta
  // privada (RT-05): [{ arquivo, nome, tipo, hash }]. O hash recusa o mesmo
  // arquivo duas vezes para a mesma instituição e mês (RE-33)
  anexos: { type: DataTypes.JSON },
  total_documento: { type: DataTypes.DECIMAL(10, 2) },
  origem: { type: DataTypes.ENUM('manual', 'xlsx', 'imagem'), allowNull: false, defaultValue: 'manual' },
  // Mensalidades envolvidas, para consulta mesmo depois de desfeito
  itens: { type: DataTypes.JSON, allowNull: false },
  registrado_por: { type: DataTypes.UUID, allowNull: false },
  desfeito_em: { type: DataTypes.DATE },
  desfeito_por: { type: DataTypes.UUID },
  motivo_desfazer: { type: DataTypes.STRING(300) },
}, {
  tableName: 'lotes_recebimento',
  indexes: [{ fields: ['escola_id', 'instituicao_id'] }],
});

module.exports = LoteRecebimento;
