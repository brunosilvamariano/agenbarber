"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  RefreshCw,
  Check,
  Clock3,
  ArrowDownLeft,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { dateLabel } from "@/lib/calendar";
import { paymentMethodLabels } from "@/lib/manual-payments.mjs";
import { chargeLabels } from "@/lib/payment-labels";
import { BusinessState } from "@/features/business/components/business-state";
import { useBusiness } from "@/features/business/components/business-provider";
import type { ManualFinance } from "@/types/customer";
import { ManualSettingsForm } from "./manual-settings";
import { ManualReviewDialog, type ReviewTarget } from "./manual-review-dialog";
import ui from "@/features/customer/styles/customer.module.css";
import styles from "../styles/manual-finance.module.css";
export function FinancePage() {
  const { canManage } = useBusiness();
  const [data, setData] = useState<ManualFinance | null>(null),
    [error, setError] = useState(""),
    [filter, setFilter] = useState("review"),
    [target, setTarget] = useState<ReviewTarget | null>(null);
  const load = useCallback(async () => {
    const d = await api<ManualFinance>("/business/finance");
    setData(d);
    setError("");
    window.dispatchEvent(new Event("agenbarber:reminders-updated"));
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
    const visible = () => {
      if (document.visibilityState === "visible")
        void load().catch((e) => setError(e.message));
    };
    window.addEventListener("focus", visible);
    const timer = setInterval(visible, 60000);
    return () => {
      window.removeEventListener("focus", visible);
      clearInterval(timer);
    };
  }, [load]);
  const manual = data?.charges.filter((c) => c.environment === "manual") || [];
  const review = manual.filter((c) => c.state === "review"),
    pending = manual.filter((c) =>
      ["pending", "review", "rejected"].includes(c.state),
    ),
    paid = manual.filter((c) => c.state === "paid");
  const rows =
    filter === "review"
      ? review
      : filter === "pending"
        ? pending
        : filter === "paid"
          ? paid
          : data?.charges || [];
  return (
    <div className={styles.page}>
      <BusinessState />
      <section className={styles.hero}>
        <span className={styles.heroIcon}>
          <Wallet size={28} />
        </span>
        <div>
          <span className={styles.eyebrow}>SEU TRABALHO, BEM CUIDADO</span>
          <h2>Receber com tranquilidade.</h2>
          <p>
            Pix no seu banco, cartão na sua maquininha e cada pagamento
            conferido por você.
          </p>
        </div>
        <button
          className={ui.secondary}
          onClick={() => void load().catch((e) => setError(e.message))}
          aria-label="Atualizar recebimentos"
        >
          <RefreshCw size={18} />
        </button>
      </section>
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
      {!data ? (
        <p role="status">Organizando seus recebimentos…</p>
      ) : (
        <>
          <div className={styles.stats}>
            <article>
              <Clock3 size={20} />
              <span>Para conferir</span>
              <strong>{review.length}</strong>
              <small>Comprovantes informados pelos clientes</small>
            </article>
            <article>
              <ArrowDownLeft size={20} />
              <span>A receber</span>
              <strong>
                {money(pending.reduce((s, c) => s + c.amount_cents, 0))}
              </strong>
              <small>Solicitações manuais em aberto</small>
            </article>
            <article>
              <Check size={20} />
              <span>Recebimentos registrados</span>
              <strong>
                {money(paid.reduce((s, c) => s + c.amount_cents, 0))}
              </strong>
              <small>Histórico recente · até 300 pagamentos</small>
            </article>
          </div>
          <ManualSettingsForm
            key={JSON.stringify(data.settings)}
            settings={data.settings}
            disabled={!canManage}
            onSaved={load}
          />
          {!!data.legacy_subscriptions && (
            <p className={ui.notice}>
              Há {data.legacy_subscriptions} assinatura(s) online anterior(es).
              A cobrança automática dessas assinaturas pode continuar no Asaas.
              Confira e encerre as renovações no provedor antes de combinar
              pagamentos manuais com esses clientes.
            </p>
          )}
          <section className={styles.panel}>
            <header className={styles.panelHead}>
              <div>
                <h2>Pagamentos dos clientes</h2>
                <p>Abra uma solicitação para conferir o recebimento.</p>
              </div>
              <SlidersHorizontal size={20} />
            </header>
            <div className={styles.tabs} aria-label="Filtrar pagamentos">
              {[
                ["review", "Conferir · " + review.length],
                ["pending", "Em aberto"],
                ["paid", "Recebidos"],
                ["all", "Histórico completo"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {rows.length ? (
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>Cliente / referência</th>
                      <th>Pagamento</th>
                      <th>Valor</th>
                      <th>Situação</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <td data-label="Cliente">
                          <strong>{c.customer_name}</strong>
                          <small>
                            {c.plan_name ||
                              (c.starts_at
                                ? dateLabel(c.starts_at.slice(0, 10), {
                                    day: "2-digit",
                                    month: "2-digit",
                                  }) +
                                  " · " +
                                  c.starts_at.slice(11, 16)
                                : "Atendimento")}{" "}
                            · {c.reference || c.id.slice(0, 8)}
                          </small>
                        </td>
                        <td data-label="Forma">
                          {paymentMethodLabels[c.billing_type] ||
                            c.billing_type}
                          {c.environment === "sandbox" && (
                            <small>Histórico de testes Asaas</small>
                          )}
                        </td>
                        <td data-label="Valor">
                          <strong>{money(c.amount_cents)}</strong>
                        </td>
                        <td data-label="Situação">
                          <span className={styles.badge} data-state={c.state}>
                            {chargeLabels[c.state] || c.state}
                          </span>
                          {c.review_note && <small>{c.review_note}</small>}
                        </td>
                        <td data-label="Ações">
                          {c.environment === "manual" &&
                          ["pending", "review", "rejected"].includes(
                            c.state,
                          ) ? (
                            <div className={styles.rowActions}>
                              <button
                                disabled={!canManage}
                                onClick={() => setTarget({ charge: c })}
                              >
                                Conferir
                              </button>
                              <button
                                disabled={!canManage}
                                onClick={() =>
                                  setTarget({ charge: c, reject: true })
                                }
                              >
                                Pedir ajuste
                              </button>
                            </div>
                          ) : (
                            <span className={styles.note}>
                              {c.environment === "manual"
                                ? "Registrado"
                                : "Registro anterior"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.empty}>
                <Check size={28} />
                <h3>
                  {filter === "review"
                    ? "Tudo conferido por aqui."
                    : "Nenhum pagamento nesta seleção."}
                </h3>
                <p>As novas solicitações aparecerão nesta lista.</p>
              </div>
            )}
          </section>
          <section className={styles.panel}>
            <header className={styles.panelHead}>
              <div>
                <h2>Receber no atendimento</h2>
                <p>Registre Pix, dinheiro ou cartão passado na maquininha.</p>
              </div>
            </header>
            <div className={styles.visitList}>
              {data.unpaid_visits
                .filter((v) => !pending.some((c) => c.appointment_id === v.id))
                .map((v) => (
                  <article key={v.id}>
                    <div>
                      <strong>{v.customer_name}</strong>
                      <small>
                        {dateLabel(v.starts_at.slice(0, 10), {
                          day: "2-digit",
                          month: "long",
                        })}{" "}
                        · {v.starts_at.slice(11, 16)} ·{" "}
                        {paymentMethodLabels[v.payment_method] ||
                          "Pagar no local"}
                      </small>
                    </div>
                    <strong>{money(v.outstanding_cents)}</strong>
                    <button
                      className={ui.secondary}
                      disabled={!canManage}
                      onClick={() => setTarget({ visit: v })}
                    >
                      Registrar recebimento
                    </button>
                  </article>
                ))}
              {!data.unpaid_visits.filter(
                (v) => !pending.some((c) => c.appointment_id === v.id),
              ).length && (
                <p className={styles.note}>
                  Nenhum atendimento adicional com valor em aberto.
                </p>
              )}
            </div>
          </section>
        </>
      )}
      {target && (
        <ManualReviewDialog
          target={target}
          onClose={() => setTarget(null)}
          onDone={load}
        />
      )}
    </div>
  );
}
