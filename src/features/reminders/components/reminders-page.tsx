"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  Clock3,
  MessageCircle,
  RefreshCw,
  Scissors,
  SkipForward,
  UserRound,
} from "lucide-react";
import { DateField } from "@/components/ui/date-field";
import { SelectField } from "@/components/ui/select-field";
import { usePlatform } from "@/components/providers/platform-provider";
import { useBusiness } from "@/features/business/components/business-provider";
import { api } from "@/lib/api";
import {
  dateLabel,
  displayPhone,
  localDate,
  shiftDate,
  statusLabels,
} from "@/lib/calendar";
import { dashboardPath } from "@/lib/routes";
import type { Reminder, ReminderStatus } from "@/types/reminders";
import { remindersUpdated, useReminders } from "../hooks/use-reminders";
import { CustomerFollowups } from "./customer-followups";
import { ReminderDialog } from "./reminder-dialog";
import styles from "../styles/reminders.module.css";

export function RemindersPage() {
  const { me, setToast } = usePlatform(),
    { canManage } = useBusiness();
  const [date, setDate] = useState(() => shiftDate(localDate(), 1));
  const [filter, setFilter] = useState("pending"),
    [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  const { data, loading, error, refresh } = useReminders(date);
  const today = data?.today || localDate(),
    tomorrow = data?.tomorrow || shiftDate(today, 1);
  const items =
    data?.items.filter(
      (item) => filter === "all" || item.reminder_status === filter,
    ) || [];
  const selectedItem = data?.items.find((item) => item.id === selected);
  const counts = data?.counts;
  async function handle(item: Reminder, status: ReminderStatus) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    try {
      await api(`/business/reminders/${item.id}`, "PATCH", {
        status,
        fingerprint: item.fingerprint,
      });
      setSelected(null);
      setToast(
        status === "sent"
          ? "Envio registrado por você."
          : status === "skipped"
            ? "Lembrete dispensado."
            : "Lembrete voltou para os pendentes.",
      );
      window.dispatchEvent(new Event(remindersUpdated));
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return (
    <div className={styles.page}>
      <section className={styles.intro} aria-labelledby="reminders-intro">
        <span className={styles.introIcon}>
          <Bell size={26} strokeWidth={1.6} />
        </span>
        <div>
          <span className={styles.eyebrow}>PRESENÇA COMEÇA NO CUIDADO</span>
          <h2 id="reminders-intro">Amanhã começa com um lembrete.</h2>
          <p>
            Veja quem vem, prepare a mensagem e envie quando achar necessário.
          </p>
        </div>
        <span className={styles.manualTag}>
          <UserRound size={16} />
          Você decide o envio
        </span>
      </section>
      <CustomerFollowups />
      <section className={styles.panel} aria-label="Central de lembretes">
        <div className={styles.toolbar}>
          <div>
            <h2>Seus lembretes</h2>
            <p>Atendimentos agendados ou confirmados, com horário por vir.</p>
          </div>
          <button
            className={styles.refresh}
            onClick={() => void refresh()}
            disabled={busy || loading}
            aria-label="Atualizar lembretes"
          >
            <RefreshCw size={18} />
          </button>
        </div>
        <div className={styles.filters}>
          <div className={styles.dayButtons} aria-label="Escolher dia">
            <button
              aria-pressed={date === today}
              onClick={() => setDate(today)}
            >
              Hoje
            </button>
            <button
              aria-pressed={date === tomorrow}
              onClick={() => setDate(tomorrow)}
            >
              Amanhã
            </button>
          </div>
          <div className={styles.date}>
            <span>Dia do atendimento</span>
            <DateField
              label="Dia dos lembretes"
              required
              value={date}
              min={today}
              max={shiftDate(today, 90)}
              onChange={setDate}
            />
          </div>
          <div className={styles.filter}>
            <span>Situação do lembrete</span>
            <SelectField
              label="Situação do lembrete"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "pending", label: "Pendentes" },
                { value: "sent", label: "Enviados por mim" },
                { value: "skipped", label: "Dispensados" },
                { value: "all", label: "Todos os lembretes" },
              ]}
            />
          </div>
        </div>
        <div className={styles.summary} aria-label="Resumo do dia escolhido">
          <span>
            <Clock3 size={16} />
            <strong>{loading ? "…" : (counts?.pending ?? "—")}</strong>pendentes
          </span>
          <span>
            <CheckCheck size={17} />
            <strong>{loading ? "…" : (counts?.sent ?? "—")}</strong>enviados por
            você
          </span>
          <span>
            <SkipForward size={16} />
            <strong>{loading ? "…" : (counts?.skipped ?? "—")}</strong>
            dispensados
          </span>
        </div>
        <div className={styles.dayHeading}>
          <CalendarDays size={17} />
          <h3>
            {dateLabel(date, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </h3>
        </div>
        {!canManage && (
          <p className={styles.notice}>
            Sua assinatura precisa estar ativa para registrar os lembretes. Os
            dados continuam disponíveis para consulta.
          </p>
        )}
        {(error || (actionError && !selectedItem)) && (
          <div className={styles.error} role="alert">
            {error || actionError}
            <button
              onClick={() => {
                setActionError("");
                void refresh();
              }}
            >
              Atualizar lista
            </button>
          </div>
        )}
        {loading ? (
          <div className={styles.empty} role="status">
            <Clock3 size={28} />
            <h3>Preparando os lembretes…</h3>
          </div>
        ) : !data ? (
          <div className={styles.empty}>
            <Bell size={28} />
            <h3>Não foi possível carregar os lembretes.</h3>
            <p>Atualize a lista para tentar novamente.</p>
          </div>
        ) : !items.length ? (
          <div className={styles.empty}>
            <CheckCheck size={32} />
            <h3>
              {filter === "pending"
                ? "Tudo em dia por aqui."
                : "Nenhum lembrete nesta situação."}
            </h3>
            <p>
              {filter === "pending"
                ? "Nenhum lembrete pendente para o dia escolhido. Novos agendamentos aparecerão aqui."
                : "Escolha outra situação ou outro dia para consultar."}
            </p>
          </div>
        ) : (
          <ul className={styles.list}>
            {items.map((item) => (
              <li
                key={item.id}
                className={styles.card}
                data-state={item.reminder_status}
              >
                <div className={styles.time}>
                  <strong>{item.starts_at.slice(11, 16)}</strong>
                  <span>até {item.ends_at.slice(11, 16)}</span>
                </div>
                <div className={styles.details}>
                  <div className={styles.clientLine}>
                    <h3>{item.client_name}</h3>
                    <span
                      className={styles.badge}
                      data-state={item.reminder_status}
                    >
                      {item.reminder_status === "pending"
                        ? "Pendente"
                        : item.reminder_status === "sent"
                          ? "Enviado por você"
                          : "Dispensado"}
                    </span>
                  </div>
                  <p className={styles.phone}>
                    <MessageCircle size={15} />
                    {displayPhone(item.client_phone)}
                  </p>
                  <div className={styles.meta}>
                    <span>
                      <Scissors size={15} />
                      {item.services.join(" + ")}
                    </span>
                    <span>
                      <UserRound size={15} />
                      {item.barber_name}
                    </span>
                    <span>{statusLabels[item.status]}</span>
                  </div>
                  {item.handled_at && (
                    <p className={styles.handled}>
                      Registrado em{" "}
                      {new Date(item.handled_at).toLocaleString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      .
                    </p>
                  )}
                  {!item.whatsapp_url && (
                    <p className={styles.invalidPhone}>
                      Confira o telefone no cadastro do cliente antes de
                      preparar a mensagem.
                    </p>
                  )}
                </div>
                <div className={styles.actions}>
                  {item.reminder_status === "pending" ? (
                    <>
                      <button
                        className={styles.primary}
                        disabled={
                          busy || !!error || !canManage || !item.whatsapp_url
                        }
                        onClick={() => {
                          setSelected(item.id);
                          setActionError("");
                        }}
                      >
                        <MessageCircle size={17} />
                        Preparar lembrete
                      </button>
                      <button
                        className={styles.textButton}
                        disabled={busy || !!error || !canManage}
                        onClick={() => void handle(item, "skipped")}
                      >
                        <SkipForward size={15} />
                        Dispensar
                      </button>
                    </>
                  ) : (
                    <button
                      className={styles.secondary}
                      disabled={busy || !!error || !canManage}
                      onClick={() => void handle(item, "pending")}
                    >
                      <RefreshCw size={15} />
                      Voltar a pendente
                    </button>
                  )}
                  <Link
                    className={styles.agendaLink}
                    href={`${dashboardPath("owner", me?.shop?.slug, "agenda")}?dia=${date}`}
                  >
                    Ver na agenda
                    <ArrowUpRight size={15} />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.panelFooter}>
          <Check size={16} />
          <p>
            Você controla os envios. Abrir uma conversa não altera a situação do
            lembrete.
          </p>
        </div>
      </section>
      {selectedItem && (
        <ReminderDialog
          item={selectedItem}
          busy={busy}
          error={actionError}
          onHandle={handle}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
