import { createHash } from "node:crypto";
import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import {
  manualSettings,
  saveManualSettings,
} from "../customer/manual-payments.mjs";
import { localNow } from "../../domain/schedule.mjs";
import { phoneDigits } from "../../../lib/contact.mjs";
import { fail } from "../../http/errors.mjs";

const shift = (date, n) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export async function customerReminders(user, now = localNow()) {
  const shop = await businessShop(user),
    db = database(),
    settings = await manualSettings(shop),
    today = now.slice(0, 10);
  const candidates = [];
  if (settings.return_enabled) {
    const rows = await db
      .prepare(
        `SELECT a.id,a.client_id,a.ends_at,c.name,c.phone,(SELECT string_agg(s.name,' + ' ORDER BY s.service_id) FROM appointment_services s WHERE s.appointment_id=a.id) AS service_names FROM appointments a
      JOIN clients c ON c.id=a.client_id AND c.shop_id=a.shop_id WHERE a.shop_id=? AND c.active=1 AND a.status='completed'
      AND a.ends_at=(SELECT max(z.ends_at) FROM appointments z WHERE z.shop_id=a.shop_id AND z.client_id=a.client_id AND z.status='completed')
      AND NOT EXISTS(SELECT 1 FROM appointments z WHERE z.shop_id=a.shop_id AND z.client_id=a.client_id AND z.ends_at>? AND z.status IN ('scheduled','confirmed','in_progress'))
      ORDER BY a.ends_at DESC LIMIT 500`,
      )
      .all(shop.id, now);
    for (const row of rows) {
      const due = shift(row.ends_at.slice(0, 10), settings.return_days);
      if (due > today) continue;
      candidates.push({
        kind: "return",
        source: String(row.id),
        name: row.name,
        phone: row.phone,
        due_date: due,
        detail: `Última visita: ${row.ends_at.slice(0, 10).split("-").reverse().join("/")} · ${row.service_names || "Atendimento"}`,
        message: `Olá, ${row.name}! Aqui é da ${shop.name}. Já está na hora de renovar o seu cuidado com a gente. Que tal reservar seu próximo horário?`,
        basis: [row.id, settings.return_days],
      });
    }
  }
  const members = await db
    .prepare(
      `SELECT m.id,m.snapshot,a.name,a.phone,max(c.cycle_until) AS until
    FROM customer_memberships m JOIN customer_accounts a ON a.id=m.account_id AND a.shop_id=m.shop_id
    JOIN customer_charges c ON c.membership_id=m.id AND c.shop_id=m.shop_id AND c.state='paid'
    WHERE m.shop_id=? AND m.state<>'cancelled' GROUP BY m.id,m.snapshot,a.name,a.phone ORDER BY max(c.cycle_until)`,
    )
    .all(shop.id);
  for (const m of members) {
    if (!m.until || m.until > shift(today, settings.expiry_days)) continue;
    const plan = JSON.parse(m.snapshot),
      expired = m.until <= today,
      lastDay = shift(m.until, -1).split("-").reverse().join("/");
    candidates.push({
      kind: "expiry",
      source: m.id,
      name: m.name,
      phone: m.phone,
      due_date: m.until,
      expired,
      detail: `${plan.name} · ${expired ? "Vigência encerrada em" : "Válido até"} ${lastDay}`,
      message: `Olá, ${m.name}! Aqui é da ${shop.name}. ${expired ? "A vigência do seu plano " + plan.name + " terminou em " + lastDay : "Seu plano " + plan.name + " está válido até " + lastDay}. Quer combinar a renovação com a gente?`,
      basis: [m.id, m.until],
    });
  }
  const savedActions = new Map(
    (
      await db
        .prepare(
          "SELECT fingerprint,status FROM customer_reminder_actions WHERE shop_id=?",
        )
        .all(shop.id)
    ).map((r) => [r.fingerprint, r.status]),
  );
  const items = [];
  for (const item of candidates) {
    const phone = phoneDigits(item.phone),
      fingerprint = createHash("sha256")
        .update(
          JSON.stringify([shop.id, item.kind, ...item.basis, item.name, phone]),
        )
        .digest("hex");
    const { basis, ...dto } = item;
    items.push({
      ...dto,
      phone,
      fingerprint,
      reminder_status: savedActions.get(fingerprint) || "pending",
      whatsapp_url: /^\d{10,11}$/.test(phone)
        ? `https://wa.me/55${phone}?text=${encodeURIComponent(item.message)}`
        : null,
    });
  }
  const pending_payments = (
    await db
      .prepare(
        "SELECT count(*) AS total FROM customer_charges WHERE shop_id=? AND environment='manual' AND state='review'",
      )
      .get(shop.id)
  ).total;
  return {
    settings: {
      return_days: settings.return_days,
      expiry_days: settings.expiry_days,
      return_enabled: !!settings.return_enabled,
    },
    items,
    pending_payments,
  };
}
export async function saveReminderSettings(user, body) {
  const shop = await businessShop(user, true);
  return transaction(async () => {
    const settings = await manualSettings(shop);
    await saveManualSettings(user, {
      ...settings,
      return_enabled: body.return_enabled,
      return_days: body.return_days,
      expiry_days: body.expiry_days,
    });
    return customerReminders(user);
  }, `shop:${shop.id}`);
}
export async function handleCustomerReminder(user, body, now = localNow()) {
  const shop = await businessShop(user, true);
  if (!["pending", "sent", "skipped"].includes(body.status))
    fail(400, "Escolha uma situação válida.");
  return transaction(async (db) => {
    const current = (await customerReminders(user, now)).items.find(
      (i) => i.fingerprint === body.fingerprint,
    );
    if (!current)
      fail(409, "Este lembrete foi atualizado. Consulte a lista novamente.");
    if (body.status === "pending")
      await db
        .prepare(
          "DELETE FROM customer_reminder_actions WHERE shop_id=? AND fingerprint=?",
        )
        .run(shop.id, body.fingerprint);
    else
      await db
        .prepare(
          `INSERT INTO customer_reminder_actions(shop_id,fingerprint,status,updated_by,updated_at) VALUES(?,?,?,?,?)
      ON CONFLICT(shop_id,fingerprint) DO UPDATE SET status=excluded.status,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
        )
        .run(
          shop.id,
          body.fingerprint,
          body.status,
          user.id,
          new Date().toISOString(),
        );
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(
        user.id,
        `reminder.${current.kind}_${body.status} reference=${current.source}`,
      );
    return { ok: true };
  }, `shop:${shop.id}`);
}
