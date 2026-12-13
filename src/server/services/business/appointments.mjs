import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { ids, scoped, text } from "./validation.mjs";
import {
  validDate,
  minutes,
  clock,
  localNow,
  inWorkingHours,
  appointmentStates,
} from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
import { occupied, busy } from "./conflicts.mjs";
import { appointmentFinance } from "../customer/appointment-finance.mjs";
import { membershipQuote } from "../customer/plans.mjs";

const currentAppointment = async (db, shopId, id) =>
  await scoped(db, "appointments", id, shopId);
async function selection(db, shopId, barberId, serviceIds, existingId = 0) {
  const barber = await scoped(db, "barbers", barberId, shopId, true);
  const requested = ids(serviceIds);
  if (!requested.length) fail(400, "Escolha pelo menos um serviço.");
  let services = await Promise.all(
    requested.map(async (id) => await scoped(db, "services", id, shopId, true)),
  );
  if (!barber.all_services) {
    const allowed = (
      await db
        .prepare("SELECT service_id FROM barber_services WHERE barber_id=?")
        .all(barber.id)
    ).map((row) => row.service_id);
    if (services.some((service) => !allowed.includes(service.id)))
      fail(400, "Este profissional não atende todos os serviços selecionados.");
  }
  if (existingId) {
    const snapshots = await db
      .prepare(
        "SELECT service_id,name,price_cents,duration FROM appointment_services WHERE appointment_id=?",
      )
      .all(existingId);
    if (
      snapshots.length === requested.length &&
      snapshots.every((item) => requested.includes(item.service_id))
    )
      services = services.map((service) => ({
        ...service,
        ...snapshots.find((item) => item.service_id === service.id),
      }));
  }
  const duration = services.reduce((total, item) => total + item.duration, 0),
    total = services.reduce((sum, item) => sum + item.price_cents, 0);
  if (duration > 720)
    fail(400, "A duração total não pode ultrapassar 12 horas.");
  return { barber, services, duration, total };
}
export async function availabilityForShop(shop, query) {
  const db = database(),
    date = validDate(query.date);
  const exclude = query.exclude_id ? Number(query.exclude_id) : 0,
    clientId = query.client_id ? Number(query.client_id) : 0;
  if (exclude) await currentAppointment(db, shop.id, exclude);
  const selected = await selection(
    db,
    shop.id,
    Number(query.barber_id),
    String(query.service_ids || "")
      .split(",")
      .filter(Boolean)
      .map(Number),
    exclude,
  );
  if (clientId) await scoped(db, "clients", clientId, shop.id, true);
  const [visits, blocks] = await Promise.all([
    busy(db, shop.id, selected.barber.id, date, exclude, clientId),
    db
      .prepare(
        "SELECT starts,ends FROM barber_blocks WHERE shop_id=? AND barber_id=? AND date=?",
      )
      .all(shop.id, selected.barber.id, date),
  ]);
  const slots = [],
    now = localNow();
  for (
    let start = selected.barber.opens;
    start + selected.duration <= selected.barber.closes;
    start += 15
  ) {
    const end = start + selected.duration;
    if (
      date + "T" + clock(start) > now &&
      inWorkingHours(selected.barber, date, start, end) &&
      !visits.some(
        (visit) =>
          date + "T" + clock(start) < visit.ends_at &&
          date + "T" + clock(end) > visit.starts_at,
      ) &&
      !blocks.some((block) => start < block.ends && end > block.starts)
    )
      slots.push(clock(start));
  }
  return { slots, duration: selected.duration, total_cents: selected.total };
}
export async function availability(user, query) {
  return await availabilityForShop(await businessShop(user), query);
}
async function enrich(db, rows) {
  return await Promise.all(
    rows.map(async (row) => ({
      ...row,
      ...(await appointmentFinance(db, row.id, row.total_cents)),
      services: await db
        .prepare(
          "SELECT service_id,name,price_cents,duration FROM appointment_services WHERE appointment_id=?",
        )
        .all(row.id),
    })),
  );
}
export async function listAppointments(user, query) {
  const shop = await businessShop(user),
    db = database(),
    date = validDate(query.date);
  const end = query.until ? validDate(query.until) : date;
  const range = (Date.parse(end) - Date.parse(date)) / 86400e3;
  if (range < 0 || range > 31) fail(400, "Escolha um período de até 31 dias.");
  const barber = query.barber_id ? Number(query.barber_id) : 0;
  if (barber) await scoped(db, "barbers", barber, shop.id);
  const rows = await db
    .prepare(
      `SELECT a.*,c.name AS client_name,c.phone AS client_phone,b.name AS barber_name,b.color AS barber_color FROM appointments a JOIN clients c ON c.id=a.client_id JOIN barbers b ON b.id=a.barber_id WHERE a.shop_id=? AND a.starts_at>=? AND a.starts_at<=? AND (?=0 OR a.barber_id=?) ORDER BY a.starts_at,a.id`,
    )
    .all(shop.id, date + "T00:00", end + "T23:59", barber, barber);
  const blocks = await db
    .prepare(
      "SELECT x.*,b.name AS barber_name,b.color AS barber_color,s.start_date AS series_start,s.end_date AS series_end,s.all_day,(SELECT count(*) FROM barber_blocks z WHERE z.shop_id=x.shop_id AND z.series_id=x.series_id) AS series_count FROM barber_blocks x JOIN barbers b ON b.id=x.barber_id LEFT JOIN block_series s ON s.id=x.series_id AND s.shop_id=x.shop_id WHERE x.shop_id=? AND x.date>=? AND x.date<=? AND (?=0 OR x.barber_id=?) ORDER BY x.date,x.starts",
    )
    .all(shop.id, date, end, barber, barber);
  const upcoming = await db
    .prepare(
      "SELECT a.*,c.name AS client_name,c.phone AS client_phone,b.name AS barber_name,b.color AS barber_color FROM appointments a JOIN clients c ON c.id=a.client_id JOIN barbers b ON b.id=a.barber_id WHERE a.shop_id=? AND a.ends_at>? AND a.status IN ('scheduled','confirmed','in_progress') AND (?=0 OR a.barber_id=?) ORDER BY a.starts_at LIMIT 5",
    )
    .all(shop.id, localNow(), barber, barber);
  return {
    appointments: await enrich(db, rows),
    blocks,
    upcoming: await enrich(db, upcoming),
  };
}
export async function persistAppointment(db, shop, body, id, options = {}) {
  const date = validDate(body.date),
    start = minutes(body.time),
    notes = text(body.notes || "", "as observações", 0, 1000);
  const previous = id ? await currentAppointment(db, shop.id, id) : null;
  if (previous && previous.version !== body.version)
    fail(
      409,
      "Este atendimento foi atualizado em outra janela. Atualize a agenda e tente novamente.",
    );
  if (
    previous &&
    ["completed", "cancelled", "no_show"].includes(previous.status)
  )
    fail(
      409,
      "Um atendimento encerrado não pode ser reagendado. Crie um novo agendamento.",
    );
  await scoped(db, "clients", body.client_id, shop.id, true);
  const selected = await selection(
      db,
      shop.id,
      body.barber_id,
      body.service_ids,
      id || 0,
    ),
    end = start + selected.duration;
  if (
    options.source === "online" &&
    (selected.total !== options.expectedTotal ||
      selected.duration !== options.expectedDuration)
  )
    fail(
      409,
      "Os serviços foram atualizados. Confira o valor e escolha novamente o horário.",
    );
  if (date + "T" + clock(start) <= localNow())
    fail(400, "Escolha um horário futuro para o agendamento.");
  if (!inWorkingHours(selected.barber, date, start, end))
    fail(
      409,
      "O horário está fora da escala ou coincide com a pausa do profissional.",
    );
  if (
    await occupied(
      db,
      shop.id,
      selected.barber.id,
      date,
      start,
      end,
      id || 0,
      body.client_id,
    )
  )
    fail(409, "Este horário acabou de ser ocupado. Escolha outro horário.");
  if (id)
    await db
      .prepare(
        "UPDATE appointments SET client_id=?,barber_id=?,starts_at=?,ends_at=?,duration=?,total_cents=?,notes=?,version=version+1 WHERE id=? AND shop_id=?",
      )
      .run(
        body.client_id,
        body.barber_id,
        date + "T" + clock(start),
        date + "T" + clock(end),
        selected.duration,
        selected.total,
        notes,
        id,
        shop.id,
      );
  else
    id = Number(
      (
        await db
          .prepare(
            "INSERT INTO appointments(shop_id,client_id,barber_id,starts_at,ends_at,duration,total_cents,notes,source) VALUES(?,?,?,?,?,?,?,?,?)",
          )
          .run(
            shop.id,
            body.client_id,
            body.barber_id,
            date + "T" + clock(start),
            date + "T" + clock(end),
            selected.duration,
            selected.total,
            notes,
            options.source || "internal",
          )
      ).insertedId,
    );
  await db
    .prepare("DELETE FROM appointment_services WHERE appointment_id=?")
    .run(id);
  for (const service of selected.services)
    await db
      .prepare("INSERT INTO appointment_services VALUES(?,?,?,?,?)")
      .run(id, service.id, service.name, service.price_cents, service.duration);
  return { id };
}
export async function saveAppointment(user, body, id) {
  const shop = await businessShop(user, true);
  return await transaction(async (db) => {
    await businessShop(user, true);
    const result = await persistAppointment(db, shop, body, id);
    if (id) {
      const finance = await db
        .prepare("SELECT * FROM appointment_finance WHERE appointment_id=?")
        .get(id);
      if (finance) {
        const appointment = await currentAppointment(db, shop.id, id);
        let benefit = null;
        if (finance.plan_charge_id) {
          const customer = await db
            .prepare(
              "SELECT account_id AS id FROM customer_appointments WHERE appointment_id=?",
            )
            .get(id);
          const services = await db
            .prepare(
              "SELECT service_id AS id,price_cents FROM appointment_services WHERE appointment_id=?",
            )
            .all(id);
          benefit = await membershipQuote(
            shop.id,
            customer,
            body.date,
            services,
            id,
          );
          if (!benefit)
            fail(
              409,
              "O plano não cobre a nova data ou os serviços escolhidos. Confira os dias permitidos e o ciclo pago antes de reagendar.",
            );
        }
        const due = appointment.total_cents - (benefit?.discount_cents || 0);
        if (
          due !== finance.amount_cents &&
          (await db
            .prepare(
              "SELECT id FROM customer_charges WHERE appointment_id=? AND state<>'failed' AND NOT(environment='manual' AND state IN ('pending','rejected','cancelled'))",
            )
            .get(id))
        )
          fail(
            409,
            "Este atendimento já possui uma cobrança. Confira o financeiro antes de alterar os serviços ou o valor.",
          );
        await db
          .prepare(
            "UPDATE customer_charges SET amount_cents=?,state=CASE WHEN ?=0 THEN 'cancelled' ELSE 'pending' END WHERE appointment_id=? AND shop_id=? AND environment='manual' AND state IN ('pending','rejected')",
          )
          .run(due, due, id, shop.id);
        await db
          .prepare(
            "UPDATE appointment_finance SET amount_cents=?,plan_charge_id=?,plan_discount=?,plan_name=? WHERE appointment_id=?",
          )
          .run(
            due,
            benefit?.cycle_id || null,
            benefit?.discount_cents || 0,
            benefit?.name || null,
            id,
          );
      }
    }
    return result;
  }, `shop:${shop.id}`);
}
const transitions = {
  scheduled: ["confirmed", "in_progress", "cancelled", "no_show"],
  confirmed: ["scheduled", "in_progress", "cancelled", "no_show"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  no_show: [],
};
export async function changeAppointmentStatus(user, id, body) {
  const shop = await businessShop(user, true);
  if (!appointmentStates.includes(body.status)) fail(400, "Situação inválida.");
  return await transaction(async (db) => {
    const appointment = await currentAppointment(db, shop.id, id);
    if (appointment.version !== body.version)
      fail(409, "O atendimento mudou. Atualize a agenda antes de continuar.");
    if (!transitions[appointment.status]?.includes(body.status))
      fail(
        409,
        "Esta alteração não é permitida para a situação atual do atendimento.",
      );
    if (
      body.status === "cancelled" &&
      (await db
        .prepare(
          "SELECT id FROM customer_charges WHERE appointment_id=? AND environment<>'manual' AND state IN ('creating','pending','uncertain')",
        )
        .get(id))
    )
      fail(
        409,
        "Este atendimento possui uma cobrança em aberto. Cancele ou confira a cobrança em Recebimentos antes de cancelar o horário.",
      );
    if (["cancelled", "no_show"].includes(body.status))
      await db
        .prepare(
          "UPDATE customer_charges SET state='cancelled',review_note='Atendimento encerrado. Combine qualquer devolução diretamente com a barbearia.' WHERE appointment_id=? AND shop_id=? AND environment='manual' AND state IN ('pending','review','rejected')",
        )
        .run(id, shop.id);
    await db
      .prepare(
        "UPDATE appointments SET status=?,version=version+1 WHERE id=? AND shop_id=?",
      )
      .run(body.status, id, shop.id);
    return { ok: true };
  }, `shop:${shop.id}`);
}
