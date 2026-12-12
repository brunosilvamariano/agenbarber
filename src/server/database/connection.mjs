import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { migrate, latestMigration } from "./migrations.mjs";
import { HttpError } from "../http/errors.mjs";
import { databaseEnvironment } from "../config/environment.mjs";
import { beginTransaction } from "./transaction-settings.mjs";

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
    const config = databaseEnvironment();
    this.schema = config.schema;
    this.autoMigrate = config.autoMigrate;
    this.statementTimeoutMillis = config.statementTimeoutMillis;
    this.pool = new pg.Pool({
      connectionString: config.connectionString,
      max: config.max,
      connectionTimeoutMillis: config.connectionTimeoutMillis,
      idleTimeoutMillis: config.idleTimeoutMillis,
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
        if (this.autoMigrate) {
          await migrate(client, this.schema, this.statementTimeoutMillis);
        } else {
          await beginTransaction(
            client,
            this.schema,
            this.statementTimeoutMillis,
          );
          const applied = await client.query(
            "SELECT version FROM schema_migrations WHERE version=$1",
            [latestMigration],
          );
          if (!applied.rowCount)
            throw new Error(
              "Execute npm run db:migrate antes de iniciar a versão de produção.",
            );
          await client.query("COMMIT");
        }
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch((error) => {
      this.initialized = null;
      throw error;
    }));
  }
  async applyMigrations() {
    const client = await this.pool.connect();
    try {
      await migrate(client, this.schema, this.statementTimeoutMillis);
      this.initialized = Promise.resolve();
    } finally {
      client.release();
    }
  }
  async query(sql, values = []) {
    await this.ready();
    const bound = context.getStore()?.client;
    if (bound) {
      try {
        return await bound.query(sql, values);
      } catch (error) {
        throw databaseError(error);
      }
    }
    const client = await this.pool.connect();
    try {
      await beginTransaction(client, this.schema, this.statementTimeoutMillis);
      const result = await client.query(sql, values);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw databaseError(error);
    } finally {
      client.release();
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
    await beginTransaction(client, db.schema, db.statementTimeoutMillis);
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
