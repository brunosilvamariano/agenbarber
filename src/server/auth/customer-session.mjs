import { createHash, randomBytes } from "node:crypto";
import { database } from "../database/connection.mjs";
import { fail } from "../http/errors.mjs";
import { customerShop } from "../services/customer/access.mjs";
export const customerDigest = (value) =>
  createHash("sha256").update(value).digest("hex");
const rawToken = (request) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("customer_session="))
    ?.slice(17) || "";
export async function getCustomer(request, slug) {
  const shop = await customerShop(slug),
    token = rawToken(request);
  if (!token || token.length !== 64) return null;
  const row = await database()
    .prepare(
      "SELECT a.id,a.shop_id,a.name,a.email,a.phone,a.birthday FROM customer_sessions s JOIN customer_accounts a ON a.id=s.account_id WHERE s.token=? AND s.expires>? AND a.shop_id=?",
    )
    .get(customerDigest(token), Date.now(), shop.id);
  return row ? { ...row } : null;
}
export async function requireCustomer(request, slug) {
  const account = await getCustomer(request, slug);
  if (!account) fail(401, "Entre na sua conta de cliente para continuar.");
  return account;
}
export async function createCustomerSession(id) {
  const db = database(),
    token = randomBytes(32).toString("hex");
  await db
    .prepare("DELETE FROM customer_sessions WHERE expires<?")
    .run(Date.now());
  await db
    .prepare(
      "INSERT INTO customer_sessions(token,account_id,expires) VALUES(?,?,?)",
    )
    .run(customerDigest(token), id, Date.now() + 7 * 86400e3);
  return token;
}
export async function destroyCustomerSession(request, slug) {
  const account = await getCustomer(request, slug);
  if (account)
    await database()
      .prepare("DELETE FROM customer_sessions WHERE token=? AND account_id=?")
      .run(customerDigest(rawToken(request)), account.id);
}
export function customerCookie(token, clear = false) {
  const secure =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE !== "false");
  return `customer_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 604800}${secure ? "; Secure" : ""}`;
}
