import { execFileSync } from "node:child_process";
import { postgresUrl } from "../../src/server/config/environment.mjs";
const execute = (args) =>
  execFileSync("docker", ["compose", "--env-file", ".env.local", ...args], {
    stdio: "inherit",
    windowsHide: true,
  });
const primary = postgresUrl(process.env.DATABASE_URL);
if (
  !["127.0.0.1", "localhost"].includes(primary.hostname) ||
  primary.pathname !== "/agenbarber" ||
  primary.port !== String(process.env.POSTGRES_PORT || 55432)
)
  throw new Error(
    "db:start gerencia somente o PostgreSQL local do Compose. Para um banco externo, configure a conexão e use db:migrate.",
  );
execute(["up", "-d", "--wait", "database"]);
if (process.env.TEST_DATABASE_URL) {
  const url = postgresUrl(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  if (
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
    url.pathname === "/agenbarber_test" &&
    url.port === String(process.env.POSTGRES_PORT || 55432)
  ) {
    const existing = execFileSync(
      "docker",
      [
        "compose",
        "--env-file",
        ".env.local",
        "exec",
        "-T",
        "database",
        "psql",
        "-U",
        "agenbarber",
        "-d",
        "agenbarber",
        "-tAc",
        "SELECT 1 FROM pg_database WHERE datname='agenbarber_test'",
      ],
      { encoding: "utf8", windowsHide: true },
    );
    if (!existing.trim())
      execute([
        "exec",
        "-T",
        "database",
        "createdb",
        "-U",
        "agenbarber",
        "agenbarber_test",
      ]);
  }
}
