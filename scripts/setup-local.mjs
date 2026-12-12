import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnvironment, renderEnvironment } from "./lib/env-files.mjs";
import { loadEnvironment } from "./lib/load-environment.mjs";
import {
  postgresUrl,
  integrationEncryptionKey,
  validateEnvironment,
} from "../src/server/config/environment.mjs";
const exists = existsSync(".env.local");
const template = readFileSync(".env.example", "utf8");
const original = exists ? readFileSync(".env.local", "utf8") : template;
const loaded = loadEnvironment("development");
const values = {
  ...parseEnvironment(template),
  ...parseEnvironment(original),
  ...loaded.values,
};
if (!values.INTEGRATION_ENCRYPTION_KEY && exists && values.DATABASE_URL)
  throw new Error(
    "Restaure INTEGRATION_ENCRYPTION_KEY do backup antes de continuar. O setup não substitui uma chave ausente de uma instalação existente.",
  );
values.INTEGRATION_ENCRYPTION_KEY ||= randomBytes(32).toString("hex");
integrationEncryptionKey(values);
values.POSTGRES_PASSWORD ||= randomBytes(32).toString("hex");
const port = values.POSTGRES_PORT || "55432";
if (!values.DATABASE_URL) {
  const url = new URL(`postgresql://agenbarber@127.0.0.1:${port}/agenbarber`);
  url.password = values.POSTGRES_PASSWORD;
  values.DATABASE_URL = url.toString();
}
const database = postgresUrl(values.DATABASE_URL);
if (
  !values.TEST_DATABASE_URL &&
  ["localhost", "127.0.0.1"].includes(database.hostname) &&
  database.pathname === "/agenbarber"
) {
  const testUrl = new URL(database);
  testUrl.pathname = "/agenbarber_test";
  values.TEST_DATABASE_URL = testUrl.toString();
}
const check = validateEnvironment({ ...values, NODE_ENV: "development" });
if (!check.valid) throw new Error(check.errors.join("\n"));
const known = new Set(Object.keys(parseEnvironment(template)));
let output = renderEnvironment(template, values);
const extra = Object.fromEntries(
  Object.entries(parseEnvironment(original)).filter(([key]) => !known.has(key)),
);
if (Object.keys(extra).length)
  output +=
    "\n# Variáveis adicionais preservadas\n" +
    Object.keys(extra)
      .map((key) => renderEnvironment(`${key}=`, extra))
      .join("\n") +
    "\n";
writeFileSync(".env.local", output, { mode: 0o600 });
if (!existsSync(".env.test.local"))
  writeFileSync(
    ".env.test.local",
    renderEnvironment(readFileSync(".env.test.example", "utf8"), {
      TEST_DATABASE_URL: values.TEST_DATABASE_URL,
    }),
    { flag: "wx", mode: 0o600 },
  );
console.log(
  "Configuração local validada. Credenciais existentes preservadas; modelos de teste preparados. Execute npm run db:start.",
);
