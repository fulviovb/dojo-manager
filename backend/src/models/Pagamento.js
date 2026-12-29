const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Pagamento = sequelize.define('Pagamento', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  mensalidade_id: { type: DataTypes.UUID, allowNull: false },
  valor_pago: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  data_pagamento: { type: DataTypes.DATEONLY, allowNull: false, defaultValue: DataTypes.NOW },
  forma_pagamento: { type: DataTypes.ENUM('dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'transferencia'), defaultValue: 'dinheiro' },
  recibo_url: { type: DataTypes.STRING },
  observacao: { type: DataTypes.TEXT },
  // valor_pago é sempre o BRUTO (RN-01); valor_pago = valor_instituicao + valor_liquido (RN-02)
  valor_instituicao: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  valor_liquido: { type: DataTypes.DECIMAL(10, 2) },
  lote_id: { type: DataTypes.UUID },
  repasse_id: { type: DataTypes.UUID },
}, { tableName: 'pagamentos' });

module.exports = Pagamento;
