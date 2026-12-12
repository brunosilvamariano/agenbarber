import { database, transaction } from "../database/connection.mjs";
import { hashPassword, verifyPassword } from "../auth/password.mjs";
import { createSession } from "../auth/session.mjs";
import { fail } from "../http/errors.mjs";
import { availableShopSlug } from "../domain/shop-slug.mjs";
import { storeLogo } from "./shop-logo.mjs";

export const needsSetup = async () =>
  !(await database().prepare("SELECT id FROM users WHERE role='admin'").get());
function validateCredentials(body) {
  if (!(
    typeof body.name === "string" &&
    body.name.trim().length >= 2 &&
    body.name.length <= 100 &&
    typeof body.email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) &&
    body.email.length <= 254 &&
    typeof body.password === "string" &&
    body.password.length >= 10 &&
    body.password.length <= 128
  ))
    fail(400, "Confira nome, e-mail e senha com pelo menos 10 caracteres.");
}
export async function setupAdmin(body) {
  validateCredentials(body);
  await transaction(async (db) => {
    if (!(await needsSetup())) fail(409, "Administrador já configurado.");
    await db
      .prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)")
      .run(
        body.name.trim(),
        body.email.trim().toLowerCase(),
        hashPassword(body.password),
        "admin",
      );
  });
}
/** @param {Record<string, any>} body @param {Buffer|null} logo */
export async function registerShop(body, logo = null) {
  validateCredentials(body);
  if (
    typeof body.shopName !== "string" ||
    body.shopName.trim().length < 2 ||
    body.shopName.length > 120 ||
    typeof body.phone !== "string" ||
    body.phone.replace(/\D/g, "").length < 10 ||
    body.phone.length > 25
  )
    fail(400, "Confira o nome e o telefone da barbearia.");
  await transaction(async (db) => {
    if (
      await db
        .prepare("SELECT id FROM users WHERE email=?")
        .get(body.email.trim().toLowerCase())
    )
      fail(409, "Este e-mail já está cadastrado.");
    const user = await db
      .prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)")
      .run(
        body.name.trim(),
        body.email.trim().toLowerCase(),
        hashPassword(body.password),
        "owner",
      );
    const shop = await db
      .prepare("INSERT INTO shops(user_id,name,phone,slug) VALUES(?,?,?,?)")
      .run(
        user.insertedId,
        body.shopName.trim(),
        body.phone.trim(),
        await availableShopSlug(db, body.shopName),
      );
    if (logo) await storeLogo(db, shop.insertedId, logo);
  });
}
export async function login(body) {
  if (
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    body.password.length > 128
  )
    fail(400, "Dados inválidos.");
  const user = await database()
    .prepare("SELECT * FROM users WHERE email=?")
    .get(body.email.trim().toLowerCase());
  // Derive a dummy hash as well to reduce account-existence timing differences.
  if (!user) {
    hashPassword(body.password);
    fail(401, "E-mail ou senha incorretos.");
  }
  if (!verifyPassword(body.password, user.password))
    fail(401, "E-mail ou senha incorretos.");
  return await createSession(user.id);
}
