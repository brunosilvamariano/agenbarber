import { database } from "../../src/server/database/connection.mjs";
import { postgresUrl } from "../../src/server/config/environment.mjs";
delete process.env.DATABASE_URL_POOLED;
if (process.env.DATABASE_MIGRATION_URL?.trim()) {
  postgresUrl(process.env.DATABASE_MIGRATION_URL, "DATABASE_MIGRATION_URL");
  process.env.DATABASE_URL = process.env.DATABASE_MIGRATION_URL;
}
const db = database();
try {
  await db.applyMigrations();
  console.log("Migrações PostgreSQL aplicadas.");
} finally {
  await db.close();
}
