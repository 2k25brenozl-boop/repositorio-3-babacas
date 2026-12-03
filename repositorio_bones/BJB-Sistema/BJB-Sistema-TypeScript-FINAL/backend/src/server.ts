import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import db from './database/database';
import { autenticar } from './middleware/auth';

if (!process.env.JWT_SECRET) {
  console.warn('AVISO: configure JWT_SECRET no arquivo .env antes de publicar.');
  process.env.JWT_SECRET = 'dev-only-change-this-secret';
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', '..', 'frontend')));

const tabelasPermitidas = ['produtos', 'funcionarios', 'fornecedores', 'pedidos', 'producao'] as const;
type Tabela = typeof tabelasPermitidas[number];
const obterTabela = (valor: string): Tabela | null => tabelasPermitidas.includes(valor as Tabela) ? valor as Tabela : null;

const campos: Record<Tabela, string[]> = {
  produtos: ['nome', 'modelo', 'cor', 'tamanho', 'preco', 'quantidade', 'estoque_minimo', 'descricao'],
  funcionarios: ['nome', 'cargo', 'email', 'telefone', 'cpf', 'data_nascimento', 'endereco', 'status'],
  fornecedores: ['nome', 'cnpj', 'contato', 'email', 'telefone', 'endereco', 'status'],
  pedidos: ['cliente', 'produto_id', 'quantidade', 'valor_total', 'data_pedido', 'previsao_entrega', 'status', 'observacoes'],
  producao: ['produto_id', 'quantidade', 'etapa', 'responsavel', 'prazo', 'status']
};

app.get('/api/health', (_req: Request, res: Response) => res.json({ status: 'ok', sistema: 'BJB', linguagem: 'TypeScript' }));

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, senha } = req.body ?? {};
  if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha.' });
  const usuario: any = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(String(email).toLowerCase().trim());
  if (!usuario || !bcrypt.compareSync(String(senha), usuario.senha_hash)) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
  }
  const payload = { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel };
  const token = jwt.sign(payload, process.env.JWT_SECRET as string, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' } as jwt.SignOptions);
  return res.json({ token, usuario: payload });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const { nome, email, senha } = req.body ?? {};
  if (!nome || !email || !senha || String(senha).length < 8) {
    return res.status(400).json({ erro: 'Informe nome, e-mail e senha com pelo menos 8 caracteres.' });
  }
  try {
    const hash = bcrypt.hashSync(String(senha), 10);
    const result = db.prepare('INSERT INTO usuarios (nome,email,senha_hash) VALUES (?,?,?)')
      .run(String(nome).trim(), String(email).toLowerCase().trim(), hash);
    return res.status(201).json({ id: Number(result.lastInsertRowid), nome: String(nome).trim(), email: String(email).toLowerCase().trim(), papel: 'colaborador' });
  } catch {
    return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
  }
});

app.get('/api/auth/me', autenticar, (req: Request, res: Response) => res.json({ usuario: req.usuario }));

app.get('/api/dashboard', autenticar, (_req: Request, res: Response) => {
  const contar = (tabela: Tabela) => (db.prepare(`SELECT COUNT(*) AS total FROM ${tabela}`).get() as any).total;
  const estoque = (db.prepare('SELECT COALESCE(SUM(quantidade),0) AS total FROM produtos').get() as any).total;
  const estoqueBaixo = (db.prepare('SELECT COUNT(*) AS total FROM produtos WHERE quantidade <= estoque_minimo').get() as any).total;
  const recentes = db.prepare('SELECT p.*, pr.nome AS produto_nome FROM pedidos p LEFT JOIN produtos pr ON pr.id=p.produto_id ORDER BY p.id DESC LIMIT 5').all();
  return res.json({ indicadores: { produtos: contar('produtos'), estoque, pedidos: contar('pedidos'), funcionarios: contar('funcionarios'), producao: contar('producao'), estoque_baixo: estoqueBaixo }, pedidos_recentes: recentes });
});

app.get('/api/:tabela', autenticar, (req: Request, res: Response) => {
  const tabela = obterTabela(req.params.tabela);
  if (!tabela) return res.status(404).json({ erro: 'Recurso não encontrado.' });
  return res.json(db.prepare(`SELECT * FROM ${tabela} ORDER BY id DESC`).all());
});

app.post('/api/:tabela', autenticar, (req: Request, res: Response) => {
  const tabela = obterTabela(req.params.tabela);
  if (!tabela) return res.status(404).json({ erro: 'Recurso não encontrado.' });
  const chaves = campos[tabela].filter((campo) => req.body?.[campo] !== undefined);
  if (!chaves.length) return res.status(400).json({ erro: 'Nenhum campo válido informado.' });
  if (['produtos', 'funcionarios', 'fornecedores'].includes(tabela) && !req.body.nome) return res.status(400).json({ erro: 'O campo nome é obrigatório.' });
  if (tabela === 'pedidos' && !req.body.cliente) return res.status(400).json({ erro: 'Informe o cliente.' });
  if (tabela === 'producao' && (!req.body.quantidade || !req.body.produto_id)) return res.status(400).json({ erro: 'Informe produto e quantidade.' });
  try {
    const sql = `INSERT INTO ${tabela} (${chaves.join(',')}) VALUES (${chaves.map(() => '?').join(',')})`;
    const result = db.prepare(sql).run(...chaves.map((campo) => req.body[campo]));
    const item: any = db.prepare(`SELECT * FROM ${tabela} WHERE id=?`).get(result.lastInsertRowid);
    if (tabela === 'pedidos' && item.produto_id) {
      const produto: any = db.prepare('SELECT quantidade FROM produtos WHERE id=?').get(item.produto_id);
      if (!produto || produto.quantidade < item.quantidade) {
        db.prepare('DELETE FROM pedidos WHERE id=?').run(item.id);
        return res.status(400).json({ erro: 'Estoque insuficiente para atender ao pedido.' });
      }
      db.prepare('UPDATE produtos SET quantidade=quantidade-? WHERE id=?').run(item.quantidade, item.produto_id);
    }
    return res.status(201).json(item);
  } catch (erro) {
    return res.status(400).json({ erro: 'Não foi possível criar o registro.', detalhe: (erro as Error).message });
  }
});

app.put('/api/:tabela/:id', autenticar, (req: Request, res: Response) => {
  const tabela = obterTabela(req.params.tabela);
  if (!tabela) return res.status(404).json({ erro: 'Recurso não encontrado.' });
  const chaves = campos[tabela].filter((campo) => req.body?.[campo] !== undefined);
  if (!chaves.length) return res.status(400).json({ erro: 'Nenhum campo válido informado.' });
  try {
    const resultado = db.prepare(`UPDATE ${tabela} SET ${chaves.map((campo) => `${campo}=?`).join(',')} WHERE id=?`)
      .run(...chaves.map((campo) => req.body[campo]), Number(req.params.id));
    if (!resultado.changes) return res.status(404).json({ erro: 'Registro não encontrado.' });
    return res.json(db.prepare(`SELECT * FROM ${tabela} WHERE id=?`).get(Number(req.params.id)));
  } catch (erro) {
    return res.status(400).json({ erro: 'Não foi possível atualizar.', detalhe: (erro as Error).message });
  }
});

app.delete('/api/:tabela/:id', autenticar, (req: Request, res: Response) => {
  const tabela = obterTabela(req.params.tabela);
  if (!tabela) return res.status(404).json({ erro: 'Recurso não encontrado.' });
  const resultado = db.prepare(`DELETE FROM ${tabela} WHERE id=?`).run(Number(req.params.id));
  if (!resultado.changes) return res.status(404).json({ erro: 'Registro não encontrado.' });
  return res.json({ mensagem: 'Registro excluído com sucesso.' });
});

app.post('/api/estoque/movimentacoes', autenticar, (req: Request, res: Response) => {
  const { produto_id, tipo, quantidade, motivo } = req.body ?? {};
  const qtd = Number(quantidade);
  if (!produto_id || !['entrada', 'saida'].includes(tipo) || !Number.isInteger(qtd) || qtd <= 0) {
    return res.status(400).json({ erro: 'Dados de movimentação inválidos.' });
  }
  const produto: any = db.prepare('SELECT * FROM produtos WHERE id=?').get(Number(produto_id));
  if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
  if (tipo === 'saida' && produto.quantidade < qtd) return res.status(400).json({ erro: 'Estoque insuficiente.' });
  const transacao = db.transaction(() => {
    db.prepare('UPDATE produtos SET quantidade=quantidade+? WHERE id=?').run(tipo === 'entrada' ? qtd : -qtd, Number(produto_id));
    return db.prepare('INSERT INTO movimentacoes (produto_id,tipo,quantidade,motivo) VALUES (?,?,?,?)')
      .run(Number(produto_id), tipo, qtd, motivo || '');
  });
  const resultado = transacao();
  return res.status(201).json({ id: Number(resultado.lastInsertRowid), mensagem: 'Movimentação registrada.' });
});

app.get('/api/estoque/movimentacoes', autenticar, (_req: Request, res: Response) => {
  return res.json(db.prepare('SELECT m.*,p.nome AS produto_nome FROM movimentacoes m JOIN produtos p ON p.id=m.produto_id ORDER BY m.id DESC').all());
});

app.get('*', (_req: Request, res: Response) => res.sendFile(path.join(__dirname, '..', '..', 'frontend', 'index.html')));
const porta = Number(process.env.PORT || 3000);
app.listen(porta, () => console.log(`BJB rodando em http://localhost:${porta}`));
