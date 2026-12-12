import { fail } from "../../http/errors.mjs";
import { phoneDigits } from "../../../lib/contact.mjs";
export function text(value, label, min = 0, max = 500) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max
  )
    fail(400, `Confira ${label}.`);
  return value.trim();
}
export function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    fail(400, `Confira ${label}.`);
  return value;
}
export function phone(value, optional = false) {
  if (optional && !value) return "";
  const result = phoneDigits(text(value, "o telefone", 0, 30));
  if (!/^\d{10,11}$/.test(result))
    fail(400, "Informe um telefone com DDD e 10 ou 11 dígitos.");
  return result;
}
export function ids(value, label = "os serviços") {
  if (
    !Array.isArray(value) ||
    value.length > 20 ||
    value.some((id) => !Number.isSafeInteger(id) || id < 1) ||
    new Set(value).size !== value.length
  )
    fail(400, `Confira ${label}.`);
  return value;
}
export async function scoped(db, table, id, shopId, active = false) {
  integer(id, "o identificador do registro", 1, Number.MAX_SAFE_INTEGER);
  const allowed = [
    "services",
    "barbers",
    "clients",
    "appointments",
    "barber_blocks",
  ];
  if (!allowed.includes(table)) throw new Error("Invalid resource");
  const row = await db
    .prepare(
      `SELECT * FROM ${table} WHERE id=? AND shop_id=?${active ? " AND active=1" : ""}`,
    )
    .get(id, shopId);
  if (!row) fail(404, "Registro não encontrado ou indisponível.");
  return row;
}
