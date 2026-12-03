# Sistema BJB — Gestão da Indústria de Bonés

Sistema web responsivo para administrar produtos, estoque, funcionários, fornecedores, pedidos e produção.

## Tecnologias
- Backend: Node.js + TypeScript + Express
- Banco de dados: SQLite (`better-sqlite3`)
- Autenticação: JWT + bcryptjs
- Frontend: HTML, CSS e JavaScript
- Testes de API: Postman

## Requisitos
- Node.js 22 LTS 64 bits (obrigatório para esta versão do better-sqlite3)
- npm

## Como executar no Windows / VS Code

**Importante:** use Node.js 22 LTS. Node.js 24 pode não ter binário pré-compilado compatível com `better-sqlite3` e falhar durante `npm install`.

1. Abra a pasta `BJB-Sistema` no VS Code.
2. Abra o terminal e entre no backend:

```bash
cd backend
```

3. Instale as dependências:

```bash
npm install
```

4. Crie um arquivo `.env` dentro de `backend`, copiando o `.env.example`. Exemplo:

```env
PORT=3000
JWT_SECRET=coloque-uma-chave-secreta-grande-aqui
JWT_EXPIRES_IN=8h
ADMIN_EMAIL=admin@bjb.com
ADMIN_PASSWORD=Bjb@12345
```

5. Execute em desenvolvimento:

```bash
npm run dev
```

6. Acesse `http://localhost:3000`.

## Compilar e executar em produção

Dentro de `backend`:

```bash
npm run build
npm start
```

O TypeScript é compilado para a pasta `backend/dist` e o Node executa `dist/server.js`.

## Acesso inicial
- E-mail: `admin@bjb.com`
- Senha: `Bjb@12345`

Altere a senha e o `JWT_SECRET` antes de publicar o sistema. O banco `backend/database/bjb.sqlite` é criado automaticamente.

## Rotas principais
Todas as rotas abaixo, exceto login, cadastro e health, exigem o cabeçalho `Authorization: Bearer SEU_TOKEN`.

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/login` | Login e geração do token |
| POST | `/api/auth/register` | Cadastro de usuário |
| GET | `/api/auth/me` | Dados do usuário autenticado |
| GET | `/api/health` | Verificar API |
| GET | `/api/dashboard` | Indicadores do painel |
| GET/POST | `/api/produtos` | Listar/criar produtos |
| PUT/DELETE | `/api/produtos/:id` | Atualizar/excluir produto |
| GET/POST | `/api/funcionarios` | Listar/criar funcionários |
| PUT/DELETE | `/api/funcionarios/:id` | Atualizar/excluir funcionário |
| GET/POST | `/api/fornecedores` | Listar/criar fornecedores |
| PUT/DELETE | `/api/fornecedores/:id` | Atualizar/excluir fornecedor |
| GET/POST | `/api/pedidos` | Listar/criar pedidos |
| PUT/DELETE | `/api/pedidos/:id` | Atualizar/excluir pedido |
| GET/POST | `/api/producao` | Listar/criar ordens de produção |
| PUT/DELETE | `/api/producao/:id` | Atualizar/excluir ordem |
| GET | `/api/estoque/movimentacoes` | Histórico do estoque |
| POST | `/api/estoque/movimentacoes` | Registrar entrada/saída |

A coleção e o ambiente do Postman estão na pasta `postman`.
