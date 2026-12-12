import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { text, phone, scoped } from "./validation.mjs";
import { localNow } from "../../domain/schedule.mjs";
import { parseBirthdate } from "../../../lib/contact.mjs";
import { fail } from "../../http/errors.mjs";
export async function listClients(user) {
  return await database()
    .prepare(
      `SELECT c.*,count(a.id) AS visits,max(a.starts_at) AS last_visit FROM clients c LEFT JOIN appointments a ON a.client_id=c.id AND a.shop_id=c.shop_id AND a.status='completed' WHERE c.shop_id=? GROUP BY c.id ORDER BY c.active DESC,c.name`,
    )
    .all((await businessShop(user)).id);
}
export async function saveClient(user, body, id) {
  const shop = await businessShop(user, true),
    name = text(body.name, "o nome do cliente", 2, 120),
    contact = phone(body.phone),
    email = text(body.email || "", "o e-mail", 0, 254),
    notes = text(body.notes || "", "as observações", 0, 1000);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, "Informe um e-mail válido.");
  const birthday = body.birthday ? parseBirthdate(String(body.birthday)) : null;
  if (body.birthday && !birthday)
    fail(400, "Informe uma data de nascimento válida no formato DD/MM/AAAA.");
  if (birthday && birthday > localNow().slice(0, 10))
    fail(400, "A data de nascimento não pode ser futura.");
  return await transaction(async (db) => {
    if (id) await scoped(db, "clients", id, shop.id);
    if (
      await db
        .prepare("SELECT id FROM clients WHERE shop_id=? AND phone=? AND id<>?")
        .get(shop.id, contact, id || 0)
    )
      fail(409, "Já existe um cliente com este telefone.");
    const active = body.active === false || body.active === 0 ? 0 : 1;
    if (id)
      await db
        .prepare(
          "UPDATE clients SET name=?,phone=?,email=?,notes=?,birthday=?,active=? WHERE id=? AND shop_id=?",
        )
        .run(name, contact, email, notes, birthday, active, id, shop.id);
    else
      id = Number(
        (
          await db
            .prepare(
              "INSERT INTO clients(shop_id,name,phone,email,notes,birthday,active) VALUES(?,?,?,?,?,?,?)",
            )
            .run(shop.id, name, contact, email, notes, birthday, active)
        ).insertedId,
      );
    return await scoped(db, "clients", id, shop.id);
  }, `shop:${shop.id}`);
}
export async function clientHistory(user, id) {
  const shop = await businessShop(user);
  const db = database();
  await scoped(db, "clients", id, shop.id);
  return await Promise.all(
    (
      await db
        .prepare(
          "SELECT a.*,b.name AS barber_name FROM appointments a JOIN barbers b ON b.id=a.barber_id WHERE a.shop_id=? AND a.client_id=? ORDER BY a.starts_at DESC LIMIT 100",
        )
        .all(shop.id, id)
    ).map(async (row) => ({
      ...row,
      services: await db
        .prepare(
          "SELECT name,price_cents,duration FROM appointment_services WHERE appointment_id=?",
        )
        .all(row.id),
    })),
  );
}
