// Armazenamento em arquivo, sem banco. `data/db.json` guarda o estado
// (usuários, convites, assinaturas, recibos) e é regravado de forma atômica
// (arquivo temporário + rename). `data/auditoria.log` é append-only: um
// evento JSON por linha, nunca reescrito — é a trilha de quem fez o quê.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const AUDITORIA_PATH = path.join(DATA_DIR, 'auditoria.log');

fs.mkdirSync(DATA_DIR, { recursive: true });

const VAZIO = () => ({ usuarios: [], convites: [], assinaturas: [], recibos: [] });

function ler() {
  if (!fs.existsSync(DB_PATH)) return VAZIO();
  return { ...VAZIO(), ...JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) };
}

function gravar(db) {
  const tmp = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

// Todas as escritas passam por aqui: lê, altera, grava. O servidor é um
// processo só (Node single-thread) e `fn` é síncrona, então não há corrida.
function alterar(fn) {
  const db = ler();
  const resultado = fn(db);
  gravar(db);
  return resultado;
}

function auditar(evento) {
  fs.appendFileSync(AUDITORIA_PATH, JSON.stringify({ em: new Date().toISOString(), ...evento }) + '\n');
}

module.exports = { ler, alterar, auditar, DATA_DIR };
