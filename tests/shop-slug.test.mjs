import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testSchema } from "./helpers/database.mjs";
import { database } from "../src/server/database/connection.mjs";
import {
  shopSlug,
  availableShopSlug,
} from "../src/server/domain/shop-slug.mjs";
test("endereço remove acentos e caracteres inválidos", () => {
  assert.equal(
    shopSlug("  Barbearia São João & Filhos!  "),
    "barbearia-sao-joao-filhos",
  );
  assert.equal(shopSlug("💈"), "barbearia");
  assert.ok(shopSlug("a".repeat(150)).length <= 80);
});
test("PostgreSQL preserva os endereços e garante nomes únicos", async () => {
  process.env.DATABASE_SCHEMA = testSchema(randomUUID());
  const db = database();
  for (const [i, name] of ["São João", "São João", "São João 2"].entries()) {
    const user = await db
      .prepare(
        "INSERT INTO users(name,email,password,role) VALUES(?,?,?,'owner')",
      )
      .run(name, `owner${i}@example.test`, "synthetic");
    await db
      .prepare("INSERT INTO shops(user_id,name,phone,slug) VALUES(?,?,?,?)")
      .run(
        user.insertedId,
        name,
        String(i + 111),
        await availableShopSlug(db, name),
      );
  }
  assert.deepEqual(
    (await db.prepare("SELECT slug FROM shops ORDER BY id").all()).map(
      (r) => r.slug,
    ),
    ["sao-joao", "sao-joao-2", "sao-joao-2-2"],
  );
  assert.equal(
    (await db.prepare("SELECT phone FROM shops WHERE id=1").get()).phone,
    "111",
  );
  assert.equal(await availableShopSlug(db, "São João"), "sao-joao-3");
  await assert.rejects(
    () => db.prepare("UPDATE shops SET slug='sao-joao' WHERE id=2").run(),
    (e) => e.status === 409,
  );
});
