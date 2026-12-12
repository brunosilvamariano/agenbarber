import { fail } from "../http/errors.mjs";
import {
  supportsSandboxPixLookup,
  sandboxPixLookupNotice,
} from "../../lib/pix-sandbox.mjs";

export const transferEvents = [
  "TRANSFER_CREATED",
  "TRANSFER_PENDING",
  "TRANSFER_IN_BANK_PROCESSING",
  "TRANSFER_DONE",
  "TRANSFER_FAILED",
  "TRANSFER_CANCELLED",
  "TRANSFER_BLOCKED",
];
export const financialPermissions = [
  { name: "FINANCIAL_TRANSACTION", scope: "READ" },
  { name: "PIX_ADDRESS_KEY", scope: "READ" },
  { name: "TRANSFER", scope: "READ_WRITE" },
  { name: "WEBHOOK", scope: "READ_WRITE" },
];
export function cents(value) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    Math.abs(value) > 1e9
  )
    fail(502, "O Asaas retornou um valor financeiro inválido.");
  return Math.round(value * 100);
}
export function pixKey(type, input) {
  if (typeof input !== "string" || input.length > 254)
    fail(400, "Confira a chave Pix.");
  let key = input.trim();
  if (["CPF", "CNPJ", "PHONE"].includes(type))
    key = key.replace(/[.\s()/+-]/g, "").toUpperCase();
  if (type === "PHONE" && key.startsWith("55") && key.length === 13)
    key = key.slice(2);
  const formats = {
    CPF: /^\d{11}$/,
    CNPJ: /^[A-Z0-9]{12}\d{2}$/,
    PHONE: /^\d{2}9\d{8}$/,
    EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    EVP: /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i,
  };
  if (!formats[type]?.test(key))
    fail(400, "Informe uma chave Pix válida para o tipo escolhido.");
  if (type === "EMAIL" || type === "EVP") key = key.toLowerCase();
  return { type, key };
}
export function pixLookupKey(environment, type, input) {
  const key = pixKey(type, input);
  if (environment === "sandbox" && !supportsSandboxPixLookup(key.type, key.key))
    fail(422, sandboxPixLookupNotice);
  return key;
}
const cleanDocument = (value) =>
  String(value || "")
    .replace(/[.\s/-]/g, "")
    .toUpperCase();
const cleanName = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
export function sameHolder(owner, account) {
  const document = cleanDocument(account?.cpfCnpj),
    returned = cleanDocument(owner?.cpfCnpj);
  if (
    ![11, 14].includes(document.length) ||
    returned.length !== document.length ||
    !/^[A-Z0-9*]+$/.test(returned)
  )
    return false;
  const visible = [...returned].filter((c) => c !== "*").length;
  if (
    visible < 6 ||
    ![...returned].every((c, i) => c === "*" || c === document[i])
  )
    return false;
  return [account.name, account.companyName].some(
    (name) =>
      cleanName(name).length > 3 && cleanName(name) === cleanName(owner.name),
  );
}
export function maskedPixKey(type, key) {
  if (["CPF", "CNPJ"].includes(type))
    return `${key.slice(0, 3)}••••${key.slice(-2)}`;
  if (type === "EMAIL") {
    const [name, domain] = key.split("@");
    return `${name.slice(0, 2)}•••@${domain}`;
  }
  return `•••• ${key.slice(-4)}`;
}
export function transferState(remote) {
  return (
    {
      PENDING: "pending",
      BANK_PROCESSING: "processing",
      SCHEDULED: "scheduled",
      BLOCKED: "blocked",
      DONE: "done",
      CANCELLED: "cancelled",
      FAILED: "failed",
    }[remote.status] || "uncertain"
  );
}
export function safeReceiptUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      (u.hostname === "asaas.com" || u.hostname.endsWith(".asaas.com"))
      ? u.href
      : null;
  } catch {
    return null;
  }
}
