import test from "node:test";
import assert from "node:assert/strict";
import { assertRequestOrigin } from "../src/server/http/origin.mjs";

const request = (
  origin,
  host = "localhost:3002",
  url = "http://127.0.0.1:3002/api/login",
) =>
  new Request(url, {
    method: "POST",
    headers: { host, ...(origin ? { origin } : {}) },
  });
const rejected = (error) => error.status === 403;

test("desenvolvimento aceita o Host real quando Next normaliza a URL interna", () => {
  assert.doesNotThrow(() =>
    assertRequestOrigin(request("http://localhost:3002"), {
      development: true,
      appUrl: "http://localhost:3000",
    }),
  );
  assert.doesNotThrow(() =>
    assertRequestOrigin(request("http://127.0.0.1:3002", "127.0.0.1:3002"), {
      development: true,
    }),
  );
});

test("desenvolvimento bloqueia site externo, origem nula e outra porta", () => {
  const options = { development: true, appUrl: "http://localhost:3000" };
  for (const origin of [
    "https://outro.example",
    "null",
    "http://localhost:3000",
    "http://localhost:3003",
  ])
    assert.throws(
      () => assertRequestOrigin(request(origin), options),
      rejected,
    );
});

test("produção exige a origem pública configurada, mesmo com Host interno", () => {
  const options = { development: false, appUrl: "https://barberia.example/" };
  assert.doesNotThrow(() =>
    assertRequestOrigin(request("https://barberia.example"), options),
  );
  for (const origin of [
    "http://localhost:3002",
    "http://barberia.example",
    "https://outro.example",
  ])
    assert.throws(
      () => assertRequestOrigin(request(origin), options),
      rejected,
    );
});

test("sem configuração usa Host real e mantém clientes sem Origin", () => {
  assert.doesNotThrow(() =>
    assertRequestOrigin(request("http://localhost:3002"), {
      development: false,
      appUrl: "",
    }),
  );
  assert.doesNotThrow(() =>
    assertRequestOrigin(request(undefined), {
      development: false,
      appUrl: "https://barberia.example",
    }),
  );
});
