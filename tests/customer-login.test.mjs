import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  phoneDigits,
  formatPhoneInput,
  formatBirthdateInput,
  parseBirthdate,
} from "../src/lib/contact.mjs";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import {
  registerCustomer,
  loginCustomer,
} from "../src/server/services/customer/accounts.mjs";
import { getCustomer } from "../src/server/auth/customer-session.mjs";
test("contatos brasileiros: máscara, código do país e nascimento digitado", () => {
  assert.equal(formatPhoneInput("47991597258"), "(47) 99159-7258");
  assert.equal(formatPhoneInput("+55 (47) 99159-7258"), "(47) 99159-7258");
  assert.equal(formatPhoneInput("4732221234"), "(47) 3222-1234");
  assert.equal(phoneDigits("+55 47 99159-7258"), "47991597258");
  assert.equal(formatPhoneInput(""), "");
  assert.equal(formatPhoneInput("4"), "(4");
  assert.equal(formatPhoneInput("47"), "(47");
  assert.equal(formatBirthdateInput("25081990"), "25/08/1990");
  assert.equal(formatBirthdateInput("1990-08-25"), "25/08/1990");
  assert.equal(parseBirthdate("25/08/1990"), "1990-08-25");
  assert.equal(parseBirthdate("29/02/2000"), "2000-02-29");
  for (const value of [
    "31/02/2001",
    "29/02/1900",
    "1/2/2000",
    "25/08/90",
    "",
    "00/00/2000",
  ])
    assert.equal(parseBirthdate(value), null);
});
test("cliente entra por celular ou e-mail com isolamento e proteção a cadastros antigos", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "agenbarber-phone-login-"));
  process.env.DATABASE_SCHEMA = testSchema(folder);
  const password = "TesteCelular1234",
    session = (token) =>
      new Request("http://internal", {
        headers: { cookie: `customer_session=${token}` },
      });
  try {
    await setupAdmin({ name: "Admin", email: "admin@test.example", password });
    for (const [email, shopName] of [
      ["a@test.example", "Loja A"],
      ["b@test.example", "Loja B"],
    ])
      await registerShop({
        name: "Responsável",
        email,
        password,
        shopName,
        phone: "11999990000",
      });
    await t.test(
      "cadastro somente com nome, celular e senha, sem inventar e-mail",
      async () => {
        for (const phone of ["47988880001", "47988880002"]) {
          const token = await registerCustomer("loja-a", {
            name: "Cliente sem e-mail",
            phone,
            password,
          });
          const customer = await getCustomer(session(token), "loja-a");
          assert.equal(customer.email, null);
          assert.equal(customer.phone, phone);
          assert.ok(
            await getCustomer(
              session(
                await loginCustomer("loja-a", { identifier: phone, password }),
              ),
              "loja-a",
            ),
          );
          assert.equal(await getCustomer(session(token), "loja-b"), null);
          await assert.rejects(
            () => loginCustomer("loja-b", { identifier: phone, password }),
            (e) => e.status === 401,
          );
        }
        await assert.rejects(
          () =>
            registerCustomer("loja-a", {
              name: "Duplicado",
              phone: "47988880001",
              password,
            }),
          (e) => e.status === 409,
        );
      },
    );
    const signup = {
      name: "Cliente",
      email: "cliente@test.example",
      phone: "+55 (47) 99159-7258",
      birthday: "25/08/1990",
      password,
    };
    const raw = await registerCustomer("loja-a", signup),
      account = await getCustomer(session(raw), "loja-a");
    await t.test(
      "salva somente os dígitos do telefone e a data normalizada",
      () => {
        assert.equal(account.phone, "47991597258");
        assert.equal(account.birthday, "1990-08-25");
      },
    );
    await t.test(
      "aceita celular puro, formatado, com 55 e e-mail",
      async () => {
        for (const identifier of [
          "47991597258",
          "(47) 99159-7258",
          "+55 47 99159-7258",
          "CLIENTE@test.example",
        ]) {
          const token = await loginCustomer("loja-a", { identifier, password });
          assert.equal(
            (await getCustomer(session(token), "loja-a")).id,
            account.id,
          );
        }
        assert.ok(
          await loginCustomer("loja-a", { email: signup.email, password }),
        );
      },
    );
    await t.test(
      "recusa senha incorreta e não entra na outra barbearia",
      async () => {
        await assert.rejects(
          async () =>
            await loginCustomer("loja-a", {
              identifier: account.phone,
              password: "OutraSenha123",
            }),
          (e) => e.status === 401,
        );
        await assert.rejects(
          async () =>
            await loginCustomer("loja-b", {
              identifier: account.phone,
              password,
            }),
          (e) => e.status === 401,
        );
      },
    );
    await t.test(
      "cadastro recusa telefone repetido na mesma barbearia",
      async () => {
        await assert.rejects(
          async () =>
            await registerCustomer("loja-a", {
              ...signup,
              email: "outra@test.example",
            }),
          (e) => e.status === 409,
        );
        assert.ok(await registerCustomer("loja-b", signup));
      },
    );
    await t.test("nascimento inválido ou futuro não cria conta", async () => {
      for (const birthday of ["31/02/2001", "31/12/2099"]) {
        await assert.rejects(
          async () =>
            await registerCustomer("loja-a", {
              ...signup,
              email: "data@test.example",
              phone: "11988887777",
              birthday,
            }),
          (e) => e.status === 400,
        );
      }
    });
    await t.test(
      "duplicados antigos preservam dados e exigem e-mail para evitar ambiguidade",
      async () => {
        const db = database(),
          second = await registerCustomer("loja-a", {
            ...signup,
            email: "legado@test.example",
            phone: "11988887777",
          });
        const other = await getCustomer(session(second), "loja-a");
        await db
          .prepare("UPDATE customer_accounts SET phone=? WHERE id=?")
          .run(account.phone, other.id);
        await assert.rejects(
          async () =>
            await loginCustomer("loja-a", {
              identifier: account.phone,
              password,
            }),
          (e) => e.status === 401 && e.message.includes("e-mail"),
        );
        assert.equal(
          (
            await getCustomer(
              session(
                await loginCustomer("loja-a", {
                  identifier: signup.email,
                  password,
                }),
              ),
              "loja-a",
            )
          ).id,
          account.id,
        );
      },
    );
  } finally {
    await globalThis.__agenbarberDatabase?.close();
    globalThis.__agenbarberDatabase = undefined;
    rmSync(folder, { recursive: true, force: true });
  }
});
