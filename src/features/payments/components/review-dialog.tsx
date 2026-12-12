"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";
import { Check, ShieldCheck, X } from "lucide-react";
export function ReviewDialog() {
  const { review, setReview, busy, action, refresh, setToast } = usePlatform();
  if (!review) return null;
  return (
    <Modal labelledBy="review-title" onClose={() => setReview(null)}>
      <button
        className="modal-close"
        aria-label="Fechar"
        onClick={() => setReview(null)}
      >
        <X />
      </button>
      <span className="modal-icon">
        <ShieldCheck size={28} />
      </span>
      <h2 id="review-title">Vamos conferir este Pix?</h2>
      <p>
        Abra sua conta bancária e confirme o recebimento antes de liberar a
        assinatura.
      </p>
      <dl className="pix-details">
        <div>
          <dt>Barbearia</dt>
          <dd>{review.shop_name}</dd>
        </div>
        <div>
          <dt>Valor esperado</dt>
          <dd>{money(review.amount)}</dd>
        </div>
        <div>
          <dt>Nova validade ao aprovar</dt>
          <dd>Um mês a partir de hoje ou do vencimento atual, se futuro.</dd>
        </div>
      </dl>
      {review.note && <blockquote>{review.note}</blockquote>}
      <div className="modal-actions">
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void action(async () => {
              await api(`/payments/${review.id}/review`, "POST", {
                decision: "reject",
              });
              await refresh();
              setReview(null);
              setToast("Pagamento marcado como não confirmado.");
            })
          }
        >
          Não recebido
        </button>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            void action(async () => {
              const r = await api(`/payments/${review.id}/review`, "POST", {
                decision: "approve",
              });
              await refresh();
              setReview(null);
              setToast("Acesso liberado até " + date(r.expires));
            })
          }
        >
          <Check size={17} /> Recebi · liberar um mês
        </button>
      </div>
    </Modal>
  );
}
