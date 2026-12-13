import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "../business/access.mjs";
import { customerShop, accountForShop } from "./access.mjs";
import { text, integer, ids, scoped } from "../business/validation.mjs";
import { localNow, validDate } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";

function planDto(row) {
  return {
    ...row,
    weekdays: JSON.parse(row.weekdays),
    service_ids: JSON.parse(row.service_ids),
  };
}
export async function listCustomerPlans(user) {
  return (
    await database()
      .prepare(
        "SELECT * FROM customer_plans WHERE shop_id=? ORDER BY active DESC,name",
      )
      .all((await businessShop(user)).id)
  ).map(planDto);
}
export async function publicPlans(slug) {
  const shop = await customerShop(slug),
    db = database();
  return await Promise.all(
    (
      await db
        .prepare(
          "SELECT id,name,description,price_cents,weekdays,service_ids,max_uses FROM customer_plans WHERE shop_id=? AND active=1 ORDER BY price_cents,name",
        )
        .all(shop.id)
    ).map(async (row) => ({
      ...planDto(row),
      services: (
        await Promise.all(
          JSON.parse(row.service_ids).map(
            async (id) =>
              await db
                .prepare(
                  "SELECT id,name FROM services WHERE id=? AND shop_id=?",
                )
                .get(id, shop.id),
          ),
        )
      )
        .filter(Boolean)
        .map((service) => ({ ...service })),
    })),
  );
}
export async function saveCustomerPlan(user, body, id) {
  const shop = await businessShop(user, true),
    name = text(body.name, "o nome do plano", 2, 100),
    description = text(body.description || "", "a descrição", 0, 500);
  const price = integer(
      body.price_cents,
      "o valor mensal (mínimo R$ 5)",
      500,
      10000000,
    ),
    services = ids(body.service_ids);
  const days = body.weekdays;
  if (
    !Array.isArray(days) ||
    !days.length ||
    days.length > 7 ||
    new Set(days).size !== days.length ||
    days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  )
    fail(400, "Selecione os dias em que o plano poderá ser usado.");
  if (!services.length) fail(400, "Inclua pelo menos um serviço no plano.");
  const maxUses =
    body.max_uses === null ||
    body.max_uses === "" ||
    body.max_uses === undefined
      ? null
      : integer(body.max_uses, "a quantidade mensal de visitas", 1, 100);
  return await transaction(async (db) => {
    if (
      id &&
      !(await db
        .prepare("SELECT id FROM customer_plans WHERE id=? AND shop_id=?")
        .get(id, shop.id))
    )
      fail(404, "Plano não encontrado.");
    for (const service of services)
      await scoped(db, "services", service, shop.id, true);
    if (id)
      await db
        .prepare(
          "UPDATE customer_plans SET name=?,description=?,price_cents=?,weekdays=?,service_ids=?,max_uses=?,active=? WHERE id=? AND shop_id=?",
        )
        .run(
          name,
          description,
          price,
          JSON.stringify(days),
          JSON.stringify(services),
          maxUses,
          body.active === false ? 0 : 1,
          id,
          shop.id,
        );
    else
      id = Number(
        (
          await db
            .prepare(
              "INSERT INTO customer_plans(shop_id,name,description,price_cents,weekdays,service_ids,max_uses,active) VALUES(?,?,?,?,?,?,?,?)",
            )
            .run(
              shop.id,
              name,
              description,
              price,
              JSON.stringify(days),
              JSON.stringify(services),
              maxUses,
              body.active === false ? 0 : 1,
            )
        ).insertedId,
      );
    return planDto(
      await db
        .prepare("SELECT * FROM customer_plans WHERE id=? AND shop_id=?")
        .get(id, shop.id),
    );
  }, `shop:${shop.id}`);
}
export function nextMonth(date) {
  validDate(date);
  const current = new Date(date + "T12:00:00Z"),
    day = current.getUTCDate();
  current.setUTCMonth(current.getUTCMonth() + 1, 1);
  const last = new Date(
    Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 0),
  ).getUTCDate();
  current.setUTCDate(Math.min(day, last));
  return current.toISOString().slice(0, 10);
}
export async function membershipQuote(
  shopId,
  account,
  date,
  services,
  exclude = 0,
) {
  if (!account) return null;
  await accountForShop(account, shopId);
  validDate(date);
  const db = database(),
    today = localNow().slice(0, 10);
  // Benefits are backed by an actual confirmed invoice and its own monthly cycle.
  const cycles = await db
    .prepare(
      "SELECT c.id,c.cycle_from,c.cycle_until,COALESCE(c.plan_snapshot,m.snapshot) AS snapshot,m.id AS membership_id FROM customer_charges c JOIN customer_memberships m ON m.id=c.membership_id AND m.shop_id=c.shop_id WHERE c.shop_id=? AND c.account_id=? AND c.state='paid' AND c.cycle_from<=? AND c.cycle_until>? AND c.cycle_until>? ORDER BY c.cycle_from DESC",
    )
    .all(shopId, account.id, date, date, today);
  for (const cycle of cycles) {
    const plan = JSON.parse(cycle.snapshot);
    if (!plan.weekdays.includes(new Date(date + "T12:00:00Z").getUTCDay()))
      continue;
    const covered = services.filter((service) =>
      plan.service_ids.includes(service.id),
    );
    if (!covered.length) continue;
    const used = (
      await db
        .prepare(
          "SELECT count(*) AS total FROM appointment_finance f JOIN appointments a ON a.id=f.appointment_id AND a.shop_id=? WHERE f.plan_charge_id=? AND a.status NOT IN ('cancelled','no_show') AND a.id<>?",
        )
        .get(shopId, cycle.id, exclude)
    ).total;
    if (plan.max_uses !== null && used >= plan.max_uses) continue;
    return {
      cycle_id: cycle.id,
      membership_id: cycle.membership_id,
      name: plan.name,
      discount_cents: covered.reduce(
        (sum, service) => sum + service.price_cents,
        0,
      ),
      remaining: plan.max_uses === null ? null : plan.max_uses - used,
      until: cycle.cycle_until,
    };
  }
  return null;
}
export async function customerMemberships(slug, account) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const db = database();
  return await Promise.all(
    (
      await db
        .prepare(
          "SELECT id,snapshot,state,environment,created_at FROM customer_memberships WHERE shop_id=? AND account_id=? ORDER BY created_at DESC LIMIT 20",
        )
        .all(shop.id, account.id)
    ).map(async (row) => ({
      ...row,
      plan: JSON.parse(row.snapshot),
      snapshot: undefined,
      cycles: await Promise.all(
        (
          await db
            .prepare(
              "SELECT id,state,cycle_from,cycle_until,amount_cents,due_date,plan_snapshot FROM customer_charges WHERE membership_id=? AND shop_id=? ORDER BY due_date DESC LIMIT 12",
            )
            .all(row.id, shop.id)
        ).map(async (cycle) => ({
          ...cycle,
          max_uses: JSON.parse(cycle.plan_snapshot || row.snapshot).max_uses,
          plan_snapshot: undefined,
          used: (
            await db
              .prepare(
                "SELECT count(*) AS total FROM appointment_finance f JOIN appointments a ON a.id=f.appointment_id WHERE f.plan_charge_id=? AND a.status NOT IN ('cancelled','no_show')",
              )
              .get(cycle.id)
          ).total,
        })),
      ),
    })),
  );
}
