import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testSchema } from "./helpers/database.mjs";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import {
  encryptSecret,
  decryptSecret,
} from "../src/server/integrations/secrets.mjs";
import {
  connectPayments,
  receiveAsaasEvent,
} from "../src/server/services/customer/payments.mjs";
import {
  walletOverview,
  walletStatement,
  savePixDestination,
  prepareTransfer,
  confirmTransfer,
  refreshTransfer,
} from "../src/server/services/business/wallet.mjs";
import {
  pixKey,
  pixLookupKey,
  sameHolder,
  safeReceiptUrl,
  cents,
} from "../src/server/domain/shop-wallet.mjs";
import { upgradeWalletConnection } from "../src/server/services/payment-activation.mjs";
import {
  authorizeTransfer,
  transferSecuritySettings,
} from "../src/server/services/transfer-security.mjs";

test("financeiro: saldo oficial, titularidade, autenticação, isolamento e transferência sem duplicidade", async (t) => {
  process.env.DATABASE_SCHEMA = testSchema(randomUUID());
  process.env.DATABASE_AUTO_MIGRATE = "true";
  process.env.INTEGRATION_ENCRYPTION_KEY = "de".repeat(32);
  process.env.APP_URL = "https://app.example.test";
  const originalFetch = globalThis.fetch,
    password = "WalletTeste1234",
    owner = { id: 2, role: "owner" },
    other = { id: 3, role: "owner" };
  const key = "synthetic-wallet-subaccount-key",
    otherKey = "synthetic-other-wallet-subaccount-key",
    rootKey = "synthetic-wallet-platform-key",
    upgradedKey = "synthetic-upgraded-financial-key";
  const transfers = [],
    hooks = [
      {
        id: "hook_test",
        url: "https://app.example.test/api/webhooks/asaas/primeira",
        events: ["PAYMENT_RECEIVED"],
      },
    ];
  let balance = 1000,
    posts = 0,
    wrongHolder = false,
    denied = false,
    timeout = false,
    corruptValue = false,
    keyManagementBlocked = false,
    hookUpdates = 0,
    dictCalls = 0;
  const holder = {
    name: "Titular de Testes",
    cpfCnpj: "52998224725",
    email: "titular@example.test",
  };
  globalThis.fetch = async (url, options = {}) => {
    const parsed = new URL(url),
      path = parsed.pathname.replace("/v3", ""),
      method = options.method || "GET",
      body = options.body ? JSON.parse(options.body) : {};
    assert.equal(parsed.origin, "https://api-sandbox.asaas.com");
    const token = options.headers.access_token;
    if (token === rootKey) {
      if (path === "/accounts/account_wallet")
        return Response.json({ id: "account_wallet", walletId: "wallet_test" });
      if (path === "/accounts/account_wallet/accessTokens") {
        if (keyManagementBlocked)
          return Response.json(
            { errors: [{ code: "invalid_action" }] },
            { status: 400 },
          );
        assert.ok(
          body.permissions.some(
            (p) => p.name === "TRANSFER" && p.scope === "READ_WRITE",
          ),
        );
        return Response.json({ apiKey: upgradedKey });
      }
      throw Error(`Unexpected parent call ${method} ${path}`);
    }
    assert.ok([key, otherKey, upgradedKey].includes(token));
    if (path === "/customers") return Response.json({ data: [] });
    if (path === "/myAccount/commercialInfo/") return Response.json(holder);
    if (path === "/myAccount/status")
      return Response.json({ id: "account_wallet", general: "APPROVED" });
    if (path === "/myAccount/fees")
      return Response.json({ transfer: { pix: { feeValue: 5 } } });
    if (
      denied &&
      ["/finance/balance", "/financialTransactions", "/transfers"].includes(
        path,
      )
    )
      return Response.json(
        { errors: [{ code: "insufficient_permission" }] },
        { status: 403 },
      );
    if (path === "/finance/balance")
      return Response.json({ balance: token === otherKey ? 55 : balance });
    if (path === "/financialTransactions") {
      const offset = Number(parsed.searchParams.get("offset") || 0);
      return Response.json({
        data: [
          {
            id: `ftn_${offset}`,
            date: "2026-12-12",
            value: -5,
            balance: 995,
            description: "Tarifa Pix",
            type: "TRANSFER_FEE",
          },
        ],
        hasMore: offset === 0,
      });
    }
    if (path === "/pix/addressKeys/external") {
      dictCalls++;
      assert.equal(parsed.searchParams.get("type"), "PHONE");
      assert.equal(parsed.searchParams.get("key"), "47996515839");
      return Response.json({
        type: parsed.searchParams.get("type"),
        key: parsed.searchParams.get("key"),
        owner: wrongHolder
          ? { name: "Outra Pessoa", cpfCnpj: "11111111111" }
          : { name: holder.name, cpfCnpj: "***.982.247-**" },
        financialInstitution: { name: "Banco de Testes" },
        ispb: "00000000",
      });
    }
    if (path === "/transfers" && method === "POST") {
      posts++;
      assert.equal(token, key);
      assert.equal(body.operationType, "PIX");
      const payment = {
        ...body,
        id: randomUUID(),
        value: body.value,
        status: "PENDING",
        authorized: true,
        dateCreated: "2026-12-12",
        transferFee: 0,
        netValue: body.value,
        bankAccount: { pixAddressKey: body.pixAddressKey },
        transactionReceiptUrl: null,
      };
      transfers.push(payment);
      balance -= body.value;
      if (timeout) {
        timeout = false;
        throw Error("Synthetic timeout after transfer accepted");
      }
      return Response.json(
        corruptValue ? { ...payment, value: payment.value + 1 } : payment,
      );
    }
    if (path === "/transfers")
      return Response.json({
        data: token === otherKey ? [] : transfers,
        hasMore: false,
      });
    if (path.startsWith("/transfers/")) {
      const row = transfers.find((p) => p.id === path.split("/")[2]);
      assert.ok(row);
      return Response.json(row);
    }
    if (path === "/webhooks") return Response.json({ data: hooks });
    if (path === "/webhooks/hook_test" && method === "PUT") {
      hookUpdates++;
      assert.ok(body.events.includes("TRANSFER_DONE"));
      Object.assign(hooks[0], body);
      return Response.json(hooks[0]);
    }
    throw Error(`Unexpected child call ${method} ${path}`);
  };
  try {
    await setupAdmin({
      name: "Administrador",
      email: "admin-wallet@example.test",
      password,
    });
    await registerShop({
      name: "Titular",
      email: "owner-wallet@example.test",
      password,
      shopName: "Primeira",
      phone: "47999990001",
    });
    await registerShop({
      name: "Outro",
      email: "other-wallet@example.test",
      password,
      shopName: "Segunda",
      phone: "47999990002",
    });
    const db = database();
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    await t.test(
      "conta não conectada orienta criar em Recebimentos",
      async () => {
        assert.equal((await walletOverview(owner)).connected, false);
        await assert.rejects(
          () => prepareTransfer(owner, { amount_cents: 100 }),
          (e) => e.status === 409,
        );
      },
    );
    await connectPayments(owner, { environment: "sandbox", api_key: key });
    await connectPayments(other, { environment: "sandbox", api_key: otherKey });
    const shop = (
      await db.prepare("SELECT id FROM shops WHERE user_id=?").get(owner.id)
    ).id;
    const webhook = decryptSecret(
      (
        await db
          .prepare(
            "SELECT webhook_secret FROM shop_payment_connections WHERE shop_id=?",
          )
          .get(shop)
      ).webhook_secret,
    );
    await t.test(
      "saldo real da API e extrato paginado pertencem somente à conta autenticada",
      async () => {
        assert.equal((await walletOverview(owner)).balance_cents, 100000);
        assert.equal((await walletOverview(other)).balance_cents, 5500);
        const first = await walletStatement(owner, {
          start: "2026-12-01",
          finish: "2026-12-12",
        });
        assert.equal(first.items[0].value_cents, -500);
        assert.equal(first.has_more, true);
        const second = await walletStatement(owner, {
          start: first.start,
          finish: first.finish,
          offset: "20",
        });
        assert.equal(second.offset, 20);
        assert.notEqual(first.items[0].id, second.items[0].id);
        await assert.rejects(
          () => walletStatement(owner, { offset: "-1" }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          () =>
            walletStatement(owner, {
              start: "2025-01-01",
              finish: "2026-12-01",
            }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          () => walletOverview({ id: 1, role: "admin" }),
          (e) => e.status === 403,
        );
      },
    );
    await t.test(
      "falta de permissão não inventa saldo zero nem quebra as cobranças",
      async () => {
        denied = true;
        const overview = await walletOverview(owner);
        assert.equal(overview.access, "permissions_required");
        assert.equal(overview.balance_cents, null);
        await assert.rejects(
          () => walletStatement(owner),
          (e) => e.status === 409,
        );
        denied = false;
      },
    );
    await t.test(
      "chave real no Sandbox é recusada antes de consumir uma consulta ao Asaas",
      async () => {
        const previous = dictCalls;
        await assert.rejects(
          () =>
            savePixDestination(owner, {
              key_type: "PHONE",
              key: "(47) 99999-0001",
              password,
            }),
          (e) =>
            e.status === 422 && e.message.includes("somente a chave celular"),
        );
        assert.equal(dictCalls, previous);
        assert.equal((await walletOverview(owner)).destination, null);
      },
    );
    await t.test(
      "destino exige senha correta e titularidade conferida pelo provedor",
      async () => {
        await assert.rejects(
          () =>
            savePixDestination(owner, {
              key_type: "PHONE",
              key: "(47) 99651-5839",
              password: "errada",
            }),
          (e) => e.status === 401,
        );
        wrongHolder = true;
        await assert.rejects(
          () =>
            savePixDestination(owner, {
              key_type: "PHONE",
              key: "(47) 99651-5839",
              password,
            }),
          (e) => e.status === 422 && e.message.includes("titular diferente"),
        );
        assert.equal((await walletOverview(owner)).destination, null);
        wrongHolder = false;
        const saved = await savePixDestination(owner, {
          key_type: "PHONE",
          key: "(47) 99651-5839",
          password,
        });
        assert.equal(saved.holder_name, holder.name);
        assert.ok(!saved.key_masked.includes("47996515839"));
        const stored = await db
          .prepare(
            "SELECT details_secret FROM shop_pix_destinations WHERE shop_id=?",
          )
          .get(shop);
        assert.ok(!stored.details_secret.includes("47996515839"));
        assert.equal((await walletOverview(other)).destination, null);
      },
    );
    let completed;
    await t.test(
      "revisão valida saldo e tarifa sem movimentar dinheiro",
      async () => {
        await assert.rejects(
          () => prepareTransfer(owner, { amount_cents: 100001 }),
          (e) => e.status === 409,
        );
        await assert.rejects(
          () => prepareTransfer(owner, { amount_cents: 1 }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          () => prepareTransfer(owner, { amount_cents: "1000" }),
          (e) => e.status === 400,
        );
        completed = await prepareTransfer(owner, { amount_cents: 10000 });
        assert.equal(completed.state, "prepared");
        assert.equal(completed.estimated_fee_cents, 500);
        assert.equal(posts, 0);
        await assert.rejects(
          () => confirmTransfer(other, completed.id, { password }),
          (e) => e.status === 404,
        );
      },
    );
    await t.test(
      "confirmações concorrentes e repetidas enviam somente uma transferência",
      async () => {
        await Promise.all([
          confirmTransfer(owner, completed.id, { password }),
          confirmTransfer(owner, completed.id, { password }),
        ]);
        assert.equal(posts, 1);
        assert.equal((await walletOverview(owner)).transfers.length, 1);
        await confirmTransfer(owner, completed.id, { password });
        assert.equal(posts, 1);
        assert.equal((await walletOverview(owner)).balance_cents, 90000);
      },
    );
    await t.test(
      "webhook consulta o estado oficial e preserva confirmação diante de evento antigo",
      async () => {
        const remote = transfers[0];
        await assert.rejects(
          () =>
            receiveAsaasEvent("primeira", "errado", {
              id: "evt_bad",
              event: "TRANSFER_DONE",
              transfer: remote,
            }),
          (e) => e.status === 401,
        );
        await receiveAsaasEvent("primeira", webhook, {
          id: "evt_fake_done",
          event: "TRANSFER_DONE",
          transfer: { ...remote, status: "DONE" },
        });
        assert.equal(
          (await walletOverview(owner)).transfers[0].state,
          "pending",
        );
        remote.status = "DONE";
        remote.transactionReceiptUrl =
          "https://sandbox.asaas.com/comprovantes/transferencia/test";
        await receiveAsaasEvent("primeira", webhook, {
          id: "evt_done",
          event: "TRANSFER_DONE",
          transfer: remote,
        });
        await receiveAsaasEvent("primeira", webhook, {
          id: "evt_done",
          event: "TRANSFER_DONE",
          transfer: remote,
        });
        assert.equal((await walletOverview(owner)).transfers[0].state, "done");
        assert.ok((await walletOverview(owner)).transfers[0].receipt_url);
        remote.status = "PENDING";
        await receiveAsaasEvent("primeira", webhook, {
          id: "evt_old_pending",
          event: "TRANSFER_PENDING",
          transfer: remote,
        });
        assert.equal((await walletOverview(owner)).transfers[0].state, "done");
      },
    );
    await t.test(
      "resposta perdida é conciliada sem repetir o envio e bloqueia outra solicitação",
      async () => {
        const prepared = await prepareTransfer(owner, { amount_cents: 2000 });
        timeout = true;
        await assert.rejects(
          () => confirmTransfer(owner, prepared.id, { password }),
          (e) => e.status === 502,
        );
        assert.equal(posts, 2);
        assert.equal((await walletOverview(owner)).unresolved, true);
        await assert.rejects(
          () => prepareTransfer(owner, { amount_cents: 2000 }),
          (e) => e.status === 409,
        );
        assert.equal(
          (await confirmTransfer(owner, prepared.id, { password })).state,
          "uncertain",
        );
        assert.equal(posts, 2);
        assert.equal(
          (await refreshTransfer(owner, prepared.id)).state,
          "pending",
        );
        assert.equal(posts, 2);
        assert.equal((await walletOverview(owner)).unresolved, false);
      },
    );
    await t.test(
      "saldo alterado, revisão vencida e mudança de destino impedem execução",
      async () => {
        const prepared = await prepareTransfer(owner, { amount_cents: 10000 });
        await db
          .prepare("UPDATE shop_transfers SET expires=? WHERE id=?")
          .run(Date.now() - 1, prepared.id);
        await assert.rejects(
          () => confirmTransfer(owner, prepared.id, { password }),
          (e) => e.status === 409,
        );
        const expiredBalance = await prepareTransfer(owner, {
          amount_cents: 10000,
        });
        const before = balance;
        balance = 1;
        await assert.rejects(
          () => confirmTransfer(owner, expiredBalance.id, { password }),
          (e) => e.status === 409,
        );
        balance = before;
        await db
          .prepare("UPDATE shop_pix_destinations SET version=? WHERE shop_id=?")
          .run(randomUUID(), shop);
        await assert.rejects(
          () => confirmTransfer(owner, expiredBalance.id, { password }),
          (e) => e.status === 409,
        );
        assert.equal(posts, 2);
      },
    );
    await t.test(
      "resposta divergente permanece em conferência e não libera uma segunda saída",
      async () => {
        const prepared = await prepareTransfer(owner, { amount_cents: 1000 });
        corruptValue = true;
        await assert.rejects(
          () => confirmTransfer(owner, prepared.id, { password }),
          (e) => e.status === 502,
        );
        corruptValue = false;
        assert.equal(
          (await confirmTransfer(owner, prepared.id, { password })).state,
          "uncertain",
        );
        assert.equal(posts, 3);
        await refreshTransfer(owner, prepared.id);
      },
    );
    await t.test(
      "assinatura vencida não bloqueia consulta e retirada do dinheiro do titular",
      async () => {
        await db
          .prepare("UPDATE shops SET expires_at='2000-01-01' WHERE id=?")
          .run(shop);
        assert.equal((await walletOverview(owner)).access, "ready");
        assert.equal(
          (await prepareTransfer(owner, { amount_cents: 1000 })).state,
          "prepared",
        );
      },
    );
    await t.test(
      "atualização administrativa preserva a conta e valida a nova conexão antes de trocar a chave",
      async () => {
        await db
          .prepare(
            "INSERT INTO payment_platform(id,environment,api_secret,account_name,document_hash,enabled,baas_confirmed) VALUES(1,'sandbox',?,'Plataforma','root',1,1)",
          )
          .run(encryptSecret(rootKey));
        const { createHash } = await import("node:crypto");
        await db
          .prepare(
            "INSERT INTO payment_activations(shop_id,environment,state,profile_secret,document_hash,provider_id,wallet_id,webhook_secret) VALUES(?,'sandbox','approved',?,?, 'account_wallet','wallet_test',?)",
          )
          .run(
            shop,
            encryptSecret(JSON.stringify({ email: holder.email })),
            createHash("sha256").update(holder.cpfCnpj).digest("hex"),
            encryptSecret(webhook),
          );
        await assert.rejects(
          () => upgradeWalletConnection(owner, shop, { confirm: true }),
          (e) => e.status === 403,
        );
        keyManagementBlocked = true;
        await assert.rejects(
          () =>
            upgradeWalletConnection({ id: 1, role: "admin" }, shop, {
              confirm: true,
            }),
          (e) => e.status === 422,
        );
        assert.equal(
          decryptSecret(
            (
              await db
                .prepare(
                  "SELECT api_secret FROM shop_payment_connections WHERE shop_id=?",
                )
                .get(shop)
            ).api_secret,
          ),
          key,
        );
        keyManagementBlocked = false;
        const result = await upgradeWalletConnection(
          { id: 1, role: "admin" },
          shop,
          { confirm: true },
        );
        assert.equal(
          result.activations.find((a) => a.shop_id === shop).wallet_enabled,
          1,
        );
        assert.equal(hookUpdates, 1);
        assert.equal(
          decryptSecret(
            (
              await db
                .prepare(
                  "SELECT api_secret FROM shop_payment_connections WHERE shop_id=?",
                )
                .get(shop)
            ).api_secret,
          ),
          upgradedKey,
        );
      },
    );
    await t.test(
      "autorização externa exige token e uma operação confirmada com valores e destino íntegros",
      async () => {
        const admin = { id: 1, role: "admin" };
        await assert.rejects(
          () => transferSecuritySettings(owner, true),
          (e) => e.status === 403,
        );
        const settings = await transferSecuritySettings(admin, true);
        assert.equal(settings.token.length, 64);
        assert.equal(
          (await transferSecuritySettings(admin, true)).token,
          settings.token,
        );
        const remote = transfers[1];
        await assert.rejects(
          () =>
            authorizeTransfer("errado", { type: "TRANSFER", transfer: remote }),
          (e) => e.status === 401,
        );
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "BILL",
              transfer: remote,
            })
          ).status,
          "REFUSED",
        );
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "TRANSFER",
              transfer: { id: randomUUID() },
            })
          ).status,
          "REFUSED",
        );
        const originalValue = remote.value;
        remote.value++;
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "TRANSFER",
              transfer: remote,
            })
          ).status,
          "REFUSED",
        );
        remote.value = originalValue;
        remote.transferFee = 6;
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "TRANSFER",
              transfer: remote,
            })
          ).status,
          "REFUSED",
        );
        remote.transferFee = 0;
        const originalKey = remote.bankAccount.pixAddressKey;
        remote.bankAccount.pixAddressKey = "terceiro@example.test";
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "TRANSFER",
              transfer: remote,
            })
          ).status,
          "REFUSED",
        );
        remote.bankAccount.pixAddressKey = originalKey;
        assert.equal(
          (
            await authorizeTransfer(settings.token, {
              type: "TRANSFER",
              transfer: remote,
            })
          ).status,
          "APPROVED",
        );
      },
    );
    await t.test("confirmação por senha tem limite de tentativas", async () => {
      for (let i = 0; i < 5; i++)
        await assert.rejects(
          () =>
            savePixDestination(owner, {
              key_type: "PHONE",
              key: "47996515839",
              password: "incorreta",
            }),
          (e) => e.status === 401,
        );
      await assert.rejects(
        () =>
          savePixDestination(owner, {
            key_type: "PHONE",
            key: "47996515839",
            password,
          }),
        (e) => e.status === 429,
      );
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Pix e valores: normalização, comparação de titular e comprovante seguro", () => {
  assert.deepEqual(pixKey("PHONE", "+55 (47) 99999-0001"), {
    type: "PHONE",
    key: "47999990001",
  });
  assert.equal(pixKey("CPF", "529.982.247-25").key, "52998224725");
  assert.equal(
    pixKey("EMAIL", "Titular@EXAMPLE.test").key,
    "titular@example.test",
  );
  assert.throws(() => pixKey("CPF", "../transfer"));
  assert.throws(() => pixKey("UNKNOWN", "value"));
  assert.deepEqual(pixLookupKey("sandbox", "PHONE", "+55 (47) 99651-5839"), {
    type: "PHONE",
    key: "47996515839",
  });
  assert.throws(
    () => pixLookupKey("sandbox", "PHONE", "47999990001"),
    (e) => e.status === 422,
  );
  assert.throws(
    () => pixLookupKey("sandbox", "EMAIL", "titular@example.test"),
    (e) => e.status === 422,
  );
  assert.equal(
    pixLookupKey("production", "EMAIL", "Titular@EXAMPLE.test").key,
    "titular@example.test",
  );
  assert.equal(
    pixLookupKey("production", "PHONE", "47999990001").key,
    "47999990001",
  );
  assert.equal(
    sameHolder(
      { name: "João Silva", cpfCnpj: "***.982.247-**" },
      { name: "JOAO SILVA", cpfCnpj: "52998224725" },
    ),
    true,
  );
  assert.equal(
    sameHolder(
      { name: "Outra pessoa", cpfCnpj: "***.982.247-**" },
      { name: "Joao Silva", cpfCnpj: "52998224725" },
    ),
    false,
  );
  assert.equal(
    sameHolder(
      { name: "Joao Silva", cpfCnpj: "***.111.111-**" },
      { name: "Joao Silva", cpfCnpj: "52998224725" },
    ),
    false,
  );
  assert.equal(
    sameHolder(
      { name: "Joao Silva", cpfCnpj: "*********25" },
      { name: "Joao Silva", cpfCnpj: "52998224725" },
    ),
    false,
  );
  assert.equal(safeReceiptUrl("https://asaas.com.evil.example/receipt"), null);
  assert.equal(
    safeReceiptUrl("https://sandbox.asaas.com/receipt"),
    "https://sandbox.asaas.com/receipt",
  );
  assert.equal(cents(12.34), 1234);
  assert.throws(() => cents("12.34"));
  assert.throws(() => cents(Infinity));
});
