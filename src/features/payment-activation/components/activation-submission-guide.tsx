import { Clock3 } from "lucide-react";
import styles from "../styles/activation.module.css";

export function ActivationSubmissionGuide() {
  return (
    <section
      className={styles.submissionGuide}
      aria-label="Próximas etapas para enviar o cadastro"
    >
      <div className={styles.guideTitle}>
        <Clock3 size={21} />
        <h3>O envio ao Asaas ainda não está liberado.</h3>
      </div>
      <p>
        Ao salvar, seus dados ficam como <strong>rascunho no Agenbarber</strong>
        . Ainda não há um cadastro em análise no Asaas.
      </p>
      <ol className={styles.nextSteps}>
        <li>
          <span>1</span>
          <div>
            <strong>Agora: liberação pelo administrador do Agenbarber</strong>
            <p>
              O responsável pela plataforma precisa concluir a configuração de
              recebimentos com o Asaas.
            </p>
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            <strong>Depois: envie o cadastro da sua barbearia</strong>
            <p>
              Com o envio liberado, volte a Recebimentos, confira os dados e
              escolha “Enviar para ativação”. As etapas de identificação
              aparecerão aqui.
            </p>
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            <strong>Aprovação: análise feita pelo Asaas</strong>
            <p>
              Após o envio e a identificação solicitada, o Asaas informa a
              aprovação ou as pendências. Você acompanha a situação em
              Recebimentos.
            </p>
          </div>
        </li>
      </ol>
    </section>
  );
}
