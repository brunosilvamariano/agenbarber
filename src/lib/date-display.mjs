/** Display legacy UTC, PostgreSQL offsets and ISO timestamps in the business timezone. */
export function displayDate(value) {
  if (typeof value !== "string" || !value.trim()) return "—";
  let iso = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += "T12:00:00Z";
  else {
    iso = iso.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso)) iso += "Z";
  }
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
