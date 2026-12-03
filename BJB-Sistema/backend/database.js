const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const dir = path.join(__dirname, 'database');
fs.mkdirSync(dir, { recursive: true });
const db = new Database(path.join(dir, 'bjb.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 nome TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 senha_hash TEXT NOT NULL,
 papel TEXT NOT NULL DEFAULT 'colaborador',
 criado_em TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS produtos (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 nome TEXT NOT NULL, modelo TEXT, cor TEXT, tamanho TEXT,
 preco REAL NOT NULL DEFAULT 0, quantidade INTEGER NOT NULL DEFAULT 0,
 estoque_minimo INTEGER NOT NULL DEFAULT 10, descricao TEXT,
 criado_em TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS funcionarios (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 nome TEXT NOT NULL, cargo TEXT, email TEXT, telefone TEXT,
 cpf TEXT, data_nascimento TEXT, endereco TEXT,
 status TEXT DEFAULT 'Ativo', criado_em TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS fornecedores (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 nome TEXT NOT NULL, cnpj TEXT, contato TEXT, email TEXT,
 telefone TEXT, endereco TEXT, status TEXT DEFAULT 'Ativo',
 criado_em TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS pedidos (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 cliente TEXT NOT NULL, produto_id INTEGER,
 quantidade INTEGER NOT NULL DEFAULT 1, valor_total REAL NOT NULL DEFAULT 0,
 data_pedido TEXT DEFAULT CURRENT_DATE, previsao_entrega TEXT,
 status TEXT DEFAULT 'Recebido', observacoes TEXT,
 FOREIGN KEY(produto_id) REFERENCES produtos(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS producao (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 produto_id INTEGER, quantidade INTEGER NOT NULL,
 etapa TEXT DEFAULT 'Corte', responsavel TEXT,
 prazo TEXT, status TEXT DEFAULT 'Em andamento',
 FOREIGN KEY(produto_id) REFERENCES produtos(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS movimentacoes (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 produto_id INTEGER NOT NULL, tipo TEXT NOT NULL,
 quantidade INTEGER NOT NULL, motivo TEXT,
 criado_em TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(produto_id) REFERENCES produtos(id) ON DELETE CASCADE
);
`);

const adminEmail = process.env.ADMIN_EMAIL || 'admin@bjb.com';
const adminPassword = process.env.ADMIN_PASSWORD || 'Bjb@12345';
const exists = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(adminEmail);
if (!exists) {
  const hash = bcrypt.hashSync(adminPassword, 10);
  db.prepare('INSERT INTO usuarios (nome,email,senha_hash,papel) VALUES (?,?,?,?)')
    .run('Administrador BJB', adminEmail, hash, 'admin');
}
module.exports = db;
