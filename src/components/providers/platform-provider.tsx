"use client";
import { api, ApiError } from "@/lib/api";
import type { AdminData, Me, Payment, SettingsData } from "@/types/platform";
import { usePathname, useRouter } from "next/navigation";
import { dashboardPath } from "@/lib/routes";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
function usePlatformState() {
  const router = useRouter(),
    pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null),
    [data, setData] = useState<AdminData | null>(null),
    [ready, setReady] = useState(false),
    [setup, setSetup] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [mobile, setMobile] = useState(false),
    [review, setReview] = useState<Payment | null>(null),
    [pix, setPix] = useState<SettingsData>({}),
    [note, setNote] = useState("");
  const isAdmin = me?.user.role === "admin";
  const register = pathname === "/cadastro";
  const operationPage: Record<string, string> = {
    agenda: "agenda",
    lembretes: "reminders",
    servicos: "services",
    profissionais: "barbers",
    clientes: "clients",
    perfil: "profile",
    planos: "plans",
    recebimentos: "finance",
  };
  const page =
    operationPage[pathname.split("/").at(-1) || ""] ||
    (pathname.endsWith("/barbearias")
      ? "shops"
      : pathname.endsWith("/pagamentos")
        ? "payments"
        : pathname.endsWith("/assinatura")
          ? "subscription"
          : pathname.endsWith("/configuracoes")
            ? "settings"
            : "overview");
  const refresh = async () => {
    const account = await api<Me>("/me");
    setMe(account);
    setPix(account.settings);
    if (account.user.role === "admin") setData(await api<AdminData>("/admin"));
    else setData(null);
    return account;
  };
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const info = await api("/public");
        if (alive) setSetup(info.needsSetup);
        await refresh();
      } catch (e) {
        if (alive && !(e instanceof ApiError && e.status === 401))
          setError((e as Error).message);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const setPage = (
    section: string,
    role = me?.user.role,
    slug = me?.shop?.slug,
  ) => {
    setError("");
    router.push(dashboardPath(role || "owner", slug, section));
  };
  async function action(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    await api("/logout", "POST");
    setMe(null);
    setData(null);
    router.push("/entrar");
    router.refresh();
  }
  const shops = data?.shops || [];
  const payments = isAdmin ? data?.payments || [] : me?.payments || [];
  const pending = payments.filter((p) => p.status === "pending");
  const active = shops.filter((s) => s.status === "active");
  const approved = payments.filter((p) => p.status === "approved");
  return {
    me,
    data,
    ready,
    setup,
    setSetup,
    register,
    page,
    setPage,
    error,
    setError,
    toast,
    setToast,
    busy,
    search,
    setSearch,
    filter,
    setFilter,
    mobile,
    setMobile,
    review,
    setReview,
    pix,
    setPix,
    note,
    setNote,
    action,
    refresh,
    logout,
    isAdmin,
    shops,
    payments,
    pending,
    active,
    approved,
  };
}
const PlatformContext = createContext<ReturnType<
  typeof usePlatformState
> | null>(null);
export function PlatformProvider({ children }: { children: ReactNode }) {
  const state = usePlatformState();
  return (
    <PlatformContext.Provider value={state}>
      {children}
    </PlatformContext.Provider>
  );
}
export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error("PlatformProvider ausente.");
  return context;
}
