require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./database');
const auth = require('./middleware/auth');

if (!process.env.JWT_SECRET) {
  console.warn('AVISO: defina JWT_SECRET no arquivo .env antes de publicar.');
  process.env.JWT_SECRET = 'dev-only-change-this-secret';
}
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const allowed = new Set(['produtos','funcionarios','fornecedores','pedidos','producao']);
const getTable = (table) => allowed.has(table) ? table : null;

app.get('/api/health', (req,res) => res.json({ status:'ok', sistema:'BJB' }));

app.post('/api/auth/login', (req,res) => {
  const { email, senha } = req.body || {};
  if (!email || !senha) return res.status(400).json({ erro:'Informe e-mail e senha.' });
  const user = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(String(email).toLowerCase().trim());
  if (!user || !bcrypt.compareSync(senha, user.senha_hash)) return res.status(401).json({ erro:'E-mail ou senha incorretos.' });
  const token = jwt.sign({ id:user.id, nome:user.nome, email:user.email, papel:user.papel }, process.env.JWT_SECRET, { expiresIn:process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ token, usuario:{ id:user.id, nome:user.nome, email:user.email, papel:user.papel } });
});

app.post('/api/auth/register', (req,res) => {
  const { nome,email,senha } = req.body || {};
  if (!nome || !email || !senha || senha.length < 8) return res.status(400).json({ erro:'Informe nome, e-mail e senha com pelo menos 8 caracteres.' });
  try {
    const hash = bcrypt.hashSync(senha,10);
    const result = db.prepare('INSERT INTO usuarios (nome,email,senha_hash) VALUES (?,?,?)').run(nome.trim(),email.toLowerCase().trim(),hash);
    res.status(201).json({ id:result.lastInsertRowid,nome,email,papel:'colaborador' });
  } catch { res.status(409).json({ erro:'Este e-mail já está cadastrado.' }); }
});

app.get('/api/auth/me', auth, (req,res) => res.json({ usuario:req.usuario }));
app.get('/api/dashboard', auth, (req,res) => {
  const count = t => db.prepare(`SELECT COUNT(*) AS total FROM ${t}`).get().total;
  const stock = db.prepare('SELECT COALESCE(SUM(quantidade),0) AS total FROM produtos').get().total;
  const low = db.prepare('SELECT COUNT(*) AS total FROM produtos WHERE quantidade <= estoque_minimo').get().total;
  const recent = db.prepare(`SELECT p.*, pr.nome AS produto_nome FROM pedidos p LEFT JOIN produtos pr ON pr.id=p.produto_id ORDER BY p.id DESC LIMIT 5`).all();
  res.json({ indicadores:{ produtos:count('produtos'), estoque:stock, pedidos:count('pedidos'), funcionarios:count('funcionarios'), producao:count('producao'), estoque_baixo:low }, pedidos_recentes:recent });
});

app.get('/api/:table', auth, (req,res) => {
  const table = getTable(req.params.table);
  if (!table) return res.status(404).json({ erro:'Recurso não encontrado.' });
  const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id DESC`).all();
  res.json(rows);
});

const fields = {
 produtos:['nome','modelo','cor','tamanho','preco','quantidade','estoque_minimo','descricao'],
 funcionarios:['nome','cargo','email','telefone','cpf','data_nascimento','endereco','status'],
 fornecedores:['nome','cnpj','contato','email','telefone','endereco','status'],
 pedidos:['cliente','produto_id','quantidade','valor_total','data_pedido','previsao_entrega','status','observacoes'],
 producao:['produto_id','quantidade','etapa','responsavel','prazo','status']
};
app.post('/api/:table', auth, (req,res) => {
 const table=getTable(req.params.table); if(!table) return res.status(404).json({erro:'Recurso não encontrado.'});
 const keys=fields[table].filter(k=>req.body[k]!==undefined);
 if(!keys.length) return res.status(400).json({erro:'Nenhum campo válido informado.'});
 if(['produtos','funcionarios','fornecedores'].includes(table) && !req.body.nome) return res.status(400).json({erro:'O campo nome é obrigatório.'});
 if(table==='pedidos' && !req.body.cliente) return res.status(400).json({erro:'Informe o cliente.'});
 if(table==='producao' && (!req.body.quantidade || !req.body.produto_id)) return res.status(400).json({erro:'Informe produto e quantidade.'});
 const sql=`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`;
 try {
   const result=db.prepare(sql).run(...keys.map(k=>req.body[k]));
   const item=db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(result.lastInsertRowid);
   if(table==='pedidos' && item.produto_id) db.prepare('UPDATE produtos SET quantidade=MAX(0,quantidade-?) WHERE id=?').run(item.quantidade,item.produto_id);
   res.status(201).json(item);
 } catch(e) { res.status(400).json({erro:'Não foi possível criar o registro.',detalhe:e.message}); }
});
app.put('/api/:table/:id', auth, (req,res) => {
 const table=getTable(req.params.table); if(!table) return res.status(404).json({erro:'Recurso não encontrado.'});
 const keys=fields[table].filter(k=>req.body[k]!==undefined);
 if(!keys.length) return res.status(400).json({erro:'Nenhum campo válido informado.'});
 try {
   const result=db.prepare(`UPDATE ${table} SET ${keys.map(k=>`${k}=?`).join(',')} WHERE id=?`).run(...keys.map(k=>req.body[k]),req.params.id);
   if(!result.changes) return res.status(404).json({erro:'Registro não encontrado.'});
   res.json(db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id));
 } catch(e) { res.status(400).json({erro:'Não foi possível atualizar.',detalhe:e.message}); }
});
app.delete('/api/:table/:id', auth, (req,res) => {
 const table=getTable(req.params.table); if(!table) return res.status(404).json({erro:'Recurso não encontrado.'});
 const result=db.prepare(`DELETE FROM ${table} WHERE id=?`).run(req.params.id);
 if(!result.changes) return res.status(404).json({erro:'Registro não encontrado.'});
 res.json({mensagem:'Registro excluído com sucesso.'});
});

app.post('/api/estoque/movimentacoes', auth, (req,res) => {
 const {produto_id,tipo,quantidade,motivo}=req.body||{};
 if(!produto_id || !['entrada','saida'].includes(tipo) || !Number.isInteger(Number(quantidade)) || Number(quantidade)<=0) return res.status(400).json({erro:'Dados de movimentação inválidos.'});
 const product=db.prepare('SELECT * FROM produtos WHERE id=?').get(produto_id);
 if(!product) return res.status(404).json({erro:'Produto não encontrado.'});
 if(tipo==='saida' && product.quantidade<quantidade) return res.status(400).json({erro:'Estoque insuficiente.'});
 const update=db.transaction(()=>{
   db.prepare('UPDATE produtos SET quantidade=quantidade+? WHERE id=?').run(tipo==='entrada'?quantidade:-quantidade,produto_id);
   return db.prepare('INSERT INTO movimentacoes (produto_id,tipo,quantidade,motivo) VALUES (?,?,?,?)').run(produto_id,tipo,quantidade,motivo||'');
 });
 const result=update();
 res.status(201).json({id:result.lastInsertRowid,mensagem:'Movimentação registrada.'});
});
app.get('/api/estoque/movimentacoes', auth, (req,res)=>res.json(db.prepare('SELECT m.*,p.nome AS produto_nome FROM movimentacoes m JOIN produtos p ON p.id=m.produto_id ORDER BY m.id DESC').all()));

app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'..','frontend','index.html')));
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`BJB rodando em http://localhost:${port}`));
