"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { usePlatform } from "@/components/providers/platform-provider";
import type { BusinessCatalog } from "@/types/business";
import "../styles/operations.css";

function useBusinessState() {
  const { me, setToast } = usePlatform();
  const [data, setData] = useState<BusinessCatalog>({
      services: [],
      barbers: [],
      clients: [],
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const next = await api<BusinessCatalog>("/business");
    setData(next);
    setError("");
    return next;
  }, []);
  useEffect(() => {
    let alive = true;
    api<BusinessCatalog>("/business")
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const canManage = me?.shop?.status === "active";
  useEffect(() => {
    const refreshVisible = () => {
      if (document.visibilityState === "visible" && !busy)
        void load().catch(() => {});
    };
    window.addEventListener("focus", refreshVisible);
    const timer = window.setInterval(refreshVisible, 60000);
    return () => {
      window.removeEventListener("focus", refreshVisible);
      window.clearInterval(timer);
    };
  }, [load, busy]);
  async function mutate(
    path: string,
    method: string,
    body: unknown,
    message: string,
  ) {
    setBusy(true);
    try {
      const result = await api(path, method, body);
      try {
        await load();
      } catch {
        setError(
          "Alteração salva. Não foi possível atualizar a lista; recarregue a página para consultar os dados.",
        );
      }
      setToast(message);
      return result;
    } finally {
      setBusy(false);
    }
  }
  return { ...data, loading, error, busy, canManage, load, mutate };
}
const BusinessContext = createContext<ReturnType<
  typeof useBusinessState
> | null>(null);
export function BusinessProvider({ children }: { children: ReactNode }) {
  const state = useBusinessState();
  return (
    <BusinessContext.Provider value={state}>
      {children}
    </BusinessContext.Provider>
  );
}
export function useBusiness() {
  const context = useContext(BusinessContext);
  if (!context) throw new Error("BusinessProvider ausente.");
  return context;
}
