import { database } from "../src/server/database/connection.mjs";
import { latestMigration } from "../src/server/database/migrations.mjs";
import { validateEnvironment } from "../src/server/config/environment.mjs";
const validation = validateEnvironment(process.env, { production: true });
if (!validation.valid) {
  for (const error of validation.errors) console.error(error);
  process.exitCode = 1;
} else {
  process.env.DATABASE_AUTO_MIGRATE = "false";
  const db = database();
  try {
    if (
      !(await db
        .prepare("SELECT version FROM schema_migrations WHERE version=?")
        .get(latestMigration))
    )
      throw new Error("Execute as migrações antes da publicação.");
    if (
      (
        await db
          .prepare("SELECT count(*) AS total FROM users WHERE role='admin'")
          .get()
      ).total !== 1
    )
      throw new Error(
        "Configure o administrador antes de expor o sistema à internet.",
      );
    console.log(
      "Configuração de produção e banco validados. Confirme o domínio, os backups e os callbacks no endereço publicado.",
    );
  } catch (error) {
    console.error(
      error.code
        ? `Não foi possível validar o banco (código ${error.code}).`
        : error.message,
    );
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}
