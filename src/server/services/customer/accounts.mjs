import { database, transaction } from "../../database/connection.mjs";
import { customerShop, accountForShop } from "./access.mjs";
import { hashPassword, verifyPassword } from "../../auth/password.mjs";
import {
  createCustomerSession,
  customerDigest,
} from "../../auth/customer-session.mjs";
import { text, phone } from "../business/validation.mjs";
import { localNow } from "../../domain/schedule.mjs";
import { parseBirthdate, phoneDigits } from "../../../lib/contact.mjs";
import { fail } from "../../http/errors.mjs";
import { appointmentFinance } from "./appointment-finance.mjs";

function emailValue(value) {
  const email = text(value, "o e-mail", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, "Informe um e-mail válido.");
  return email;
}
async function limit(shopId, email) {
  await transaction(async (db) => {
    const key = `auth:${shopId}:${customerDigest(email)}`,
      now = Date.now();
    await db.prepare("DELETE FROM customer_limits WHERE until<?").run(now);
    const entry = await db
      .prepare("SELECT count FROM customer_limits WHERE key=?")
      .get(key);
    if (entry?.count >= 15)
      fail(429, "Muitas tentativas. Aguarde 15 minutos para tentar novamente.");
    await db
      .prepare(
        "INSERT INTO customer_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=customer_limits.count+1",
      )
      .run(key, now + 15 * 60e3);
  }, `shop:${shopId}`);
}
export async function registerCustomer(slug, body) {
  const shop = await customerShop(slug),
    name = text(body.name, "seu nome", 2, 120),
    email = body.email ? emailValue(body.email) : null,
    contact = phone(body.phone);
  const password = text(
    body.password,
    "uma senha com pelo menos 10 caracteres",
    10,
    128,
  );
  const birthday = body.birthday ? parseBirthdate(String(body.birthday)) : null;
  if (body.birthday && !birthday)
    fail(400, "Informe uma data de nascimento válida no formato DD/MM/AAAA.");
  if (birthday && birthday > localNow().slice(0, 10))
    fail(400, "A data de nascimento deve ser anterior a hoje.");
  await limit(shop.id, contact);
  const encoded = hashPassword(password);
  const id = await transaction(async (db) => {
    if (
      await db
        .prepare("SELECT id FROM customer_accounts WHERE shop_id=? AND email=?")
        .get(shop.id, email)
    )
      fail(
        409,
        "Este e-mail já possui uma conta nesta barbearia. Use a opção Entrar.",
      );
    if (
      await db
        .prepare("SELECT id FROM customer_accounts WHERE shop_id=? AND phone=?")
        .get(shop.id, contact)
    )
      fail(
        409,
        "Este celular já possui uma conta nesta barbearia. Entre com seu celular ou e-mail e senha.",
      );
    return Number(
      (
        await db
          .prepare(
            "INSERT INTO customer_accounts(shop_id,name,email,phone,password,birthday) VALUES(?,?,?,?,?,?)",
          )
          .run(shop.id, name, email, contact, encoded, birthday)
      ).insertedId,
    );
  }, `shop:${shop.id}`);
  return await createCustomerSession(id);
}
export async function loginCustomer(slug, body) {
  const shop = await customerShop(slug),
    raw = text(
      body.identifier ?? body.email ?? body.phone,
      "seu celular ou e-mail",
      3,
      254,
    ),
    isEmail = raw.includes("@"),
    identifier = isEmail ? emailValue(raw) : phoneDigits(raw),
    password = text(body.password, "a senha", 1, 128);
  await limit(shop.id, identifier);
  if (!isEmail && !/^\d{10,11}$/.test(identifier))
    fail(400, "Informe seu celular com DDD ou seu e-mail.");
  const accounts = await database()
    .prepare(
      `SELECT id,password FROM customer_accounts WHERE shop_id=? AND ${isEmail ? "email" : "phone"}=? LIMIT 2`,
    )
    .all(shop.id, identifier);
  const account = accounts.length === 1 ? accounts[0] : null;
  if (!account) {
    hashPassword(password);
    fail(
      401,
      accounts.length > 1
        ? "Use seu e-mail e senha para entrar: este celular está em mais de um cadastro antigo."
        : "Celular, e-mail ou senha incorretos.",
    );
  }
  if (!verifyPassword(password, account.password))
    fail(401, "Celular, e-mail ou senha incorretos.");
  return await createCustomerSession(account.id);
}
export async function claimBooking(slug, account, token) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    fail(400, "Informe o link de confirmação do agendamento.");
  return await transaction(async (db) => {
    const booking = await db
      .prepare(
        "SELECT appointment_id FROM public_bookings WHERE shop_id=? AND token_hash=?",
      )
      .get(shop.id, customerDigest(token));
    if (!booking) fail(404, "Agendamento não encontrado nesta barbearia.");
    const existing = await db
      .prepare(
        "SELECT account_id FROM customer_appointments WHERE appointment_id=?",
      )
      .get(booking.appointment_id);
    if (existing && existing.account_id !== account.id)
      fail(409, "Este agendamento já está vinculado a uma conta.");
    await db
      .prepare(
        "INSERT INTO customer_appointments(appointment_id,account_id) VALUES(?,?) ON CONFLICT DO NOTHING",
      )
      .run(booking.appointment_id, account.id);
    // Possession of this receipt grants only this booking, never all records with the same phone.
    return { ok: true };
  }, `shop:${shop.id}`);
}
export async function customerVisits(slug, account) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const db = database();
  return await Promise.all(
    (
      await db
        .prepare(
          "SELECT a.id,a.starts_at,a.ends_at,a.status,a.total_cents,a.duration,a.payment_method,b.name AS barber_name FROM customer_appointments x JOIN appointments a ON a.id=x.appointment_id AND a.shop_id=? JOIN barbers b ON b.id=a.barber_id WHERE x.account_id=? ORDER BY a.starts_at DESC LIMIT 200",
        )
        .all(shop.id, account.id)
    ).map(async (row) => ({
      ...row,
      ...(await appointmentFinance(db, row.id, row.total_cents)),
      services: (
        await db
          .prepare(
            "SELECT name,price_cents,duration FROM appointment_services WHERE appointment_id=?",
          )
          .all(row.id)
      ).map((service) => ({ ...service })),
    })),
  );
}
