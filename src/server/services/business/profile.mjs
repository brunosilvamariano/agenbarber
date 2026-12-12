import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { text, phone } from "./validation.mjs";
import { normalizeLogo, storeLogo } from "../shop-logo.mjs";
import { getAccount } from "../subscriptions.mjs";
import { fail } from "../../http/errors.mjs";

export async function saveProfile(user, body) {
  const shop = await businessShop(user);
  const name = text(body.name, "o nome da barbearia", 2, 120);
  const contact = phone(body.phone);
  const logo =
    body.logo !== undefined ? await normalizeLogo(body.logo) : undefined;
  await transaction(async (db) => {
    await db
      .prepare("UPDATE shops SET name=?,phone=? WHERE id=? AND user_id=?")
      .run(name, contact, shop.id, user.id);
    if (logo !== undefined) await storeLogo(db, shop.id, logo);
  }, `shop:${shop.id}`);
  return (await getAccount(user)).shop;
}
export async function readLogo(user) {
  const shop = await businessShop(user);
  const row = await database()
    .prepare("SELECT image FROM shop_logos WHERE shop_id=?")
    .get(shop.id);
  if (!row) fail(404, "Sua barbearia ainda não tem uma logo.");
  return new Response(new Uint8Array(row.image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
