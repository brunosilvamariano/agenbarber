import { clock } from "../../domain/schedule.mjs";

export async function busy(
  db,
  shopId,
  barberId,
  date,
  exclude = 0,
  clientId = 0,
) {
  return await db
    .prepare(
      "SELECT starts_at,ends_at FROM appointments WHERE shop_id=? AND (barber_id=? OR client_id=?) AND starts_at>=? AND starts_at<=? AND id<>? AND status NOT IN ('cancelled','no_show')",
    )
    .all(shopId, barberId, clientId, date + "T00:00", date + "T23:59", exclude);
}
export async function occupied(
  db,
  shopId,
  barberId,
  date,
  start,
  end,
  exclude = 0,
  clientId = 0,
) {
  const starts = date + "T" + clock(start),
    ends = date + "T" + clock(end);
  if (
    (await busy(db, shopId, barberId, date, exclude, clientId)).some(
      (item) => starts < item.ends_at && ends > item.starts_at,
    )
  )
    return true;
  return !!(await db
    .prepare(
      "SELECT id FROM barber_blocks WHERE shop_id=? AND barber_id=? AND date=? AND starts<? AND ends>?",
    )
    .get(shopId, barberId, date, end, start));
}
