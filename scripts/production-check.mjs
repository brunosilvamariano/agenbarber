import { database } from "../src/server/database/connection.mjs";
import { latestMigration } from "../src/server/database/migrations.mjs";
// A conferência não aplica alterações no banco.
process.env.DATABASE_AUTO_MIGRATE = "false";
const errors = [];
try {
  const url = new URL(process.env.APP_URL);
  if (
    url.protocol !== "https:" ||
    /^(localhost|127\.|\[::1\])/.test(url.hostname)
  )
    errors.push("APP_URL precisa ser um endereço público HTTPS.");
} catch {
  errors.push("Configure APP_URL.");
}
if (process.env.COOKIE_SECURE !== "true")
  errors.push("Configure COOKIE_SECURE=true para produção.");
if (!/^[a-f0-9]{64}$/i.test(process.env.INTEGRATION_ENCRYPTION_KEY || ""))
  errors.push("Preserve uma INTEGRATION_ENCRYPTION_KEY válida de 32 bytes.");
const db = database();
try {
  if (
    !(await db
      .prepare("SELECT version FROM schema_migrations WHERE version=?")
      .get(latestMigration))
  )
    errors.push("Execute as migrações antes da publicação.");
  if (
    (
      await db
        .prepare("SELECT count(*) AS total FROM users WHERE role='admin'")
        .get()
    ).total !== 1
  )
    errors.push(
      "Configure o administrador antes de expor o sistema à internet.",
    );
} finally {
  await db.close();
}
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else
  console.log(
    "Configuração básica de produção validada. Valide o domínio, o backup e a integração Asaas no ambiente publicado.",
  );
