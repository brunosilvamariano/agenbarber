"use client";
import { Crown, RefreshCw } from "lucide-react";
import { money } from "@/lib/format";
import { dateLabel, localDate, shiftDate, weekDays } from "@/lib/calendar";
import type { CustomerOverview, CustomerPlan } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerPlansPanel({
  data,
  onChoose,
  onEnd,
  busy,
}: {
  data: CustomerOverview;
  onChoose: (plan: CustomerPlan) => void;
  onEnd: (id: string) => void;
  busy: boolean;
}) {
  return (
    <>
      <p className={styles.notice}>
        Você paga cada mensalidade diretamente à barbearia. A validade começa na
        aprovação; na renovação antecipada, os dias restantes são preservados.
      </p>
      {!!data.memberships.length && (
        <>
          <h2 className={styles.sectionTitle}>Meus planos</h2>
          <div className={styles.grid}>
            {data.memberships.map((member) => {
              const paid = member.cycles.filter(
                (c) => c.state === "paid" && c.cycle_until! > localDate(),
              );
              const pending = data.charges.some(
                (c) =>
                  c.membership_id === member.id &&
                  ["pending", "review", "rejected"].includes(c.state),
              );
              const offer = data.plans.find((p) => p.id === member.plan.id);
              return (
                <article className={styles.card} key={member.id}>
                  <div className={styles.cardHead}>
                    <span>
                      <Crown size={23} />
                    </span>
                    <small className={styles.badge}>
                      {paid.length
                        ? "Plano vigente"
                        : pending
                          ? "Aguardando aprovação"
                          : "Sem ciclo vigente"}
                    </small>
                  </div>
                  <h3>{member.plan.name}</h3>
                  {paid.map((c) => (
                    <p key={c.id}>
                      Ciclo de{" "}
                      {dateLabel(c.cycle_from!, {
                        day: "2-digit",
                        month: "2-digit",
                      })}{" "}
                      até{" "}
                      {dateLabel(shiftDate(c.cycle_until!, -1), {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })}{" "}
                      ·{" "}
                      {c.max_uses === null
                        ? "Usos ilimitados"
                        : Math.max(0, c.max_uses - c.used) +
                          " visitas disponíveis"}
                    </p>
                  ))}
                  <p>
                    {member.plan.weekdays.map((d) => weekDays[d]).join(" · ")}
                  </p>
                  {member.environment === "manual" && offer && (
                    <div className={styles.actions}>
                      <button
                        className={styles.secondary}
                        disabled={
                          busy ||
                          pending ||
                          paid.some((c) => c.cycle_from! > localDate())
                        }
                        onClick={() => onChoose(offer)}
                      >
                        <RefreshCw size={16} />
                        {pending
                          ? "Pagamento em andamento"
                          : "Renovar · " + money(offer.price_cents)}
                      </button>
                    </div>
                  )}
                  {member.environment === "manual" &&
                    member.state !== "cancelled" && (
                      <div className={styles.actions}>
                        <button
                          className={styles.secondary}
                          disabled={busy}
                          onClick={() => onEnd(member.id)}
                        >
                          Encerrar contratação
                        </button>
                      </div>
                    )}
                  {member.environment !== "manual" && (
                    <p className={styles.notice}>
                      Assinatura online anterior. Fale com a barbearia para
                      conferir as próximas cobranças.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
      <h2 className={styles.sectionTitle}>Escolha seu cuidado</h2>
      <div className={styles.grid}>
        {data.plans.map((plan) => (
          <article key={plan.id} className={styles.card}>
            <div className={styles.cardHead}>
              <span>
                <Crown size={23} />
              </span>
            </div>
            <h3>{plan.name}</h3>
            <div className={styles.price}>
              {money(plan.price_cents)}
              <small> / mês</small>
            </div>
            <p>{plan.description}</p>
            <p>{plan.weekdays.map((d) => weekDays[d]).join(" · ")}</p>
            <p>{plan.services?.map((s) => s.name).join(" + ")}</p>
            <p>
              {plan.max_uses === null
                ? "Visitas ilimitadas"
                : plan.max_uses + " visitas por ciclo"}
            </p>
            <div className={styles.actions}>
              <button
                className={styles.primary}
                disabled={
                  busy ||
                  data.memberships.some((m) =>
                    ["pending", "active", "creating", "uncertain"].includes(
                      m.state,
                    ),
                  )
                }
                onClick={() => onChoose(plan)}
              >
                Escolher este plano
              </button>
            </div>
          </article>
        ))}
      </div>
      {!data.plans.length && (
        <div className={styles.empty}>
          <Crown size={30} />
          <h2>Seu cuidado pode ter um plano.</h2>
          <p>Os planos disponíveis aparecerão aqui.</p>
        </div>
      )}
    </>
  );
}
