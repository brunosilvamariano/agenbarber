"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CalendarDays, Crown, Wallet, Plus, LogOut } from "lucide-react";
import { BookingShell } from "@/features/booking/components/booking-shell";
import { CustomerAuth } from "./customer-auth";
import { CustomerCheckout } from "./customer-checkout";
import { ManualPaymentDialog } from "./manual-payment-dialog";
import { CustomerPlansPanel } from "./customer-plans-panel";
import { CustomerChargeCards } from "./customer-charge-cards";
import { paymentMethodLabels } from "@/lib/manual-payments.mjs";
import { useCustomerAccount } from "../hooks/use-customer-account";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { dateLabel, localDate, statusLabels } from "@/lib/calendar";
import { publicBookingPath } from "@/lib/routes";
import type { BookingShop } from "@/types/booking";
import type {
  CustomerCharge,
  CustomerOverview,
  CustomerPlan,
  CustomerVisit,
} from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerArea({
  shop,
  claimToken = "",
}: {
  shop: BookingShop;
  claimToken?: string;
}) {
  const {
    account,
    setAccount,
    loading,
    logout,
    error: sessionError,
  } = useCustomerAccount(shop.slug);
  const [data, setData] = useState<CustomerOverview | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("visits"),
    [claim, setClaim] = useState("");
  const [checkout, setCheckout] = useState<{
      plan?: CustomerPlan;
      visit?: CustomerVisit;
    } | null>(null),
    [pix, setPix] = useState<CustomerCharge | null>(null);
  const load = useCallback(async () => {
    const next = await api<CustomerOverview>(`/customer/${shop.slug}/overview`);
    setData(next);
    return next;
  }, [shop.slug]);
  useEffect(() => {
    if (!account) return;
    let alive = true;
    api<CustomerOverview>(`/customer/${shop.slug}/overview`)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    const refresh = () => {
      if (document.visibilityState === "visible") void load().catch(() => {});
    };
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [account?.id, shop.slug, load]);
  useEffect(() => {
    if (!account || !claimToken) return;
    let alive = true;
    api(`/customer/${shop.slug}/claim`, "POST", { token: claimToken })
      .then(() => load())
      .then(() => {
        if (alive) setNotice("Seu agendamento foi salvo no histórico.");
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [account?.id, shop.slug, claimToken, load]);
  async function action(task: () => Promise<unknown>, message = "") {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await task();
      await load();
      if (message) setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importBooking(event: FormEvent) {
    event.preventDefault();
    const token =
      claim
        .trim()
        .match(/(?:confirmacao\/)?([A-Za-z0-9_-]{43})(?:[?#].*)?$/)?.[1] || "";
    await action(
      () => api(`/customer/${shop.slug}/claim`, "POST", { token }),
      "Agendamento adicionado ao histórico.",
    );
  }
  const upcoming =
    data?.visits
      .filter(
        (visit) =>
          ["scheduled", "confirmed", "in_progress"].includes(visit.status) &&
          visit.ends_at >= localDate() + "T00:00",
      )
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at)) || [];
  const previous =
    data?.visits.filter(
      (visit) => !upcoming.some((next) => next.id === visit.id),
    ) || [];
  function visitCard(visit: CustomerVisit) {
    return (
      <article className={styles.card} key={visit.id}>
        <div className={styles.cardHead}>
          <span>
            <CalendarDays size={22} />
          </span>
          <small className={styles.badge}>{statusLabels[visit.status]}</small>
        </div>
        <div className={styles.time}>
          {visit.starts_at.slice(11)} – {visit.ends_at.slice(11)}
        </div>
        <div className={styles.date}>
          {dateLabel(visit.starts_at.slice(0, 10), {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
        <div className={styles.services}>
          {visit.services.map((service) => service.name).join(" + ")}
        </div>
        <p>
          {visit.barber_name} · {visit.duration} minutos
        </p>
        {visit.plan_name && (
          <p>
            Incluído no {visit.plan_name}: {money(visit.plan_discount_cents)}
          </p>
        )}
        <p>
          {paymentMethodLabels[visit.payment_method] || "Pagar na barbearia"}
        </p>
        <div className={styles.total}>
          <span>
            {visit.payment_status === "paid"
              ? "Pagamento confirmado"
              : visit.payment_status === "plan"
                ? "Coberto pelo plano"
                : "Valor a pagar"}
          </span>
          <strong>
            {money(
              visit.payment_status === "paid"
                ? visit.payable_cents
                : visit.outstanding_cents,
            )}
          </strong>
        </div>
        {!["cancelled", "no_show"].includes(visit.status) &&
          visit.outstanding_cents > 0 && (
            <>
              <button
                className={styles.primary}
                disabled={!data?.payments.configured || busy}
                onClick={() => setCheckout({ visit })}
              >
                <Wallet size={16} />
                Pagar atendimento
              </button>
              {!data?.payments.configured && (
                <p>Pagamento disponível na barbearia.</p>
              )}
            </>
          )}
      </article>
    );
  }
  return (
    <BookingShell shop={shop}>
      {loading ? (
        <p role="status">Preparando sua área…</p>
      ) : !account ? (
        <section className={styles.authWrap}>
          <span className={styles.eyebrow}>ÁREA DO CLIENTE · {shop.name}</span>
          <h1>Seu próximo cuidado começa aqui.</h1>
          {claimToken && (
            <p className={styles.description}>
              Entre ou crie sua conta para guardar este agendamento no seu
              histórico.
            </p>
          )}
          <CustomerAuth
            shopName={shop.name}
            slug={shop.slug}
            onAuthenticated={setAccount}
          />
          {sessionError && <p className={styles.error}>{sessionError}</p>}
        </section>
      ) : (
        <>
          <section className={styles.hero}>
            <div>
              <span className={styles.eyebrow}>SEU ESPAÇO NA {shop.name}</span>
              <h1>Bom ter você aqui, {account.name.split(" ")[0]}.</h1>
              <p className={styles.description}>
                Seus horários, visitas e cuidados em um só lugar.
              </p>
            </div>
            <div className={styles.actions}>
              <Link
                className={styles.primary}
                href={publicBookingPath(shop.slug)}
              >
                <Plus size={17} />
                Agendar horário
              </Link>
              <button
                className={styles.secondary}
                onClick={() =>
                  void logout()
                    .then(() => setData(null))
                    .catch((e) => setError(e.message))
                }
                disabled={busy}
              >
                <LogOut size={16} />
                Sair
              </button>
            </div>
          </section>
          <nav
            className={styles.tabs}
            role="tablist"
            aria-label="Área do cliente"
          >
            {[
              { id: "visits", label: "Agendamentos", icon: CalendarDays },
              { id: "plans", label: "Meu plano", icon: Crown },
              { id: "payments", label: "Pagamentos", icon: Wallet },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                aria-controls={`panel-${id}`}
                aria-selected={tab === id}
                onClick={() => setTab(id)}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav>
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
          {!data ? (
            <p role="status">Buscando seus detalhes…</p>
          ) : (
            <>
              {tab === "visits" && (
                <section
                  id="panel-visits"
                  role="tabpanel"
                  aria-labelledby="tab-visits"
                >
                  <h2 className={styles.sectionTitle}>
                    Seus próximos horários
                  </h2>
                  {upcoming.length ? (
                    <div className={styles.grid}>{upcoming.map(visitCard)}</div>
                  ) : (
                    <div className={styles.empty}>
                      <CalendarDays size={32} />
                      <h2>Um tempo reservado para você.</h2>
                      <p>Seus próximos agendamentos aparecerão aqui.</p>
                      <Link
                        className={styles.primary}
                        href={publicBookingPath(shop.slug)}
                      >
                        Escolher um horário
                      </Link>
                    </div>
                  )}
                  {!!previous.length && (
                    <>
                      <h2 className={styles.sectionTitle}>
                        Seu histórico de visitas
                      </h2>
                      <div className={styles.grid}>
                        {previous.map(visitCard)}
                      </div>
                    </>
                  )}
                  <div className={styles.claim}>
                    <h2>Já agendou antes de criar sua conta?</h2>
                    <p>
                      Cole o link de confirmação para salvar esse atendimento no
                      seu histórico. Cada link adiciona somente o agendamento
                      correspondente.
                    </p>
                    <form onSubmit={importBooking}>
                      <input
                        aria-label="Link de confirmação do agendamento"
                        value={claim}
                        onChange={(event) => setClaim(event.target.value)}
                        placeholder="Cole seu link de confirmação"
                        required
                      />
                      <button className={styles.secondary} disabled={busy}>
                        Adicionar ao histórico
                      </button>
                    </form>
                  </div>
                </section>
              )}
              {tab === "plans" && (
                <section
                  id="panel-plans"
                  role="tabpanel"
                  aria-labelledby="tab-plans"
                >
                  <CustomerPlansPanel
                    data={data}
                    onChoose={(plan) => setCheckout({ plan })}
                    busy={busy}
                    onEnd={(id) => {
                      if (
                        confirm(
                          "Encerrar esta contratação? O período já pago continua válido. Combine qualquer devolução diretamente com a barbearia.",
                        )
                      )
                        void action(
                          () =>
                            api(
                              `/customer/${shop.slug}/memberships/${id}`,
                              "DELETE",
                            ),
                          "Contratação encerrada. O período já pago foi preservado.",
                        );
                    }}
                  />
                </section>
              )}
              {tab === "payments" && (
                <section
                  id="panel-payments"
                  role="tabpanel"
                  aria-labelledby="tab-payments"
                >
                  <CustomerChargeCards charges={data.charges} onOpen={setPix} />
                </section>
              )}
            </>
          )}
        </>
      )}
      {checkout && data && (
        <CustomerCheckout
          slug={shop.slug}
          {...checkout}
          pixConfigured={data.payments.pix_configured}
          onClose={() => setCheckout(null)}
          onDone={async (charge) => {
            await load();
            setTab("payments");
            setPix(charge);
            setNotice(
              "Forma de pagamento salva. A confirmação será feita pela barbearia.",
            );
          }}
        />
      )}
      {pix && (
        <ManualPaymentDialog
          slug={shop.slug}
          id={pix.id}
          onUpdated={load}
          onClose={() => setPix(null)}
        />
      )}
    </BookingShell>
  );
}
