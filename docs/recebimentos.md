# Recebimentos da barbearia

O responsável acessa **Recebimentos** no menu da barbearia. Sem uma conta vinculada, a página apresenta **Criar minha conta de recebimentos** e o cadastro guiado. Após a aprovação, a mesma página mostra saldo, destino Pix, extrato e transferências. O cadastro e a identificação permanecem em **Minha conta Asaas · cadastro e verificação**.

As operações usam a credencial da própria subconta. A conta principal do Agenbarber não recebe os pagamentos dos atendimentos. A assinatura mensal do software permanece separada.

## Conexão financeira

Novas subcontas são solicitadas com as permissões necessárias. Para contas criadas anteriormente, o administrador acessa **Configurações → Ativação de recebimentos → Preparar saldo e transferências**. O sistema mantém o titular e a conta, valida a credencial antes de substituir a conexão e atualiza os eventos do webhook.

Permissões: `CUSTOMER`, `PAYMENT`, `SUBSCRIPTION`, `ACCOUNT_INFO`, `TRANSFER`, `WEBHOOK` com leitura e escrita; `ACCOUNT_DOCUMENT`, `FINANCIAL_TRANSACTION`, `PIX_ADDRESS_KEY` com leitura.

O gerenciamento de chaves de subcontas depende de habilitação temporária no Asaas e do IP de saída autorizado na Whitelist. O sistema não desativa essa proteção. Se a liberação estiver pendente, a conexão anterior permanece ativa. Em hospedagem com IP de saída variável, planeje a operação administrativa a partir de uma origem fixa autorizada. Uma credencial fornecida pelo administrador também pode ser validada no formulário avançado, sem entregá-la ao barbeiro.

## Destino Pix e transferências

- A chave é consultada no Asaas e seu titular é comparado com o cadastro da própria conta. Quando o documento vem mascarado, exigem-se ao menos seis caracteres visíveis coincidentes e correspondência do nome cadastral. Não é aceita uma simples declaração de titularidade pelo formulário.
- Chave e dados do favorecido são criptografados no banco. A interface recebe somente a identificação mascarada.
- Salvar o destino e confirmar a saída exigem a senha de acesso, com limite de tentativas.
- A revisão expira em cinco minutos e vincula valor, conta, ambiente e versão do destino. Mudanças de destino, saldo ou tarifa exigem nova revisão.
- A tarifa apresentada na revisão é um limite contratual estimado; franquias podem reduzir o valor efetivo. Tarifas e valores líquidos efetivos são obtidos do retorno do Asaas.
- Cada solicitação possui referência única e é registrada antes do envio. Confirmações repetidas ou concorrentes não repetem o POST. Timeout gera estado de conferência e bloqueia outra saída até a conciliação. A consulta busca a solicitação original, sem reenviar dinheiro.
- O resultado é atualizado com consulta oficial autenticada por webhook ou consulta manual. O conteúdo do evento sozinho não confirma uma transferência.
- A assinatura vencida do software não impede acesso ao saldo e retirada dos recursos do titular.

## Autorização externa do Asaas

Em **Configurações → Proteção das transferências**, o administrador prepara um token exclusivo e obtém o endereço `/api/webhooks/asaas/authorize-transfer`. Configure esses dados em **Asaas → Integrações → Mecanismos de segurança → Autorização de saques por webhook**. A configuração da conta principal é aplicada às subcontas. A preparação no Agenbarber não altera a configuração do Asaas automaticamente.

O endpoint exige o token em `asaas-access-token`, uma transferência confirmada localmente, a credencial da subconta correspondente e igualdade de identificação, referência, valor e destino. Valores acima da tarifa revisada e operações desconhecidas são recusados. O endpoint implementa somente `TRANSFER`, não pagamentos de contas, estornos, splits ou outros saques. Não habilite categorias adicionais nesse endereço.

## Implantação e validação

Execute `npm run db:migrate -- --production` antes de publicar esta versão. A migração `004_shop_wallet.sql` é aditiva e preserva as cobranças, cadastros e credenciais existentes. Não altere `INTEGRATION_ENCRYPTION_KEY`.

Use `npm run build` e `npm test`. Os testes financeiros usam PostgreSQL isolado e contratos simulados do Asaas. A validação de interface não é comprovação de homologação financeira em produção. No Sandbox, há limitações de consulta de chaves e somente saldo fictício é movimentado.

No Sandbox, o Asaas permite consultar apenas a chave celular `47996515839`. O Agenbarber recusa outras chaves antes de consultar o provedor, evitando gastar fichas de consulta com dados indisponíveis nesse ambiente. A chave de homologação não é salva automaticamente: nome e documento retornados precisam corresponder ao titular da subconta. Se os titulares divergirem, solicite dados compatíveis ao suporte Asaas; não altere o titular real nem desative a conferência para contornar essa restrição. Em produção, os cinco tipos de chave permanecem disponíveis.

Fontes oficiais: [saldo](https://docs.asaas.com/reference/recuperar-saldo-da-conta), [extrato](https://docs.asaas.com/reference/recuperar-extrato), [consulta de chave Pix](https://docs.asaas.com/docs/consultar-chave-pix), [transferências](https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted), [autorização externa](https://docs.asaas.com/docs/mecanismo-para-validacao-de-saque-via-webhooks), [gerenciamento das chaves](https://docs.asaas.com/docs/gerenciamento-de-chaves-de-api-de-subcontas).
