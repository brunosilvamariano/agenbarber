import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
let env = readFileSync(
  existsSync(".env.local") ? ".env.local" : ".env.example",
  "utf8",
);
function value(key) {
  return new RegExp(`^${key}=(.*)$`, "m").exec(env)?.[1].trim() || "";
}
function set(key, text) {
  const pattern = new RegExp(`^${key}=.*$`, "m");
  env = pattern.test(env)
    ? env.replace(pattern, `${key}=${text}`)
    : env + `\n${key}=${text}\n`;
}
if (!value("POSTGRES_PASSWORD"))
  set("POSTGRES_PASSWORD", randomBytes(32).toString("hex"));
if (!value("INTEGRATION_ENCRYPTION_KEY"))
  set("INTEGRATION_ENCRYPTION_KEY", randomBytes(32).toString("hex"));
if (!value("DATABASE_URL"))
  set(
    "DATABASE_URL",
    `postgresql://agenbarber:${value("POSTGRES_PASSWORD")}@127.0.0.1:${value("POSTGRES_PORT") || 55432}/agenbarber`,
  );
writeFileSync(".env.local", env);
console.log(
  "Configuração local preparada. Execute npm run db:start e npm run db:migrate. As credenciais foram guardadas em .env.local.",
);
