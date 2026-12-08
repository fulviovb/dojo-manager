const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Cópia local dos recibos de terceiros (ex.: FTPK) validados no satélite
// recibos-online — atualizada pelo botão "Sincronizar" da aba Recibos FTPK.
// Guarda conteúdo, situação, a trilha da validação e a assinatura usada
// naquele momento, para a escola ter o recibo mesmo se o satélite cair.
// `origem` = URL do satélite: registros da instância de simulação não se
// misturam com os de produção.
const ReciboOnline = sequelize.define('ReciboOnline', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  origem: { type: DataTypes.STRING, allowNull: false },
  numero: { type: DataTypes.STRING(20), allowNull: false },
  conteudo: { type: DataTypes.JSON, allowNull: false },
  hash: { type: DataTypes.STRING(64), allowNull: false },
  status: { type: DataTypes.ENUM('pendente', 'validado', 'recusado'), allowNull: false },
  codigo: { type: DataTypes.STRING(9) },
  validado_em: { type: DataTypes.DATE },
  validacao_ip: { type: DataTypes.STRING(64) },
  signatario_nome: { type: DataTypes.STRING },
  signatario_cargo: { type: DataTypes.STRING },
  assinatura_png_base64: { type: DataTypes.TEXT('medium') },
  recusa_comentario: { type: DataTypes.TEXT },
  recusado_em: { type: DataTypes.DATE },
  // [{ em, de, para, codigo? }] — mudanças de situação vistas nas sincronizações
  historico: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  sincronizado_em: { type: DataTypes.DATE, allowNull: false },
}, {
  tableName: 'recibos_online',
  indexes: [{ unique: true, fields: ['escola_id', 'origem', 'numero'] }],
});

module.exports = ReciboOnline;
