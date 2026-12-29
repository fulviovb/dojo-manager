// Script one-off (idempotente): schema de Instituições, divisão da
// mensalidade, lote de recebimento e repasse (gestao-financeira/
// escola-lote-e-repasse.md, seções 6 e 10). server.js roda
// sync({alter:false}): tabelas novas nascem sozinhas, colunas novas em
// tabelas existentes não. Pode rodar mais de uma vez:
//   docker compose exec backend node src/scripts/2026-12-instituicoes-schema.js
//
// Histórico: pagamentos antigos ficam SEM divisão (valor_liquido = valor_pago,
// valor_instituicao = 0) e mensalidades antigas com data prevista = vencimento.
const sequelize = require('../config/database');
const { Instituicao, AssinaturaValor, LoteRecebimento, DemonstrativoRelacao, Repasse, Pagamento, Mensalidade } = require('../models');

const COLUNA_JA_EXISTE = 'ER_DUP_FIELDNAME';
const UUID = 'CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL';
const DIVISAO = "ENUM('percentual','valor_fixo') NULL";

async function adicionar(tabela, coluna, definicao) {
  try {
    await sequelize.query(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
    console.log('✓', tabela, coluna);
  } catch (e) {
    if (e.original?.code !== COLUNA_JA_EXISTE) throw e;
    console.log('· já existe:', tabela, coluna);
  }
}

async function main() {
  await sequelize.authenticate();
  await Instituicao.sync();
  await AssinaturaValor.sync();
  await LoteRecebimento.sync();
  await DemonstrativoRelacao.sync();
  await Repasse.sync();

  // Etapa 2B: vários anexos por lote (JSON) no lugar de um só. As colunas
  // antigas saem apenas se a tabela não tem lote com anexo (não perde nada).
  await adicionar('lotes_recebimento', 'anexos', 'JSON NULL');
  const qi = sequelize.getQueryInterface();
  const colunasLote = await qi.describeTable('lotes_recebimento');
  if (colunasLote.anexo_hash) {
    const comAnexo = await LoteRecebimento.count({ where: sequelize.where(sequelize.col('anexo_hash'), { [require('sequelize').Op.ne]: null }) });
    if (comAnexo) throw new Error(`${comAnexo} lote(s) com anexo no formato antigo: migre antes de remover as colunas`);
    await qi.removeIndex('lotes_recebimento', ['anexo_hash']).catch(() => {});
    for (const c of ['anexo', 'anexo_nome', 'anexo_hash']) { await qi.removeColumn('lotes_recebimento', c); console.log('✓ removida:', 'lotes_recebimento', c); }
  }

  await adicionar('planos_mensalidade', 'instituicao_id', UUID);
  await adicionar('planos_mensalidade', 'tipo_divisao', DIVISAO);
  await adicionar('planos_mensalidade', 'valor_divisao', 'DECIMAL(10,2) NULL');

  await adicionar('assinaturas_aluno', 'instituicao_id', UUID);
  await adicionar('assinaturas_aluno', 'valor_mensalidade', 'DECIMAL(10,2) NULL');
  await adicionar('assinaturas_aluno', 'tipo_divisao', DIVISAO);
  await adicionar('assinaturas_aluno', 'valor_divisao', 'DECIMAL(10,2) NULL');

  await adicionar('mensalidades', 'instituicao_id', UUID);
  await adicionar('mensalidades', 'tipo_divisao', DIVISAO);
  await adicionar('mensalidades', 'valor_divisao', 'DECIMAL(10,2) NULL DEFAULT 0');
  await adicionar('mensalidades', 'data_prevista_recebimento', 'DATE NULL');

  await adicionar('pagamentos', 'valor_instituicao', 'DECIMAL(10,2) NOT NULL DEFAULT 0');
  await adicionar('pagamentos', 'valor_liquido', 'DECIMAL(10,2) NULL');
  await adicionar('pagamentos', 'lote_id', UUID);
  await adicionar('pagamentos', 'repasse_id', UUID);

  // Preenchimento do histórico — só onde ainda está vazio
  const [r1] = await Pagamento.update(
    { valor_liquido: sequelize.literal('valor_pago - valor_instituicao') },
    { where: { valor_liquido: null } });
  const [r2] = await Mensalidade.update(
    { data_prevista_recebimento: sequelize.fn('COALESCE', sequelize.col('data_vencimento'), sequelize.col('mes_referencia')) },
    { where: { data_prevista_recebimento: null } });
  const [r3] = await Mensalidade.update({ valor_divisao: 0 }, { where: { valor_divisao: null } });
  console.log(`✓ histórico: ${r1} pagamento(s), ${r2} mensalidade(s) com data prevista, ${r3} sem divisão`);

  console.log('✓ Schema de Instituições aplicado.');
  process.exit(0);
}

main().catch((e) => { console.error('Erro ao aplicar schema:', e); process.exit(1); });
