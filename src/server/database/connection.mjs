import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { migrate, latestMigration } from "./migrations.mjs";
import { HttpError } from "../http/errors.mjs";

pg.types.setTypeParser(20, (value) => {
  const number = Number(value);
  if (!Number.isSafeInteger(number))
    throw new RangeError("Inteiro fora do limite seguro.");
  return number;
});
const context = (globalThis.__agenbarberDbContext ||= new AsyncLocalStorage());
const serialTables = new Set([
  "users",
  "shops",
  "payments",
  "audit",
  "services",
  "barbers",
  "clients",
  "appointments",
  "barber_blocks",
  "customer_accounts",
  "customer_plans",
]);

// Statements use positional bindings; quoted text is never interpreted as a parameter.
export function parameters(sql) {
  let index = 0,
    quote = "",
    result = "";
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (quote) {
      result += char;
      if (char === quote) {
        if (sql[i + 1] === quote) result += sql[++i];
        else quote = "";
      }
    } else if (char === "'" || char === '"') {
      quote = char;
      result += char;
    } else result += char === "?" ? `$${++index}` : char;
  }
  return result;
}
function databaseError(error) {
  if (error.code === "23505")
    return new HttpError(
      409,
      "Este registro já existe. Confira os dados e tente novamente.",
    );
  if (error.code === "23P01")
    return new HttpError(
      409,
      "Este horário acabou de ser ocupado. Escolha outro horário.",
    );
  if (error.code === "23503")
    return new HttpError(
      409,
      "O registro está vinculado a outros dados ou ficou indisponível.",
    );
  if (error.code === "23514")
    return new HttpError(400, "Os dados não atendem às regras deste cadastro.");
  return error;
}
class Database {
  constructor() {
    if (!process.env.DATABASE_URL)
      throw new Error("Configure DATABASE_URL para conectar ao PostgreSQL.");
    this.schema = process.env.DATABASE_SCHEMA || "public";
    if (process.env.NODE_TEST_CONTEXT && !this.schema.startsWith("test_"))
      throw new Error(
        "Testes exigem um esquema isolado test_. O banco real não pode ser usado.",
      );
    if (!/^[a-z][a-z0-9_]{0,62}$/.test(this.schema))
      throw new Error("Esquema PostgreSQL inválido.");
    this.pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_SIZE || 5),
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      options: `-c search_path=${this.schema},public -c timezone=UTC -c statement_timeout=30000`,
    });
    this.pool.on("error", (error) =>
      console.error(
        "Falha na conexão PostgreSQL:",
        error.code || "connection_error",
      ),
    );
    this.initialized = null;
  }
  ready() {
    return (this.initialized ||= (async () => {
      const client = await this.pool.connect();
      try {
        if (
          process.env.DATABASE_AUTO_MIGRATE === "true" ||
          (process.env.NODE_ENV !== "production" &&
            process.env.DATABASE_AUTO_MIGRATE !== "false")
        ) {
          await migrate(client, this.schema);
        } else {
          const applied = await client.query(
            "SELECT version FROM schema_migrations WHERE version=$1",
            [latestMigration],
          );
          if (!applied.rowCount)
            throw new Error(
              "Execute npm run db:migrate antes de iniciar a versão de produção.",
            );
        }
      } finally {
        client.release();
      }
    })().catch((error) => {
      this.initialized = null;
      throw error;
    }));
  }
  async query(sql, values = []) {
    await this.ready();
    try {
      return await (context.getStore()?.client || this.pool).query(sql, values);
    } catch (error) {
      throw databaseError(error);
    }
  }
  prepare(sql) {
    const text = parameters(sql);
    return {
      get: async (...values) => (await this.query(text, values)).rows[0],
      all: async (...values) => (await this.query(text, values)).rows,
      run: async (...values) => {
        const table = /^\s*INSERT\s+INTO\s+(\w+)/i.exec(text)?.[1];
        const statement =
          serialTables.has(table) && !/\bRETURNING\b/i.test(text)
            ? `${text.replace(/;\s*$/, "")} RETURNING id`
            : text;
        const result = await this.query(statement, values);
        return { rowCount: result.rowCount, insertedId: result.rows[0]?.id };
      },
    };
  }
  async exec(sql) {
    await this.query(sql);
  }
  async close() {
    await this.pool.end();
  }
}
export function database() {
  return (globalThis.__agenbarberDatabase ||= new Database());
}
export async function transaction(callback, scope = "platform") {
  if (context.getStore()) return callback(database());
  const db = database();
  await db.ready();
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      `agenbarber:${scope}`,
    ]);
    const result = await context.run({ client }, () => callback(db));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw databaseError(error);
  } finally {
    client.release();
  }
}
