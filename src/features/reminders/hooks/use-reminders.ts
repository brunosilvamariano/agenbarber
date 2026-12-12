"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { RemindersData } from "@/types/reminders";

export const remindersUpdated = "agenbarber:reminders-updated";

export function useReminders(date: string) {
  const [data, setData] = useState<RemindersData | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const next = await api<RemindersData>(
        `/business/reminders?date=${encodeURIComponent(date)}`,
      );
      if (ticket === generation.current) {
        setData(next);
        setError("");
      }
    } catch (e) {
      if (ticket === generation.current) setError((e as Error).message);
    }
  }, [date]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    void refresh().finally(() => {
      if (alive) setLoading(false);
    });
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", visible);
    const timer = window.setInterval(visible, 30000);
    return () => {
      alive = false;
      generation.current++;
      window.removeEventListener("focus", visible);
      window.clearInterval(timer);
    };
  }, [refresh]);
  return { data, loading, error, refresh };
}
