# Variáveis de ambiente do Agenbarber

## Arquivos e ambientes

| Arquivo                   | Uso                                                  | Versionado           |
| ------------------------- | ---------------------------------------------------- | -------------------- |
| `.env.example`            | Modelo completo para desenvolvimento                 | Sim; sem credenciais |
| `.env.local`              | Configuração real deste computador                   | Não                  |
| `.env.production.example` | Modelo para a hospedagem de produção                 | Sim; sem credenciais |
| `.env.production.local`   | Configuração privada de produção em servidor próprio | Não                  |
| `.env.test.example`       | Modelo para testes automatizados                     | Sim; sem credenciais |
| `.env.test.local`         | Conexão privada do banco de testes                   | Não                  |

O Next.js e os comandos de manutenção usam o carregador oficial `@next/env`. A prioridade é: variáveis do processo/hospedagem, `.env.<ambiente>.local`, `.env.local`, `.env.<ambiente>` e `.env`. No ambiente `test`, `.env.local` é ignorado. Os modelos `.example` não são carregados como configuração.

Não defina `NODE_ENV` nos modelos: Next.js, o servidor e o runner de manutenção escolhem o modo. Os três modos suportados são `development`, `production` e `test`.

## Aplicação

| Variável        | Regra                                                                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`       | Origem completa usada no navegador, sem caminhos, credenciais, parâmetros ou fragmento. Desenvolvimento usa HTTP local; produção usa o domínio público com HTTPS. |
| `COOKIE_SECURE` | `false` no HTTP local; `true` no HTTPS. Quando omitida, deriva do protocolo e do modo de execução. Valores diferentes de `true` e `false` são rejeitados.         |

Exemplo de desenvolvimento: `http://127.0.0.1:3000`. A instalação deste computador preserva a origem e a porta 3002. Execute `npm run dev -- -p 3002` para essa prévia.

A porta do `next dev`/`next start` é definida pelo argumento `-p` ou pela variável `PORT` fornecida ao processo antes de iniciá-lo. Colocar `PORT` em um arquivo que só é carregado depois da inicialização do Next CLI não altera a porta. Na imagem Docker/standalone, `PORT` e `HOSTNAME` são variáveis do processo, com padrões `3000` e `0.0.0.0`.

## PostgreSQL

| Variável                        | Uso e padrão                                                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                  | Conexão PostgreSQL direta. Obrigatória para migrações e manutenção; também atende a aplicação quando não existe uma conexão compartilhada. Não é enviada ao navegador.                         |
| `DATABASE_URL_POOLED`           | Opcional. Conexão compartilhada, como a fornecida pelo Prisma Postgres. Quando preenchida, a aplicação prefere esta URL. Migrações e importação por CLI continuam usando a conexão direta.     |
| `DATABASE_SCHEMA`               | Esquema, padrão `public`. Identificador restrito a letras minúsculas, números e sublinhado.                                                                                                    |
| `DATABASE_POOL_SIZE`            | Conexões por processo, padrão `5`; intervalo de `1` a `50`. Considere a soma de todas as instâncias na capacidade do banco.                                                                    |
| `DATABASE_CONNECT_TIMEOUT_MS`   | Prazo de conexão, padrão `10000`; de `1000` a `120000`.                                                                                                                                        |
| `DATABASE_IDLE_TIMEOUT_MS`      | Prazo para liberar conexões ociosas, padrão `30000`; de `1000` a `600000`.                                                                                                                     |
| `DATABASE_STATEMENT_TIMEOUT_MS` | Prazo de execução SQL, padrão `30000`; de `1000` a `300000`.                                                                                                                                   |
| `DATABASE_AUTO_MIGRATE`         | Desenvolvimento: `true`. Produção: `false`; migrações são aplicadas explicitamente antes de iniciar a versão.                                                                                  |
| `DATABASE_MIGRATION_URL`        | Opcional. Credencial com permissões de DDL/sequências para `db:migrate` e `db:import-sqlite`. A aplicação usa somente `DATABASE_URL`. Sem essa variável, os comandos usam a conexão principal. |

Use a URL de conexão fornecida pelo provedor, com os parâmetros TLS/certificados recomendados por ele. Não desligue a validação de certificados para contornar uma falha de conexão. Caracteres especiais de usuário/senha devem ser codificados na URL, por exemplo `$` como `%24` e `@` como `%40`.

Em produção, o usuário da aplicação pode ter apenas as permissões de dados necessárias; reserve alterações de esquema para a credencial de migração. A extensão `btree_gist` e as migrações precisam ser aplicadas antes da inicialização.

Esquema, fuso UTC e limite de execução são aplicados dentro de cada transação, sem parâmetros de sessão no pacote inicial. Isso mantém o isolamento também em pools PgBouncer no modo transacional. As configurações são revertidas ao concluir ou desfazer a transação.

## Criptografia das integrações

`INTEGRATION_ENCRYPTION_KEY` contém 32 bytes em 64 caracteres hexadecimais e protege as credenciais Asaas com AES-256-GCM. O setup gera a chave para uma instalação nova e preserva a chave existente.

Ao transferir o banco existente para outro servidor, copie a mesma chave por um canal privado. Ao restaurar um backup, recupere também a configuração protegida. Substituir ou perder essa chave impede a leitura dos segredos já gravados. O setup recusa gerar outra chave quando encontra uma instalação com conexão existente e chave ausente.

As chaves API, o ambiente Sandbox/produção e a ativação de recebimentos Asaas são configurados no painel administrativo e guardados criptografados no PostgreSQL. Não existem variáveis `ASAAS_API_KEY` ou `NEXT_PUBLIC_ASAAS_API_KEY` neste projeto.

## Docker local e backup

| Variável            | Uso                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PORT`     | Porta local do PostgreSQL, padrão `55432`, disponível somente no próprio computador.                                                                                    |
| `POSTGRES_PASSWORD` | Senha do PostgreSQL criado pelo Compose. Gerada em instalação nova e preservada nas próximas execuções. Alterar só o arquivo não altera a senha de um volume existente. |
| `BACKUP_DRIVER`     | `docker` para o Compose local; `native` para executar `pg_dump` instalado no servidor. Padrão: Docker em desenvolvimento e nativo em produção.                          |

`POSTGRES_PASSWORD` e `POSTGRES_PORT` servem à infraestrutura do Compose; não são necessários quando o banco é fornecido por outro serviço. Backups de um servidor externo exigem `BACKUP_DRIVER=native`. A chave de criptografia deve ser preservada separadamente com os backups privados.

## Testes

`TEST_DATABASE_URL` deve apontar para um banco dedicado aos testes. `npm test` carrega o ambiente `test`, não lê o `.env.local` e usa essa conexão explicitamente. A chave de criptografia dos testes é efêmera e gerada apenas para o processo.

`npm run setup:local` prepara a configuração privada de testes. `npm run db:start` cria `agenbarber_test` no PostgreSQL local, se necessário, sem substituir o banco da aplicação. Cada arquivo de teste ainda recebe um esquema temporário `test_`, removido após a execução.

Não copie credenciais de produção para os arquivos de teste ou para Preview. Na CI, forneça uma conexão PostgreSQL específica para testes.

## Comandos

```sh
npm run setup:local
npm run db:start
npm run env:check
npm run db:migrate
npm run build
npm test
```

Para configuração de produção:

```sh
npm run env:check -- --production
npm run db:migrate -- --production
npm run check:production
npm run db:backup -- --production
```

Os comandos de produção usam o modo `production` e rejeitam configurações locais/incompletas antes de operar no banco. `env:check` valida formato e regras sem abrir uma conexão; `check:production` também verifica o esquema e o administrador no banco, sem aplicar migrações.

No Vercel, forneça as variáveis pelas configurações do projeto, separadas por ambiente. Em VPS/Docker, injete-as no processo ou use um arquivo privado controlado no servidor. O pacote standalone é limpo de arquivos `.env`; o Dockerfile não copia os arquivos privados.

## Valores que não devem ser inventados

O domínio HTTPS e a conexão PostgreSQL de produção são definidos após contratar/configurar a hospedagem. O modelo de produção mantém esses campos vazios. Dados Pix e as credenciais Asaas ficam no painel. SMTP e WhatsApp automático ainda não têm uma integração ativa; não há variáveis fictícias para esses serviços.

Credenciais nunca usam `NEXT_PUBLIC_`. Os validadores não imprimem seus valores nas mensagens de erro. Versione somente os três modelos `.example`; os arquivos preenchidos permanecem ignorados pelo Git.
