/** Format partial CPF/CNPJ input without inventing or padding document digits. */
export function formatDocumentInput(value, kind = "cpf") {
  const digits = String(value || "")
    .toUpperCase()
    .replace(kind === "cnpj" ? /[^A-Z0-9]/g : /\D/g, "")
    .slice(0, kind === "cnpj" ? 14 : 11);
  const sizes = kind === "cnpj" ? [2, 3, 3, 4, 2] : [3, 3, 3, 2];
  const separators = kind === "cnpj" ? [".", ".", "/", "-"] : [".", ".", "-"];
  let offset = 0,
    result = "";
  for (const [index, size] of sizes.entries()) {
    const part = digits.slice(offset, offset + size);
    if (!part) break;
    result += (index ? separators[index - 1] : "") + part;
    offset += size;
  }
  return result;
}

export function formatPostalCodeInput(value) {
  const digits = String(value || "")
    .replace(/\D/g, "")
    .slice(0, 8);
  return digits.slice(0, 5) + (digits.length > 5 ? "-" + digits.slice(5) : "");
}

/** Reais text -> exact integer cents. An unseparated "300" means R$ 300,00. */
export function parseReaisToCents(value) {
  const text = String(value ?? "")
    .trim()
    .replace(/^R\$\s*/i, "")
    .replace(/\s/g, "");
  if (!text) return null;
  let whole,
    fraction = "";
  if (text.includes(",")) {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{0,2}$/.test(text)) return null;
    [whole, fraction] = text.split(",");
    whole = whole.replace(/\./g, "");
  } else if (/^\d+$/.test(text)) whole = text;
  else if (/^\d+\.\d{1,2}$/.test(text)) [whole, fraction] = text.split(".");
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) whole = text.replace(/\./g, "");
  else return null;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatReais(value, currency = true) {
  const cents = parseReaisToCents(value);
  if (cents === null) return String(value || "");
  return new Intl.NumberFormat("pt-BR", {
    ...(currency ? { style: "currency", currency: "BRL" } : {}),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
