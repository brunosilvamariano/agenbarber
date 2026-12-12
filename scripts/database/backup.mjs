import { mkdirSync, createWriteStream, existsSync, unlinkSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import {
  backupEnvironment,
  postgresUrl,
} from "../../src/server/config/environment.mjs";
const output = resolve(
  process.argv[2] ||
    `.backups/postgres-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`,
);
if (existsSync(output))
  throw new Error("O arquivo de destino já existe. Use outro nome.");
mkdirSync(dirname(output), { recursive: true });
const config = backupEnvironment();
const docker = config.driver === "docker";
const url = postgresUrl(process.env.DATABASE_URL);
if (
  docker &&
  (!["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.pathname !== "/agenbarber" ||
    url.port !== String(config.postgresPort))
)
  throw new Error(
    "Para um PostgreSQL externo, configure BACKUP_DRIVER=native e instale pg_dump.",
  );
const args = docker
  ? [
      "compose",
      "--env-file",
      ".env.local",
      "exec",
      "-T",
      "database",
      "pg_dump",
      "-U",
      "agenbarber",
      "-d",
      "agenbarber",
      "--format=custom",
      "--no-owner",
      "--no-acl",
    ]
  : ["--format=custom", "--no-owner", "--no-acl"];
const env = {
  ...process.env,
  PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
  PGPORT: url.port || "5432",
  PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  ...(url.searchParams.has("sslmode")
    ? { PGSSLMODE: url.searchParams.get("sslmode") }
    : {}),
};
const child = spawn(docker ? "docker" : "pg_dump", args, {
  env,
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
let error = "";
child.stderr.on("data", (data) => (error += data));
const finished = new Promise((accept, reject) => {
  child.once("error", reject);
  child.once("exit", (code) =>
    code === 0
      ? accept()
      : reject(new Error("pg_dump falhou. Confira a conexão e as permissões.")),
  );
});
try {
  await Promise.all([
    pipeline(
      child.stdout,
      createWriteStream(output, { flags: "wx", mode: 0o600 }),
    ),
    finished,
  ]);
  console.log(`Backup PostgreSQL criado: ${output}`);
} catch (cause) {
  if (existsSync(output)) unlinkSync(output);
  throw cause;
}
