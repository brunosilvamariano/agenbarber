"use client";
import { useState, type FormEvent } from "react";
import { X, ArrowRight, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { paymentMethods } from "@/lib/manual-payments.mjs";
import type {
  CustomerPlan,
  CustomerVisit,
  CustomerCharge,
} from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerCheckout({
  slug,
  plan,
  visit,
  pixConfigured,
  onClose,
  onDone,
}: {
  slug: string;
  plan?: CustomerPlan;
  visit?: CustomerVisit;
  pixConfigured: boolean;
  onClose: () => void;
  onDone: (charge: CustomerCharge) => Promise<void>;
}) {
  const [method, setMethod] = useState(
      pixConfigured ? "PIX_MANUAL" : "CARD_AT_SHOP",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [requestKey] = useState(() => crypto.randomUUID());
  const price = plan?.price_cents ?? visit?.outstanding_cents ?? 0;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const charge = await api<CustomerCharge>(
        `/customer/${slug}/${plan ? "memberships" : "charges"}`,
        "POST",
        {
          request_key: requestKey,
          plan_id: plan?.id,
          appointment_id: visit?.id,
          quoted_price_cents: plan?.price_cents,
          payment_method: method,
        },
      );
      await onDone(charge);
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
        onClick={onClose}
        disabled={busy}
      >
        <X size={20} />
      </button>
      <span className="eyebrow">SEU CUIDADO, DO SEU JEITO</span>
      <h2 id="checkout-title">
        {plan ? "Seu próximo mês de cuidado." : "Como prefere pagar?"}
      </h2>
      <p className={styles.description}>
        {plan?.name || "Seu atendimento"} ·{" "}
        <strong>
          {money(price)}
          {plan ? " / mês" : ""}
        </strong>
      </p>
      <form className={styles.fields} onSubmit={submit}>
        <label>
          Forma de pagamento
          <SelectField
            label="Forma de pagamento"
            value={method}
            onChange={setMethod}
            options={paymentMethods.filter(
              (m) => pixConfigured || m.value !== "PIX_MANUAL",
            )}
          />
        </label>
        <p className={styles.notice}>
          {method === "PIX_MANUAL"
            ? "O Pix vai diretamente para a barbearia. Envie o comprovante pelo WhatsApp e aguarde a conferência."
            : method === "CARD_AT_SHOP"
              ? "O cartão será passado na maquininha, pessoalmente na barbearia."
              : "Combine o pagamento no atendimento. A barbearia registrará o recebimento."}
        </p>
        {plan && (
          <p className={styles.privacy}>
            <ShieldCheck size={18} />A validade começa na aprovação do
            pagamento. Ao renovar antes do vencimento, você mantém os dias
            restantes. Cada mensalidade é paga por você, sem cobrança
            automática.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button className={styles.primary} disabled={busy}>
          <ArrowRight size={18} />
          {busy
            ? "Salvando…"
            : plan
              ? "Solicitar mensalidade"
              : "Salvar forma de pagamento"}
        </button>
      </form>
    </Modal>
  );
}
