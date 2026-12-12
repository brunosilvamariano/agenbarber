"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Clock3,
  CreditCard,
  ExternalLink,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useBusiness } from "@/features/business/components/business-provider";
import { api } from "@/lib/api";
import type { PaymentActivation } from "@/types/payment-activation";
import { ActivationWizard } from "./activation-wizard";
import styles from "../styles/activation.module.css";
import { ActivationSubmissionGuide } from "./activation-submission-guide";

const stateLabels: Record<string, string> = {
  not_started: "Pronto para começar",
  draft: "Cadastro salvo",
  creating: "Enviando solicitação",
  uncertain: "Em conferência",
  pending: "Verificação em andamento",
  approved: "Recebimentos ativos",
  rejected: "Ajuste necessário",
  needs_update: "Atualize seu cadastro",
  connected: "Conta conectada",
};
export function ActivationCard({
  onUpdated,
}: {
  onUpdated: () => Promise<unknown>;
}) {
  const { canManage } = useBusiness();
  const [data, setData] = useState<PaymentActivation | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const next = await api<PaymentActivation>("/business/finance/activation");
      if (ticket === generation.current) {
        setData(next);
        setError("");
      }
    } catch (e) {
      if (ticket === generation.current) setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
    const focus = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", focus);
    const timer = window.setInterval(focus, 30000);
    return () => {
      generation.current++;
      window.removeEventListener("focus", focus);
      window.clearInterval(timer);
    };
  }, [load]);
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const next = await api<PaymentActivation>(
        "/business/finance/activation/refresh",
        "POST",
      );
      if (ticket === generation.current) setData(next);
      await onUpdated();
    } catch (e) {
      if (ticket === generation.current) setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [onUpdated]);
  useEffect(() => {
    if (!data?.retry_after || !["pending", "rejected"].includes(data.state))
      return;
    const timer = window.setTimeout(
      () => void refresh(),
      data.retry_after * 1000 + 500,
    );
    return () => window.clearTimeout(timer);
  }, [data?.retry_after, data?.state, refresh]);
  if (!data)
    return (
      <section className={styles.card} role="status">
        {error || "Preparando seus recebimentos…"}
      </section>
    );
  const ready = ["approved", "connected"].includes(data.state),
    draft = ["not_started", "draft"].includes(data.state),
    frozen = ["creating", "uncertain"].includes(data.state),
    missingIdentificationLink = data.documents.some(
      (doc) =>
        !doc.url && ["PENDING", "NOT_SENT", "REJECTED"].includes(doc.status),
    ),
    expiredIdentificationLink = data.documents.some(
      (doc) =>
        doc.url_expired &&
        ["PENDING", "NOT_SENT", "REJECTED"].includes(doc.status),
    );
  return (
    <>
      <section className={styles.card} aria-labelledby="activation-title">
        <div className={styles.cardTop}>
          <span className={styles.icon}>
            {ready ? <Check size={25} /> : <Wallet size={25} />}
          </span>
          <span className={styles.badge} data-ready={ready}>
            {draft && !data.available
              ? data.state === "draft"
                ? "Rascunho salvo · envio pendente"
                : "Envio ainda indisponível"
              : stateLabels[data.state]}
          </span>
        </div>
        <span className={styles.eyebrow}>
          SEUS RECEBIMENTOS, NO SEU CONTROLE
        </span>
        <h2 id="activation-title">
          {ready
            ? "Tudo pronto para receber."
            : draft
              ? data.available
                ? "Pix, cartão e mais tranquilidade."
                : data.state === "draft"
                  ? "Seu cadastro está salvo no Agenbarber."
                  : "Prepare seu cadastro de recebimentos."
              : frozen
                ? "Estamos conferindo sua solicitação."
                : "Só mais alguns cuidados."}
        </h2>
        <p className={styles.description}>
          {ready
            ? "Sua conta de pagamento Asaas está vinculada a esta barbearia. Você acessa os recebimentos pelo seu próprio painel Agenbarber."
            : draft
              ? data.available
                ? "Confira os dados e envie sua solicitação ao Asaas para iniciar a verificação."
                : "A configuração dos recebimentos pelo administrador do Agenbarber precisa ser concluída para liberar o envio ao Asaas."
              : frozen
                ? "Sua solicitação foi registrada. A equipe Agenbarber precisa conferir o retorno antes de continuar. Seu cadastro não será reenviado automaticamente."
                : "Acompanhe a verificação da sua conta e conclua as etapas solicitadas pelo Asaas."}
        </p>
        {data.environment === "sandbox" && (!draft || data.available) && (
          <p className={styles.notice}>
            Modo de testes · recebimentos de dinheiro real ainda não estão
            habilitados.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {draft ? (
          <>
            <div className={styles.benefits}>
              <span>
                <CreditCard size={18} />
                Pix e cartão
              </span>
              <span>
                <RefreshCw size={18} />
                Planos mensais
              </span>
              <span>
                <ShieldCheck size={18} />
                Verificação protegida
              </span>
            </div>
            {!data.available && <ActivationSubmissionGuide />}
            <button
              className={styles.primary}
              disabled={!canManage}
              onClick={() => setEditing(true)}
            >
              {data.available
                ? data.state === "draft"
                  ? "Continuar e enviar ao Asaas"
                  : "Criar minha conta de recebimentos"
                : data.state === "draft"
                  ? "Revisar rascunho"
                  : "Preencher cadastro"}
              <ChevronRight size={18} />
            </button>
          </>
        ) : (
          data.mode === "guided" &&
          !frozen && (
            <>
              <div className={styles.checks}>
                {[
                  ["commercialInfo", "Dados do titular"],
                  ["documentation", "Identificação"],
                  ["bankAccountInfo", "Conta de recebimentos"],
                ].map(([key, title]) => (
                  <div key={key}>
                    <span className={styles.checkIcon}>
                      {data.checks?.[key] === "APPROVED" ? (
                        <Check size={17} />
                      ) : (
                        <Clock3 size={17} />
                      )}
                    </span>
                    <span>
                      <strong>{title}</strong>
                      <small>
                        {data.checks?.[key] === "APPROVED"
                          ? "Concluído"
                          : data.checks?.[key] === "REJECTED"
                            ? "Precisa de ajuste"
                            : data.checks?.[key] === "AWAITING_APPROVAL"
                              ? "Em análise no Asaas"
                              : data.checks?.[key] === "PENDING"
                                ? key === "documentation"
                                  ? "Identificação pendente"
                                  : "Pendente no Asaas"
                                : "Consulta pendente"}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
              {!!data.documents.length && (
                <div className={styles.documents}>
                  <h3>Etapas de identificação</h3>
                  {data.documents.map((doc) => (
                    <div key={doc.id} className={styles.document}>
                      <FileCheck2 size={20} />
                      <span>
                        <strong>{doc.name}</strong>
                        <small>
                          {doc.status === "APPROVED"
                            ? "Aprovado"
                            : doc.status === "AWAITING_APPROVAL"
                              ? "Em análise"
                              : doc.status === "REJECTED"
                                ? "Reenvio necessário"
                                : doc.url_expired
                                  ? "Link vencido · atualização necessária"
                                  : "Aguardando envio"}
                        </small>
                      </span>
                      {doc.url &&
                        !["APPROVED", "AWAITING_APPROVAL"].includes(
                          doc.status,
                        ) && (
                          <a
                            className={styles.secondary}
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Enviar identificação
                            <ExternalLink size={14} />
                          </a>
                        )}
                    </div>
                  ))}
                </div>
              )}
              {!ready && missingIdentificationLink ? (
                <div className={styles.pendingLink} role="status">
                  <Clock3 size={20} aria-hidden="true" />
                  <div>
                    <h3>
                      {expiredIdentificationLink
                        ? "O Asaas retornou um link de identificação vencido."
                        : "Seu link de identificação ainda não está disponível."}
                    </h3>
                    <p>
                      {expiredIdentificationLink
                        ? "A validade informada pelo Asaas já terminou. Clique em “Consultar situação” para buscar um link atualizado. Se o Asaas mantiver o mesmo retorno, o suporte Agenbarber precisa solicitar a renovação à instituição."
                        : "O Asaas recebeu seu cadastro, mas ainda não retornou um link para esta etapa. Clique em “Consultar situação” para buscar a atualização."}
                    </p>
                    <p>
                      {expiredIdentificationLink
                        ? "Seu cadastro continua salvo. Não é necessário cadastrar a barbearia novamente."
                        : data.environment === "sandbox"
                          ? "Se continuar assim, a equipe Agenbarber precisa conferir a configuração das subcontas no Sandbox com o Asaas."
                          : "Se a pendência continuar, fale com o suporte Agenbarber para conferir a ativação com o Asaas."}
                    </p>
                  </div>
                </div>
              ) : (
                !ready &&
                !data.documents.some((doc) => doc.url) && (
                  <p className={styles.help}>
                    Consulte a situação para acompanhar o retorno do Asaas. As
                    etapas em análise serão atualizadas após a conferência da
                    instituição.
                  </p>
                )
              )}
              <div className={styles.buttons}>
                <button
                  className={styles.secondary}
                  disabled={busy || !canManage}
                  onClick={() => void refresh()}
                >
                  <RefreshCw size={16} />
                  {busy ? "Conferindo…" : "Consultar situação"}
                </button>
                {["needs_update", "rejected"].includes(data.state) && (
                  <button
                    className={styles.primary}
                    disabled={busy || !canManage}
                    onClick={() => setEditing(true)}
                  >
                    Atualizar meus dados
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
              {data.checked_at && (
                <p className={styles.help}>
                  Última conferência:{" "}
                  {new Date(data.checked_at).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                  .
                </p>
              )}
            </>
          )
        )}
        <p className={styles.provider}>
          Pagamentos processados pelo{" "}
          <a
            href="https://www.asaas.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Asaas
          </a>
          . A aprovação e as condições de recebimento seguem a análise da
          instituição.
        </p>
      </section>
      {editing && (
        <ActivationWizard
          data={data}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            generation.current++;
            setData(next);
            void onUpdated().catch(() => {});
          }}
        />
      )}
    </>
  );
}
