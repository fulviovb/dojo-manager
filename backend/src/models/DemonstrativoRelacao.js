const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Relação memorizada entre um nome no demonstrativo da instituição e o
// aluno do sistema (RE-29): no mês seguinte, o mesmo nome (com o mesmo
// responsável e bloco) já vem relacionado. Gravada ao confirmar o lote.
// nome/responsavel/bloco ficam normalizados (sem acento, minúsculas).
const DemonstrativoRelacao = sequelize.define('DemonstrativoRelacao', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  escola_id: { type: DataTypes.UUID, allowNull: false },
  instituicao_id: { type: DataTypes.UUID, allowNull: false },
  nome: { type: DataTypes.STRING(200), allowNull: false },
  responsavel: { type: DataTypes.STRING(200), allowNull: false, defaultValue: '' },
  bloco: { type: DataTypes.STRING(200), allowNull: false, defaultValue: '' },
  aluno_id: { type: DataTypes.UUID, allowNull: false },
  usado_em: { type: DataTypes.DATE },
}, {
  tableName: 'demonstrativo_relacoes',
  indexes: [{ name: 'demonstrativo_relacoes_chave', unique: true, fields: ['escola_id', 'instituicao_id', 'nome', 'responsavel', 'bloco'] }],
});

module.exports = DemonstrativoRelacao;
