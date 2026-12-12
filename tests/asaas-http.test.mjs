import test from "node:test";
import assert from "node:assert/strict";
import { asaasRequest } from "../src/server/integrations/asaas.mjs";

test("Asaas: HTTP de erro sem JSON preserva rejeição e permissões sem expor o conteúdo", async (t) => {
  const original = globalThis.fetch;
  const connection = {
    environment: "sandbox",
    apiKey: "synthetic-key",
    managed: true,
  };
  try {
    for (const status of [400, 401, 403, 429, 502]) {
      await t.test(`HTTP ${status}`, async () => {
        globalThis.fetch = async () =>
          new Response("<html>private-provider-data</html>", { status });
        await assert.rejects(
          () => asaasRequest(connection, "/pix/addressKeys/external"),
          (error) => {
            assert.equal(error.providerStatus, status);
            assert.equal(error.providerRejected, status < 500);
            assert.equal(error.providerCode, null);
            assert.equal(error.status, [401, 403].includes(status) ? 422 : 502);
            assert.ok(!error.message.includes("private-provider-data"));
            return true;
          },
        );
      });
    }
    await t.test(
      "resposta de sucesso ilegível continua inconclusiva",
      async () => {
        globalThis.fetch = async () =>
          new Response("not-json", { status: 200 });
        await assert.rejects(
          () => asaasRequest(connection, "/transfers", "POST", {}),
          (error) => {
            assert.equal(error.status, 502);
            assert.notEqual(error.providerRejected, true);
            return true;
          },
        );
      },
    );
  } finally {
    globalThis.fetch = original;
  }
});
