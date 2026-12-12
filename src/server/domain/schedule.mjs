import { fail } from "../http/errors.mjs";
export const appointmentStates = [
  "scheduled",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
];
export function validDate(date) {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date + "T12:00:00Z")) ||
    new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date
  )
    fail(400, "Informe uma data válida.");
  return date;
}
export function minutes(time) {
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    fail(400, "Informe um horário válido.");
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}
export function clock(value) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
export function localNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");
}
export function overlaps(start, end, otherStart, otherEnd) {
  return start < otherEnd && end > otherStart;
}
export function inWorkingHours(barber, date, start, end) {
  const day = new Date(validDate(date) + "T12:00:00Z").getUTCDay();
  return (
    JSON.parse(barber.working_days).includes(day) &&
    start >= barber.opens &&
    end <= barber.closes &&
    (!Number.isInteger(barber.break_start) ||
      !overlaps(start, end, barber.break_start, barber.break_end))
  );
}
