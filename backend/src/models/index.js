const Escola = require('./Escola');
const Tecnica = require('./Tecnica');
const TecnicaFaixa = require('./TecnicaFaixa');
const BlocoTecnica = require('./BlocoTecnica');
const BlocoTecnicaItem = require('./BlocoTecnicaItem');
const AulaTecnica = require('./AulaTecnica');
const CicloPedagogico = require('./CicloPedagogico');
const Usuario = require('./Usuario');
const ArteMarcial = require('./ArteMarcial');
const Faixa = require('./Faixa');
const CriterioGraduacao = require('./CriterioGraduacao');
const GraduacaoAluno = require('./GraduacaoAluno');
const Ocorrencia = require('./Ocorrencia');
const Turma = require('./Turma');
const Sala = require('./Sala');
const HorarioTurma = require('./HorarioTurma');
const Aula = require('./Aula');
const Chamada = require('./Chamada');
const MatriculaAluno = require('./MatriculaAluno');
const PlanoMensalidade = require('./PlanoMensalidade');
const AssinaturaAluno = require('./AssinaturaAluno');
const Mensalidade = require('./Mensalidade');
const Pagamento = require('./Pagamento');
const Exame = require('./Exame');
const FaseExame = require('./FaseExame');
const CriterioExame = require('./CriterioExame');
const CriterioExameFaixa = require('./CriterioExameFaixa');
const ExameParticipante = require('./ExameParticipante');
const AvaliadorExame = require('./AvaliadorExame');
const AvaliacaoAluno = require('./AvaliacaoAluno');
const RespostaCriterio = require('./RespostaCriterio');
const Competicao = require('./Competicao');
const Conquista = require('./Conquista');
const ParticipanteIncentivo = require('./ParticipanteIncentivo');
const DocumentoIncentivo = require('./DocumentoIncentivo');
const ContrapartidaIncentivo = require('./ContrapartidaIncentivo');
const DespesaIncentivo = require('./DespesaIncentivo');
const BolsaIncentivo = require('./BolsaIncentivo');
const DespesaBolsaIncentivo = require('./DespesaBolsaIncentivo');
const DivulgacaoBolsaIncentivo = require('./DivulgacaoBolsaIncentivo');
const ReciboOnline = require('./ReciboOnline');
const CredencialIncentivo = require('./CredencialIncentivo');
const EntidadeFederativa = require('./EntidadeFederativa');
const EsporteIncentivo = require('./EsporteIncentivo');
const ObjetivoIncentivo = require('./ObjetivoIncentivo');
const CompeticaoPrevistaIncentivo = require('./CompeticaoPrevistaIncentivo');
const LocalTreinoIncentivo = require('./LocalTreinoIncentivo');
const LocalTreino = require('./LocalTreino');
const FichaEvolucaoInfantil = require('./FichaEvolucaoInfantil');
const IndicacaoExame = require('./IndicacaoExame');
const ExamePagamento = require('./ExamePagamento');
const ExamePedidoFaixa = require('./ExamePedidoFaixa');
const ExameHistorico = require('./ExameHistorico');
const Instituicao = require('./Instituicao');
const AssinaturaValor = require('./AssinaturaValor');
const LoteRecebimento = require('./LoteRecebimento');
const DemonstrativoRelacao = require('./DemonstrativoRelacao');
const Repasse = require('./Repasse');

// Escola
Escola.hasMany(Usuario, { foreignKey: 'escola_id' });
Usuario.belongsTo(Escola, { foreignKey: 'escola_id' });

Escola.hasMany(ArteMarcial, { foreignKey: 'escola_id' });
ArteMarcial.belongsTo(Escola, { foreignKey: 'escola_id' });

Escola.hasMany(Sala, { foreignKey: 'escola_id' });
Sala.belongsTo(Escola, { foreignKey: 'escola_id' });

Escola.hasMany(PlanoMensalidade, { foreignKey: 'escola_id' });
PlanoMensalidade.belongsTo(Escola, { foreignKey: 'escola_id' });

Escola.hasMany(CriterioGraduacao, { foreignKey: 'escola_id' });
CriterioGraduacao.belongsTo(Escola, { foreignKey: 'escola_id' });

// Arte Marcial
ArteMarcial.hasMany(Faixa, { foreignKey: 'arte_marcial_id' });
Faixa.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

ArteMarcial.hasMany(CriterioGraduacao, { foreignKey: 'arte_marcial_id' });
CriterioGraduacao.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

// Faixa
Faixa.hasMany(CriterioGraduacao, { foreignKey: 'faixa_id' });
CriterioGraduacao.belongsTo(Faixa, { foreignKey: 'faixa_id' });

// Graduação do Aluno
Usuario.hasMany(GraduacaoAluno, { foreignKey: 'aluno_id' });
GraduacaoAluno.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });
ArteMarcial.hasMany(GraduacaoAluno, { foreignKey: 'arte_marcial_id' });
GraduacaoAluno.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });
Faixa.hasMany(GraduacaoAluno, { foreignKey: 'faixa_id' });
GraduacaoAluno.belongsTo(Faixa, { foreignKey: 'faixa_id' });

// Ocorrências
Usuario.hasMany(Ocorrencia, { foreignKey: 'aluno_id' });
Ocorrencia.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });
Usuario.hasMany(Ocorrencia, { foreignKey: 'professor_id', as: 'OcorrenciasProfessor' });
Ocorrencia.belongsTo(Usuario, { foreignKey: 'professor_id', as: 'Professor' });

// Turma
Escola.hasMany(Turma, { foreignKey: 'escola_id' });
Turma.belongsTo(Escola, { foreignKey: 'escola_id' });

ArteMarcial.hasMany(Turma, { foreignKey: 'arte_marcial_id' });
Turma.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

Usuario.hasMany(Turma, { foreignKey: 'professor_id', as: 'TurmasProfessor' });
Turma.belongsTo(Usuario, { foreignKey: 'professor_id', as: 'Professor' });

// Horário
Turma.hasMany(HorarioTurma, { foreignKey: 'turma_id' });
HorarioTurma.belongsTo(Turma, { foreignKey: 'turma_id' });

Sala.hasMany(HorarioTurma, { foreignKey: 'sala_id' });
HorarioTurma.belongsTo(Sala, { foreignKey: 'sala_id' });

// Aula
Turma.hasMany(Aula, { foreignKey: 'turma_id' });
Aula.belongsTo(Turma, { foreignKey: 'turma_id' });

Sala.hasMany(Aula, { foreignKey: 'sala_id' });
Aula.belongsTo(Sala, { foreignKey: 'sala_id' });

// Chamada
Aula.hasMany(Chamada, { foreignKey: 'aula_id' });
Chamada.belongsTo(Aula, { foreignKey: 'aula_id' });

Usuario.hasMany(Chamada, { foreignKey: 'aluno_id', as: 'ChamadasAluno' });
Chamada.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

// Matrícula
Usuario.hasMany(MatriculaAluno, { foreignKey: 'aluno_id' });
MatriculaAluno.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

Turma.hasMany(MatriculaAluno, { foreignKey: 'turma_id' });
MatriculaAluno.belongsTo(Turma, { foreignKey: 'turma_id' });

Faixa.hasMany(MatriculaAluno, { foreignKey: 'graduacao_atual_faixa_id', as: 'MatriculasFaixa' });
MatriculaAluno.belongsTo(Faixa, { foreignKey: 'graduacao_atual_faixa_id', as: 'FaixaAtual' });

// Financeiro
Usuario.hasMany(Mensalidade, { foreignKey: 'aluno_id' });
Mensalidade.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

PlanoMensalidade.hasMany(Mensalidade, { foreignKey: 'plano_id' });
Mensalidade.belongsTo(PlanoMensalidade, { foreignKey: 'plano_id', as: 'Plano' });

// Taxa de matrícula: fatura avulsa (sem Plano) gerada ao matricular o aluno
// numa turma que tem `taxa_matricula` configurada.
Turma.hasMany(Mensalidade, { foreignKey: 'turma_id' });
Mensalidade.belongsTo(Turma, { foreignKey: 'turma_id' });

Mensalidade.hasMany(Pagamento, { foreignKey: 'mensalidade_id' });
Pagamento.belongsTo(Mensalidade, { foreignKey: 'mensalidade_id' });

Escola.hasMany(AssinaturaAluno, { foreignKey: 'escola_id' });
AssinaturaAluno.belongsTo(Escola, { foreignKey: 'escola_id' });

Usuario.hasMany(AssinaturaAluno, { foreignKey: 'aluno_id' });
AssinaturaAluno.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

PlanoMensalidade.hasMany(AssinaturaAluno, { foreignKey: 'plano_id' });
AssinaturaAluno.belongsTo(PlanoMensalidade, { foreignKey: 'plano_id', as: 'Plano' });

AssinaturaAluno.hasMany(Mensalidade, { foreignKey: 'assinatura_id' });
Mensalidade.belongsTo(AssinaturaAluno, { foreignKey: 'assinatura_id', as: 'Assinatura' });

// Módulo de Exame de Faixa — o roteiro (fases/critérios) é editado direto
// na tela do Exame enquanto ele está em "planejamento"; ao criar um exame
// novo, copia o roteiro do exame mais recente da mesma arte marcial (se
// existir) como ponto de partida — sem tabela de template separada.
Escola.hasMany(Exame, { foreignKey: 'escola_id' });
Exame.belongsTo(Escola, { foreignKey: 'escola_id' });
ArteMarcial.hasMany(Exame, { foreignKey: 'arte_marcial_id' });
Exame.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

Exame.hasMany(FaseExame, { foreignKey: 'exame_id' });
FaseExame.belongsTo(Exame, { foreignKey: 'exame_id' });

FaseExame.hasMany(CriterioExame, { foreignKey: 'fase_exame_id' });
CriterioExame.belongsTo(FaseExame, { foreignKey: 'fase_exame_id' });

CriterioExame.hasMany(CriterioExameFaixa, { foreignKey: 'criterio_exame_id' });
CriterioExameFaixa.belongsTo(CriterioExame, { foreignKey: 'criterio_exame_id' });

Faixa.hasMany(CriterioExameFaixa, { foreignKey: 'faixa_id' });
CriterioExameFaixa.belongsTo(Faixa, { foreignKey: 'faixa_id' });

Exame.hasMany(ExameParticipante, { foreignKey: 'exame_id' });
ExameParticipante.belongsTo(Exame, { foreignKey: 'exame_id' });
Usuario.hasMany(ExameParticipante, { foreignKey: 'aluno_id' });
ExameParticipante.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });
Faixa.hasMany(ExameParticipante, { foreignKey: 'faixa_atual_id', as: 'ParticipantesFaixaAtual' });
ExameParticipante.belongsTo(Faixa, { foreignKey: 'faixa_atual_id', as: 'FaixaAtual' });
Faixa.hasMany(ExameParticipante, { foreignKey: 'faixa_pretendida_id', as: 'ParticipantesFaixaPretendida' });
ExameParticipante.belongsTo(Faixa, { foreignKey: 'faixa_pretendida_id', as: 'FaixaPretendida' });

Exame.hasMany(AvaliadorExame, { foreignKey: 'exame_id' });
AvaliadorExame.belongsTo(Exame, { foreignKey: 'exame_id' });

Exame.hasMany(AvaliacaoAluno, { foreignKey: 'exame_id' });
AvaliacaoAluno.belongsTo(Exame, { foreignKey: 'exame_id' });
FaseExame.hasMany(AvaliacaoAluno, { foreignKey: 'fase_exame_id' });
AvaliacaoAluno.belongsTo(FaseExame, { foreignKey: 'fase_exame_id' });
ExameParticipante.hasMany(AvaliacaoAluno, { foreignKey: 'exame_participante_id' });
AvaliacaoAluno.belongsTo(ExameParticipante, { foreignKey: 'exame_participante_id' });
AvaliadorExame.hasMany(AvaliacaoAluno, { foreignKey: 'avaliador_id' });
AvaliacaoAluno.belongsTo(AvaliadorExame, { foreignKey: 'avaliador_id', as: 'Avaliador' });

AvaliacaoAluno.hasMany(RespostaCriterio, { foreignKey: 'avaliacao_id' });
RespostaCriterio.belongsTo(AvaliacaoAluno, { foreignKey: 'avaliacao_id' });
CriterioExame.hasMany(RespostaCriterio, { foreignKey: 'criterio_exame_id' });
RespostaCriterio.belongsTo(CriterioExame, { foreignKey: 'criterio_exame_id' });

// Exame → Graduação (rastreabilidade da nota quando a graduação é confirmada)
ExameParticipante.hasOne(GraduacaoAluno, { foreignKey: 'exame_participante_id' });
GraduacaoAluno.belongsTo(ExameParticipante, { foreignKey: 'exame_participante_id' });

// Conquistas (histórico de resultados em competições)
Escola.hasMany(Competicao, { foreignKey: 'escola_id' });
Competicao.belongsTo(Escola, { foreignKey: 'escola_id' });

Competicao.hasMany(Conquista, { foreignKey: 'competicao_id' });
Conquista.belongsTo(Competicao, { foreignKey: 'competicao_id' });

Usuario.hasMany(Conquista, { foreignKey: 'aluno_id' });
Conquista.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

ArteMarcial.hasMany(Conquista, { foreignKey: 'arte_marcial_id' });
Conquista.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

Faixa.hasMany(Conquista, { foreignKey: 'faixa_id' });
Conquista.belongsTo(Faixa, { foreignKey: 'faixa_id' });

// Incentivo ao Esporte (Lei/Programa Municipal de Incentivo ao Esporte)
Escola.hasMany(ParticipanteIncentivo, { foreignKey: 'escola_id' });
ParticipanteIncentivo.belongsTo(Escola, { foreignKey: 'escola_id' });

// Nullable: participante pode ser aluno matriculado (vincula) ou atleta/
// técnico avulso (aluno_id null) — ver comentário no model.
Usuario.hasMany(ParticipanteIncentivo, { foreignKey: 'aluno_id' });
ParticipanteIncentivo.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno' });

ArteMarcial.hasMany(ParticipanteIncentivo, { foreignKey: 'arte_marcial_id' });
ParticipanteIncentivo.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id' });

// Atleta → Técnico responsável (auto-associação, alimenta Anexos XI/XII).
ParticipanteIncentivo.hasMany(ParticipanteIncentivo, { foreignKey: 'tecnico_responsavel_id', as: 'AtletasSobResponsabilidade' });
ParticipanteIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'tecnico_responsavel_id', as: 'TecnicoResponsavel' });

ParticipanteIncentivo.hasMany(DocumentoIncentivo, { foreignKey: 'participante_id' });
DocumentoIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });

ParticipanteIncentivo.hasMany(ContrapartidaIncentivo, { foreignKey: 'participante_id' });
ContrapartidaIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });

ParticipanteIncentivo.hasMany(DespesaIncentivo, { foreignKey: 'participante_id' });
DespesaIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });

// Login/senha do Sistema Incentivo online — 1 por participante, senha cifrada.
ParticipanteIncentivo.hasOne(CredencialIncentivo, { foreignKey: 'participante_id' });
CredencialIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });

// Vínculo federativo → cadastro de entidades (federação/associação).
EntidadeFederativa.hasMany(ParticipanteIncentivo, { foreignKey: 'entidade_federativa_id' });
ParticipanteIncentivo.belongsTo(EntidadeFederativa, { foreignKey: 'entidade_federativa_id' });

// Esporte/modalidade (cadastro próprio do módulo, não ArteMarcial).
EsporteIncentivo.hasMany(ParticipanteIncentivo, { foreignKey: 'esporte_id' });
ParticipanteIncentivo.belongsTo(EsporteIncentivo, { foreignKey: 'esporte_id', as: 'Esporte' });

// Formulário do projeto (prefeitura): objetivos, competições previstas,
// locais de treino.
ParticipanteIncentivo.hasMany(ObjetivoIncentivo, { foreignKey: 'participante_id' });
ObjetivoIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });
// RESTRICT: apagar competição nunca leva objetivo/previsão junto.
ObjetivoIncentivo.belongsTo(Competicao, { foreignKey: 'competicao_id', onDelete: 'RESTRICT' });
ParticipanteIncentivo.hasMany(CompeticaoPrevistaIncentivo, { foreignKey: 'participante_id' });
CompeticaoPrevistaIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });
CompeticaoPrevistaIncentivo.belongsTo(Competicao, { foreignKey: 'competicao_id', onDelete: 'RESTRICT' });
ParticipanteIncentivo.hasMany(LocalTreinoIncentivo, { foreignKey: 'participante_id' });
LocalTreinoIncentivo.belongsTo(ParticipanteIncentivo, { foreignKey: 'participante_id' });
LocalTreinoIncentivo.belongsTo(LocalTreino, { foreignKey: 'local_id', as: 'Local', onDelete: 'RESTRICT' });
LocalTreino.hasMany(LocalTreinoIncentivo, { foreignKey: 'local_id' });

// Evolução Infantil — RESTRICT explícito: sem ele o Sequelize cria FK
// não-nula com ON DELETE CASCADE, e apagar aluno/turma levaria as fichas.
FichaEvolucaoInfantil.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno', onDelete: 'RESTRICT' });
FichaEvolucaoInfantil.belongsTo(Usuario, { foreignKey: 'professor_id', as: 'Professor', onDelete: 'RESTRICT' });
FichaEvolucaoInfantil.belongsTo(Turma, { foreignKey: 'turma_id', onDelete: 'RESTRICT' });

// Bolsas já recebidas (acompanhamento de gastos/prestação de contas).
// RESTRICT: apagar bolsa nunca leva os gastos comprovados junto.
BolsaIncentivo.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno', onDelete: 'SET NULL' });
BolsaIncentivo.hasMany(DespesaBolsaIncentivo, { foreignKey: 'bolsa_id', as: 'Despesas', onDelete: 'RESTRICT' });
DespesaBolsaIncentivo.belongsTo(BolsaIncentivo, { foreignKey: 'bolsa_id', onDelete: 'RESTRICT' });
BolsaIncentivo.hasMany(DivulgacaoBolsaIncentivo, { foreignKey: 'bolsa_id', as: 'Divulgacoes', onDelete: 'RESTRICT' });
DivulgacaoBolsaIncentivo.belongsTo(BolsaIncentivo, { foreignKey: 'bolsa_id', onDelete: 'RESTRICT' });

// Indicação ao próximo exame de faixa (sinalizada na tela do aluno).
// constraints: false — sem FK no banco, então nada de ON DELETE CASCADE
// implícito; a indicação é só um marcador e nunca leva dados junto.
IndicacaoExame.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno', constraints: false });
IndicacaoExame.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id', constraints: false });
IndicacaoExame.belongsTo(Faixa, { foreignKey: 'faixa_atual_id', as: 'FaixaAtual', constraints: false });
IndicacaoExame.belongsTo(Faixa, { foreignKey: 'faixa_pretendida_id', as: 'FaixaPretendida', constraints: false });

// Gestão do Exame. constraints: false pelo mesmo motivo da indicação: nada
// de ON DELETE CASCADE implícito (pagamento nunca some junto com candidato).
ExameParticipante.belongsTo(IndicacaoExame, { foreignKey: 'indicacao_exame_id', as: 'Indicacao', constraints: false });
ExameParticipante.belongsTo(Turma, { foreignKey: 'turma_id', as: 'Turma', constraints: false });
ExameParticipante.hasMany(ExamePagamento, { foreignKey: 'exame_participante_id', as: 'Pagamentos', constraints: false });
ExamePagamento.belongsTo(ExameParticipante, { foreignKey: 'exame_participante_id', as: 'Participante', constraints: false });
ExamePagamento.belongsTo(Usuario, { foreignKey: 'registrado_por', as: 'RegistradoPor', constraints: false });
ExameParticipante.hasOne(ExamePedidoFaixa, { foreignKey: 'exame_participante_id', as: 'PedidoFaixa', constraints: false });
ExamePedidoFaixa.belongsTo(Faixa, { foreignKey: 'faixa_id', constraints: false });
ExameHistorico.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'Usuario', constraints: false });

// Módulo Pedagógico (conteúdo técnico das aulas). Apagar a aula leva só a
// lista de técnicas dela (como já leva as Chamadas); técnica usada em aula
// não pode ser apagada (RESTRICT) — o controller desativa.
Tecnica.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id', onDelete: 'RESTRICT' });
TecnicaFaixa.belongsTo(Tecnica, { foreignKey: 'tecnica_id', onDelete: 'CASCADE' });
TecnicaFaixa.belongsTo(Faixa, { foreignKey: 'faixa_id', onDelete: 'CASCADE' });
BlocoTecnica.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id', onDelete: 'RESTRICT' });
BlocoTecnica.belongsTo(Faixa, { foreignKey: 'faixa_id', onDelete: 'SET NULL' });
BlocoTecnicaItem.belongsTo(BlocoTecnica, { foreignKey: 'bloco_id', onDelete: 'CASCADE' });
BlocoTecnicaItem.belongsTo(Tecnica, { foreignKey: 'tecnica_id', onDelete: 'CASCADE' });
AulaTecnica.belongsTo(Aula, { foreignKey: 'aula_id', onDelete: 'CASCADE' });
AulaTecnica.belongsTo(Tecnica, { foreignKey: 'tecnica_id', onDelete: 'RESTRICT' });
CicloPedagogico.belongsTo(ArteMarcial, { foreignKey: 'arte_marcial_id', onDelete: 'CASCADE' });

// Instituições parceiras e divisão da mensalidade. constraints: false: nada
// de ON DELETE CASCADE implícito em dado financeiro (instituição só desativa).
Instituicao.hasMany(PlanoMensalidade, { foreignKey: 'instituicao_id', constraints: false });
PlanoMensalidade.belongsTo(Instituicao, { foreignKey: 'instituicao_id', as: 'Instituicao', constraints: false });
AssinaturaAluno.belongsTo(Instituicao, { foreignKey: 'instituicao_id', as: 'Instituicao', constraints: false });
Mensalidade.belongsTo(Instituicao, { foreignKey: 'instituicao_id', as: 'Instituicao', constraints: false });
AssinaturaAluno.hasMany(AssinaturaValor, { foreignKey: 'assinatura_id', as: 'Valores', constraints: false });
AssinaturaValor.belongsTo(AssinaturaAluno, { foreignKey: 'assinatura_id', constraints: false });
LoteRecebimento.belongsTo(Instituicao, { foreignKey: 'instituicao_id', as: 'Instituicao', constraints: false });
LoteRecebimento.belongsTo(Usuario, { foreignKey: 'registrado_por', as: 'RegistradoPor', constraints: false });
LoteRecebimento.belongsTo(Usuario, { foreignKey: 'desfeito_por', as: 'DesfeitoPor', constraints: false });
LoteRecebimento.hasMany(Pagamento, { foreignKey: 'lote_id', as: 'Pagamentos', constraints: false });
Pagamento.belongsTo(LoteRecebimento, { foreignKey: 'lote_id', as: 'Lote', constraints: false });
DemonstrativoRelacao.belongsTo(Usuario, { foreignKey: 'aluno_id', as: 'Aluno', constraints: false });
Repasse.belongsTo(Instituicao, { foreignKey: 'instituicao_id', as: 'Instituicao', constraints: false });
Repasse.belongsTo(Usuario, { foreignKey: 'registrado_por', as: 'RegistradoPor', constraints: false });
Repasse.belongsTo(Usuario, { foreignKey: 'desfeito_por', as: 'DesfeitoPor', constraints: false });
Repasse.hasMany(Pagamento, { foreignKey: 'repasse_id', as: 'Pagamentos', constraints: false });
Pagamento.belongsTo(Repasse, { foreignKey: 'repasse_id', as: 'Repasse', constraints: false });

module.exports = {
  Escola, Usuario, ArteMarcial, Faixa, CriterioGraduacao,
  GraduacaoAluno, Ocorrencia,
  Turma, Sala, HorarioTurma, Aula, Chamada, MatriculaAluno,
  PlanoMensalidade, AssinaturaAluno, Mensalidade, Pagamento,
  Exame, FaseExame, CriterioExame, CriterioExameFaixa,
  ExameParticipante, AvaliadorExame, AvaliacaoAluno, RespostaCriterio,
  Competicao, Conquista,
  ParticipanteIncentivo, DocumentoIncentivo, ContrapartidaIncentivo, DespesaIncentivo,
  BolsaIncentivo, DespesaBolsaIncentivo, DivulgacaoBolsaIncentivo, ReciboOnline,
  CredencialIncentivo, EntidadeFederativa, EsporteIncentivo,
  ObjetivoIncentivo, CompeticaoPrevistaIncentivo, LocalTreinoIncentivo, LocalTreino,
  FichaEvolucaoInfantil, IndicacaoExame,
  ExamePagamento, ExamePedidoFaixa, ExameHistorico,
  Tecnica, TecnicaFaixa, BlocoTecnica, BlocoTecnicaItem, AulaTecnica, CicloPedagogico,
  Instituicao, AssinaturaValor, LoteRecebimento, DemonstrativoRelacao, Repasse,
};
