import { database, transaction } from "../database/connection.mjs";
import { fail } from "../http/errors.mjs";
import { audit } from "./audit.mjs";
export async function getSettings() {
  return Object.fromEntries(
    (await database().prepare("SELECT * FROM settings").all()).map((row) => [
      row.key,
      row.value,
    ]),
  );
}
export async function saveSettings(body, user) {
  const allowed = ["pixKey", "pixName", "pixBank"];
  for (const key of allowed)
    if (
      typeof body[key] !== "string" ||
      !body[key].trim() ||
      body[key].length > 200
    )
      fail(400, "Preencha todos os dados do Pix.");
  await transaction(async (db) => {
    for (const key of allowed)
      await db
        .prepare(
          "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        )
        .run(key, body[key].trim());
    await audit(user.id, "Dados de recebimento Pix atualizados");
  });
}
