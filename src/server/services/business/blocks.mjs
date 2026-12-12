import { randomUUID } from "node:crypto";
import { transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { scoped, text } from "./validation.mjs";
import { validDate, minutes } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
import { occupied } from "./conflicts.mjs";

export function blockDates(from, until, weekdays) {
  validDate(from);
  validDate(until);
  const first = Date.parse(from + "T12:00:00Z"),
    last = Date.parse(until + "T12:00:00Z");
  if (last < first || last - first > 365 * 86400e3)
    fail(400, "Escolha um período de até um ano, com fim após o início.");
  if (
    !Array.isArray(weekdays) ||
    !weekdays.length ||
    weekdays.length > 7 ||
    new Set(weekdays).size !== weekdays.length ||
    weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  )
    fail(400, "Selecione os dias da semana que deseja bloquear.");
  const dates = [];
  for (let value = first; value <= last; value += 86400e3) {
    const day = new Date(value);
    if (weekdays.includes(day.getUTCDay()))
      dates.push(day.toISOString().slice(0, 10));
  }
  if (!dates.length)
    fail(400, "O período não inclui nenhum dos dias da semana selecionados.");
  return dates;
}
export async function saveBlock(user, body) {
  const shop = await businessShop(user, true),
    from = validDate(body.date),
    until = validDate(body.until || body.date);
  const weekdays = body.weekdays ?? [0, 1, 2, 3, 4, 5, 6],
    dates = blockDates(from, until, weekdays);
  const allDay = body.all_day === true,
    start = allDay ? 0 : minutes(body.starts),
    end = allDay ? 1440 : minutes(body.ends);
  const reason = text(body.reason || "Período reservado", "o motivo", 0, 200);
  if (end <= start) fail(400, "O fim do bloqueio deve ser depois do início.");
  return await transaction(async (db) => {
    const barbers =
      body.barber_id === "all"
        ? await db
            .prepare(
              "SELECT id,name FROM barbers WHERE shop_id=? AND active=1 ORDER BY id",
            )
            .all(shop.id)
        : [await scoped(db, "barbers", body.barber_id, shop.id, true)];
    if (!barbers.length)
      fail(400, "Cadastre um profissional ativo para bloquear a agenda.");
    if (dates.length * barbers.length > 5000)
      fail(400, "Divida o bloqueio em períodos menores.");
    // Validate the entire batch before inserting any occurrence.
    for (const day of dates)
      for (const barber of barbers) {
        if (await occupied(db, shop.id, barber.id, day, start, end)) {
          fail(
            409,
            `Conflito em ${day.split("-").reverse().join("/")} com ${barber.name}: já existe um atendimento ou bloqueio. Ajuste o período e tente novamente.`,
          );
        }
      }
    const series = randomUUID();
    await db
      .prepare(
        "INSERT INTO block_series(id,shop_id,start_date,end_date,weekdays,all_day) VALUES(?,?,?,?,?,?)",
      )
      .run(
        series,
        shop.id,
        from,
        until,
        JSON.stringify(weekdays),
        Number(allDay),
      );
    const insert = db.prepare(
      "INSERT INTO barber_blocks(shop_id,barber_id,date,starts,ends,reason,series_id) VALUES(?,?,?,?,?,?,?)",
    );
    let firstId;
    for (const day of dates)
      for (const barber of barbers) {
        const id = Number(
          (
            await insert.run(
              shop.id,
              barber.id,
              day,
              start,
              end,
              reason,
              series,
            )
          ).insertedId,
        );
        firstId ??= id;
      }
    return {
      id: firstId,
      series_id: series,
      count: dates.length * barbers.length,
      days: dates.length,
    };
  }, `shop:${shop.id}`);
}
export async function removeBlock(user, id, scope = "single") {
  const shop = await businessShop(user, true);
  if (!["single", "series"].includes(scope))
    fail(400, "Escolha como liberar o bloqueio.");
  return await transaction(async (db) => {
    const block = await scoped(db, "barber_blocks", id, shop.id);
    const result =
      scope === "series" && block.series_id
        ? await db
            .prepare(
              "DELETE FROM barber_blocks WHERE shop_id=? AND series_id=?",
            )
            .run(shop.id, block.series_id)
        : await db
            .prepare("DELETE FROM barber_blocks WHERE id=? AND shop_id=?")
            .run(id, shop.id);
    if (block.series_id)
      await db
        .prepare(
          "DELETE FROM block_series WHERE id=? AND shop_id=? AND NOT EXISTS(SELECT 1 FROM barber_blocks WHERE series_id=?)",
        )
        .run(block.series_id, shop.id, block.series_id);
    return { ok: true, count: Number(result.rowCount) };
  }, `shop:${shop.id}`);
}
