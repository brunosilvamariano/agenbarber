import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { text, phone, ids, scoped } from "./validation.mjs";
import { minutes } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
export async function listBarbers(user) {
  const shop = await businessShop(user);
  const db = database();
  return await Promise.all(
    (
      await db
        .prepare(
          "SELECT * FROM barbers WHERE shop_id=? ORDER BY active DESC,name",
        )
        .all(shop.id)
    ).map(async (barber) => ({
      ...barber,
      working_days: JSON.parse(barber.working_days),
      service_ids: (
        await db
          .prepare("SELECT service_id FROM barber_services WHERE barber_id=?")
          .all(barber.id)
      ).map((row) => row.service_id),
    })),
  );
}
export async function saveBarber(user, body, id) {
  const shop = await businessShop(user, true);
  const name = text(body.name, "o nome do profissional", 2, 100),
    contact = phone(body.phone, true),
    specialty = text(body.specialty || "", "a especialidade", 0, 200);
  const days = body.working_days;
  if (
    !Array.isArray(days) ||
    !days.length ||
    days.length > 7 ||
    days.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    new Set(days).size !== days.length
  )
    fail(400, "Selecione os dias de trabalho.");
  const opens = minutes(body.opens),
    closes = minutes(body.closes);
  if (closes <= opens) fail(400, "A saída deve ser depois da entrada.");
  const breakStart = body.break_start ? minutes(body.break_start) : null,
    breakEnd = body.break_end ? minutes(body.break_end) : null;
  if (
    (breakStart === null) !== (breakEnd === null) ||
    (breakStart !== null &&
      (breakStart < opens || breakEnd > closes || breakEnd <= breakStart))
  )
    fail(400, "Confira o intervalo de pausa dentro do expediente.");
  const color = text(body.color || "#9b744f", "a cor", 7, 7);
  if (!/^#[\da-f]{6}$/i.test(color)) fail(400, "Cor inválida.");
  const all = body.all_services !== false && body.all_services !== 0,
    services = ids(body.service_ids || []);
  if (!all && !services.length)
    fail(400, "Selecione pelo menos um serviço para este profissional.");
  return await transaction(async (db) => {
    for (const service of services)
      await scoped(db, "services", service, shop.id, true);
    if (id) await scoped(db, "barbers", id, shop.id);
    const active = body.active === false || body.active === 0 ? 0 : 1;
    if (id)
      await db
        .prepare(
          "UPDATE barbers SET name=?,phone=?,specialty=?,color=?,working_days=?,opens=?,closes=?,break_start=?,break_end=?,all_services=?,active=? WHERE id=? AND shop_id=?",
        )
        .run(
          name,
          contact,
          specialty,
          color,
          JSON.stringify(days),
          opens,
          closes,
          breakStart,
          breakEnd,
          all ? 1 : 0,
          active,
          id,
          shop.id,
        );
    else
      id = Number(
        (
          await db
            .prepare(
              "INSERT INTO barbers(shop_id,name,phone,specialty,color,working_days,opens,closes,break_start,break_end,all_services,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            )
            .run(
              shop.id,
              name,
              contact,
              specialty,
              color,
              JSON.stringify(days),
              opens,
              closes,
              breakStart,
              breakEnd,
              all ? 1 : 0,
              active,
            )
        ).insertedId,
      );
    await db.prepare("DELETE FROM barber_services WHERE barber_id=?").run(id);
    if (!all)
      for (const service of services)
        await db
          .prepare("INSERT INTO barber_services VALUES(?,?)")
          .run(id, service);
    return { id };
  }, `shop:${shop.id}`);
}
