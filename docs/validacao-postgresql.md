# Validação da migração PostgreSQL

Verificação local em 12/12/2026.

## Fluxo verificado

O cliente consulta serviços, escolhe profissional e data, recebe horários livres pela API e segue para identificação. O responsável usa os mesmos registros no painel, com acesso limitado à própria barbearia. O administrador mantém o controle das mensalidades e da configuração Asaas.

| Fronteira             | Evidência                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Interface → API       | Painel administrativo carregado com a sessão existente; catálogo, profissional e horários disponíveis conferidos no navegador.      |
| API → PostgreSQL      | Suíte completa: 95 testes aprovados, incluindo integração HTTP da aplicação compilada e validação dos ambientes.                    |
| PostgreSQL → resposta | Importação conferida nas 31 tabelas legadas: 33 registros, conteúdo preservado.                                                     |
| Concorrência          | Testes com solicitações simultâneas, commit/rollback isolados e rejeição de sobreposição pelo próprio banco.                        |
| Isolamento            | Testes de acesso e chaves estrangeiras por barbearia; execução de testes exige esquema `test_`.                                     |
| Backup → restauração  | Dump restaurado em banco temporário separado; conteúdo das 33 tabelas atuais comparado com sucesso.                                 |
| Produção Linux        | Imagem Docker compilada e iniciada com Node.js 24; API pública e agendamento retornaram 200, administração sem sessão retornou 401. |
| Segredos no pacote    | Imagem executada com usuário 1000 e sem arquivos `.env` no diretório da aplicação. Segredos são fornecidos pelo ambiente.           |

## Estrutura entregue

- Next.js e React preservados, com componentes TSX e assets locais.
- PostgreSQL como único banco da aplicação; driver `pg`, pool limitado e contexto de transações por conexão.
- Migrações versionadas e verificação do esquema antes da inicialização em produção.
- Restrições contra agendamentos sobrepostos e vínculos entre registros de barbearias diferentes.
- Controle persistente de tentativas de autenticação.
- Consulta de disponibilidade sem uma consulta ao banco para cada horário.
- Preparação local por script e PostgreSQL no Docker Compose, com volume persistente e porta somente local.
- Importador transacional, somente leitura na origem, que recusa destino preenchido e preserva sequências e dados binários.
- Backup binário por `pg_dump`; originais SQLite e cópias anteriores guardados em `.backups/`, fora do código e ignorados pelo Git.

## Limites desta validação

Não houve publicação em hospedagem externa. Domínio, HTTPS, credenciais da infraestrutura e agendamento de backups devem ser configurados no ambiente contratado.

Os testes financeiros usam respostas controladas da API Asaas. A configuração Sandbox existente foi preservada; cadastros externos e pagamentos reais não foram criados nesta migração. A verificação de callbacks públicos ainda depende de um endereço HTTPS, e o recebimento real depende da homologação BaaS e das credenciais de produção.

O Dockerfile foi validado localmente. A configuração final do provedor deve passar por `npm run check:production` e por um teste de ponta a ponta no endereço publicado.
