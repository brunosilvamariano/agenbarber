import { fail } from "../http/errors.mjs";
import { parseBirthdate, phoneDigits } from "../../lib/contact.mjs";
import { localNow } from "./schedule.mjs";
import { parseReaisToCents } from "../../lib/brazilian-formats.mjs";

export const activationConsentVersion = "2026-12-12-v1";
const fields = {
  person_type: 12,
  name: 120,
  email: 254,
  document: 30,
  birthday: 10,
  company_type: 20,
  phone: 30,
  income: 20,
  postal_code: 12,
  address: 150,
  address_number: 20,
  complement: 100,
  province: 100,
};
export function activationProfile(input, complete = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail(400, "Confira os dados do cadastro.");
  const profile = {};
  for (const [field, max] of Object.entries(fields)) {
    const value = input[field] ?? "";
    if (typeof value !== "string" || value.length > max)
      fail(400, "Confira os dados do cadastro.");
    profile[field] = value.trim();
  }
  if (!complete) return profile;
  if (!["individual", "company"].includes(profile.person_type))
    fail(400, "Escolha pessoa física ou empresa.");
  if (profile.name.length < 2)
    fail(400, "Informe o nome completo ou a razão social.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))
    fail(400, "Informe um e-mail válido.");
  profile.document = profile.document.replace(/[.\s/-]/g, "").toUpperCase();
  if (
    profile.person_type === "individual"
      ? !/^\d{11}$/.test(profile.document)
      : !/^[A-Z0-9]{12}\d{2}$/.test(profile.document)
  )
    fail(400, "Confira o CPF ou CNPJ do titular.");
  if (/^(.)\1+$/.test(profile.document))
    fail(400, "Confira o CPF ou CNPJ do titular.");
  profile.phone = phoneDigits(profile.phone);
  if (!/^\d{2}9\d{8}$/.test(profile.phone))
    fail(400, "Informe um celular válido com DDD.");
  const incomeCents = parseReaisToCents(profile.income);
  if (incomeCents === null || incomeCents <= 0 || incomeCents > 1e11)
    fail(400, "Informe a renda ou o faturamento mensal em reais.");
  profile.income = String(incomeCents / 100);
  profile.postal_code = profile.postal_code.replace(/\D/g, "");
  if (!/^\d{8}$/.test(profile.postal_code))
    fail(400, "Informe o CEP com 8 dígitos.");
  if (
    profile.address.length < 3 ||
    !profile.address_number ||
    profile.province.length < 2
  )
    fail(400, "Preencha o endereço, o número e o bairro.");
  if (profile.person_type === "individual") {
    const birthday = parseBirthdate(profile.birthday);
    if (!birthday || birthday > localNow().slice(0, 10))
      fail(400, "Confira a data de nascimento no formato DD/MM/AAAA.");
    profile.birthday = birthday;
    profile.company_type = "";
  } else if (!["MEI", "LIMITED", "INDIVIDUAL"].includes(profile.company_type))
    fail(400, "Escolha o tipo da empresa.");
  return profile;
}

export function activationState(status, expired = false) {
  const values = [
    status?.general,
    status?.commercialInfo,
    status?.bankAccountInfo,
    status?.documentation,
  ];
  if (expired) return "needs_update";
  if (values.includes("REJECTED")) return "rejected";
  if (values.every((value) => value === "APPROVED")) return "approved";
  return "pending";
}

export function safeOnboardingUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "asaas.com" || url.hostname.endsWith(".asaas.com"))
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function activationDocumentLink(value, expiration, now = Date.now()) {
  const raw = typeof expiration === "string" ? expiration.trim() : "";
  const iso = raw.replace(" ", "T");
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  const timestamp = Date.parse(
    hasOffset ? iso : iso.includes("T") ? `${iso}Z` : `${iso}T00:00:00Z`,
  );
  const valid =
    /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.test(
      raw,
    ) && Number.isFinite(timestamp);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
  // Without an offset, only a date already over in Brasília is certainly expired.
  const expired =
    valid && (hasOffset ? timestamp <= now : raw.slice(0, 10) < today);
  return {
    url: expired ? null : safeOnboardingUrl(value),
    url_expires_at: valid ? raw : null,
    url_expired: expired,
  };
}

export const activationEvents = [
  ...[
    "BANK_ACCOUNT_INFO",
    "COMMERCIAL_INFO",
    "DOCUMENT",
    "GENERAL_APPROVAL",
  ].flatMap((type) =>
    ["APPROVED", "AWAITING_APPROVAL", "PENDING", "REJECTED"].map(
      (state) => `ACCOUNT_STATUS_${type}_${state}`,
    ),
  ),
  "ACCOUNT_STATUS_COMMERCIAL_INFO_EXPIRED",
  "ACCOUNT_STATUS_COMMERCIAL_INFO_EXPIRING_SOON",
];
