/** @param {string} value */
export function phoneDigits(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
}
/** @param {string} value */
export function formatPhoneInput(value) {
  const digits = phoneDigits(value).slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  const number = digits.slice(2),
    first = number.length > 8 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${number.slice(0, first)}${number.length > first ? "-" + number.slice(first) : ""}`;
}
/** @param {string} value */
export function formatBirthdateInput(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value))
    return `${value.slice(8)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return (
    digits.slice(0, 2) +
    (digits.length > 2 ? "/" + digits.slice(2, 4) : "") +
    (digits.length > 4 ? "/" + digits.slice(4) : "")
  );
}
/** @param {string} value @returns {string|null} */
export function parseBirthdate(value) {
  const text = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? text
    : /^\d{2}\/\d{2}\/\d{4}$/.test(text)
      ? `${text.slice(6)}-${text.slice(3, 5)}-${text.slice(0, 2)}`
      : "";
  if (!iso || iso < "1900-01-01") return null;
  const date = new Date(iso + "T12:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}
