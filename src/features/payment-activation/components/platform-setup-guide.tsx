import { Check, Circle } from "lucide-react";
import type { PlatformPayments } from "@/types/payment-activation";
import styles from "../styles/activation.module.css";

export function PlatformSetupGuide({ data }: { data: PlatformPayments }) {
  const isSandbox = data.environment === "sandbox";
  const steps = [
    {
      done: data.configured,
      title: "Conta empresarial do Agenbarber",
      text: isSandbox
        ? "Crie uma conta empresarial de testes no Sandbox do Asaas, com CNPJ, e gere a chave de API desse ambiente. Valide e salve a chave no formulário abaixo."
        : "Crie ou acesse a conta Asaas empresarial, com CNPJ, que será usada pelo Agenbarber. Após alinhar a operação, valide sua chave no formulário abaixo.",
    },
    {
      done: data.baas_confirmed,
      title: isSandbox ? "BaaS no Sandbox" : "Habilitação BaaS com o Asaas",
      text: isSandbox
        ? "Na conta Sandbox, acesse Minha conta → Configurações → Sandbox. Habilite White Label para subcontas e selecione Cliente Baas como modelo da operação. A autoaprovação de subcontas permite simular a análise cadastral nos testes."
        : "Solicite ao gerente de contas do Asaas a habilitação de BaaS e subcontas para sua plataforma. Confirme requisitos, condições comerciais e regras de identificação da instituição. A marcação no formulário registra sua confirmação dessa etapa.",
    },
    {
      done: data.callback_ready,
      title: "Endereço público com HTTPS",
      text: "Publique o Agenbarber em um domínio com HTTPS e configure APP_URL no servidor. O endereço local 127.0.0.1 serve para desenvolvimento; o Asaas precisa de um endereço público para as notificações.",
    },
    {
      done: data.enabled,
      title: "Envio liberado para as barbearias",
      text: "Com os requisitos prontos, marque “Permitir novas solicitações de ativação pelas barbearias” e salve. Cada responsável poderá então enviar o cadastro da própria barbearia.",
    },
  ];
  return (
    <section
      className={styles.setupGuide}
      aria-label="Configuração necessária para enviar cadastros ao Asaas"
    >
      <h3>O que precisa estar pronto para enviar cadastros</h3>
      <p className={styles.help}>
        {isSandbox
          ? "Esta preparação é feita pelo administrador do Agenbarber. No Sandbox, os cadastros e pagamentos são simulados, sem movimentar dinheiro real."
          : "Esta preparação é feita pelo administrador do Agenbarber. A análise dos dados e documentos de cada barbearia será feita pelo Asaas após o envio."}
      </p>
      <ol className={styles.setupSteps}>
        {steps.map((step) => (
          <li key={step.title} data-done={step.done}>
            <span>
              {step.done ? <Check size={18} /> : <Circle size={18} />}
            </span>
            <div>
              <strong>
                {step.title}
                <small>
                  {step.done ? "Registrado no sistema" : "Pendente"}
                </small>
              </strong>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {!isSandbox && !data.baas_confirmed && (
        <div className={styles.contactGuide}>
          <h4>Mensagem para apresentar sua operação ao Asaas</h4>
          <blockquote>
            Tenho o Agenbarber, um sistema de gestão para barbearias. Quero
            habilitar BaaS e criar subcontas via API para que cada barbearia
            receba Pix, cartão e assinaturas pelo sistema. Quais são os
            requisitos, custos e etapas de homologação para minha empresa?
          </blockquote>
          <a
            href="https://docs.asaas.com/docs/sobre-baas"
            target="_blank"
            rel="noopener noreferrer"
          >
            Consultar os requisitos oficiais do Asaas
          </a>
        </div>
      )}
      {isSandbox && (
        <p className={styles.help}>
          A liberação de recebimentos reais depende da homologação da operação
          de produção com o Asaas. As opções habilitadas no Sandbox valem
          somente para testes.{" "}
          <a
            href="https://docs.asaas.com/docs/como-configurar-sua-conta-no-sandbox"
            target="_blank"
            rel="noopener noreferrer"
          >
            Consultar a configuração oficial do Sandbox
          </a>
        </p>
      )}
    </section>
  );
}
