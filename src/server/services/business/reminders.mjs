import { createHash } from "node:crypto";
import { customerReminders } from "./customer-reminders.mjs";
import { database, transaction } from "../../database/connection.mjs";
import { localNow, validDate } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
import { phoneDigits } from "../../../lib/contact.mjs";
import { businessShop } from "./access.mjs";
import { scoped } from "./validation.mjs";

function tomorrow(now) {
  const date = new Date(now.slice(0, 10) + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const appointmentQuery = `SELECT a.id,a.client_id,a.barber_id,a.starts_at,a.ends_at,a.status,
  c.name AS client_name,c.phone AS client_phone,b.name AS barber_name,b.color AS barber_color
  FROM appointments a JOIN clients c ON c.id=a.client_id AND c.shop_id=a.shop_id
  JOIN barbers b ON b.id=a.barber_id AND b.shop_id=a.shop_id WHERE a.shop_id=?`;

async function reminderFor(db, shop, row) {
  const services = await db
    .prepare(
      "SELECT service_id,name FROM appointment_services WHERE appointment_id=? ORDER BY service_id",
    )
    .all(row.id);
  const phone = phoneDigits(row.client_phone);
  // A time, recipient or service change requires another reminder. Confirming the
  // appointment alone must not make an already handled reminder pending again.
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        shop.name,
        row.id,
        row.client_id,
        row.client_name,
        phone,
        row.barber_id,
        row.barber_name,
        row.starts_at,
        row.ends_at,
        services,
      ]),
    )
    .digest("hex");
  const saved = await db
    .prepare(
      "SELECT status,updated_at FROM appointment_reminders WHERE appointment_id=? AND shop_id=? AND fingerprint=?",
    )
    .get(row.id, shop.id, fingerprint);
  const date = new Date(
    row.starts_at.slice(0, 10) + "T12:00:00Z",
  ).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
  const message = `Olá, ${row.client_name}!\n\nPassando para lembrar do seu atendimento na ${shop.name}:\n\n📅 ${date}\n🕒 ${row.starts_at.slice(11, 16)} às ${row.ends_at.slice(11, 16)}\n✂️ ${services.map((service) => service.name).join(" + ")}\n👤 ${row.barber_name}\n\nSe precisar ajustar o horário, fale com a gente. Até lá!`;
  return {
    ...row,
    client_phone: phone,
    services: services.map((service) => service.name),
    fingerprint,
    reminder_status: saved?.status || "pending",
    handled_at: saved?.updated_at || null,
    message,
    whatsapp_url: /^\d{10,11}$/.test(phone)
      ? `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`
      : null,
  };
}

export async function listReminders(user, query = {}, now = localNow()) {
  const shop = await businessShop(user),
    db = database();
  const date = validDate(query.date || tomorrow(now));
  const items = await Promise.all(
    (
      await db
        .prepare(
          appointmentQuery +
            " AND a.starts_at>=? AND a.starts_at<? AND a.starts_at>? AND a.status IN ('scheduled','confirmed') ORDER BY a.starts_at,a.id",
        )
        .all(shop.id, date + "T00:00", date + "T24:00", now)
    ).map(async (row) => await reminderFor(db, shop, row)),
  );
  const counts = { total: items.length, pending: 0, sent: 0, skipped: 0 };
  for (const item of items) counts[item.reminder_status]++;
  return {
    date,
    today: now.slice(0, 10),
    tomorrow: tomorrow(now),
    counts,
    items,
  };
}

export async function reminderSummary(user) {
  const { date, counts } = await listReminders(user);
  const followups = await customerReminders(user);
  return {
    date,
    pending:
      counts.pending +
      followups.items.filter((i) => i.reminder_status === "pending").length +
      followups.pending_payments,
  };
}

export async function updateReminder(user, id, body, now = localNow()) {
  const shop = await businessShop(user, true);
  if (!["pending", "sent", "skipped"].includes(body.status))
    fail(400, "Escolha uma situação válida para o lembrete.");
  return await transaction(async (db) => {
    await scoped(db, "appointments", id, shop.id);
    const row = await db
      .prepare(appointmentQuery + " AND a.id=?")
      .get(shop.id, id);
    if (
      !row ||
      row.starts_at <= now ||
      !["scheduled", "confirmed"].includes(row.status)
    )
      fail(
        409,
        "Este atendimento não precisa mais de lembrete. Atualize a lista.",
      );
    const current = await reminderFor(db, shop, row);
    if (body.fingerprint !== current.fingerprint)
      fail(
        409,
        "O atendimento foi alterado. Atualize a lista e confira os dados antes de continuar.",
      );
    if (body.status === "pending") {
      await db
        .prepare(
          "DELETE FROM appointment_reminders WHERE appointment_id=? AND shop_id=?",
        )
        .run(id, shop.id);
    } else {
      await db
        .prepare(
          `INSERT INTO appointment_reminders(appointment_id,shop_id,fingerprint,status,updated_by,updated_at)
        VALUES(?,?,?,?,?,?) ON CONFLICT(appointment_id) DO UPDATE SET fingerprint=excluded.fingerprint,
        status=excluded.status,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
        )
        .run(
          id,
          shop.id,
          current.fingerprint,
          body.status,
          user.id,
          new Date().toISOString(),
        );
    }
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(user.id, `reminder.manual_${body.status} appointment=${id}`);
    return { ok: true };
  }, `shop:${shop.id}`);
}
