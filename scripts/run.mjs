import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadEnvironment } from "./lib/load-environment.mjs";
import {
  postgresUrl,
  validateEnvironment,
} from "../src/server/config/environment.mjs";
const [command, ...input] = process.argv.slice(2);
const targets = {
  "env-check": "env-check.mjs",
  "production-check": "production-check.mjs",
  migrate: "database/migrate.mjs",
  backup: "database/backup.mjs",
  "import-sqlite": "database/import-sqlite.mjs",
  "db-start": "database/start-local.mjs",
};
if (command !== "test" && !targets[command])
  throw new Error("Comando de manutenção desconhecido.");
const production =
  command === "production-check" ||
  input.includes("--production") ||
  process.env.NODE_ENV === "production";
loadEnvironment(
  command === "test" ? "test" : production ? "production" : "development",
);
const args = input.filter((arg) => arg !== "--production");
if (production && ["migrate", "backup", "import-sqlite"].includes(command)) {
  const validation = validateEnvironment(process.env, { production: true });
  if (!validation.valid) throw new Error(validation.errors.join("\n"));
}
if (production && command === "db-start")
  throw new Error("db:start prepara somente o banco local de desenvolvimento.");
let execution;
if (command === "test") {
  // Explicitly empty so a Next.js child cannot load a production pool from disk.
  process.env.DATABASE_URL_POOLED = "";
  postgresUrl(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.DATABASE_AUTO_MIGRATE = "true";
  process.env.INTEGRATION_ENCRYPTION_KEY ||= randomBytes(32).toString("hex");
  execution = [
    "--test",
    ...args,
    ...readdirSync("tests")
      .filter((name) => name.endsWith(".test.mjs"))
      .map((name) => `tests/${name}`),
  ];
} else
  execution = [
    fileURLToPath(new URL(targets[command], import.meta.url)),
    ...args,
  ];
const child = spawn(process.execPath, execution, {
  stdio: "inherit",
  env: process.env,
  windowsHide: true,
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => child.kill(signal));
child.once("error", () => {
  console.error("Não foi possível executar o comando de manutenção.");
  process.exitCode = 1;
});
child.once("exit", (code) => {
  process.exitCode = code ?? 1;
});
