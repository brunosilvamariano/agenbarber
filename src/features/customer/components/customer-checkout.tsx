"use client";
import { useState, type FormEvent } from "react";
import { X, ShieldCheck, ArrowRight, LoaderCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { formatDocumentInput } from "@/lib/brazilian-formats.mjs";
import type { CustomerPlan, CustomerVisit } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerCheckout({
  slug,
  plan,
  visit,
  environment,
  onClose,
  onDone,
}: {
  slug: string;
  plan?: CustomerPlan;
  visit?: CustomerVisit;
  environment: string | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [cpf, setCpf] = useState(""),
    [billing, setBilling] = useState("PIX"),
    [authorized, setAuthorized] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const price = plan?.price_cents ?? visit?.outstanding_cents ?? 0;
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(
        `/customer/${slug}/${plan ? "memberships" : "charges"}`,
        "POST",
        {
          plan_id: plan?.id,
          appointment_id: visit?.id,
          quoted_price_cents: plan?.price_cents,
          billing_type: billing,
          cpf,
          authorize_recurring: authorized,
        },
      );
      await onDone();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      labelledBy="checkout-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="modal-close"
        aria-label="Fechar pagamento"
        disabled={busy}
        onClick={onClose}
      >
        <X size={20} />
      </button>
      <span className="eyebrow">SEU PAGAMENTO</span>
      <h2 id="checkout-title">
        {plan ? "Seu cuidado, todo mês." : "Tudo certo com seu horário."}
      </h2>
      <p className={styles.description}>
        {plan ? plan.name : "Pagamento do atendimento"} ·{" "}
        <strong>
          {money(price)}
          {plan ? " por mês" : ""}
        </strong>
      </p>
      {environment === "sandbox" && (
        <p className={styles.notice}>
          Ambiente de testes Asaas. Esta cobrança não movimenta dinheiro real.
        </p>
      )}
      <form onSubmit={submit} className={styles.fields}>
        <fieldset disabled={busy} className={styles.fields}>
          <label>
            Como deseja pagar?
            <SelectField
              label="Forma de pagamento"
              value={billing}
              onChange={setBilling}
              options={[
                { value: "PIX", label: "Pix" },
                { value: "CREDIT_CARD", label: "Cartão de crédito" },
              ]}
            />
          </label>
          <label>
            CPF do titular
            <input
              value={cpf}
              onChange={(event) =>
                setCpf(formatDocumentInput(event.target.value))
              }
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={14}
              placeholder="000.000.000-00"
            />
          </label>
          <p className={styles.privacy}>
            <ShieldCheck size={16} />
            Seu CPF será enviado ao Asaas para identificar o pagador. Os dados
            do cartão são preenchidos na página segura do Asaas.
          </p>
          {plan && (
            <label className={styles.consent}>
              <input
                type="checkbox"
                checked={authorized}
                onChange={(event) => setAuthorized(event.target.checked)}
                required
              />
              <span>
                Autorizo cobranças mensais de <strong>{money(price)}</strong>{" "}
                para o plano {plan.name}. Posso cancelar as próximas renovações
                na minha área.{" "}
                {billing === "PIX"
                  ? "A cada mês, receberei uma cobrança Pix para pagar."
                  : "Após informar o cartão no Asaas, as próximas mensalidades poderão ser cobradas automaticamente."}
              </span>
            </label>
          )}
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button
          className={styles.primary}
          disabled={busy || (!!plan && !authorized)}
        >
          {busy ? (
            <LoaderCircle size={18} className={styles.spinner} />
          ) : (
            <ArrowRight size={18} />
          )}{" "}
          {busy
            ? "Preparando cobrança…"
            : plan
              ? "Confirmar assinatura"
              : "Gerar cobrança"}
        </button>
      </form>
    </Modal>
  );
}
