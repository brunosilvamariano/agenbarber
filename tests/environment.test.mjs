import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import {
  applicationEnvironment,
  applicationUrl,
  databaseEnvironment,
  integrationEncryptionKey,
  validateEnvironment,
  isPublicHttps,
} from "../src/server/config/environment.mjs";
const valid = () => ({
  NODE_ENV: "development",
  APP_URL: "http://127.0.0.1:3002",
  COOKIE_SECURE: "false",
  DATABASE_URL:
    "postgresql://test:synthetic-password@127.0.0.1:55432/agenbarber",
  INTEGRATION_ENCRYPTION_KEY: "ab".repeat(32),
});
test("configuração aceita desenvolvimento e exige parâmetros seguros em produção", () => {
  assert.equal(validateEnvironment(valid()).valid, true);
  const incompleteProduction = validateEnvironment(
    { ...valid(), DATABASE_AUTO_MIGRATE: "true" },
    { production: true },
  );
  assert.equal(
    incompleteProduction.errors.filter((error) =>
      error.startsWith("DATABASE_AUTO_MIGRATE:"),
    ).length,
    1,
  );
  assert.ok(
    incompleteProduction.errors.some((error) =>
      error.startsWith("COOKIE_SECURE:"),
    ),
  );
  assert.equal(
    validateEnvironment(
      { ...valid(), NODE_ENV: "production" },
      { production: true },
    ).valid,
    false,
  );
  assert.equal(
    validateEnvironment(
      {
        ...valid(),
        NODE_ENV: "production",
        APP_URL: "https://agenda.example.test",
        COOKIE_SECURE: "true",
        DATABASE_AUTO_MIGRATE: "false",
      },
      { production: true },
    ).valid,
    true,
  );
  assert.throws(
    () =>
      applicationEnvironment({
        ...valid(),
        APP_URL: "https://agenda.example.test",
      }),
    /COOKIE_SECURE/,
  );
  assert.equal(
    applicationEnvironment({
      ...valid(),
      APP_URL: "https://agenda.example.test",
      COOKIE_SECURE: "",
    }).secureCookies,
    true,
  );
});
test("origem rejeita caminhos, credenciais e servidores privados para callbacks públicos", () => {
  for (const APP_URL of [
    "https://user:password@example.test",
    "https://example.test/rota",
    "https://example.test/?q=x",
    "javascript:alert(1)",
    "https://example.test/#x",
  ])
    assert.throws(() => applicationUrl({ APP_URL }), /APP_URL/);
  for (const host of [
    "localhost",
    "127.0.0.2",
    "10.0.0.1",
    "192.168.1.1",
    "172.20.0.2",
    "[::1]",
    "[fd00::1]",
  ])
    assert.equal(isPublicHttps(new URL(`https://${host}`)), false);
});
test("configuração do pool valida limites, booleanos e o isolamento dos testes", () => {
  const pooled = "postgresql://test:synthetic@127.0.0.1:6432/agenbarber_test";
  assert.equal(
    databaseEnvironment({ ...valid(), DATABASE_URL_POOLED: pooled })
      .connectionString,
    pooled,
  );
  assert.throws(
    () => databaseEnvironment({ ...valid(), DATABASE_URL_POOLED: "invalid" }),
    /DATABASE_URL_POOLED/,
  );
  for (const [key, value] of [
    ["DATABASE_POOL_SIZE", "NaN"],
    ["DATABASE_POOL_SIZE", "0"],
    ["DATABASE_POOL_SIZE", "51"],
    ["DATABASE_CONNECT_TIMEOUT_MS", "-1"],
    ["DATABASE_AUTO_MIGRATE", "yes"],
    ["DATABASE_SCHEMA", "public;DROP TABLE users"],
  ])
    assert.throws(
      () => databaseEnvironment({ ...valid(), [key]: value }),
      new RegExp(key),
    );
  assert.throws(
    () => databaseEnvironment({ ...valid(), NODE_TEST_CONTEXT: "child" }),
    /esquema isolado/,
  );
  assert.equal(
    databaseEnvironment({
      ...valid(),
      NODE_TEST_CONTEXT: "child",
      DATABASE_SCHEMA: "test_isolated",
    }).schema,
    "test_isolated",
  );
  assert.throws(
    () =>
      databaseEnvironment({
        ...valid(),
        NODE_ENV: "production",
        DATABASE_AUTO_MIGRATE: "true",
      }),
    /DATABASE_AUTO_MIGRATE/,
  );
});
test("validação não revela valores privados e bloqueia prefixos públicos para segredos", () => {
  const secret = "do-not-print-this-secret";
  const result = validateEnvironment({
    ...valid(),
    DATABASE_URL: secret,
    INTEGRATION_ENCRYPTION_KEY: secret,
    NEXT_PUBLIC_DATABASE_URL: secret,
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 3);
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(integrationEncryptionKey(valid()).length, 32);
});
function isolatedEnvironment() {
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (
      /^(APP_URL|COOKIE_SECURE|DATABASE_|POSTGRES_|TEST_DATABASE_URL|INTEGRATION_ENCRYPTION_KEY|BACKUP_DRIVER|NODE_ENV|NODE_TEST_CONTEXT|__NEXT_PROCESSED_ENV)/.test(
        key,
      )
    )
      delete env[key];
  return env;
}
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "agenbarber-env-"));
  return {
    dir,
    cleanup() {
      if (resolve(dir).startsWith(resolve(tmpdir()) + sep))
        rmSync(dir, { recursive: true, force: true });
    },
  };
}
const setup = fileURLToPath(
  new URL("../scripts/setup-local.mjs", import.meta.url),
);
test("setup é idempotente e preserva a chave e as credenciais existentes", () => {
  const f = fixture();
  try {
    for (const name of [".env.example", ".env.test.example"])
      copyFileSync(name, join(f.dir, name));
    const run = () =>
      execFileSync(process.execPath, [setup], {
        cwd: f.dir,
        env: isolatedEnvironment(),
        stdio: "pipe",
        windowsHide: true,
      });
    run();
    const first = readFileSync(join(f.dir, ".env.local"), "utf8");
    run();
    const second = readFileSync(join(f.dir, ".env.local"), "utf8");
    assert.equal(second, first);
    const env = parseEnv(second);
    assert.match(env.INTEGRATION_ENCRYPTION_KEY, /^[a-f0-9]{64}$/);
    assert.equal(new URL(env.TEST_DATABASE_URL).pathname, "/agenbarber_test");
    assert.equal(
      parseEnv(readFileSync(join(f.dir, ".env.test.local"), "utf8"))
        .TEST_DATABASE_URL,
      env.TEST_DATABASE_URL,
    );
    env.INTEGRATION_ENCRYPTION_KEY = "";
    writeFileSync(
      join(f.dir, ".env.local"),
      Object.entries(env)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n"),
    );
    assert.throws(
      run,
      (error) =>
        !error.stdout.toString().includes(env.POSTGRES_PASSWORD) &&
        error.stderr.toString().includes("Restaure INTEGRATION_ENCRYPTION_KEY"),
    );
  } finally {
    f.cleanup();
  }
});
test("carregador segue precedência Next.js e ignora .env.local no ambiente de teste", () => {
  const f = fixture();
  try {
    writeFileSync(join(f.dir, ".env"), "ENV_FIXTURE=base\n");
    writeFileSync(join(f.dir, ".env.local"), "ENV_FIXTURE=local\n");
    writeFileSync(
      join(f.dir, ".env.production.local"),
      "ENV_FIXTURE=production\n",
    );
    writeFileSync(join(f.dir, ".env.test.local"), "ENV_FIXTURE=testing\n");
    const loader = new URL(
      "../scripts/lib/load-environment.mjs",
      import.meta.url,
    ).href;
    const run = (mode, external) =>
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import{loadEnvironment}from ${JSON.stringify(loader)};loadEnvironment(${JSON.stringify(mode)});console.log(process.env.ENV_FIXTURE)`,
        ],
        {
          cwd: f.dir,
          env: {
            ...isolatedEnvironment(),
            ...(external ? { ENV_FIXTURE: external } : {}),
          },
          encoding: "utf8",
          windowsHide: true,
        },
      ).trim();
    assert.equal(run("development"), "local");
    assert.equal(run("production"), "production");
    assert.equal(run("test"), "testing");
    assert.equal(run("production", "external"), "external");
    rmSync(join(f.dir, ".env.test.local"));
    assert.equal(run("test"), "base");
  } finally {
    f.cleanup();
  }
});
