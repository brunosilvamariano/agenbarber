"use client";
import { Wallet, ArrowUpRight, ExternalLink } from "lucide-react";
import { money } from "@/lib/format";
import { dateLabel } from "@/lib/calendar";
import { paymentMethodLabels } from "@/lib/manual-payments.mjs";
import { chargeLabels } from "@/lib/payment-labels";
import type { CustomerCharge } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerChargeCards({
  charges,
  onOpen,
}: {
  charges: CustomerCharge[];
  onOpen: (charge: CustomerCharge) => void;
}) {
  return (
    <>
      <h2 className={styles.sectionTitle}>Meus pagamentos</h2>
      {charges.length ? (
        <div className={styles.grid}>
          {charges.map((c) => (
            <article key={c.id} className={styles.card}>
              <div className={styles.cardHead}>
                <span>
                  <Wallet size={22} />
                </span>
                <small className={styles.badge}>
                  {chargeLabels[c.state] || c.state}
                </small>
              </div>
              <h3>
                {c.membership_id ? "Mensalidade do plano" : "Seu atendimento"}
              </h3>
              <div className={styles.price}>{money(c.amount_cents)}</div>
              <p>{paymentMethodLabels[c.billing_type] || c.billing_type}</p>
              <p>Referência: {c.reference || c.id.slice(0, 8).toUpperCase()}</p>
              {c.review_note && (
                <p className={styles.notice}>{c.review_note}</p>
              )}
              {c.cycle_until && (
                <p>
                  Renovação em{" "}
                  {dateLabel(c.cycle_until, {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
              <div className={styles.actions}>
                {c.environment === "manual" ? (
                  <button
                    className={styles.secondary}
                    onClick={() => onOpen(c)}
                  >
                    <ArrowUpRight size={17} />
                    {c.state === "paid"
                      ? "Ver confirmação"
                      : "Ver instruções e comprovante"}
                  </button>
                ) : (
                  <>
                    {c.environment === "sandbox" && (
                      <p className={styles.notice}>Histórico de testes Asaas</p>
                    )}
                    {c.invoice_url && (
                      <a
                        className={styles.secondary}
                        href={c.invoice_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={16} />
                        Ver fatura anterior
                      </a>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <Wallet size={30} />
          <h2>Tudo em um só lugar.</h2>
          <p>As solicitações e confirmações de pagamento aparecerão aqui.</p>
        </div>
      )}
    </>
  );
}
