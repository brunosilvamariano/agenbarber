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
