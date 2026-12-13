import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beginTransaction } from "./transaction-settings.mjs";
const migrations = [
  "001_initial.sql",
  "002_integrity.sql",
  "003_auth_limits.sql",
  "004_shop_wallet.sql",
  "005_manual_payments.sql",
  "006_customer_phone_signup.sql",
];
export const latestMigration = migrations.at(-1);
export async function migrate(
  client,
  schema = "public",
  statementTimeoutMillis = 30000,
) {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema))
    throw new Error("Esquema PostgreSQL inválido.");
  try {
    await beginTransaction(client, schema, statementTimeoutMillis);
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "agenbarber:migrations",
    ]);
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    );
    for (const name of migrations) {
      if (
        (
          await client.query(
            "SELECT version FROM schema_migrations WHERE version=$1",
            [name],
          )
        ).rowCount
      )
        continue;
      const sql = await readFile(
        join(process.cwd(), "src/server/database/migrations", name),
        "utf8",
      );
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations(version) VALUES($1)", [
        name,
      ]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
