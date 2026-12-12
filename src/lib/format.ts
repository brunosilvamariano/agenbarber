export const money = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n / 100,
  );
export const date = (v: string | null) =>
  v
    ? new Date(
        v.length === 10 ? v + "T12:00:00" : v.replace(" ", "T") + "Z",
      ).toLocaleDateString("pt-BR")
    : "—";
export const labels: Record<string, string> = {
  active: "Ativa",
  pending: "Aguardando",
  expired: "Vencida",
  suspended: "Suspensa",
  approved: "Confirmado",
  rejected: "Não confirmado",
};
