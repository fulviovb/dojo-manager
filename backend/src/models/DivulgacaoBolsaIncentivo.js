const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Comprovante de contrapartida da bolsa recebida (prestação de contas, Res.
// CIE 005/2025 Art. 37 e Art. 38 §1º II–IV): print da postagem em rede social
// (marcando @smeljpmc #curitiba #incentivoesportecuritiba #incentivo, com o
// brasão da PMC), foto da bandeira/patch em competição ou comprovante de
// campanha de doação. Entra no pacote da prestação (pasta Divulgação).
const DivulgacaoBolsaIncentivo = sequelize.define('DivulgacaoBolsaIncentivo', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  bolsa_id: { type: DataTypes.UUID, allowNull: false },
  tipo: {
    type: DataTypes.ENUM('divulgacao_rede_social', 'exposicao_banner', 'campanha_doacao'),
    allowNull: false, defaultValue: 'divulgacao_rede_social',
  },
  data: { type: DataTypes.DATEONLY },
  rede: { type: DataTypes.STRING(40) },   // Instagram, Facebook, TikTok…
  link: { type: DataTypes.STRING(500) },
  descricao: { type: DataTypes.STRING },  // evento / do que é a postagem
  arquivo_url: { type: DataTypes.STRING, allowNull: false },
}, { tableName: 'divulgacoes_bolsa_incentivo' });

module.exports = DivulgacaoBolsaIncentivo;
