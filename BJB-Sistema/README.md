# BJB — Sistema de Gestão de Bonés

Sistema web responsivo para gestão interna da indústria BJB.

## Tecnologias
- Frontend: HTML, CSS e JavaScript (sem framework)
- Backend: Node.js + Express
- Banco de dados: SQLite (criado automaticamente em `backend/database/bjb.sqlite`)
- Autenticação: JWT + bcrypt

## Requisitos
- Node.js 18 ou superior
- npm

## Como executar
1. Abra a pasta `BJB-Sistema` no VS Code.
2. No terminal:
   ```bash
   cd backend
   npm install
   ```
3. Copie `.env.example` para `.env` e altere `JWT_SECRET`.
4. Inicie:
   ```bash
   npm run dev
   ```
5. Acesse http://localhost:3000

Na primeira execução, o sistema cria as tabelas e um usuário administrador de demonstração:
- E-mail: `admin@bjb.com`
- Senha: `Bjb@12345`

Altere a senha e o segredo JWT antes de usar em produção.

## Módulos
- Login e cadastro de usuários
- Dashboard
- Produtos
- Estoque e movimentações
- Funcionários
- Fornecedores
- Pedidos
- Produção

## API
A API fica em `/api`. Consulte `postman/BJB.postman_collection.json`.

## Observação
Os dados são armazenados localmente em SQLite. Faça backup do arquivo `backend/database/bjb.sqlite`.
