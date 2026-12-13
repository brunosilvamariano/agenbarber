"use client";
import { useEffect, useState } from "react";
import { X, Copy, MessageCircle, Check, Clock3 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { paymentMethodLabels, displayPixKey } from "@/lib/manual-payments.mjs";
import { chargeLabels } from "@/lib/payment-labels";
import { dateLabel, shiftDate } from "@/lib/calendar";
import type { ManualPayment } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function ManualPaymentDialog({
  slug,
  id,
  onClose,
  onUpdated,
}: {
  slug: string;
  id: string;
  onClose: () => void;
  onUpdated: () => Promise<unknown>;
}) {
  const [data, setData] = useState<ManualPayment | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    api<ManualPayment>(`/customer/${slug}/manual/${id}`)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [slug, id]);
  async function report() {
    setBusy(true);
    setError("");
    try {
      await api(`/customer/${slug}/manual/${id}`, "PATCH");
      setData(await api<ManualPayment>(`/customer/${slug}/manual/${id}`));
      await onUpdated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      labelledBy="manual-payment-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="modal-close"
        aria-label="Fechar detalhes do pagamento"
        onClick={onClose}
        disabled={busy}
      >
        <X size={20} />
      </button>
      <span className="eyebrow">DIRETO COM SUA BARBEARIA</span>
      <h2 id="manual-payment-title">
        {data?.state === "paid"
          ? "Pagamento confirmado."
          : "Seu pagamento, com clareza."}
      </h2>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Buscando os detalhes…</p>}
      {data && (
        <div className={styles.fields}>
          <div className={styles.paymentSummary}>
            <strong>{money(data.amount_cents)}</strong>
            <span>
              {data.reference} · {chargeLabels[data.state] || data.state}
            </span>
            <span>{paymentMethodLabels[data.billing_type]}</span>
          </div>
          {!!data.review_note && (
            <p className={styles.notice}>{data.review_note}</p>
          )}
          {data.state === "paid" ? (
            <p className={styles.success}>
              <Check size={18} /> Recebimento registrado pela barbearia.
              {data.cycle_until &&
                ` Vigência até ${dateLabel(shiftDate(data.cycle_until, -1), { day: "2-digit", month: "2-digit", year: "numeric" })}.`}
            </p>
          ) : data.billing_type === "PIX_MANUAL" ? (
            <>
              {data.pix ? (
                <div className={styles.pixInstructions}>
                  <span>1. Faça o Pix no aplicativo do seu banco</span>
                  <strong>{data.pix.holder}</strong>
                  <code>{displayPixKey(data.pix.type, data.pix.key)}</code>
                  <button
                    className={styles.secondary}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(data.pix!.key);
                        setCopied(true);
                      } catch {
                        setError(
                          "Não foi possível copiar. Selecione a chave acima.",
                        );
                      }
                    }}
                  >
                    <Copy size={16} />
                    {copied ? "Chave copiada" : "Copiar chave Pix"}
                  </button>
                  <small>
                    Confira o favorecido e o valor no seu banco antes de pagar.
                  </small>
                </div>
              ) : (
                <p className={styles.notice}>
                  O Pix ainda não está disponível. Fale com a barbearia.
                </p>
              )}
              <div className={styles.pixInstructions}>
                <span>2. Envie o comprovante à barbearia</span>
                <p>
                  O WhatsApp abre com a referência do pagamento. Anexe o
                  comprovante na conversa e envie.
                </p>
                {data.whatsapp_url && (
                  <a
                    className={styles.primary}
                    href={data.whatsapp_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={18} />
                    Abrir WhatsApp
                  </a>
                )}
              </div>
              <div className={styles.pixInstructions}>
                <span>3. Avise que enviou e aguarde a conferência</span>
                {data.state === "review" ? (
                  <p className={styles.success}>
                    <Clock3 size={17} />A barbearia foi avisada. Seu pagamento
                    aguarda aprovação.
                  </p>
                ) : (
                  <button
                    className={styles.secondary}
                    disabled={busy || !data.pix || !data.whatsapp_url}
                    onClick={() => void report()}
                  >
                    <Check size={17} />
                    {busy ? "Avisando…" : "Já enviei o comprovante"}
                  </button>
                )}
                <small>
                  Abrir o WhatsApp ou avisar o envio não confirma o pagamento. A
                  aprovação depende da conferência da barbearia.
                </small>
              </div>
            </>
          ) : (
            <p className={styles.notice}>
              Pague pessoalmente na barbearia.{" "}
              {data.billing_type === "CARD_AT_SHOP"
                ? "O cartão será passado na maquininha. "
                : ""}
              O responsável registrará o recebimento.
              {data.membership_id
                ? " Seu plano será liberado após essa confirmação."
                : ""}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
