"use client";
import { SelectField } from "@/components/ui/select-field";
import { paymentMethods } from "@/lib/manual-payments.mjs";

import { DateField } from "@/components/ui/date-field";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Scissors,
  ShieldCheck,
  UserRound,
  AlertCircle,
  CalendarClock,
} from "lucide-react";
import type {
  BookingBarber,
  BookingCatalog,
  BookingQuote,
} from "@/types/booking";
import { api, ApiError } from "@/lib/api";
import { dateLabel, shiftDate, weekDays, displayPhone } from "@/lib/calendar";
import { money } from "@/lib/format";
import { publicBookingPath } from "@/lib/routes";
import { BookingShell } from "./booking-shell";
import Link from "next/link";
import { CustomerAuth } from "@/features/customer/components/customer-auth";
import { useCustomerAccount } from "@/features/customer/hooks/use-customer-account";
import styles from "../styles/booking.module.css";

const steps = ["Serviços", "Profissional", "Horário", "Seus dados"];
function weekday(date: string) {
  return new Date(date + "T12:00:00Z").getUTCDay();
}
function nextWorkingDate(barber: BookingBarber, date: string, until: string) {
  for (let i = 0; i <= 90; i++) {
    const day = shiftDate(date, i);
    if (day > until) break;
    if (barber.working_days.includes(weekday(day))) return day;
  }
  return date;
}
export function BookingPage({
  initialCatalog,
}: {
  initialCatalog: BookingCatalog;
}) {
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState("CARD_AT_SHOP");
  const customer = useCustomerAccount(initialCatalog.shop.slug);
  const [usePlan, setUsePlan] = useState(true);
  const [catalog, setCatalog] = useState(initialCatalog),
    [step, setStep] = useState(0);
  const [serviceIds, setServiceIds] = useState<number[]>([]),
    [barberId, setBarberId] = useState(0);
  const [date, setDate] = useState(catalog.booking_window.from),
    [stripStart, setStripStart] = useState(catalog.booking_window.from),
    [time, setTime] = useState("");
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [category, setCategory] = useState("Todos");
  const [quote, setQuote] = useState<BookingQuote | null>(null),
    [loading, setLoading] = useState(false),
    [slotError, setSlotError] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  const submissionKey = useRef(""),
    title = useRef<HTMLHeadingElement>(null);
  const selected = catalog.services.filter((s) => serviceIds.includes(s.id));
  const eligible = catalog.barbers.filter(
    (b) =>
      b.all_services || serviceIds.every((id) => b.service_ids.includes(id)),
  );
  const barber = eligible.find((b) => b.id === barberId);
  const baseTotal =
    quote?.total_cents ?? selected.reduce((sum, s) => sum + s.price_cents, 0);
  const discount = usePlan && quote?.benefit ? quote.benefit.discount_cents : 0;
  const total = baseTotal - discount;
  const duration =
    quote?.duration ?? selected.reduce((sum, s) => sum + s.duration, 0);
  const categories = [
    "Todos",
    ...new Set(catalog.services.map((s) => s.category)),
  ];
  const serviceKey = serviceIds.join(","),
    slug = catalog.shop.slug;
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    setName(customer.account?.name || "");
    setPhone(customer.account?.phone || "");
    submissionKey.current = "";
  }, [customer.account?.id]);
  useEffect(() => {
    if (!barberId || !serviceKey) {
      setQuote(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setSlotError("");
    setQuote(null);
    const query = new URLSearchParams({
      date,
      barber_id: String(barberId),
      service_ids: serviceKey,
    });
    api<BookingQuote>(`/booking/${slug}/availability?${query}`)
      .then((result) => {
        if (alive) {
          setQuote(result);
          setTime((current) => (result.slots.includes(current) ? current : ""));
        }
      })
      .catch((e) => {
        if (alive)
          setSlotError(
            e instanceof ApiError
              ? e.message
              : "Não foi possível carregar os horários. Tente novamente.",
          );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [barberId, serviceKey, date, retry, slug, customer.account?.id]);
  function toggleService(id: number) {
    const next = serviceIds.includes(id)
      ? serviceIds.filter((s) => s !== id)
      : [...serviceIds, id];
    setServiceIds(next);
    setTime("");
    setQuote(null);
    setError("");
    if (
      barber &&
      !barber.all_services &&
      next.some((service) => !barber.service_ids.includes(service))
    )
      setBarberId(0);
  }
  function chooseBarber(next: BookingBarber) {
    setBarberId(next.id);
    setTime("");
    setError("");
    const day = nextWorkingDate(next, date, catalog.booking_window.until);
    setDate(day);
    setStripStart(day);
  }
  function chooseDate(day: string) {
    setDate(day);
    setTime("");
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (step < 3) {
      if (step === 0 && !serviceIds.length) return;
      if (step === 1 && !barber) return;
      if (step === 2 && (!time || loading || !quote)) return;
      setError("");
      setStep(step + 1);
      return;
    }
    setError("");
    if (!customer.account) {
      setError(
        "Entre ou crie sua conta de cliente para guardar seu histórico e confirmar.",
      );
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (name.trim().length < 2) {
      setError("Informe seu nome para identificar o atendimento.");
      return;
    }
    if (!/^\d{10,11}$/.test(digits)) {
      setError("Informe seu WhatsApp com DDD, com 10 ou 11 dígitos.");
      return;
    }
    if (!quote || !quote.slots.includes(time) || !barber) {
      setError("Escolha novamente um horário disponível.");
      setStep(2);
      return;
    }
    if (!submissionKey.current) submissionKey.current = crypto.randomUUID();
    setBusy(true);
    try {
      const result = await api<{ token: string }>(`/booking/${slug}`, "POST", {
        name: name.trim(),
        phone: digits,
        service_ids: serviceIds,
        barber_id: barberId,
        date,
        time,
        quoted_total_cents: quote.total_cents,
        quoted_duration: quote.duration,
        use_plan: usePlan && !!quote.benefit,
        payment_method: paymentMethod,
        quoted_due_cents: total,
        submission_key: submissionKey.current,
      });
      router.replace(`${publicBookingPath(slug)}/confirmacao/${result.token}`);
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Não foi possível confirmar a reserva. Confira sua conexão e tente novamente.",
      );
      setBusy(false);
      if (e instanceof ApiError && [404, 409].includes(e.status)) {
        setTime("");
        setStep(2);
        setRetry((v) => v + 1);
        try {
          const updated = await api<BookingCatalog>(`/booking/${slug}`);
          setCatalog(updated);
          if (
            selected.some((s) => !updated.services.some((n) => n.id === s.id))
          ) {
            setServiceIds([]);
            setBarberId(0);
            setStep(0);
          }
        } catch {
          /* Keep contact fields and allow retry. */
        }
      }
    }
  }
  const canContinue =
    step === 0
      ? serviceIds.length > 0
      : step === 1
        ? !!barber
        : step === 2
          ? !!quote && !!time && !loading
          : !!customer.account && !customer.loading && !!quote && !loading;
  return (
    <BookingShell shop={catalog.shop}>
      <section className={styles.intro}>
        <span className={styles.eyebrow}>UM TEMPO PARA VOCÊ</span>
        <h1>Agende seu próximo cuidado.</h1>
        <p>
          Escolha o serviço, encontre seu horário e deixe o resto com a{" "}
          {catalog.shop.name}.
        </p>
      </section>
      {!catalog.shop.can_book ? (
        <section className={styles.unavailable}>
          <CalendarClock size={42} strokeWidth={1.5} />
          <h2>A agenda online estará disponível em breve.</h2>
          <p>
            Fale com a {catalog.shop.name} para consultar os próximos horários.
          </p>
          {catalog.shop.contact_url && (
            <a
              className={styles.primary}
              href={catalog.shop.contact_url}
              target="_blank"
              rel="noreferrer"
            >
              Falar com a barbearia <ArrowRight size={18} />
            </a>
          )}
        </section>
      ) : (
        <div className={styles.layout}>
          <form className={styles.wizard} onSubmit={submit} aria-busy={busy}>
            <nav aria-label="Etapas do agendamento" className={styles.steps}>
              <ol>
                {steps.map((label, index) => (
                  <li
                    key={label}
                    className={
                      index === step
                        ? styles.currentStep
                        : index < step
                          ? styles.doneStep
                          : ""
                    }
                  >
                    <button
                      type="button"
                      disabled={busy || index > step}
                      onClick={() => {
                        setError("");
                        setStep(index);
                      }}
                      aria-current={index === step ? "step" : undefined}
                    >
                      <span>
                        {index < step ? <Check size={16} /> : index + 1}
                      </span>
                      <strong>{label}</strong>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <div className={styles.stepBody}>
              <h2 ref={title} tabIndex={-1}>
                {
                  [
                    "Qual serviço você quer?",
                    "Com quem vamos agendar?",
                    "Escolha o melhor horário",
                    "Seu horário, bem cuidado.",
                  ][step]
                }
              </h2>
              <p className={styles.stepDescription}>
                {
                  [
                    "Escolha um serviço ou combine os seus favoritos.",
                    "Selecione quem vai cuidar do seu atendimento.",
                    "Horários de Brasília. Só mostramos os horários livres.",
                    "Confira sua escolha. Sua conta guarda este cuidado no seu histórico.",
                  ][step]
                }
              </p>
              {step === 0 && (
                <>
                  {categories.length > 2 && (
                    <div
                      className={styles.categories}
                      aria-label="Categorias de serviços"
                    >
                      {categories.map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={value === category}
                          onClick={() => setCategory(value)}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className={styles.serviceList}>
                    {catalog.services
                      .filter(
                        (s) => category === "Todos" || s.category === category,
                      )
                      .map((service) => (
                        <button
                          key={service.id}
                          type="button"
                          role="checkbox"
                          aria-checked={serviceIds.includes(service.id)}
                          className={`${styles.service} ${serviceIds.includes(service.id) ? styles.selected : ""}`}
                          onClick={() => toggleService(service.id)}
                        >
                          <span className={styles.serviceIcon}>
                            <Scissors size={21} strokeWidth={1.6} />
                          </span>
                          <span className={styles.serviceText}>
                            <strong>{service.name}</strong>
                            {service.description && (
                              <span>{service.description}</span>
                            )}
                            <small>
                              <Clock3 size={13} />
                              {service.duration} min · {service.category}
                            </small>
                          </span>
                          <span className={styles.servicePrice}>
                            {money(service.price_cents)}
                            <i>
                              {serviceIds.includes(service.id) ? (
                                <Check size={15} />
                              ) : (
                                <span />
                              )}
                            </i>
                          </span>
                        </button>
                      ))}
                  </div>
                </>
              )}
              {step === 1 && (
                <div
                  className={styles.professionals}
                  role="group"
                  aria-label="Escolha um profissional"
                >
                  {eligible.map((professional) => (
                    <label
                      key={professional.id}
                      className={`${styles.professional} ${barberId === professional.id ? styles.selected : ""}`}
                    >
                      <span
                        className={styles.avatar}
                        style={
                          {
                            "--professional-color": professional.color,
                          } as CSSProperties
                        }
                      >
                        {professional.name
                          .split(" ")
                          .slice(0, 2)
                          .map((n) => n[0])
                          .join("")}
                      </span>
                      <span className={styles.professionalText}>
                        <strong>{professional.name}</strong>
                        <span>
                          {professional.specialty || "Profissional da equipe"}
                        </span>
                        <small>
                          {professional.working_days.length === 7
                            ? "Todos os dias"
                            : professional.working_days
                                .map((day) => weekDays[day])
                                .join(" · ")}
                        </small>
                      </span>
                      <input
                        type="radio"
                        name="professional"
                        value={professional.id}
                        checked={barberId === professional.id}
                        onChange={() => chooseBarber(professional)}
                      />
                    </label>
                  ))}
                  {!eligible.length && (
                    <p className={styles.empty}>
                      Nenhum profissional atende todos os serviços dessa
                      combinação. Volte e ajuste a seleção.
                    </p>
                  )}
                </div>
              )}
              {step === 2 && (
                <>
                  <div className={styles.dateControls}>
                    <span>
                      {dateLabel(date, { month: "long", year: "numeric" })}
                    </span>
                    <label>
                      <span className="sr-only">Escolher data</span>
                      <DateField
                        label="Escolher data"
                        required
                        min={catalog.booking_window.from}
                        max={catalog.booking_window.until}
                        value={date}
                        onChange={(next) => {
                          chooseDate(next);
                          setStripStart(next);
                        }}
                      />
                    </label>
                  </div>
                  <div className={styles.dateStrip}>
                    <button
                      type="button"
                      className={styles.dateArrow}
                      aria-label="Dias anteriores"
                      disabled={stripStart <= catalog.booking_window.from}
                      onClick={() =>
                        setStripStart(
                          shiftDate(stripStart, -7) <
                            catalog.booking_window.from
                            ? catalog.booking_window.from
                            : shiftDate(stripStart, -7),
                        )
                      }
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <div>
                      {Array.from({ length: 7 }, (_, i) =>
                        shiftDate(stripStart, i),
                      ).map((day) => (
                        <button
                          key={day}
                          type="button"
                          aria-label={dateLabel(day, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                          })}
                          aria-pressed={date === day}
                          disabled={
                            day > catalog.booking_window.until ||
                            !barber?.working_days.includes(weekday(day))
                          }
                          onClick={() => chooseDate(day)}
                        >
                          <span>{weekDays[weekday(day)]}</span>
                          <strong>{Number(day.slice(8))}</strong>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={styles.dateArrow}
                      aria-label="Próximos dias"
                      disabled={
                        shiftDate(stripStart, 7) > catalog.booking_window.until
                      }
                      onClick={() => setStripStart(shiftDate(stripStart, 7))}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                  <h3 className={styles.slotHeading}>
                    Horários para{" "}
                    {dateLabel(date, { day: "numeric", month: "long" })}
                  </h3>
                  {loading ? (
                    <div className={styles.slotLoading} role="status">
                      <LoaderCircle size={20} className={styles.spinner} />
                      Buscando os melhores horários…
                    </div>
                  ) : slotError ? (
                    <div className={styles.error} role="alert">
                      <p>{slotError}</p>
                      <button
                        type="button"
                        onClick={() => setRetry((v) => v + 1)}
                      >
                        Tentar novamente
                      </button>
                    </div>
                  ) : quote?.slots.length ? (
                    <div className={styles.slots}>
                      {quote.slots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          aria-pressed={slot === time}
                          onClick={() => {
                            setTime(slot);
                            setError("");
                          }}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.empty}>
                      <CalendarDays size={28} />
                      <p>
                        Não há horários livres neste dia para o atendimento
                        escolhido.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (barber) {
                            const next = nextWorkingDate(
                              barber,
                              shiftDate(date, 1),
                              catalog.booking_window.until,
                            );
                            chooseDate(next);
                            setStripStart(next);
                          }
                        }}
                        disabled={date >= catalog.booking_window.until}
                      >
                        Consultar outro dia <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  <div className={styles.review}>
                    <span className={styles.reviewIcon}>
                      <CalendarDays size={23} />
                    </span>
                    <div>
                      <strong>
                        {dateLabel(date, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}{" "}
                        às {time}
                      </strong>
                      <p>
                        {selected.map((s) => s.name).join(" + ")} ·{" "}
                        {barber?.name}
                      </p>
                      <small>
                        {duration} min · {money(total)}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      aria-label="Alterar horário"
                    >
                      Alterar
                    </button>
                  </div>
                  {customer.loading ? (
                    <p role="status">Conferindo seu acesso…</p>
                  ) : customer.account ? (
                    <>
                      <div className={styles.accountSummary}>
                        <strong>{customer.account.name}</strong>
                        <span>
                          {customer.account.email
                            ? customer.account.email + " · "
                            : ""}{" "}
                          {displayPhone(customer.account.phone)}
                        </span>
                        <Link href={`/agenbarber/${slug}/cliente`}>
                          Minha área e meus pagamentos
                        </Link>
                        <button
                          type="button"
                          onClick={() => void customer.logout()}
                        >
                          Entrar com outra conta
                        </button>
                      </div>
                      {(!usePlan ||
                        !quote?.benefit ||
                        total > quote.benefit.discount_cents) && (
                        <label className={styles.paymentChoice}>
                          Como prefere pagar?{" "}
                          <SelectField
                            label="Pagamento do atendimento"
                            value={paymentMethod}
                            onChange={setPaymentMethod}
                            options={paymentMethods.filter(
                              (m) =>
                                catalog.shop.pix_configured ||
                                m.value !== "PIX_MANUAL",
                            )}
                          />
                          <small>
                            O cartão é pago pessoalmente na maquininha. No Pix
                            antecipado, você envia o comprovante após reservar.
                          </small>
                        </label>
                      )}
                      {quote?.benefit && (
                        <label className={styles.planChoice}>
                          <input
                            type="checkbox"
                            checked={usePlan}
                            onChange={(event) =>
                              setUsePlan(event.target.checked)
                            }
                          />
                          <span>
                            <strong>
                              Usar meu plano · {quote.benefit.name}
                            </strong>
                            Incluído no plano:{" "}
                            {money(quote.benefit.discount_cents)}.{" "}
                            {quote.benefit.remaining === null
                              ? "Visitas ilimitadas neste ciclo."
                              : `Restam ${quote.benefit.remaining} visitas neste ciclo.`}
                            {total > 0 && usePlan
                              ? ` Serviços extras: ${money(total)}.`
                              : ""}
                          </span>
                        </label>
                      )}
                    </>
                  ) : (
                    <CustomerAuth
                      embedded
                      shopName={catalog.shop.name}
                      slug={slug}
                      onAuthenticated={customer.setAccount}
                    />
                  )}
                  <p className={styles.privacy}>
                    <ShieldCheck size={17} />
                    Seus dados serão usados pela {catalog.shop.name} para
                    organizar este atendimento.
                  </p>
                </>
              )}
              {error && (
                <div className={styles.error} role="alert">
                  <AlertCircle size={18} />
                  <p>{error}</p>
                </div>
              )}
            </div>
            <footer className={styles.wizardFooter}>
              <div className={styles.footerTotal}>
                <span>
                  {selected.length} serviço{selected.length !== 1 ? "s" : ""} ·{" "}
                  {duration} min
                </span>
                <strong>{money(total)}</strong>
              </div>
              <div className={styles.wizardActions}>
                {step > 0 && (
                  <button
                    className={styles.back}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setStep(step - 1);
                    }}
                  >
                    <ArrowLeft size={17} />
                    <span>Voltar</span>
                  </button>
                )}
                <button
                  className={styles.primary}
                  type="submit"
                  disabled={busy || !canContinue}
                >
                  {busy ? (
                    <>
                      <LoaderCircle size={18} className={styles.spinner} />
                      Reservando…
                    </>
                  ) : (
                    <>
                      {step === 3 ? "Confirmar agendamento" : "Continuar"}
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </footer>
          </form>
          <aside className={styles.summary} aria-label="Resumo do agendamento">
            <span className={styles.summaryEyebrow}>SEU MOMENTO</span>
            <h2>Resumo da reserva</h2>
            <div className={styles.summaryBrand}>
              <span className={styles.miniLogo}>
                {catalog.shop.logo_url ? (
                  <img
                    src={catalog.shop.logo_url}
                    alt=""
                    width={42}
                    height={42}
                  />
                ) : (
                  <Scissors size={23} />
                )}
              </span>
              <strong>{catalog.shop.name}</strong>
            </div>
            {selected.length ? (
              <ul className={styles.summaryServices}>
                {selected.map((service) => (
                  <li key={service.id}>
                    <span>
                      {service.name}
                      <small>{service.duration} min</small>
                    </span>
                    <strong>{money(service.price_cents)}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.summaryEmpty}>
                Seus serviços aparecerão aqui. Escolha o cuidado que combina com
                você.
              </p>
            )}
            <div className={styles.summaryDetails}>
              <div>
                <UserRound size={17} />
                <span>{barber?.name || "Escolha o profissional"}</span>
              </div>
              <div>
                <CalendarDays size={17} />
                <span>
                  {time
                    ? `${dateLabel(date, { day: "numeric", month: "short" })} às ${time}`
                    : "Escolha o dia e horário"}
                </span>
              </div>
              <div>
                <Clock3 size={17} />
                <span>
                  {duration
                    ? `${duration} minutos de atendimento`
                    : "Tudo no seu tempo"}
                </span>
              </div>
            </div>
            {discount > 0 && (
              <div className={styles.summaryDiscount}>
                <span>Incluído no plano</span>
                <strong>− {money(discount)}</strong>
              </div>
            )}
            <div className={styles.summaryTotal}>
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <p className={styles.paymentNote}>
              {total === 0 && discount > 0
                ? "Atendimento coberto pelo seu plano."
                : "Escolha o pagamento na sua área do cliente ou combine na barbearia."}
            </p>
          </aside>
        </div>
      )}
    </BookingShell>
  );
}
