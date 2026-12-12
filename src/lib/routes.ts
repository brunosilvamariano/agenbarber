import { brand } from "@/config/brand";
export function publicBookingPath(slug: string) {
  return `${brand.workspacePrefix}/${encodeURIComponent(slug)}/agendar`;
}

export function dashboardPath(
  role: string,
  slug?: string,
  section = "overview",
) {
  const base =
    role === "admin"
      ? "/admin"
      : slug
        ? `${brand.workspacePrefix}/${encodeURIComponent(slug)}`
        : "/barbearia";
  const suffix: Record<string, string> = {
    overview: "",
    shops: "/barbearias",
    payments: "/pagamentos",
    settings: "/configuracoes",
    subscription: "/assinatura",
    agenda: "/agenda",
    reminders: "/lembretes",
    services: "/servicos",
    barbers: "/profissionais",
    clients: "/clientes",
    profile: "/perfil",
    plans: "/planos",
    finance: "/recebimentos",
  };
  return base + (suffix[section] || "");
}
