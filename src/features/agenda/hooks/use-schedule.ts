"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { localDate, shiftDate } from "@/lib/calendar";
import type { ScheduleData } from "@/types/business";
export function useSchedule(date = localDate(), barberId = "", week = false) {
  const [data, setData] = useState<ScheduleData>({
      appointments: [],
      blocks: [],
      upcoming: [],
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const url = `/business/appointments?date=${date}&until=${week ? shiftDate(date, 6) : date}${barberId ? "&barber_id=" + barberId : ""}`;
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const requestGeneration = ++generation.current;
    try {
      const next = await api<ScheduleData>(url);
      if (requestGeneration === generation.current) {
        setData(next);
        setError("");
      }
      return next;
    } catch {
      if (requestGeneration === generation.current)
        setError(
          "Não foi possível atualizar a agenda. Recarregue os atendimentos para consultar a versão mais recente.",
        );
    }
  }, [url]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    void refresh().finally(() => {
      if (alive) setLoading(false);
    });
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", refreshVisible);
    const timer = window.setInterval(refreshVisible, 30000);
    return () => {
      alive = false;
      generation.current++;
      window.removeEventListener("focus", refreshVisible);
      window.clearInterval(timer);
    };
  }, [refresh]);
  return { ...data, loading, error, refresh };
}
