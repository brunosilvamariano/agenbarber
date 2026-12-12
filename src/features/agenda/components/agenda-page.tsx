"use client";
import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  LockKeyhole,
  RefreshCw,
  Scissors,
  UsersRound,
  ContactRound,
  Check,
  X,
} from "lucide-react";
import { usePlatform } from "@/components/providers/platform-provider";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { useSchedule } from "../hooks/use-schedule";
import {
  localDate,
  shiftDate,
  dateLabel,
  clock,
  statusLabels,
} from "@/lib/calendar";
import { dashboardPath } from "@/lib/routes";
import type { Appointment, Block } from "@/types/business";
import { AppointmentEditor } from "./appointment-editor";
import { AppointmentDetails } from "./appointment-details";
import { BlockEditor } from "./block-editor";
import { MiniCalendar } from "./mini-calendar";
import { TimelineCalendar } from "./timeline-calendar";
import styles from "../styles/calendar.module.css";

export function AgendaPage({ initialDate }: { initialDate?: string }) {
  const { me } = usePlatform();
  const {
    barbers,
    services,
    clients,
    loading: catalogLoading,
    canManage,
    mutate,
    busy,
  } = useBusiness();
  const [selectedDate, setSelectedDate] = useState(
    () => initialDate || localDate(),
  );
  const [mode, setMode] = useState<"day" | "week">("day");
  const [barber, setBarber] = useState(""),
    [status, setStatus] = useState("all");
  const [editor, setEditor] = useState<Appointment | null | false>(false);
  const [draft, setDraft] = useState({
    date: localDate(),
    barber: "",
    time: "",
  });
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [blockEditor, setBlockEditor] = useState(false),
    [block, setBlock] = useState<Block | null>(null);
  const [localError, setLocalError] = useState("");
  const weekday = new Date(selectedDate + "T12:00:00").getDay();
  const start =
    mode === "week"
      ? shiftDate(selectedDate, -((weekday + 6) % 7))
      : selectedDate;
  const schedule = useSchedule(start, barber, mode === "week");
  const appointments = schedule.appointments.filter(
    (item) => status === "all" || item.status === status,
  );
  const availableBarbers = barbers.filter(
    (b) =>
      (b.active ||
        appointments.some((a) => a.barber_id === b.id) ||
        schedule.blocks.some((a) => a.barber_id === b.id) ||
        String(b.id) === barber) &&
      (!barber || String(b.id) === barber),
  );
  const canBook =
    canManage &&
    barbers.some((b) => b.active) &&
    services.some((s) => s.active);
  const days = Array.from({ length: mode === "week" ? 7 : 1 }, (_, i) =>
    shiftDate(start, i),
  );
  const todayItems = schedule.appointments.filter(
    (a) =>
      a.starts_at.startsWith(selectedDate) &&
      !["cancelled", "no_show"].includes(a.status),
  );
  const incomplete =
    !services.some((s) => s.active) || !barbers.some((b) => b.active);
  function book(date = selectedDate, professional = barber, time = "") {
    setDraft({
      date: date < localDate() ? localDate() : date,
      barber: professional,
      time,
    });
    setEditor(null);
  }
  async function removeBlock(scope = "single") {
    if (!block) return;
    setLocalError("");
    try {
      await mutate(
        `/business/blocks/${block.id}`,
        "DELETE",
        { scope },
        scope === "series" ? "Período liberado." : "Horário liberado.",
      );
      setBlock(null);
      await schedule.refresh();
    } catch (e) {
      setLocalError((e as Error).message);
    }
  }
  return (
    <>
      <BusinessState />
      <div className={styles.toolbar}>
        <div className={styles.dateNav}>
          <div className={styles.arrows}>
            <button
              className={styles.iconButton}
              aria-label={mode === "week" ? "Semana anterior" : "Dia anterior"}
              onClick={() =>
                setSelectedDate(
                  shiftDate(selectedDate, mode === "week" ? -7 : -1),
                )
              }
            >
              <ChevronLeft size={20} />
            </button>
            <button
              className={styles.iconButton}
              aria-label={mode === "week" ? "Próxima semana" : "Próximo dia"}
              onClick={() =>
                setSelectedDate(
                  shiftDate(selectedDate, mode === "week" ? 7 : 1),
                )
              }
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <h2>
            {mode === "day"
              ? dateLabel(selectedDate, {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })
              : `${dateLabel(start, { day: "numeric", month: "short" })} – ${dateLabel(shiftDate(start, 6), { day: "numeric", month: "short", year: "numeric" })}`}
          </h2>
          <button
            className="secondary"
            onClick={() => setSelectedDate(localDate())}
          >
            Hoje
          </button>
        </div>
        <div className={styles.actions}>
          <button
            className={styles.iconButton}
            aria-label="Atualizar agenda"
            onClick={() => void schedule.refresh()}
          >
            <RefreshCw size={18} />
          </button>
          <button
            className="secondary"
            disabled={!canManage || !barbers.some((b) => b.active)}
            onClick={() => setBlockEditor(true)}
          >
            <LockKeyhole size={17} />
            Bloquear agenda
          </button>
          <button
            className="primary"
            disabled={!canBook}
            onClick={() => book()}
          >
            <Plus size={18} />
            Novo atendimento
          </button>
        </div>
      </div>
      {!!schedule.upcoming.length && (
        <section className={styles.upcoming} aria-label="Próximos agendamentos">
          <div>
            <span className="eyebrow">SUA AGENDA EM DIA</span>
            <h2>Próximos atendimentos</h2>
          </div>
          <div className={styles.upcomingList}>
            {schedule.upcoming.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setSelectedDate(item.starts_at.slice(0, 10));
                  setDetail(item);
                }}
              >
                <span className={styles.upcomingDate}>
                  {dateLabel(item.starts_at.slice(0, 10), {
                    day: "2-digit",
                    month: "short",
                  })}
                  <strong>
                    {item.starts_at.slice(11)} – {item.ends_at.slice(11)}
                  </strong>
                </span>
                <span className={styles.upcomingClient}>
                  <strong>{item.client_name}</strong>
                  <small>
                    {item.barber_name} ·{" "}
                    {item.source === "online"
                      ? "Agendado pelo cliente"
                      : statusLabels[item.status]}
                  </small>
                </span>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        </section>
      )}
      <div className={styles.layout}>
        <section
          className={styles.calendar}
          aria-label="Agenda de atendimentos"
        >
          <div className={styles.filters}>
            <div className={styles.modes} aria-label="Visualização da agenda">
              <button
                aria-pressed={mode === "day"}
                onClick={() => setMode("day")}
              >
                Dia
              </button>
              <button
                aria-pressed={mode === "week"}
                onClick={() => setMode("week")}
              >
                Semana
              </button>
            </div>
            <label>
              <span className="sr-only">Filtrar profissional</span>
              <SelectField
                label="Filtrar profissional"
                value={barber || "all"}
                onChange={(value) => setBarber(value === "all" ? "" : value)}
                options={[
                  { value: "all", label: "Todos os profissionais" },
                  ...barbers.map((b) => ({
                    value: String(b.id),
                    label: `${b.name}${b.active ? "" : " · inativo"}`,
                  })),
                ]}
              />
            </label>
            <label>
              <span className="sr-only">Filtrar atendimentos</span>
              <SelectField
                label="Filtrar atendimentos"
                value={status}
                onChange={setStatus}
                options={[
                  { value: "all", label: "Todas as situações" },
                  ...Object.entries(statusLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
              />
            </label>
          </div>
          {(localError || schedule.error) && (
            <div className={styles.error}>
              <p className="form-error" role="alert">
                {localError || schedule.error}
              </p>
            </div>
          )}
          {!catalogLoading &&
          !schedule.appointments.length &&
          !schedule.blocks.length &&
          incomplete ? (
            <div className={styles.firstSteps}>
              <CalendarDays size={36} strokeWidth={1.5} />
              <h2>Sua agenda começa por aqui</h2>
              <p>Prepare os cadastros antes do primeiro atendimento.</p>
              <div>
                {[
                  {
                    key: "services",
                    icon: Scissors,
                    title: "Cadastre seus serviços",
                    done: services.some((s) => s.active),
                  },
                  {
                    key: "barbers",
                    icon: UsersRound,
                    title: "Adicione os profissionais",
                    done: barbers.some((b) => b.active),
                  },
                  {
                    key: "clients",
                    icon: ContactRound,
                    title: "Cadastre seus clientes",
                    done: clients.some((c) => c.active),
                  },
                ].map(({ key, icon: Icon, title, done }) => (
                  <Link
                    key={key}
                    href={dashboardPath("owner", me?.shop?.slug, key)}
                  >
                    <Icon size={20} />
                    <strong>{title}</strong>
                    {done ? <Check size={18} /> : <ChevronRight size={18} />}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <TimelineCalendar
              days={days}
              barbers={availableBarbers}
              mode={mode}
              appointments={appointments}
              blocks={schedule.blocks}
              selectedDate={selectedDate}
              canBook={canBook}
              loading={schedule.loading}
              onBook={(date, professional, time) =>
                book(date, professional || barber, time)
              }
              onOpen={setDetail}
              onBlock={setBlock}
            />
          )}
          <div className={styles.legend}>
            <span>
              {
                schedule.appointments.filter(
                  (a) => !["cancelled", "no_show"].includes(a.status),
                ).length
              }{" "}
              atendimentos no período
            </span>
            <span>Horário de Brasília · clique no horário para agendar</span>
          </div>
        </section>
        <aside className={styles.aside} aria-label="Calendário e resumo do dia">
          <MiniCalendar
            key={selectedDate.slice(0, 7)}
            selected={selectedDate}
            onSelect={setSelectedDate}
            appointmentDates={
              new Set(
                [...schedule.appointments, ...schedule.upcoming]
                  .filter((a) => !["cancelled", "no_show"].includes(a.status))
                  .map((a) => a.starts_at.slice(0, 10)),
              )
            }
          />
          <section className={styles.daySummary}>
            <div className={styles.summaryHeading}>
              <h2>Atendimentos do dia</h2>
              <span>{todayItems.length}</span>
            </div>
            <p className={styles.summaryDate}>
              {dateLabel(selectedDate, {
                weekday: "long",
                day: "numeric",
                month: "short",
              })}
            </p>
            {todayItems.slice(0, 4).map((item) => (
              <button
                className={styles.summaryItem}
                key={item.id}
                onClick={() => setDetail(item)}
              >
                <time>
                  {item.starts_at.slice(11)} – {item.ends_at.slice(11)}
                </time>
                <strong>{item.client_name}</strong>
                <small>
                  {item.barber_name} · {statusLabels[item.status]}
                </small>
              </button>
            ))}
            {!todayItems.length && (
              <p className={styles.summaryEmpty}>
                Nenhum atendimento neste dia. Os próximos horários estão livres
                para sua rotina.
              </p>
            )}
            <button
              className={styles.summaryAdd}
              disabled={!canBook}
              onClick={() => book()}
            >
              <Plus size={16} />
              Adicionar atendimento
            </button>
          </section>
        </aside>
      </div>
      {detail && (
        <AppointmentDetails
          appointment={detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setEditor(detail);
            setDetail(null);
          }}
          onSaved={schedule.refresh}
        />
      )}
      {editor !== false && (
        <AppointmentEditor
          appointment={editor || undefined}
          initialDate={draft.date}
          initialBarber={draft.barber}
          initialTime={draft.time}
          onClose={() => setEditor(false)}
          onSaved={schedule.refresh}
        />
      )}
      {blockEditor && (
        <BlockEditor
          date={selectedDate}
          onClose={() => setBlockEditor(false)}
          onSaved={schedule.refresh}
        />
      )}
      {block && (
        <Modal
          labelledBy="block-title"
          onClose={() => {
            if (!busy) setBlock(null);
          }}
        >
          <button
            className="modal-close"
            aria-label="Fechar detalhes do bloqueio"
            disabled={busy}
            onClick={() => setBlock(null)}
          >
            <X size={20} />
          </button>
          <span className="eyebrow">SUA DISPONIBILIDADE</span>
          <h2 id="block-title">Horário bloqueado</h2>
          <div className={styles.blockDetails}>
            <strong>
              {block.all_day
                ? "Dia inteiro"
                : `${clock(block.starts)} – ${clock(block.ends)}`}
            </strong>
            <p>
              {block.barber_name} ·{" "}
              {dateLabel(block.date, { day: "numeric", month: "long" })}
            </p>
            <p>{block.reason || "Período reservado na agenda."}</p>
            {block.series_id && block.series_count > 1 && (
              <p>
                Este bloqueio pertence ao período de{" "}
                {dateLabel(block.series_start!, {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}{" "}
                a{" "}
                {dateLabel(block.series_end!, {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
                , com {block.series_count} ocorrências na equipe.
              </p>
            )}
          </div>
          <div className="modal-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setBlock(null)}
            >
              Fechar
            </button>
            {canManage && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => void removeBlock()}
              >
                {busy ? "Liberando…" : "Liberar este horário"}
              </button>
            )}
            {canManage && block.series_id && block.series_count > 1 && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void removeBlock("series")}
              >
                Liberar todo o período
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
