import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { text, integer, scoped } from "./validation.mjs";
export async function listServices(user) {
  return await database()
    .prepare(
      "SELECT * FROM services WHERE shop_id=? ORDER BY active DESC,category,name",
    )
    .all((await businessShop(user)).id);
}
export async function saveService(user, body, id) {
  const shop = await businessShop(user, true);
  const value = {
    name: text(body.name, "o nome do serviço", 2, 100),
    description: text(body.description || "", "a descrição", 0, 500),
    category: text(body.category || "Outros", "a categoria", 2, 40),
    price: integer(body.price_cents, "o preço", 0, 1000000),
    duration: integer(body.duration, "a duração", 5, 480),
    active: body.active === false || body.active === 0 ? 0 : 1,
  };
  return await transaction(async (db) => {
    if (id) {
      await scoped(db, "services", id, shop.id);
      await db
        .prepare(
          "UPDATE services SET name=?,description=?,category=?,price_cents=?,duration=?,active=? WHERE id=? AND shop_id=?",
        )
        .run(
          value.name,
          value.description,
          value.category,
          value.price,
          value.duration,
          value.active,
          id,
          shop.id,
        );
    } else
      id = Number(
        (
          await db
            .prepare(
              "INSERT INTO services(shop_id,name,description,category,price_cents,duration,active) VALUES(?,?,?,?,?,?,?)",
            )
            .run(
              shop.id,
              value.name,
              value.description,
              value.category,
              value.price,
              value.duration,
              value.active,
            )
        ).insertedId,
      );
    return await scoped(db, "services", id, shop.id);
  }, `shop:${shop.id}`);
}
