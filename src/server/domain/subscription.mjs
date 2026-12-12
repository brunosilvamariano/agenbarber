export function addMonth(dateString) {
  const date = new Date(`${dateString}T12:00:00Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString().slice(0, 10);
}
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function nextExpiry(current, now = today()) {
  return addMonth(current && current > now ? current : now);
}
export function subscriptionStatus(shop, now = today()) {
  return shop.status === "suspended"
    ? "suspended"
    : shop.expires_at && shop.expires_at >= now
      ? "active"
      : shop.expires_at
        ? "expired"
        : "pending";
}
