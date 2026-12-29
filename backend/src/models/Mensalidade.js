const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Mensalidade = sequelize.define('Mensalidade', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  aluno_id: { type: DataTypes.UUID, allowNull: false },
  // Nullable: faturas avulsas (ex: taxa de matrícula) não estão ligadas a um
  // PlanoMensalidade — usam `descricao` no lugar do nome do plano.
  plano_id: { type: DataTypes.UUID },
  assinatura_id: { type: DataTypes.UUID },
  turma_id: { type: DataTypes.UUID },
  descricao: { type: DataTypes.STRING },
  mes_referencia: { type: DataTypes.DATEONLY, allowNull: false },
  data_vencimento: { type: DataTypes.DATEONLY },
  valor: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  desconto: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  juros: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('pendente', 'pago', 'cancelado'), defaultValue: 'pendente' },
  // Gravados quando a mensalidade nasce (RN-03): mudar o cadastro depois não
  // altera mensalidades existentes. valor_divisao é a parte da instituição
  // nesta mensalidade (percentual, ou reais já multiplicados pelos meses do
  // plano — RN-18).
  instituicao_id: { type: DataTypes.UUID },
  tipo_divisao: { type: DataTypes.ENUM('percentual', 'valor_fixo') },
  valor_divisao: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  // Vencida = pendente com esta data < hoje (RN-06). Na forma B é o dia do
  // depósito do mês seguinte; nos demais casos, igual a data_vencimento.
  data_prevista_recebimento: { type: DataTypes.DATEONLY },
}, {
  tableName: 'mensalidades',
  indexes: [{ unique: true, fields: ['assinatura_id', 'data_vencimento'] }],
});

module.exports = Mensalidade;
