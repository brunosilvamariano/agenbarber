import { displayDate } from "./date-display.mjs";
export const money = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n / 100,
  );
export const date = (v: string | null) => displayDate(v);
export const labels: Record<string, string> = {
  active: "Ativa",
  pending: "Aguardando",
  expired: "Vencida",
  suspended: "Suspensa",
  approved: "Confirmado",
  rejected: "Não confirmado",
};
