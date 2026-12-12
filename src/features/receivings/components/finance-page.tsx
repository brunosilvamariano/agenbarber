"use client";
import { useCallback, useEffect, useState } from "react";
import { Wallet, RefreshCw, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { dateLabel } from "@/lib/calendar";
import { BusinessState } from "@/features/business/components/business-state";
import { useBusiness } from "@/features/business/components/business-provider";
import { ActivationCard } from "@/features/payment-activation/components/activation-card";
import { WalletPanel } from "./wallet-panel";
import walletStyles from "../styles/receivings.module.css";
import type { ShopFinance } from "@/types/customer";
import { chargeLabels } from "@/lib/payment-labels";
import styles from "@/features/customer/styles/customer.module.css";
export function FinancePage() {
  const { canManage } = useBusiness();
  const [data, setData] = useState<ShopFinance | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [walletRevision, setWalletRevision] = useState(0);
  const load = useCallback(async () => {
    const next = await api<ShopFinance>("/business/finance");
    setData(next);
    setWalletRevision((value) => value + 1);
    return next;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  async function refreshCharge(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/business/finance/charges/${id}`, "POST");
      await load();
      setNotice("Cobrança conferida no Asaas.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function cancelCharge(id: string) {
    if (
      !confirm(
        "Cancelar esta cobrança de atendimento no Asaas? Esta ação não realiza estorno de valores já pagos.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(`/business/finance/charges/${id}`, "DELETE");
      await load();
      setNotice(
        "Cobrança cancelada no Asaas. O atendimento pode ser cancelado na agenda.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <BusinessState />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={styles.success} role="status">
          {notice}
        </p>
      )}
      {data && <WalletPanel revision={walletRevision} />}
      {data?.connection.configured ? (
        <details className={walletStyles.accountDetails}>
          <summary>Minha conta Asaas · cadastro e verificação</summary>
          <ActivationCard onUpdated={load} />
        </details>
      ) : (
        <ActivationCard onUpdated={load} />
      )}
      {!data ? (
        <p role="status">Preparando seu financeiro…</p>
      ) : (
        <>
          <h2 className={styles.sectionTitle}>Cobranças dos clientes</h2>
          {data.charges.length ? (
            <div className={styles.grid}>
              {data.charges.map((charge) => (
                <article className={styles.card} key={charge.id}>
                  <div className={styles.cardHead}>
                    <span>
                      <Wallet size={22} />
                    </span>
                    <small
                      className={`${styles.badge} ${styles[charge.state] || ""}`}
                    >
                      {chargeLabels[charge.state] || charge.state}
                    </small>
                  </div>
                  <h3>{charge.customer_name}</h3>
                  <strong className={styles.price}>
                    {money(charge.amount_cents)}
                  </strong>
                  <p>
                    {charge.membership_id
                      ? "Mensalidade do plano"
                      : "Pagamento de atendimento"}
                    <br />
                    {charge.billing_type === "PIX"
                      ? "Pix"
                      : "Cartão de crédito"}{" "}
                    · vence em{" "}
                    {dateLabel(charge.due_date, {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })}
                    {charge.environment === "sandbox" ? " · Teste" : ""}
                  </p>
                  <div className={styles.actions}>
                    <button
                      className={styles.secondary}
                      disabled={busy || !canManage}
                      onClick={() => void refreshCharge(charge.id)}
                    >
                      <RefreshCw size={16} />
                      Conferir pagamento
                    </button>
                    {charge.appointment_id && charge.state === "pending" && (
                      <button
                        className={styles.secondary}
                        disabled={busy || !canManage}
                        onClick={() => void cancelCharge(charge.id)}
                      >
                        Cancelar cobrança
                      </button>
                    )}
                    {charge.invoice_url && (
                      <a
                        className={styles.secondary}
                        href={charge.invoice_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={16} />
                        Fatura
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <Wallet size={32} />
              <h2>Seus recebimentos, com clareza.</h2>
              <p>
                As cobranças geradas pelos seus clientes aparecerão aqui, com
                valor, vencimento e situação.
              </p>
            </div>
          )}
          {!!data.memberships.length && (
            <>
              <h2 className={styles.sectionTitle}>Planos contratados</h2>
              <div className={styles.grid}>
                {data.memberships.map((member) => (
                  <article className={styles.card} key={member.id}>
                    <h3>{member.customer_name}</h3>
                    <p>
                      {member.plan.name} · {money(member.plan.price_cents)} por
                      mês
                    </p>
                    <small className={styles.badge}>
                      {member.state === "active"
                        ? "Ativo"
                        : member.state === "cancelled"
                          ? "Renovações canceladas"
                          : "Em preparação / aguardando pagamento"}
                    </small>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
