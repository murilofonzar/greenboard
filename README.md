# <img src="frontend/src/assets/greenboard-logo.svg" alt="" width="36" /> Greenboard

Aplicação web para criar, publicar e responder atividades de ensino bilíngue. O professor pode montar questões de escolha única ou múltipla seleção com texto, imagem e áudio, além de caça-palavras. O aluno entra com uma conta ou como visitante, de acordo com o ano escolar.

## Como rodar localmente

- Node.js **22.12+** e npm. O projeto usa React 19 e Vite 7 no frontend, e NestJS 11 e Prisma 5 no backend.
- Git e Docker com Docker Compose, ou um PostgreSQL 15 disponível por `DATABASE_URL`.
- As dependências JavaScript estão nos arquivos de lock. Use `npm ci` separadamente em cada pasta.

### Backend e banco

Na raiz do repositório, abra um terminal PowerShell e execute os comandos abaixo.

```powershell
Set-Location backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

No Bash, use `cd backend` e copie `.env.example` para `.env` se o arquivo ainda não existir. Use uma chave própria em `JWT_SECRET` e mantenha o `.env` fora do Git. Para gerar uma chave, execute `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

O Compose disponibiliza o PostgreSQL na porta `5432` com o banco `edu_platform`. Se estiver usando uma instância já existente, configure `DATABASE_URL` e inicie essa instância antes de executar as migrações. Para popular um banco local vazio com exemplos, execute `npm run db:seed` em `backend`.

### Frontend

Abra outro terminal na raiz do repositório para iniciar o frontend.

```powershell
Set-Location frontend
npm ci
npm run dev
```

| Serviço | Endereço padrão |
| --- | --- |
| Aplicação | [http://localhost:5173](http://localhost:5173) |
| API | [http://localhost:3000](http://localhost:3000) |
| Swagger interativo | [http://localhost:3000/api/docs](http://localhost:3000/api/docs) |
| OpenAPI da instância local | [http://localhost:3000/api/docs-json](http://localhost:3000/api/docs-json) |

| Variável | Onde | Uso |
| --- | --- | --- |
| `DATABASE_URL` | `backend/.env` | Conexão PostgreSQL usada pelo Prisma. |
| `JWT_SECRET` | `backend/.env` | Chave usada para assinar os tokens da aplicação. |
| `PORT`, `CORS_ORIGIN` | `backend/.env` | Porta da API e origem autorizada do frontend. |
| `UPLOAD_DIR` | `backend/.env` | Pasta física das mídias servidas em `/uploads`. |
| `MAINTENANCE_KEY` | `backend/.env` | Chave opcional que habilita as operações de limpeza. |
| `VITE_API_URL` | `frontend/.env` | URL da API. O padrão local é `http://localhost:3000`. |

## API e relatórios

| Método e rota | Finalidade |
| --- | --- |
| `POST /auth/register/professor` | Cadastrar professor. |
| `POST /auth/register/student` | Cadastrar aluno com o nível e o ano escolar. |
| `POST /auth/login` e `POST /auth/refresh` | Iniciar a sessão e renovar o token. |
| `GET /auth/me` | Consultar o perfil da conta autenticada. |
| `GET /activities/results/professor/export` | Baixar o CSV das próprias atividades, com respostas, gabarito e resultado por item. |
| `DELETE /maintenance/activities` | Excluir as atividades e suas entregas em toda a instância. |
| `DELETE /maintenance/accounts` | Excluir todas as contas e os dados educacionais vinculados em toda a instância. |

No perfil do professor, abra **Respostas → Exportar CSV**. O arquivo usa UTF-8 com BOM e separador ponto e vírgula para importar em planilhas. As rotas de limpeza exigem a chave de manutenção e a confirmação específica da operação.

- [Guia da API com exemplos](docs/API.md)
- [Especificação OpenAPI em JSON](docs/openapi.json)
- [Coleção Greenboard para Postman](docs/Greenboard.postman_collection.json)

## Verificações e build

| Pasta | Teste ou verificação | Build |
| --- | --- | --- |
| `backend` | `npm test -- --runInBand` | `npm run build` |
| `frontend` | `npm run lint` | `npm run build` |

Para rodar o backend compilado, execute `npm run start:prod` em `backend`. O frontend compilado fica em `frontend/dist`. Para gerar novamente a cópia OpenAPI com a API rodando, execute, a partir da raiz, `curl.exe http://localhost:3000/api/docs-json -o docs/openapi.json` no PowerShell ou o mesmo comando com `curl` no Bash.
