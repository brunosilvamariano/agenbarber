import {
  manualSettings,
  manualMethod,
  requestAppointmentPayment,
} from "./customer/manual-payments.mjs";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { database, transaction } from "../database/connection.mjs";
import { subscriptionStatus } from "../domain/subscription.mjs";
import { localNow, validDate } from "../domain/schedule.mjs";
import {
  availabilityForShop,
  persistAppointment,
} from "./business/appointments.mjs";
import { text, phone, ids, integer } from "./business/validation.mjs";
import { fail } from "../http/errors.mjs";
import { accountForShop } from "./customer/access.mjs";
import { membershipQuote } from "./customer/plans.mjs";
import { appointmentFinance } from "./customer/appointment-finance.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const receiptToken = (seed, key) =>
  createHmac("sha256", seed).update(key).digest("base64url");
export async function publicShop(slug, requireOpen = false) {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug))
    fail(404, "Barbearia não encontrada.");
  const shop = await database()
    .prepare(
      "SELECT id,name,slug,phone,status,expires_at,logo_version FROM shops WHERE slug=?",
    )
    .get(slug);
  if (!shop) fail(404, "Barbearia não encontrada.");
  if (requireOpen && subscriptionStatus(shop) !== "active")
    fail(
      409,
      "A agenda online está indisponível no momento. Entre em contato com a barbearia.",
    );
  return shop;
}
function windowDates() {
  const from = localNow().slice(0, 10),
    last = new Date(from + "T12:00:00Z");
  last.setUTCDate(last.getUTCDate() + 90);
  return { from, until: last.toISOString().slice(0, 10) };
}
function bookingDate(value) {
  const date = validDate(value),
    window = windowDates();
  if (date < window.from || date > window.until)
    fail(400, "Escolha uma data entre hoje e os próximos 90 dias.");
  return date;
}
function contactUrl(value) {
  const digits = value.replace(/\D/g, "");
  const number = /^\d{10,11}$/.test(digits)
    ? "55" + digits
    : /^55\d{10,11}$/.test(digits)
      ? digits
      : null;
  return number ? `https://wa.me/${number}` : null;
}
function shopIdentity(shop) {
  return {
    name: shop.name,
    slug: shop.slug,
    logo_url: shop.logo_version
      ? `/api/booking/${shop.slug}/logo?v=${shop.logo_version}`
      : null,
    contact_url: contactUrl(shop.phone),
  };
}
export async function publicCatalog(slug) {
  const shop = await publicShop(slug),
    db = database(),
    open = subscriptionStatus(shop) === "active";
  const services = open
    ? (
        await db
          .prepare(
            "SELECT id,name,description,category,price_cents,duration FROM services WHERE shop_id=? AND active=1 ORDER BY category,name",
          )
          .all(shop.id)
      ).map((service) => ({ ...service }))
    : [];
  const barbers = open
    ? await Promise.all(
        (
          await db
            .prepare(
              "SELECT id,name,specialty,color,working_days,all_services FROM barbers WHERE shop_id=? AND active=1 ORDER BY name",
            )
            .all(shop.id)
        ).map(async (b) => ({
          ...b,
          working_days: JSON.parse(b.working_days),
          service_ids: (
            await db
              .prepare(
                "SELECT service_id FROM barber_services WHERE barber_id=?",
              )
              .all(b.id)
          ).map((s) => s.service_id),
        })),
      )
    : [];
  return {
    shop: {
      ...shopIdentity(shop),
      pix_configured: (await manualSettings(shop)).pix_configured,
      can_book:
        open &&
        services.length > 0 &&
        barbers.some(
          (b) =>
            b.all_services ||
            services.some((s) => b.service_ids.includes(s.id)),
        ),
    },
    services,
    barbers,
    booking_window: windowDates(),
  };
}
export async function publicAvailability(slug, query, customer = null) {
  const shop = await publicShop(slug, true);
  const quote = await availabilityForShop(shop, {
    date: bookingDate(query.date),
    barber_id: query.barber_id,
    service_ids: query.service_ids,
  });
  const services = (
    await Promise.all(
      String(query.service_ids || "")
        .split(",")
        .filter(Boolean)
        .map(
          async (id) =>
            await database()
              .prepare(
                "SELECT id,price_cents FROM services WHERE id=? AND shop_id=?",
              )
              .get(Number(id), shop.id),
        ),
    )
  ).filter(Boolean);
  const benefit = await membershipQuote(
    shop.id,
    customer,
    query.date,
    services,
  );
  return {
    ...quote,
    benefit: benefit
      ? {
          name: benefit.name,
          discount_cents: benefit.discount_cents,
          remaining: benefit.remaining,
          until: benefit.until,
        }
      : null,
  };
}
async function consumeLimit(shopId, contact) {
  const now = Date.now();
  await transaction(async (db) => {
    await db.prepare("DELETE FROM booking_limits WHERE until<?").run(now);
    for (const [key, max] of [
      [`phone:${shopId}:${hash(contact)}`, 5],
      [`shop:${shopId}`, 60],
    ]) {
      const limit = await db
        .prepare("SELECT count FROM booking_limits WHERE key=?")
        .get(key);
      if (limit && limit.count >= max)
        fail(
          429,
          "Muitas tentativas de agendamento. Aguarde alguns minutos e tente novamente.",
        );
      await db
        .prepare(
          "INSERT INTO booking_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=booking_limits.count+1",
        )
        .run(key, now + 10 * 60e3);
    }
  }, `shop:${shopId}`);
}
function receiptResult(record, key) {
  return { token: receiptToken(record.token_seed, key) };
}
export async function createPublicBooking(slug, body, customer = null) {
  const shop = await publicShop(slug, true),
    db = database();
  if (customer) customer = await accountForShop(customer, shop.id);
  const name = text(customer?.name ?? body.name, "seu nome", 2, 120),
    contact = phone(customer?.phone ?? body.phone);
  const key = text(body.submission_key, "a solicitação de agendamento", 20, 80);
  if (!/^[A-Za-z0-9_-]+$/.test(key))
    fail(400, "Solicitação inválida. Atualize a página.");
  const submissionHash = hash(key);
  const prior = await db
    .prepare(
      "SELECT token_seed FROM public_bookings WHERE shop_id=? AND submission_hash=?",
    )
    .get(shop.id, submissionHash);
  if (prior) return receiptResult(prior, key);
  const date = bookingDate(body.date),
    services = ids(body.service_ids);
  const expectedTotal = integer(
    body.quoted_total_cents,
    "o valor dos serviços",
    0,
    100000000,
  );
  const expectedDuration = integer(
    body.quoted_duration,
    "a duração dos serviços",
    5,
    720,
  );
  await consumeLimit(shop.id, contact);
  return await transaction(async () => {
    await publicShop(slug, true);
    const repeated = await db
      .prepare(
        "SELECT token_seed FROM public_bookings WHERE shop_id=? AND submission_hash=?",
      )
      .get(shop.id, submissionHash);
    if (repeated) return receiptResult(repeated, key);
    let client = await db
      .prepare("SELECT id,active FROM clients WHERE shop_id=? AND phone=?")
      .get(shop.id, contact);
    if (client && !client.active)
      fail(
        409,
        "Não foi possível agendar online com esses dados. Entre em contato com a barbearia.",
      );
    if (!client)
      client = {
        id: Number(
          (
            await db
              .prepare("INSERT INTO clients(shop_id,name,phone) VALUES(?,?,?)")
              .run(shop.id, name, contact)
          ).insertedId,
        ),
      };
    const appointment = await persistAppointment(
      db,
      shop,
      {
        client_id: client.id,
        barber_id: body.barber_id,
        service_ids: services,
        date,
        time: body.time,
        notes: "",
      },
      undefined,
      { source: "online", expectedTotal, expectedDuration },
    );
    const seed = randomBytes(32),
      token = receiptToken(seed, key);
    await db
      .prepare(
        "INSERT INTO public_bookings(appointment_id,shop_id,token_hash,token_seed,submission_hash,public_name,phone_suffix) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        appointment.id,
        shop.id,
        hash(token),
        seed,
        submissionHash,
        name,
        contact.slice(-4),
      );
    if (customer) {
      await db
        .prepare(
          "INSERT INTO customer_appointments(appointment_id,account_id) VALUES(?,?)",
        )
        .run(appointment.id, customer.id);
      const total = (
        await db
          .prepare("SELECT total_cents FROM appointments WHERE id=?")
          .get(appointment.id)
      ).total_cents;
      let benefit = null;
      if (body.use_plan === true) {
        const selected = await Promise.all(
          services.map(
            async (id) =>
              await db
                .prepare(
                  "SELECT id,price_cents FROM services WHERE id=? AND shop_id=?",
                )
                .get(id, shop.id),
          ),
        );
        benefit = await membershipQuote(shop.id, customer, date, selected);
        if (!benefit)
          fail(
            409,
            "Seu plano não cobre esta data ou os usos do ciclo terminaram. Confira as condições e tente novamente.",
          );
      }
      const due = total - (benefit?.discount_cents || 0);
      const method = manualMethod(
        body.payment_method || "AT_SHOP",
        await manualSettings(shop),
      );
      if (body.quoted_due_cents !== undefined && body.quoted_due_cents !== due)
        fail(
          409,
          "O valor a pagar mudou. Confira o plano e os serviços antes de confirmar.",
        );
      await db
        .prepare(
          "INSERT INTO appointment_finance(appointment_id,amount_cents,plan_charge_id,plan_discount,plan_name) VALUES(?,?,?,?,?)",
        )
        .run(
          appointment.id,
          due,
          benefit?.cycle_id || null,
          benefit?.discount_cents || 0,
          benefit?.name || null,
        );
      await db
        .prepare(
          "UPDATE appointments SET payment_method=? WHERE id=? AND shop_id=?",
        )
        .run(method, appointment.id, shop.id);
      if (due > 0 && body.payment_method)
        await requestAppointmentPayment(slug, customer, {
          appointment_id: appointment.id,
          payment_method: method,
        });
    }
    return { token };
  }, `shop:${shop.id}`);
}
export async function publicReceipt(slug, token) {
  const shop = await publicShop(slug),
    db = database();
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    fail(404, "Agendamento não encontrado.");
  const booking = await db
    .prepare(
      "SELECT p.public_name,p.phone_suffix,a.id,a.starts_at,a.ends_at,a.total_cents,a.duration,a.status,a.payment_method,b.name AS barber_name FROM public_bookings p JOIN appointments a ON a.id=p.appointment_id AND a.shop_id=p.shop_id JOIN barbers b ON b.id=a.barber_id WHERE p.shop_id=? AND p.token_hash=?",
    )
    .get(shop.id, hash(token));
  if (!booking) fail(404, "Agendamento não encontrado.");
  const services = (
    await db
      .prepare(
        "SELECT name,price_cents,duration FROM appointment_services WHERE appointment_id=?",
      )
      .all(booking.id)
  ).map((service) => ({ ...service }));
  const { id, ...receipt } = booking;
  return {
    ...receipt,
    reference: "AG-" + token.slice(0, 8).toUpperCase(),
    shop: shopIdentity(shop),
    services,
    ...(await appointmentFinance(db, id, receipt.total_cents)),
  };
}
export async function publicLogo(slug) {
  const shop = await publicShop(slug),
    row = await database()
      .prepare("SELECT image FROM shop_logos WHERE shop_id=?")
      .get(shop.id);
  if (!row) fail(404, "Logo não encontrada.");
  return new Response(new Uint8Array(row.image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
