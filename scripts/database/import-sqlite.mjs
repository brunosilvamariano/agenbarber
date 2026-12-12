import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { postgresUrl } from "../../src/server/config/environment.mjs";
import {
  database,
  transaction,
} from "../../src/server/database/connection.mjs";

// SQLite is used exclusively by this one-time importer, never by the application.
export async function importSqlite(path) {
  if (!path) throw new Error("Informe o caminho da cópia SQLite a importar.");
  const source = new DatabaseSync(resolve(path), { readOnly: true });
  const db = database();
  try {
    if (source.prepare("PRAGMA user_version").get().user_version !== 9)
      throw new Error(
        "A importação exige o esquema SQLite 9. Preserve a origem e atualize antes de importar.",
      );
    const tables = source
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
      )
      .all()
      .map((r) => r.name);
    if (tables.some((name) => !/^[a-z_]+$/.test(name)))
      throw new Error("Tabela de origem inválida.");
    const ordered = [];
    while (ordered.length < tables.length) {
      const next = tables.find(
        (t) =>
          !ordered.includes(t) &&
          source
            .prepare(`PRAGMA foreign_key_list(${t})`)
            .all()
            .every((f) => f.table === t || ordered.includes(f.table)),
      );
      if (!next) throw new Error("Dependência circular no banco de origem.");
      ordered.push(next);
    }
    const digest = (value) =>
      createHash("sha256")
        .update(
          JSON.stringify(value, (_, v) =>
            v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v,
          ),
        )
        .digest("hex");
    const report = await transaction(async () => {
      for (const table of ordered)
        if (
          (await db.prepare(`SELECT count(*) AS total FROM ${table}`).get())
            .total
        )
          throw new Error(
            "O destino precisa estar vazio. A importação não sobrescreve registros existentes.",
          );
      const counts = {};
      for (const table of ordered) {
        if (!/^[a-z_]+$/.test(table))
          throw new Error("Tabela de origem inválida.");
        const columns = source
          .prepare(`PRAGMA table_info(${table})`)
          .all()
          .map((c) => c.name);
        if (columns.some((name) => !/^[a-z_]+$/.test(name)))
          throw new Error("Coluna de origem inválida.");
        const rows = source
          .prepare(
            `SELECT * FROM ${table} ORDER BY ${columns.map((c) => '"' + c + '"').join(",")}`,
          )
          .all();
        const insert = db.prepare(
          `INSERT INTO ${table}(${columns.map((c) => '"' + c + '"').join(",")}) VALUES(${columns.map(() => "?").join(",")})`,
        );
        for (const row of rows)
          await insert.run(
            ...columns.map((c) =>
              row[c] instanceof Uint8Array ? Buffer.from(row[c]) : row[c],
            ),
          );
        const actual = await db
          .prepare(
            `SELECT ${columns.map((c) => '"' + c + '"').join(",")} FROM ${table} ORDER BY ${columns.map((c) => '"' + c + '"').join(",")}`,
          )
          .all();
        const normalized = (data) =>
          data.map((row) =>
            columns.map((c) =>
              row[c] instanceof Uint8Array
                ? Buffer.from(row[c]).toString("hex")
                : row[c],
            ),
          );
        if (digest(normalized(rows)) !== digest(normalized(actual)))
          throw new Error(`Conferência de conteúdo falhou na tabela ${table}.`);
        const identity = columns.includes("id")
          ? await db.query(
              "SELECT pg_get_serial_sequence($1,'id') AS sequence",
              [table],
            )
          : { rows: [{ sequence: null }] };
        if (identity.rows[0]?.sequence)
          await db.query(
            `SELECT setval($1::regclass,COALESCE((SELECT MAX(id) FROM ${table}),1),(SELECT count(*)>0 FROM ${table}))`,
            [identity.rows[0].sequence],
          );
        counts[table] = rows.length;
      }
      return counts;
    }, "import");
    return report;
  } finally {
    source.close();
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  delete process.env.DATABASE_URL_POOLED;
  if (process.env.DATABASE_MIGRATION_URL?.trim()) {
    postgresUrl(process.env.DATABASE_MIGRATION_URL, "DATABASE_MIGRATION_URL");
    process.env.DATABASE_URL = process.env.DATABASE_MIGRATION_URL;
  }
  try {
    const report = await importSqlite(process.argv[2]);
    console.log(JSON.stringify({ imported: report }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await database().close();
  }
}
