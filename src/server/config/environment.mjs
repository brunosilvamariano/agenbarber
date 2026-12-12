export class EnvironmentError extends Error {
  constructor(variable, description) {
    super(`${variable}: ${description}`);
    this.name = "EnvironmentError";
    this.variable = variable;
  }
}
const value = (env, name) => String(env[name] ?? "").trim();
function boolean(env, name, fallback) {
  const raw = value(env, name);
  if (!raw) return fallback;
  if (raw !== "true" && raw !== "false")
    throw new EnvironmentError(name, "use true ou false.");
  return raw === "true";
}
function integer(env, name, fallback, min, max) {
  const raw = value(env, name);
  if (!raw) return fallback;
  if (
    !/^\d+$/.test(raw) ||
    !Number.isSafeInteger(Number(raw)) ||
    Number(raw) < min ||
    Number(raw) > max
  )
    throw new EnvironmentError(
      name,
      `use um número inteiro entre ${min} e ${max}.`,
    );
  return Number(raw);
}
export function isLoopback(hostname) {
  return (
    ["localhost", "[::1]", "::1"].includes(hostname.toLowerCase()) ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname)
  );
}
export function isPublicHttps(url) {
  const host = url.hostname.toLowerCase();
  return (
    url.protocol === "https:" &&
    !isLoopback(host) &&
    !/^(0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) &&
    !/^\[(?:fc|fd|fe80:|::\])/.test(host)
  );
}
export function applicationUrl(env = process.env) {
  let url;
  try {
    url = new URL(value(env, "APP_URL"));
  } catch {
    throw new EnvironmentError(
      "APP_URL",
      "informe a origem completa da aplicação, incluindo http:// ou https://.",
    );
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.hostname === "0.0.0.0"
  )
    throw new EnvironmentError(
      "APP_URL",
      "use somente a origem HTTP/HTTPS, sem credenciais, caminho, consulta ou fragmento.",
    );
  return url;
}
export function applicationEnvironment(
  env = process.env,
  { production = false } = {},
) {
  const url = applicationUrl(env);
  const secureCookies = boolean(
    env,
    "COOKIE_SECURE",
    url.protocol === "https:" || env.NODE_ENV === "production",
  );
  if (production && !isPublicHttps(url))
    throw new EnvironmentError(
      "APP_URL",
      "produção exige uma origem pública com HTTPS.",
    );
  if ((production || url.protocol === "https:") && !secureCookies)
    throw new EnvironmentError(
      "COOKIE_SECURE",
      "use true quando a aplicação estiver em HTTPS.",
    );
  if (
    env.NODE_ENV === "production" &&
    !isLoopback(url.hostname) &&
    url.protocol !== "https:"
  )
    throw new EnvironmentError("APP_URL", "produção pública exige HTTPS.");
  return { origin: url.origin, secureCookies };
}
export function postgresUrl(raw, name = "DATABASE_URL") {
  let url;
  try {
    url = new URL(String(raw || ""));
  } catch {
    throw new EnvironmentError(
      name,
      "informe uma URL de conexão PostgreSQL válida.",
    );
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    !url.username ||
    url.pathname.length < 2 ||
    url.hash
  )
    throw new EnvironmentError(
      name,
      "informe protocolo PostgreSQL, usuário, servidor e nome do banco.",
    );
  return url;
}
export function databaseEnvironment(env = process.env) {
  const direct = value(env, "DATABASE_URL");
  postgresUrl(direct);
  const pooled = value(env, "DATABASE_URL_POOLED");
  if (pooled) postgresUrl(pooled, "DATABASE_URL_POOLED");
  const connectionString = pooled || direct;
  const schema = value(env, "DATABASE_SCHEMA") || "public";
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema))
    throw new EnvironmentError(
      "DATABASE_SCHEMA",
      "use letras minúsculas, números e sublinhado, começando com letra; máximo de 63 caracteres.",
    );
  if (env.NODE_TEST_CONTEXT && !schema.startsWith("test_"))
    throw new EnvironmentError(
      "DATABASE_SCHEMA",
      "testes exigem um esquema isolado test_; o banco real não pode ser usado.",
    );
  const autoMigrate = boolean(
    env,
    "DATABASE_AUTO_MIGRATE",
    env.NODE_ENV !== "production",
  );
  if (env.NODE_ENV === "production" && autoMigrate && !env.NODE_TEST_CONTEXT)
    throw new EnvironmentError(
      "DATABASE_AUTO_MIGRATE",
      "use false em produção e aplique migrações pelo comando db:migrate.",
    );
  return {
    connectionString,
    schema,
    autoMigrate,
    max: integer(env, "DATABASE_POOL_SIZE", 5, 1, 50),
    connectionTimeoutMillis: integer(
      env,
      "DATABASE_CONNECT_TIMEOUT_MS",
      10000,
      1000,
      120000,
    ),
    idleTimeoutMillis: integer(
      env,
      "DATABASE_IDLE_TIMEOUT_MS",
      30000,
      1000,
      600000,
    ),
    statementTimeoutMillis: integer(
      env,
      "DATABASE_STATEMENT_TIMEOUT_MS",
      30000,
      1000,
      300000,
    ),
  };
}
export function integrationEncryptionKey(env = process.env) {
  const key = value(env, "INTEGRATION_ENCRYPTION_KEY");
  if (!/^[a-f0-9]{64}$/i.test(key))
    throw new EnvironmentError(
      "INTEGRATION_ENCRYPTION_KEY",
      "informe os 64 caracteres hexadecimais da chave de criptografia preservada.",
    );
  return Buffer.from(key, "hex");
}
export function backupEnvironment(env = process.env) {
  const driver =
    value(env, "BACKUP_DRIVER") ||
    (env.NODE_ENV === "production" ? "native" : "docker");
  if (!["docker", "native"].includes(driver))
    throw new EnvironmentError("BACKUP_DRIVER", "use docker ou native.");
  return {
    driver,
    postgresPort: integer(env, "POSTGRES_PORT", 55432, 1024, 65535),
  };
}
export function validateEnvironment(
  env = process.env,
  { production = false } = {},
) {
  if (production) env = { ...env, NODE_ENV: "production" };
  const errors = [];
  for (const check of [
    () => applicationEnvironment(env, { production }),
    () => databaseEnvironment(env),
    () => integrationEncryptionKey(env),
    () => backupEnvironment(env),
  ]) {
    try {
      check();
    } catch (error) {
      if (!(error instanceof EnvironmentError)) throw error;
      errors.push(error.message);
    }
  }
  if (value(env, "DATABASE_MIGRATION_URL")) {
    try {
      postgresUrl(env.DATABASE_MIGRATION_URL, "DATABASE_MIGRATION_URL");
    } catch (error) {
      errors.push(error.message);
    }
  }
  for (const name of [
    "DATABASE_URL",
    "DATABASE_URL_POOLED",
    "DATABASE_MIGRATION_URL",
    "TEST_DATABASE_URL",
    "INTEGRATION_ENCRYPTION_KEY",
    "POSTGRES_PASSWORD",
  ])
    if (value(env, `NEXT_PUBLIC_${name}`))
      errors.push(
        `NEXT_PUBLIC_${name}: credenciais não podem usar o prefixo público.`,
      );
  if (
    production &&
    value(env, "DATABASE_AUTO_MIGRATE") === "true" &&
    !errors.some((error) => error.startsWith("DATABASE_AUTO_MIGRATE:"))
  )
    errors.push("DATABASE_AUTO_MIGRATE: use false em produção.");
  if (
    production &&
    value(env, "COOKIE_SECURE") === "false" &&
    !errors.some((error) => error.startsWith("COOKIE_SECURE:"))
  )
    errors.push("COOKIE_SECURE: use true em produção.");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}
