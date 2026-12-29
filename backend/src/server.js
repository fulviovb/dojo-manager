const app = require('./app');
const sequelize = require('./config/database');
require('./models/index'); // carrega todos os models e associações
require('dotenv').config();

const PORT = process.env.PORT || 5000;

// O banco pode ainda estar subindo (ex.: todos os containers reiniciados
// juntos): tenta conectar de novo antes de desistir, em vez de cair na hora.
const TENTATIVAS = 30;
const ESPERA_MS = 3000;
async function conectarComRetentativa() {
  for (let i = 1; ; i++) {
    try {
      await sequelize.authenticate();
      return;
    } catch (error) {
      if (i >= TENTATIVAS) throw error;
      console.log(`… banco indisponível (${error.parent?.code || error.name}), nova tentativa ${i + 1}/${TENTATIVAS} em ${ESPERA_MS / 1000}s`);
      await new Promise((r) => setTimeout(r, ESPERA_MS));
    }
  }
}

const startServer = async () => {
  try {
    await conectarComRetentativa();
    console.log('✓ Banco de dados conectado');

    await sequelize.sync({ alter: false });
    console.log('✓ Models sincronizados');

    app.listen(PORT, () => {
      console.log(`✓ Server rodando em http://localhost:${PORT}`);
      console.log(`✓ API Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error('Erro ao iniciar servidor:', error);
    process.exit(1);
  }
};

startServer();
