# agenbarber

Plataforma de gestão para barbearias em **Next.js App Router, React e TypeScript**, backend no próprio Next.js e PostgreSQL. Não existem páginas `.html` no código-fonte. O Next.js gera a marcação entregue ao navegador a partir dos componentes TSX. A fonte Poppins, fotografia, ícones e componentes de seleção são locais, sem CDN.

Requer Node.js 22.16+ e PostgreSQL 17+. Para desenvolvimento local, o Docker Compose inicia o PostgreSQL 18 com volume persistente e porta restrita ao computador.

## Executar

```sh
npm ci
npm run setup:local
npm run db:start
npm run env:check
npm run db:migrate
npm run dev
```

Acesse http://localhost:3000. No primeiro acesso, crie o administrador **localmente, antes de expor o serviço à internet**. Não há credenciais padrão. Configure sua chave Pix em Configurações. Depois de sair, use “Cadastrar barbearia” para testar o fluxo.

Mantenha a configuração real no arquivo `.env.local` na raiz. O `.env.example` é apenas o modelo, e não é carregado pelo Next.js. A configuração local atual aponta para http://localhost:3002; para usar essa porta, execute `npm run dev -- -p 3002`. Não é necessário instalar `dotenv`.

Os modelos de produção e testes estão em `.env.production.example` e `.env.test.example`. Consulte [o guia de variáveis de ambiente](docs/variaveis-de-ambiente.md) para regras, precedência, migrações e valores obrigatórios. O setup preserva as credenciais existentes e prepara `.env.test.local`; os testes usam `TEST_DATABASE_URL` em um banco dedicado, sem carregar `.env.local`. Valide a hospedagem com `npm run env:check -- --production` e `npm run check:production`.

## Organização

```text
src/
  app/                    Páginas, layouts e endpoints da API
    (auth)/               Entrada e cadastro
    (platform)/admin/     Área do dono da plataforma
    (platform)/agenbarber/[slug]/ Área da barbearia
    (public)/agenbarber/[slug]/   Agendamento e área do cliente
    api/                  Um arquivo route.ts por endpoint
  components/
    layout/               Estrutura visual do painel
    providers/            Sessão e estado compartilhado da interface
    ui/                   Componentes reutilizáveis
  features/               Telas e componentes por funcionalidade
  server/
    auth/                 Senhas, sessões e proteção de páginas
    database/             Conexão e inicialização do esquema
    domain/               Regras de assinatura e renovação
    http/                 Origem, erros e proteção dos endpoints
    services/             Casos de uso e acesso aos dados
  lib/                    Cliente HTTP e formatação
  styles/                 Base, layout, componentes e responsividade do painel
  types/                  Contratos TypeScript da interface
tests/                    Regras e integração HTTP
scripts/                  Preparação, migração, importação e backup
compose.yaml              PostgreSQL local com volume persistente
.backups/                 Cópias privadas, ignoradas pelo Git
```

## Rotas

| Caminho                                          | Acesso                                                     |
| ------------------------------------------------ | ---------------------------------------------------------- |
| `/entrar`                                        | Login e configuração do primeiro administrador             |
| `/cadastro`                                      | Cadastro da barbearia                                      |
| `/admin`                                         | Visão geral da plataforma                                  |
| `/admin/barbearias`                              | Pesquisa, filtro, suspensão e restauração                  |
| `/admin/pagamentos`                              | Conferência e histórico das mensalidades                   |
| `/admin/configuracoes`                           | Dados do seu Pix e auditoria                               |
| `/barbearia`                                     | Assinatura, validade e instruções de pagamento             |
| `/barbearia/pagamentos`                          | Histórico da própria barbearia                             |
| `/agenbarber/[slug]/agenda`                      | Agenda diária e semanal, bloqueios e atendimentos          |
| `/agenbarber/[slug]/servicos`                    | Catálogo de preços e durações                              |
| `/agenbarber/[slug]/profissionais`               | Equipe, especialidades, escala e pausas                    |
| `/agenbarber/[slug]/clientes`                    | Contatos, preferências e histórico de visitas              |
| `/agenbarber/[slug]/perfil`                      | Nome, contato e logo da barbearia                          |
| `/agenbarber/[slug]/agendar`                     | Consulta pública; cadastro/login de cliente para confirmar |
| `/agenbarber/[slug]/cliente`                     | Agendamentos, histórico, planos e pagamentos do cliente    |
| `/agenbarber/[slug]/planos`                      | Criação e edição dos planos mensais para clientes          |
| `/agenbarber/[slug]/recebimentos`                | Pix próprio, conferência manual e histórico dos clientes   |
| `/agenbarber/[slug]/agendar/confirmacao/[token]` | Confirmação privada por link da reserva                    |

A área do assinante agora tem endereço próprio: `/agenbarber/nome-da-barbearia`, com as páginas `/assinatura` e `/pagamentos`. As rotas antigas de `/barbearia` redirecionam automaticamente para esse endereço. `/admin` e suas páginas pertencem exclusivamente ao dono da plataforma. O usuário de uma barbearia não pode abrir outra área nem consultar seus dados.

O endereço é gerado no cadastro, sem acentos e com tratamento de nomes repetidos. Uma migração aditiva e transacional atribui endereços aos cadastros existentes sem apagar dados. O nome da barbearia também aparece no título da aba. O nome e o prefixo da marca estão centralizados em `src/config/brand.ts`. Um domínio HTTPS definitivo depende da contratação e da configuração da hospedagem; o endereço local não é um domínio publicado.

Permissões são verificadas no servidor, nas páginas e nos endpoints. A interface não define o preço da cobrança.

A autenticação tem estilos isolados em `src/features/auth/styles/auth.module.css`, componentes separados para identidade, composição, formulário e campos. A fotografia fica em `public/images/auth/barbershop.webp`. Não existe configuração ou dependência do Vite. O TypeScript verifica variáveis e parâmetros sem uso.

## Assinatura implementada

- R$ 50/mês por barbearia; cadastro começa pendente.
- Transferência para sua chave Pix e aviso com observação opcional. Apenas um aviso pendente por barbearia.
- Você confere o recebimento no banco e aprova ou recusa no painel.
- Aprovação acrescenta um mês, usando o vencimento futuro ou a data atual. Datas inexistentes usam o último dia do mês seguinte. Validade inclusiva em America/Sao_Paulo.
- Aprovação em transação, sem duplicar renovação. Histórico e auditoria persistentes.
- Assinatura vencida ou suspensa permite consulta e renovação. Não há tolerância automática nesta etapa.
- Senhas derivadas com scrypt, sessões aleatórias guardadas por hash, cookie HttpOnly/SameSite e controle de tentativas por conta. Em produção complemente esse limite com controle de tráfego na infraestrutura.

## Verificação e produção

```sh
npm run typecheck
npm run build
npm test
npm start
```

O teste HTTP requer a versão compilada, abre um servidor em porta local aleatória e usa esquema PostgreSQL temporário isolado. Não preenche o banco real.

É necessário **plano compatível com Next.js/Node.js**, e acesso a um PostgreSQL persistente. Hospedagem PHP ou estática não basta. Confirme esses requisitos antes de contratar o plano Locaweb.

Variáveis: `APP_URL` para a origem pública, `DATABASE_URL` para a conexão PostgreSQL e `DATABASE_POOL_SIZE` para o limite do pool, `PORT` para a porta e `COOKIE_SECURE` para o cookie HTTPS. Cookies são Secure por padrão em produção; para produção apenas em HTTP local, use `COOKIE_SECURE=false`. O Next.js carrega `.env.local`.

A validação de origem usa `APP_URL` em produção. Em desenvolvimento local, compara a origem do navegador com o Host real e a porta da requisição, sem confundir `localhost` com o endereço interno do servidor. Outras portas e sites continuam bloqueados. Ao publicar, configure `APP_URL=https://seu-dominio` e `COOKIE_SECURE=true` no ambiente de produção; configure o PostgreSQL persistente próximo à aplicação, usando a conexão TLS fornecida pelo provedor. Dados de administrador e Pix são guardados no banco, e não precisam ser colocados no `.env.local`.

Use HTTPS em produção e aplique `npm run db:migrate` antes de iniciar a nova versão. O runtime de produção verifica a versão do esquema e não cria tabelas por padrão. Conexões usam pool e transações usam a mesma conexão via AsyncLocalStorage, com locks por barbearia. Restrições no PostgreSQL impedem sobreposição de horários e vínculos financeiros ou de agenda entre barbearias. Não envie `.env.local`, `.backups/` ou dados privados ao Git.

## Rotina da barbearia

Para começar, ative a assinatura no painel do proprietário. Na conta da barbearia, cadastre serviços, adicione ao menos um profissional com escala e cadastre os clientes. Depois abra Agenda → Novo atendimento. O cliente também pode ser cadastrado sem sair do formulário de agendamento.

- Serviços: nome, categoria, descrição, preço e duração, com edição e inativação.
- Profissionais: nome, contato, especialidade, cor na agenda, dias de trabalho, expediente, pausa e serviços atendidos. É um cadastro de equipe; acesso individual por profissional ainda não foi implementado.
- Clientes: telefone único por barbearia, e-mail, aniversário e observações opcionais, edição, inativação e histórico de atendimentos.
- Bloqueios: dia, semana, mês ou intervalo personalizado de até um ano; dia inteiro ou faixa de horário; seleção dos dias da semana; um profissional ou toda a equipe. A transação valida todas as ocorrências antes de gravar. Conflitos informam a data e o profissional, sem salvar parte do período. É possível liberar uma ocorrência ou o grupo completo.
- Seletores de data e hora são componentes locais: calendário com navegação por mês/ano e teclado; horários por hora/minuto.
- Agenda: dia ou semana, filtros por profissional e situação, combinação de serviços, disponibilidade a cada 15 minutos, reagendamento, confirmação, início, conclusão, cancelamento e falta.
- A agenda usa uma grade com horários na vertical, duração proporcional dos cartões e separação visual de atendimentos simultâneos. Há um calendário mensal e resumo do dia; clicar em um horário abre o cadastro com dia, profissional e horário sugeridos. O servidor sempre revalida a disponibilidade.
- Logo opcional no cadastro e em Minha barbearia: JPG, PNG ou WebP de até 4 MB e 16 milhões de pixels. O servidor orienta a imagem e converte para WebP de 512 × 512, preservando as proporções, com margem transparente e sem metadados EXIF. A versão normalizada é usada no painel e na identidade da página pública. A atualização de identidade também está disponível com assinatura pendente. O endereço de acesso permanece estável ao editar o nome.
- Os horários são interpretados em America/Sao_Paulo. Pausas, dias fora da escala, bloqueios e duração total são validados no servidor. Reservas para o mesmo profissional ou cliente não se sobrepõem. O salvamento ocorre em transação com bloqueio de escrita e controle de versão para alterações concorrentes.
- Atendimentos guardam cópias dos nomes, preços e durações dos serviços. Editar o catálogo não altera o histórico; reagendar a mesma seleção mantém o orçamento original. Mudar a seleção recalcula o orçamento pelo catálogo atual.
- Cancelar ou marcar falta libera o horário. Atendimentos encerrados não podem ser reagendados; para retorno, crie uma nova reserva. Inativar cadastros não apaga visitas ou atendimentos existentes.
- Assinaturas pendentes, vencidas ou suspensas permitem consulta do histórico e dos cadastros. Criar e alterar exige assinatura ativa, verificada no servidor.
- O resumo inicial usa os atendimentos do dia e seus estados reais. O total de serviços concluídos não é comprovação de recebimento ou saldo bancário.

Os dados são separados por barbearia. O backend operacional está em `src/server/services/business`, os módulos visuais em `src/features/{agenda,services,barbers,clients,business,shop-profile,booking,reminders,payment-activation}`, e as rotas internas em `src/app/api/business`. As migrações SQL aditivas preservam os cadastros e adicionam as ativações de recebimentos à estrutura de agenda, clientes, financeiro e lembretes.

### Lembretes de atendimento

- O sino no cabeçalho do painel da barbearia mostra a quantidade de lembretes pendentes para **amanhã**, no fuso America/Sao_Paulo. A consulta atualiza a cada 30 segundos enquanto o painel está visível e ao voltar para a janela; não exige cron nem acesso ao WhatsApp.
- Em **Lembretes**, o responsável consulta hoje, amanhã ou uma data escolhida, filtra pendentes, enviados por ele e dispensados, e abre o dia na agenda. Entram atendimentos futuros agendados ou confirmados; cancelados, faltas, concluídos e horários passados não entram.
- **Preparar lembrete** mostra uma prévia com cliente, barbearia, data, horário, serviços e profissional. **Abrir no WhatsApp** abre `wa.me` com o telefone e o texto preenchidos. O responsável precisa enviar a mensagem no próprio WhatsApp; nenhuma API de mensagens é chamada.
- Abrir o WhatsApp não comprova envio. **Já enviei** registra uma informação manual do responsável, sem comprovar entrega ou leitura. Também é possível dispensar e voltar para pendente. Alterar data, horário, destinatário, profissional ou serviços faz o lembrete voltar a pendente. Notas internas não são incluídas na mensagem.
- A rota autenticada valida assinatura, barbearia e os dados atuais do atendimento antes de salvar. Os controles ficam em `appointment_reminders`, separados da situação do agendamento, com auditoria das alterações.
- Envio automático por e-mail não está ativado nesta etapa. Exigirá um remetente configurado e um serviço de entrega ou SMTP, além da rotina de processamento. Cotas e custos dependem do serviço contratado.

## Agendamento público

- Link próprio em `/agenbarber/[slug]/agendar`, disponível também em Meu espaço, Minha barbearia e Página do cliente no menu. Funciona sem sessão, inclusive quando a janela já está autenticada no painel. Os layouts e os contextos de autenticação não envolvem as páginas públicas.
- O cliente combina serviços, escolhe profissional e horário e entra ou cria uma conta com nome, celular e senha. O acesso do cliente usa celular com DDD e senha; e-mails e datas de nascimento de cadastros anteriores são preservados. O celular tem máscara brasileira, aceita colagem com +55 e é salvo apenas com dígitos. A agenda abre até 90 dias à frente. O login do cliente aceita celular com DDD ou e-mail, sempre com senha. Novos cadastros não repetem o celular na mesma barbearia; eventuais duplicados antigos são preservados e usam e-mail para entrar. A API de confirmação exige a sessão de cliente; a sessão de gestor não a substitui.
- As reservas aparecem na data correspondente da agenda e também em Próximos atendimentos. O cliente consulta horários e visitas na própria área. Reservas anteriores podem ser importadas pelo link de confirmação, uma por vez; informar um telefone não dá acesso ao histórico de outra pessoa.
- Conta de cliente e gestão usam tabelas e cookies separados. Uma janela pode estar autenticada nas duas áreas. As senhas são derivadas com scrypt, os tokens de sessão são aleatórios e armazenados por hash e as tentativas de autenticação têm limite persistente.
- A reserva compartilha a mesma validação de expediente, pausa, bloqueios, duração e conflitos da agenda interna. Cliente e atendimento são gravados na mesma transação. O valor final é recalculado no servidor e mudanças em relação ao orçamento exigem nova seleção.
- Solicitações repetidas com a mesma chave retornam a mesma confirmação. O link de confirmação usa um token imprevisível, cujo hash fica no banco. A confirmação não expõe cadastro privado, e-mail, observações internas nem o telefone completo. O link deve ser guardado pelo cliente.
- Telefones existentes são reutilizados na própria barbearia sem sobrescrever nome, e-mail ou observações do cadastro. O nome informado na reserva é usado na confirmação pública. O fluxo não autentica a posse do telefone nem envia mensagens por WhatsApp; verificação por código e notificações são futuras integrações.
- Há limites persistentes de tentativas por telefone e barbearia. Antes de exposição ampla à internet, complemente com controles de tráfego da hospedagem. A assinatura precisa estar ativa para aceitar reservas; confirmações anteriores continuam acessíveis quando a agenda está indisponível.
- A agenda interna atualiza ao voltar para a janela e a cada 30 segundos enquanto visível; o catálogo de clientes atualiza ao voltar e a cada 60 segundos. O visitante só vê a identidade, o catálogo e os horários livres da barbearia do link.

## Planos e pagamentos dos clientes

A operação atual é manual. Os R$ 50 mensais da plataforma continuam separados, com aprovação do administrador.

1. O responsável configura sua chave e o favorecido em **Recebimentos → Meu Pix e comprovantes**, junto do WhatsApp que receberá os comprovantes. Não precisa de conta Asaas nem de uma chave de API para novas vendas.
2. Ao reservar, o cliente escolhe Pix antecipado, Pix na barbearia, cartão na maquininha presencial ou dinheiro. O valor é calculado no servidor. Na área do cliente, **Pagamentos** mostra a referência, as instruções e a situação.
3. No Pix antecipado, o cliente copia a chave e paga no aplicativo do banco. O link do WhatsApp contém valor e referência; ele anexa e envia o comprovante na conversa. **Já enviei o comprovante** apenas avisa à barbearia. Não verifica o banco nem confirma o pagamento.
4. Em **Recebimentos**, o responsável confere o crédito real e registra a forma recebida. Pode aprovar ou pedir ajuste com motivo. A agenda também permite registrar o recebimento de um atendimento, inclusive de cliente cadastrado somente pelo barbeiro.
5. A mensalidade de um plano só libera benefícios após aprovação. O primeiro ciclo começa nesse dia; o fim é exclusivo, no mesmo dia do mês seguinte, ajustado ao último dia do mês quando necessário. A renovação antecipada começa após o fim já pago. Há no máximo uma mensalidade futura aprovada, para evitar adiantamentos acidentais.
6. Cada ciclo mantém preço, serviços, dias permitidos e limite de visitas contratados. Editar o catálogo afeta as próximas solicitações. Reserva com benefício consome uma visita; cancelamento ou falta libera esse uso. Encerrar uma contratação preserva os ciclos já pagos e encerra solicitações ainda não aprovadas.
7. Em **Lembretes**, o responsável escolhe quantos dias após a última visita concluída deseja lembrar o cliente e a antecedência do vencimento do plano. Cliente com novo horário futuro não recebe sugestão de retorno. O responsável abre a mensagem no WhatsApp e registra o envio ou dispensa; nada é enviado automaticamente.
8. Aprovações repetidas e reenvios com a mesma referência não acrescentam ciclos nem pagamentos. Alterações usam transação e bloqueio por barbearia; sessões, escopo dos dados, proteção de origem e auditoria continuam aplicados.

A tela de recebimentos mostra registros e solicitações, não saldo de banco. Dinheiro e Pix vão diretamente à barbearia; cartão presencial é liquidado pela operadora da maquininha conforme o contrato dela. Não há cobrança recorrente automática nesta fase.

### Histórico Asaas

Novas cobranças e assinaturas usam as rotas manuais. Novas ativações, conexões e transferências online estão pausadas no servidor. Dados antigos, credenciais criptografadas, faturas, conciliação e webhooks foram preservados. Assinaturas anteriores, se existirem, precisam ser conferidas no provedor antes de combinar mensalidades manuais; ocultar a interface não cancela um contrato remoto. A conta publicada foi consultada antes desta mudança e não tinha assinaturas recorrentes cadastradas.

Detalhes da integração anterior estão em [asaas-legacy.md](docs/asaas-legacy.md). Preserve INTEGRATION_ENCRYPTION_KEY junto dos backups para continuar consultando credenciais históricas.

## Próximas integrações

Login individual de profissionais, verificação do telefone por código, comissões, relatórios financeiros avançados, comprovantes anexos, recuperação de senha e notificações por WhatsApp ainda não estão implementados. O Pix da assinatura continua pago por chave e conferido manualmente. A mensalidade da plataforma não é editável nesta etapa.

Antes de produção ainda será necessário validar a hospedagem real, configurar recuperação de acesso, política de privacidade, backups e monitoramento.

## Migração e backup PostgreSQL

A aplicação usa exclusivamente PostgreSQL. O SQLite está restrito ao importador de dados legados. A migração inicial existente foi conferida nas 31 tabelas, preservando IDs, senhas, sessões, imagens e credenciais criptografadas. Preserve INTEGRATION_ENCRYPTION_KEY junto com os backups; sem a chave, os segredos armazenados não podem ser recuperados.

Para importar uma cópia do esquema SQLite 9 em um destino vazio: `npm run db:import-sqlite -- caminho/backup.sqlite`. A operação é transacional, confere o conteúdo, ajusta as sequências e recusa destinos já preenchidos. A origem é aberta somente para leitura.

Crie uma cópia local com `npm run db:backup`. O arquivo custom do pg_dump é escrito como binário, sem conversão de encoding do PowerShell. Para um servidor externo, instale o pg_dump compatível e configure BACKUP_DRIVER=native. Execute backups agendados na infraestrutura, fora do disco principal, protegidos por controle de acesso; confira restaurações em um banco separado.

## Publicação

Mantenha Next.js, React e os assets locais. Na Locaweb use VPS/Cloud com Node.js e PostgreSQL; hospedagem compartilhada PHP não executa o backend atual. Na Vercel use um PostgreSQL gerenciado externo ao filesystem das Functions. O banco não depende do disco da aplicação. A região da aplicação deve ser próxima à do banco, e os limites totais dos pools devem respeitar as conexões contratadas.

O Dockerfile gera uma imagem Node.js com usuário sem privilégios. O contexto exclui arquivos .env, dados e backups. O postbuild também remove arquivos .env do pacote standalone; forneça as variáveis privadas no servidor. Migrações usam uma credencial com permissões de DDL e extensão btree_gist; depois limite o acesso da aplicação aos dados necessários. Em produção não habilite DATABASE_AUTO_MIGRATE.

Antes de publicar configure APP_URL com HTTPS, COOKIE_SECURE=true, DATABASE_URL e a chave de criptografia preservada. Execute `npm run check:production`, a suíte de testes e um teste de restauração. A configuração local permanece no Asaas Sandbox, com novas ativações pausadas. Nesta fase, o Pix vai para a conta cadastrada pela barbearia e a confirmação é manual. Uma futura operação online continuará dependendo de homologação e configuração junto ao provedor.
