import { database } from "../../src/server/database/connection.mjs";
process.env.DATABASE_AUTO_MIGRATE = "true";
const db = database();
try {
  await db.ready();
  console.log("Migrações PostgreSQL aplicadas.");
} finally {
  await db.close();
}
