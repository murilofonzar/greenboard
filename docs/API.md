# API do Greenboard

A API local usa `http://localhost:3000`. Use o [Swagger interativo](http://localhost:3000/api/docs) para executar as chamadas ou importe a [coleção Postman](Greenboard.postman_collection.json) e a [especificação OpenAPI](openapi.json). Os exemplos pressupõem que as migrações já foram aplicadas.

## Cadastros e sessão

| Método e rota | Entrada | Retorno |
| --- | --- | --- |
| `POST /auth/register/professor` | Nome, e-mail, senha e data de nascimento | `201` com perfil e tokens |
| `POST /auth/register/student` | Dados pessoais e nível e ano escolar | `201` com perfil e tokens |
| `POST /auth/login` | `email`, `password` | `200` com perfil e tokens |
| `POST /auth/refresh` | `refreshToken` | `200` com tokens renovados |
| `GET /auth/me` | Token de acesso no cabeçalho | `200` com perfil |

Exemplo de cadastro de professor.

```json
{
  "name": "Ana Exemplo",
  "email": "ana.professora@example.test",
  "password": "Exemplo123",
  "birthDate": "1990-01-20"
}
```

Exemplo de cadastro de aluno do Ensino Fundamental.

```json
{
  "name": "João Exemplo",
  "email": "joao.aluno@example.test",
  "password": "Exemplo123",
  "birthDate": "2012-03-15",
  "educationLevel": "ENSINO_FUNDAMENTAL",
  "grade": "OITAVO_ANO"
}
```

Para o Ensino Médio, use `educationLevel: "ENSINO_MEDIO"` e `highSchoolYear` com `PRIMEIRO`, `SEGUNDO` ou `TERCEIRO`. O backend determina a etapa do Ensino Fundamental pela série escolhida. O e-mail é único e a senha exige pelo menos oito caracteres, uma letra maiúscula e um número.

As rotas autenticadas recebem `Authorization: Bearer <access_token>`. No Swagger, clique em **Authorize** e informe o token. Os cadastros e o login retornam `access_token`, `refresh_token` e `user`.

## Exportação de respostas

`GET /activities/results/professor/export` retorna `200` com `text/csv; charset=utf-8` e o anexo `greenboard-respostas.csv`. A rota exige o token de professor e restringe o arquivo às suas próprias atividades. O CSV inclui entregas de alunos com conta e visitantes, inclusive as que ainda aguardam correção.

Cada linha representa um item da entrega, com atividade, aluno, ano, data em UTC, resposta, gabarito e resultado. Em questões de seleção múltipla, o resultado é **Acertou** quando as seleções correspondem exatamente ao gabarito. No caça-palavras, cada palavra esperada indica se foi encontrada. A coluna **Pontuação** reproduz o valor registrado na entrega. URLs de mídia sob `/uploads/` são relativas à API.

No navegador, use **Respostas → Exportar CSV**. Se a planilha solicitar opções de importação, selecione **UTF-8** e delimitador **ponto e vírgula**.

## Limpeza administrativa

Defina `MAINTENANCE_KEY` em `backend/.env` com uma chave própria de pelo menos 32 caracteres e reinicie a API para habilitar as rotas. No Swagger, ela aparece em **Authorize → maintenanceKey**. Use a chave no cabeçalho `X-Maintenance-Key` e confirme a operação pelo cabeçalho abaixo.

| Método e rota | `X-Confirm-Reset` | Efeito |
| --- | --- | --- |
| `DELETE /maintenance/activities` | `DELETE_ACTIVITIES` | Apaga atividades, questões, anexos vinculados e entregas em toda a instância. Preserva contas. |
| `DELETE /maintenance/accounts` | `DELETE_ACCOUNTS` | Apaga todos os dados educacionais anteriores e todas as contas, incluindo professores e alunos. |

As duas operações são irreversíveis e usam uma transação no PostgreSQL. O retorno `200` inclui `activities`, `submissions` e `accounts`. Chave ausente ou inválida retorna `403` quando a manutenção está habilitada, confirmação incorreta retorna `400` e manutenção desabilitada retorna `404`. Depois da exclusão de contas, os tokens dessas contas deixam de autorizar chamadas protegidas. Os arquivos físicos já enviados permanecem em `UPLOAD_DIR`.

No PowerShell, este exemplo exclui atividades de um banco de teste usando a chave definida na variável de ambiente da sessão.

```powershell
Invoke-RestMethod 'http://localhost:3000/maintenance/activities' -Method Delete -Headers @{
  'X-Maintenance-Key' = $env:GREENBOARD_MAINTENANCE_KEY
  'X-Confirm-Reset'   = 'DELETE_ACTIVITIES'
}
```

## Executar a coleção do Postman

1. Importe [Greenboard.postman_collection.json](Greenboard.postman_collection.json) no Postman.
2. Confira `baseUrl` e ajuste `professorEmail` e `studentEmail` para endereços de teste ainda não cadastrados.
3. Execute a pasta **Fluxo de teste** na ordem em que aparece. Ela cadastra as contas, autentica, cria e publica uma atividade do 8º ano, envia uma resposta e consulta o CSV. Os exemplos capturam os tokens e o ID da atividade automaticamente. Para baixar o arquivo, use **Send and Download** na requisição de exportação.
4. Para testar uma limpeza em um banco descartável, abra a pasta **Manutenção**. Preencha `maintenanceKey` com a chave da API e apenas a confirmação da operação desejada. As duas confirmações começam vazias. O script de pré-requisição pula chamadas sem a confirmação correta e apaga a confirmação assim que é usada.

O fluxo de teste cria registros no banco que estiver configurado em `baseUrl`. Para testar novamente, use novos e-mails ou prepare um banco próprio para testes.
