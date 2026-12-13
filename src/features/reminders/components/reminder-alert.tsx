"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { api } from "@/lib/api";
import { dashboardPath } from "@/lib/routes";
import { remindersUpdated } from "../hooks/use-reminders";
import styles from "../styles/reminders.module.css";

export function ReminderAlert({ slug }: { slug: string }) {
  const [pending, setPending] = useState<number | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true,
      generation = 0;
    const refresh = async () => {
      const ticket = ++generation;
      try {
        const data = await api<{ pending: number }>(
          "/business/reminders/summary",
        );
        if (alive && ticket === generation) {
          setPending(data.pending);
          setError(false);
        }
      } catch {
        if (alive && ticket === generation) setError(true);
      }
    };
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    window.addEventListener("focus", visible);
    window.addEventListener(remindersUpdated, visible);
    const timer = window.setInterval(visible, 30000);
    return () => {
      alive = false;
      window.removeEventListener("focus", visible);
      window.removeEventListener(remindersUpdated, visible);
      window.clearInterval(timer);
    };
  }, [slug]);
  const label = error
    ? "Consultar lembretes; atualização indisponível"
    : pending === null
      ? "Consultar lembretes e pagamentos"
      : `${pending} ${pending === 1 ? "lembrete pendente" : "lembretes pendentes"} para conferir`;
  return (
    <Link
      className={styles.alert}
      data-pending={!error && !!pending}
      href={dashboardPath("owner", slug, "reminders")}
      aria-label={label}
      title={label}
    >
      {!error && pending ? <BellRing size={19} /> : <Bell size={19} />}
      <span className={styles.alertLabel}>Lembretes</span>
      <span className={styles.alertCount} aria-hidden="true">
        {error ? "!" : (pending ?? "…")}
      </span>
    </Link>
  );
}
