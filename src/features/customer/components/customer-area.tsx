"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock3,
  Crown,
  Wallet,
  Plus,
  LogOut,
  Check,
  RefreshCw,
  ExternalLink,
  QrCode,
  Scissors,
} from "lucide-react";
import { BookingShell } from "@/features/booking/components/booking-shell";
import { CustomerAuth } from "./customer-auth";
import { CustomerCheckout } from "./customer-checkout";
import { PixPayment } from "./pix-payment";
import { useCustomerAccount } from "../hooks/use-customer-account";
import { api } from "@/lib/api";
import { chargeLabels } from "@/lib/payment-labels";
import { money } from "@/lib/format";
import {
  dateLabel,
  localDate,
  statusLabels,
  weekDays,
  shiftDate,
} from "@/lib/calendar";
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
          <CustomerAuth slug={shop.slug} onAuthenticated={setAccount} />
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
                  {!!data.memberships.length && (
                    <>
                      <h2 className={styles.sectionTitle}>
                        Seus planos contratados
                      </h2>
                      <div className={styles.grid}>
                        {data.memberships.map((member) => (
                          <article className={styles.card} key={member.id}>
                            <div className={styles.cardHead}>
                              <span>
                                <Crown size={23} />
                              </span>
                              <small className={styles.badge}>
                                {member.state === "cancelled"
                                  ? "Renovações canceladas"
                                  : member.cycles.some(
                                        (cycle) =>
                                          cycle.state === "paid" &&
                                          cycle.cycle_from! <= localDate() &&
                                          cycle.cycle_until! > localDate(),
                                      )
                                    ? "Mensalidade paga"
                                    : "Aguardando pagamento"}
                              </small>
                            </div>
                            <h3>{member.plan.name}</h3>
                            <div className={styles.price}>
                              {money(member.plan.price_cents)}
                              <small> / mês</small>
                            </div>
                            <p>
                              {member.plan.weekdays
                                .map((day) => weekDays[day])
                                .join(" · ")}
                            </p>
                            {member.cycles
                              .filter((cycle) => cycle.state === "paid")
                              .slice(0, 2)
                              .map((cycle) => (
                                <p key={cycle.id}>
                                  Ciclo de{" "}
                                  {dateLabel(cycle.cycle_from!, {
                                    day: "2-digit",
                                    month: "2-digit",
                                  })}{" "}
                                  até{" "}
                                  {dateLabel(
                                    shiftDate(cycle.cycle_until!, -1),
                                    { day: "2-digit", month: "2-digit" },
                                  )}{" "}
                                  ·{" "}
                                  {member.plan.max_uses === null
                                    ? "Usos ilimitados"
                                    : `${Math.max(0, member.plan.max_uses - cycle.used)} de ${member.plan.max_uses} visitas disponíveis`}
                                </p>
                              ))}
                            <div className={styles.actions}>
                              <button
                                className={styles.secondary}
                                disabled={busy}
                                onClick={() =>
                                  void action(
                                    () =>
                                      api(
                                        `/customer/${shop.slug}/memberships/${member.id}`,
                                        "POST",
                                      ),
                                    "Situação do plano atualizada.",
                                  )
                                }
                              >
                                <RefreshCw size={15} />
                                Atualizar plano
                              </button>
                              {["pending", "active"].includes(member.state) && (
                                <button
                                  className={styles.secondary}
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      confirm(
                                        "Cancelar as próximas renovações deste plano? O período já pago continua disponível até o fim da vigência.",
                                      )
                                    )
                                      void action(
                                        () =>
                                          api(
                                            `/customer/${shop.slug}/memberships/${member.id}`,
                                            "DELETE",
                                          ),
                                        "Próximas renovações canceladas.",
                                      );
                                  }}
                                >
                                  Cancelar renovações
                                </button>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                  <h2 className={styles.sectionTitle}>Planos da {shop.name}</h2>
                  {data.plans.length ? (
                    <div className={styles.grid}>
                      {data.plans.map((plan) => (
                        <article className={styles.card} key={plan.id}>
                          <div className={styles.cardHead}>
                            <span>
                              <Crown size={23} />
                            </span>
                            <small className={styles.badge}>MENSAL</small>
                          </div>
                          <h3>{plan.name}</h3>
                          <div className={styles.price}>
                            {money(plan.price_cents)}
                            <small> / mês</small>
                          </div>
                          {plan.description && <p>{plan.description}</p>}
                          <ul className={styles.features}>
                            <li>
                              <CalendarDays size={16} />
                              {plan.weekdays
                                .map((day) => weekDays[day])
                                .join(" · ")}
                            </li>
                            <li>
                              <Scissors size={16} />
                              {plan.services
                                ?.map((service) => service.name)
                                .join(" + ")}
                            </li>
                            <li>
                              <Check size={16} />
                              {plan.max_uses === null
                                ? "Visitas ilimitadas durante o ciclo"
                                : `${plan.max_uses} visitas por ciclo mensal`}
                            </li>
                            <li>
                              <Clock3 size={16} />
                              Conforme a disponibilidade da agenda
                            </li>
                          </ul>
                          <button
                            className={styles.primary}
                            disabled={busy || !data.payments.configured}
                            onClick={() => setCheckout({ plan })}
                          >
                            Escolher este plano
                          </button>
                          {!data.payments.configured && (
                            <p>
                              A barbearia está preparando o pagamento online dos
                              planos.
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.empty}>
                      <Crown size={32} />
                      <h2>Seu cuidado pode ter um plano.</h2>
                      <p>
                        Quando a barbearia disponibilizar planos, você poderá
                        conhecer as condições e contratar por aqui.
                      </p>
                    </div>
                  )}
                </section>
              )}
              {tab === "payments" && (
                <section
                  id="panel-payments"
                  role="tabpanel"
                  aria-labelledby="tab-payments"
                >
                  {data.payments.environment === "sandbox" && (
                    <p className={styles.notice}>
                      Ambiente de testes Asaas. As cobranças abaixo não
                      representam pagamentos reais.
                    </p>
                  )}
                  <h2 className={styles.sectionTitle}>Suas cobranças</h2>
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
                          <h3>
                            {charge.membership_id
                              ? "Mensalidade do plano"
                              : "Seu atendimento"}
                          </h3>
                          <div className={styles.price}>
                            {money(charge.amount_cents)}
                          </div>
                          <p>
                            Vencimento:{" "}
                            {dateLabel(charge.due_date, {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          <p>
                            {charge.billing_type === "PIX"
                              ? "Pix"
                              : "Cartão de crédito"}
                          </p>
                          <div className={styles.actions}>
                            {charge.state === "pending" &&
                              charge.billing_type === "PIX" && (
                                <button
                                  className={styles.primary}
                                  onClick={() => setPix(charge)}
                                >
                                  <QrCode size={17} />
                                  Ver Pix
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
                                {charge.state === "pending"
                                  ? "Abrir pagamento"
                                  : "Ver fatura"}
                              </a>
                            )}
                            <button
                              className={styles.secondary}
                              disabled={busy}
                              onClick={() =>
                                void action(
                                  () =>
                                    api(
                                      `/customer/${shop.slug}/charges/${charge.id}`,
                                      "POST",
                                    ),
                                  "Situação consultada no Asaas.",
                                )
                              }
                            >
                              <RefreshCw size={15} />
                              Atualizar situação
                            </button>
                          </div>
                          {["uncertain", "creating"].includes(charge.state) && (
                            <p>
                              A solicitação está em conferência. Consulte a
                              situação antes de tentar gerar outra cobrança.
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.empty}>
                      <Wallet size={32} />
                      <h2>Seu financeiro, sem complicação.</h2>
                      <p>
                        As cobranças de atendimentos e planos aparecerão aqui
                        quando você gerar um pagamento.
                      </p>
                    </div>
                  )}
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
          environment={data.payments.environment}
          onClose={() => setCheckout(null)}
          onDone={async () => {
            await load();
            setTab("payments");
            setNotice(
              "Solicitação enviada ao Asaas. Conclua o pagamento na cobrança abaixo.",
            );
          }}
        />
      )}
      {pix && (
        <PixPayment
          slug={shop.slug}
          charge={pix}
          onClose={() => setPix(null)}
        />
      )}
    </BookingShell>
  );
}
