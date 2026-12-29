const express = require('express');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.get('/api/health', (req, res) => res.json({ status: '✅ Servidor rodando' }));

// Auth
app.use('/api/auth', require('./routes/autenticacao'));

// Cadastros
app.use('/api/escolas', require('./routes/escolas'));
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/artes-marciais', require('./routes/artesMarciais'));
app.use('/api/faixas', require('./routes/faixas'));
app.use('/api/criterios-graduacao', require('./routes/criteriosGraduacao'));
app.use('/api/turmas', require('./routes/turmas'));
app.use('/api/salas', require('./routes/salas'));
app.use('/api/horarios', require('./routes/horarios'));

// Operacional
app.use('/api/aulas', require('./routes/aulas'));
app.use('/api/checkin', require('./routes/checkin'));   // público, sem JWT
app.use('/api/chamadas', require('./routes/chamadas'));
app.use('/api/treinos-extras', require('./routes/treinosExtras'));
app.use('/api/matriculas', require('./routes/matriculas'));

// Financeiro
app.use('/api/planos', require('./routes/planos'));
app.use('/api/assinaturas', require('./routes/assinaturas'));
app.use('/api/mensalidades', require('./routes/mensalidades'));
app.use('/api/pagamentos', require('./routes/pagamentos'));
app.use('/api/financeiro', require('./routes/financeiro'));
app.use('/api/instituicoes', require('./routes/instituicoes'));
app.use('/api/lotes-recebimento', require('./routes/lotesRecebimento'));
app.use('/api/repasses', require('./routes/repasses'));
app.use('/api/integracoes/financas', require('./routes/integracaoFinancas')); // chave própria, sem JWT

// Graduações e Ocorrências
app.use('/api/graduacoes', require('./routes/graduacoes'));
app.use('/api/indicacoes-exame', require('./routes/indicacoesExame'));
app.use('/api/ocorrencias', require('./routes/ocorrencias'));

// Conquistas (histórico de resultados em competições)
app.use('/api/conquistas', require('./routes/conquistas'));

// Pedagógico (técnicas dadas nas aulas, blocos e dashboard de vieses/lacunas)
app.use('/api/pedagogico', require('./routes/pedagogico'));

// Evolução Infantil (Fichas de Evolução do Aluno — Karatê Infantil)
app.use('/api/evolucao-infantil', require('./routes/evolucaoInfantil'));

// Incentivo ao Esporte (Lei/Programa Municipal de Incentivo ao Esporte)
app.use('/api/incentivo-esporte', require('./routes/incentivoEsporte'));

// Módulo de Exame de Faixa
app.use('/api/exames', require('./routes/exames'));
app.use('/api/avaliacao-publica', require('./routes/avaliacaoPublica'));  // público, sem JWT no login

// Dashboard
app.use('/api/dashboard', require('./routes/dashboard'));

// Relatórios
app.use('/api/relatorios', require('./routes/relatorios'));

// Check-in online (módulo satélite, hospedagem separada — ver checkin-online/)
app.use('/api/checkin-online', require('./routes/checkinOnline'));

// Recibos de terceiros validados no satélite recibos-online (só leitura)
app.use('/api/recibos-online', require('./routes/recibosOnline'));

// Ticket curto para downloads grandes direto pelo navegador
app.use('/api/downloads', require('./routes/downloads'));

module.exports = app;
