import { database } from "../../database/connection.mjs";
import { fail } from "../../http/errors.mjs";
export async function customerShop(slug) {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug))
    fail(404, "Barbearia não encontrada.");
  const shop = await database()
    .prepare("SELECT * FROM shops WHERE slug=?")
    .get(slug);
  if (!shop) fail(404, "Barbearia não encontrada.");
  return shop;
}
export async function accountForShop(account, shopId) {
  if (!account || !Number.isSafeInteger(account.id))
    fail(401, "Entre na sua conta de cliente para continuar.");
  const row = await database()
    .prepare(
      "SELECT id,shop_id,name,email,phone,birthday FROM customer_accounts WHERE id=? AND shop_id=?",
    )
    .get(account.id, shopId);
  if (!row) fail(401, "Entre na sua conta desta barbearia para continuar.");
  return { ...row };
}
