import { createHash } from "node:crypto";
import { after } from "node:test";
import pg from "pg";
const schemas = new Set();
export function testSchema(key) {
  const schema =
    "test_" + createHash("sha256").update(key).digest("hex").slice(0, 24);
  schemas.add(schema);
  return schema;
}
after(async () => {
  if (globalThis.__agenbarberDatabase) {
    await globalThis.__agenbarberDatabase.close();
    delete globalThis.__agenbarberDatabase;
  }
  if (!schemas.size) return;
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    for (const schema of schemas)
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});
