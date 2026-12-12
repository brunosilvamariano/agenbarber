"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { useSchedule } from "@/features/agenda/hooks/use-schedule";
import { Stat } from "@/components/ui/stat-card";
import { Empty } from "@/components/ui/empty-state";
import { dashboardPath } from "@/lib/routes";
import { localDate, statusLabels } from "@/lib/calendar";
import { money } from "@/lib/format";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Scissors,
  UsersRound,
  Wallet,
  Plus,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PublicLinkCard } from "@/features/shop-profile/components/public-link-card";
export function WorkspacePage() {
  const { me } = usePlatform(),
    { clients, services, barbers, loading } = useBusiness(),
    schedule = useSchedule(localDate());
  if (!me?.shop) return null;
  const path = dashboardPath("owner", me.shop.slug),
    scheduled = schedule.appointments.filter(
      (a) => !["cancelled", "no_show"].includes(a.status),
    ),
    completed = scheduled.filter((a) => a.status === "completed"),
    upcoming = scheduled.filter((a) => a.status !== "completed");
  return (
    <>
      <BusinessState />
      <section className="workspace-hero">
        <Image
          src="/images/auth/barbershop.webp"
          alt=""
          fill
          sizes="(max-width:700px) 100vw,75vw"
          className="workspace-hero-image"
        />
        <div className="workspace-hero-shade" />
        <div className="workspace-hero-copy">
          <span className="eyebrow">O SEU TALENTO TEM UM ESPAÇO</span>
          <h2>
            {me.shop.name}
            <span>cada encontro importa.</span>
          </h2>
          <p>
            Sua agenda, sua equipe e seus clientes.
            <br />
            Mais cuidado com os detalhes da sua rotina.
          </p>
          <Link className="light-button" href={`${path}/agenda`}>
            Abrir minha agenda <ArrowRight size={16} />
          </Link>
        </div>
        <span className="workspace-hero-seal" aria-hidden="true">
          <Scissors size={28} strokeWidth={1} />
        </span>
      </section>
      <PublicLinkCard />
      <section
        className="stats operations-stats"
        aria-label="Resumo da sua rotina"
      >
        <Stat
          title="Atendimentos hoje"
          value={schedule.loading ? "—" : String(scheduled.length)}
          icon={<CalendarDays size={19} />}
          foot="Sem cancelamentos e faltas"
        />
        <Stat
          title="Cuidados concluídos"
          value={schedule.loading ? "—" : String(completed.length)}
          icon={<Check size={19} />}
          foot="Atendimentos finalizados no dia"
        />
        <Stat
          title="Seus clientes"
          value={loading ? "—" : String(clients.filter((c) => c.active).length)}
          icon={<UsersRound size={19} />}
          foot="Contatos no seu espaço"
        />
        <Stat
          title="Em serviços concluídos"
          value={
            schedule.loading
              ? "—"
              : money(completed.reduce((total, a) => total + a.total_cents, 0))
          }
          icon={<Wallet size={19} />}
          foot="Valor dos serviços · não é saldo recebido"
        />
      </section>
      <div className="operations-home-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">O RITMO DO SEU DIA</span>
              <h2>Seus próximos encontros</h2>
              <p>Atendimentos ainda não concluídos para hoje.</p>
            </div>
            <Link className="text-button" href={`${path}/agenda`}>
              Ver agenda <ArrowRight size={14} />
            </Link>
          </div>
          <div className="home-appointments">
            {upcoming.map((item) => (
              <Link href={`${path}/agenda`} key={item.id}>
                <span className="home-appointment-time">
                  {item.starts_at.slice(11)}
                </span>
                <div>
                  <strong>{item.client_name}</strong>
                  <small>
                    {item.services.map((s) => s.name).join(" + ")} ·{" "}
                    {item.barber_name}
                  </small>
                </div>
                <span className={`appointment-status ${item.status}`}>
                  {statusLabels[item.status]}
                </span>
                <ArrowRight size={15} />
              </Link>
            ))}
          </div>
          {!schedule.loading && !upcoming.length && (
            <Empty
              title="Um espaço para o próximo encontro."
              text="Seus atendimentos de hoje aparecerão aqui. Abra a agenda para preparar o próximo horário."
            />
          )}
          {schedule.error && (
            <p className="form-error" role="alert">
              {schedule.error}
            </p>
          )}
        </section>
        <section className="panel operations-shortcuts">
          <span className="eyebrow">TUDO À MÃO</span>
          <h2>Os detalhes da sua gestão.</h2>
          {[
            {
              section: "services",
              label: "Seu catálogo de serviços",
              count: services.filter((s) => s.active).length,
              icon: Scissors,
            },
            {
              section: "barbers",
              label: "Profissionais da equipe",
              count: barbers.filter((b) => b.active).length,
              icon: UsersRound,
            },
            {
              section: "clients",
              label: "Seus clientes",
              count: clients.filter((c) => c.active).length,
              icon: Plus,
            },
          ].map(({ section, label, count, icon: Icon }) => (
            <Link
              href={dashboardPath("owner", me.shop?.slug, section)}
              key={section}
            >
              <span className="operations-icon">
                <Icon size={19} strokeWidth={1.3} />
              </span>
              <strong>{label}</strong>
              <span>{count}</span>
              <ArrowRight size={14} />
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
