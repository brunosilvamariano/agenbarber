"use client";
import { useState, type FormEvent } from "react";
import { X, Check, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { paymentMethods, paymentMethodLabels } from "@/lib/manual-payments.mjs";
import type { ManualFinance } from "@/types/customer";
import styles from "@/features/customer/styles/customer.module.css";
export type ReviewTarget = {
  charge?: ManualFinance["charges"][number];
  visit?: ManualFinance["unpaid_visits"][number];
  reject?: boolean;
};
export function ManualReviewDialog({
  target,
  onClose,
  onDone,
}: {
  target: ReviewTarget;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const [confirmed, setConfirmed] = useState(false),
    [note, setNote] = useState(""),
    [method, setMethod] = useState(
      target.charge?.billing_type ||
        (target.visit?.payment_method === "PIX_MANUAL"
          ? "PIX_AT_SHOP"
          : target.visit?.payment_method === "AT_SHOP"
            ? "CARD_AT_SHOP"
            : target.visit?.payment_method || "CASH"),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(
        target.charge
          ? `/business/finance/manual/charges/${target.charge.id}`
          : `/business/finance/manual/appointments/${target.visit!.id}`,
        target.charge ? "PATCH" : "POST",
        {
          action: target.reject ? "reject" : "approve",
          note,
          confirm_received: confirmed,
          payment_method: method,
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
  const value =
    target.charge?.amount_cents ?? target.visit?.outstanding_cents ?? 0;
  return (
    <Modal
      labelledBy="review-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="modal-close"
        aria-label="Fechar conferência"
        onClick={onClose}
        disabled={busy}
      >
        <X size={20} />
      </button>
      <span className="eyebrow">CADA RECEBIMENTO, CONFERIDO</span>
      <h2 id="review-title">
        {target.reject ? "Solicitar ajuste." : "Confirmar recebimento."}
      </h2>
      <p className={styles.description}>
        {target.charge?.customer_name || target.visit?.customer_name} ·{" "}
        <strong>{money(value)}</strong>
      </p>
      <form className={styles.fields} onSubmit={submit}>
        <fieldset className={styles.fields} disabled={busy}>
          {!target.reject && (
            <label>
              Como você recebeu?
              <SelectField
                label="Forma recebida"
                value={method}
                onChange={setMethod}
                options={paymentMethods}
              />
            </label>
          )}
          {target.charge && (
            <p>
              {paymentMethodLabels[target.charge.billing_type]} ·{" "}
              {target.charge.plan_name || "Atendimento"}
            </p>
          )}
          {target.reject ? (
            <label>
              O que o cliente precisa conferir?
              <textarea
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Explique o ajuste necessário"
              />
            </label>
          ) : (
            <>
              <p className={styles.privacy}>
                <ShieldCheck size={18} />
                Confira o crédito no banco, a venda na maquininha ou o dinheiro
                recebido.{" "}
                {target.charge?.membership_id
                  ? "A aprovação inicia a vigência ou acrescenta um mês após o período já pago."
                  : ""}
              </p>
              <label className={styles.consent}>
                <input
                  type="checkbox"
                  required
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  Conferi e confirmo o recebimento de{" "}
                  <strong>{money(value)}</strong>.
                </span>
              </label>
            </>
          )}
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button
          className={styles.primary}
          disabled={busy || (!target.reject && !confirmed)}
        >
          <Check size={17} />
          {busy
            ? "Registrando…"
            : target.reject
              ? "Enviar orientação ao cliente"
              : "Confirmar recebimento"}
        </button>
      </form>
    </Modal>
  );
}
