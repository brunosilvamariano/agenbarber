import { latestMigration } from "../src/server/database/migrations.mjs";
import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import {
  decryptSecret,
  encryptSecret,
} from "../src/server/integrations/secrets.mjs";
import {
  activationProfile,
  activationConsentVersion,
  activationState,
  safeOnboardingUrl,
  activationDocumentLink,
} from "../src/server/domain/payment-activation.mjs";
import {
  platformPaymentSettings,
  configurePaymentPlatform,
  paymentActivation,
  saveActivationDraft,
  submitPaymentActivation,
  refreshPaymentActivation,
  activationAllowsPayments,
  recoverPaymentActivation,
  updateActivationProfile,
} from "../src/server/services/payment-activation.mjs";
import {
  publicPaymentInfo,
  receiveAsaasEvent,
  connectPayments,
  paymentConnection,
} from "../src/server/services/customer/payments.mjs";

const profile = {
  person_type: "individual",
  name: "Titular de Testes",
  email: "titular@example.test",
  document: "529.982.247-25",
  birthday: "12/05/1990",
  company_type: "",
  phone: "(47) 99999-0011",
  income: "5.000,00",
  postal_code: "89223-005",
  address: "Rua de Testes",
  address_number: "100",
  complement: "Sala 2",
  province: "Centro",
};
test("ativação guiada: integração oficial, consentimento, isolamento e recuperação", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "agenbarber-activation-"));
  process.env.DATABASE_SCHEMA = testSchema(dir);
  process.env.INTEGRATION_ENCRYPTION_KEY = "cd".repeat(32);
  process.env.APP_URL = "http://127.0.0.1:3002";
  const originalFetch = globalThis.fetch,
    accounts = [];
  const rootKey = "synthetic-platform-key-for-contract-test";
  let posts = 0,
    docReads = 0,
    statusReads = 0,
    timeout = false,
    reject = false,
    onboardingAvailable = true,
    onboardingExpiration = "2050-01-01T00:00:00Z",
    rootDocument = "12345678000195";
  globalThis.fetch = async (url, options = {}) => {
    const parsed = new URL(url),
      path = parsed.pathname.replace("/v3", ""),
      method = options.method || "GET",
      body = options.body ? JSON.parse(options.body) : {};
    assert.equal(parsed.origin, "https://api-sandbox.asaas.com");
    if (options.headers.access_token === rootKey) {
      if (path === "/myAccount/commercialInfo/")
        return Response.json({
          name: "Agenbarber Testes",
          cpfCnpj: rootDocument,
        });
      if (path === "/accounts" && method === "GET")
        return Response.json({
          data: accounts
            .filter(
              (a) =>
                !parsed.searchParams.has("cpfCnpj") ||
                a.cpfCnpj === parsed.searchParams.get("cpfCnpj"),
            )
            .map((a) => ({ id: a.id, walletId: a.walletId, email: a.email })),
        });
      if (path === "/accounts" && method === "POST") {
        posts++;
        if (reject) {
          reject = false;
          return Response.json(
            { errors: [{ description: "synthetic private rejection" }] },
            { status: 400 },
          );
        }
        const account = {
          ...body,
          id: `account_synthetic_${posts}`,
          walletId: `wallet_synthetic_${posts}`,
          key: `synthetic-subaccount-key-${posts}-for-test`,
          status: {
            general: "PENDING",
            commercialInfo: "APPROVED",
            bankAccountInfo: "PENDING",
            documentation: "PENDING",
          },
          expired: false,
        };
        accounts.push(account);
        assert.equal(body.webhooks.length, 1);
        assert.equal(new URL(body.webhooks[0].url).protocol, "https:");
        assert.ok(
          body.webhooks[0].events.includes(
            "ACCOUNT_STATUS_GENERAL_APPROVAL_APPROVED",
          ),
        );
        assert.ok(
          !body.accessTokenConfig.permissions.some((p) =>
            ["PIX_DEBIT", "BILL"].includes(p.name),
          ),
        );
        assert.ok(
          body.accessTokenConfig.permissions.some(
            (p) => p.name === "TRANSFER" && p.scope === "READ_WRITE",
          ),
        );
        assert.ok(
          body.accessTokenConfig.permissions.some(
            (p) => p.name === "FINANCIAL_TRANSACTION" && p.scope === "READ",
          ),
        );
        assert.ok(body.webhooks[0].events.includes("TRANSFER_DONE"));
        if (timeout) {
          timeout = false;
          throw new Error("synthetic response lost after creation");
        }
        return Response.json({
          id: account.id,
          walletId: account.walletId,
          accessToken: { apiKey: account.key },
        });
      }
    }
    const account = accounts.find(
      (a) => a.key === options.headers.access_token,
    );
    assert.ok(account, `Unexpected credential for ${path}`);
    if (path === "/myAccount/commercialInfo/" && method === "GET")
      return Response.json({
        ...account,
        personType: "FISICA",
        birthDate: account.birthDate,
        phone: "",
        site: "https://original.example.test",
        commercialInfoExpiration: { isExpired: account.expired },
      });
    if (path === "/myAccount/commercialInfo/" && method === "POST") {
      assert.equal(body.personType, "FISICA");
      assert.equal(body.site, "https://original.example.test");
      Object.assign(account, body, { expired: false });
      account.status.general = "AWAITING_APPROVAL";
      return Response.json(account);
    }
    if (path === "/myAccount/status") {
      statusReads++;
      assert.equal(
        account.expired,
        false,
        "Expired accounts must use the accessible commercial endpoint first",
      );
      return Response.json(account.status);
    }
    if (path === "/myAccount/documents") {
      docReads++;
      return Response.json({
        data: [
          {
            id: "doc1",
            title: "Documento de identificação",
            description: "Documento e selfie",
            status: "NOT_SENT",
            onboardingUrl: onboardingAvailable
              ? "https://onboarding.asaas.com/verify/synthetic"
              : null,
            onboardingUrlExpirationDate: onboardingExpiration,
          },
          {
            id: "doc2",
            description: "Link inválido",
            status: "NOT_SENT",
            onboardingUrl: "https://asaas.com.evil.example/test",
          },
        ],
      });
    }
    throw new Error(`Unexpected call ${method} ${path}`);
  };
  try {
    await setupAdmin({
      name: "Admin Testes",
      email: "admin@example.test",
      password: "SomenteTeste1234",
    });
    for (let i = 0; i < 4; i++)
      await registerShop({
        name: `Responsável ${i}`,
        email: `owner${i}@example.test`,
        password: "SomenteTeste1234",
        shopName: `Barbearia Teste ${i}`,
        phone: "47999990011",
      });
    const db = database(),
      admin = { id: 1, role: "admin" },
      owner = { id: 2, role: "owner" },
      other = { id: 3, role: "owner" },
      third = { id: 4, role: "owner" },
      fourth = { id: 5, role: "owner" };
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const shop = await db
        .prepare("SELECT * FROM shops WHERE user_id=?")
        .get(owner.id),
      otherShop = await db
        .prepare("SELECT * FROM shops WHERE user_id=?")
        .get(other.id);
    const settings = {
        environment: "sandbox",
        api_key: rootKey,
        baas_confirmed: true,
        enabled: true,
      },
      consent = { consent: true, consent_version: activationConsentVersion };
    const clearCooldown = async (shopId) =>
      await db
        .prepare(
          "UPDATE payment_activations SET checked_at=NULL,submitted_at=? WHERE shop_id=?",
        )
        .run(new Date(Date.now() - 16000).toISOString(), shopId);
    await t.test(
      "cadastro fica salvo, protegido e isolado antes da habilitação",
      async () => {
        assert.equal((await paymentActivation(owner)).state, "not_started");
        assert.equal(
          (await saveActivationDraft(owner, { profile, step: 1 })).state,
          "draft",
        );
        assert.equal((await paymentActivation(owner)).available, false);
        assert.deepEqual((await paymentActivation(other)).profile, {});
        assert.ok(
          !(
            await db
              .prepare(
                "SELECT profile_secret FROM payment_activations WHERE shop_id=?",
              )
              .get(shop.id)
          ).profile_secret.includes("529"),
        );
        await assert.rejects(
          async () => await submitPaymentActivation(owner, consent),
          (e) => e.status === 503,
        );
        await assert.rejects(
          async () => await platformPaymentSettings(owner),
          (e) => e.status === 403,
        );
        assert.equal(posts, 0);
      },
    );
    await t.test(
      "conta principal empresarial, BaaS explícito e callback HTTPS",
      async () => {
        await assert.rejects(
          async () =>
            await configurePaymentPlatform(admin, {
              ...settings,
              baas_confirmed: false,
            }),
          (e) => e.status === 400,
        );
        rootDocument = "52998224725";
        await assert.rejects(
          async () => await configurePaymentPlatform(admin, settings),
          (e) => e.status === 422,
        );
        rootDocument = "12345678000195";
        const saved = await configurePaymentPlatform(admin, settings);
        assert.equal(saved.enabled, true);
        assert.equal(saved.api_key, undefined);
        assert.ok(
          !(
            await db.prepare("SELECT api_secret FROM payment_platform").get()
          ).api_secret.includes(rootKey),
        );
        await assert.rejects(
          async () => await submitPaymentActivation(owner, consent),
          (e) => e.status === 503,
        );
        process.env.APP_URL = "https://agenda.example.test";
        assert.equal((await paymentActivation(owner)).available, true);
        await assert.rejects(
          async () =>
            await submitPaymentActivation(owner, {
              consent: true,
              consent_version: "old",
            }),
          (e) => e.status === 400,
        );
      },
    );
    await t.test(
      "duplo clique cria uma conta e aguarda a aprovação",
      async () => {
        const results = await Promise.allSettled([
          submitPaymentActivation(owner, consent),
          submitPaymentActivation(owner, consent),
        ]);
        assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
        assert.equal(posts, 1);
        assert.equal((await paymentActivation(owner)).state, "pending");
        assert.equal(await activationAllowsPayments(shop.id), false);
        assert.equal((await publicPaymentInfo(shop.slug)).configured, false);
        const connection = await db
          .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
          .get(shop.id);
        assert.equal(decryptSecret(connection.api_secret), accounts[0].key);
        assert.ok(
          !JSON.stringify(await paymentActivation(owner)).includes(
            accounts[0].key,
          ),
        );
        assert.ok(
          (
            await db
              .prepare(
                "SELECT consented_at,terms_version FROM payment_activations WHERE shop_id=?",
              )
              .get(shop.id)
          ).consented_at,
        );
        await assert.rejects(
          async () =>
            await connectPayments(owner, {
              api_key: rootKey,
              environment: "sandbox",
            }),
          (e) => e.status === 409,
        );
        await refreshPaymentActivation(owner);
        assert.equal(docReads, 0);
      },
    );
    await t.test(
      "documentos após 15 segundos e somente links oficiais",
      async () => {
        await clearCooldown(shop.id);
        const current = await refreshPaymentActivation(owner);
        assert.equal(docReads, 1);
        assert.equal(
          current.documents[0].url,
          "https://onboarding.asaas.com/verify/synthetic",
        );
        assert.equal(current.documents[1].url, null);
        assert.equal(current.documents[0].name, "Documento de identificação");
        assert.equal((await paymentActivation(other)).documents.length, 0);
        await assert.rejects(
          async () => await refreshPaymentActivation(other),
          (e) => e.status === 409,
        );
      },
    );
    await t.test(
      "link ausente permanece pendente e pode ser recuperado sem recriar a conta",
      async () => {
        const previousPosts = posts;
        onboardingAvailable = false;
        await clearCooldown(shop.id);
        const pending = await refreshPaymentActivation(owner);
        assert.equal(pending.state, "pending");
        assert.equal(pending.documents[0].status, "NOT_SENT");
        assert.equal(pending.documents[0].url, null);
        assert.equal(await activationAllowsPayments(shop.id), false);
        onboardingAvailable = true;
        await clearCooldown(shop.id);
        const available = await refreshPaymentActivation(owner);
        assert.equal(
          available.documents[0].url,
          "https://onboarding.asaas.com/verify/synthetic",
        );
        assert.equal(available.state, "pending");
        assert.equal(posts, previousPosts);
      },
    );
    await t.test(
      "link vencido é retirado da resposta e um link novo não recria a subconta",
      async () => {
        const previousPosts = posts;
        onboardingExpiration = "2025-03-04 00:00:00";
        await clearCooldown(shop.id);
        const expired = await refreshPaymentActivation(owner);
        assert.equal(expired.documents[0].url, null);
        assert.equal(expired.documents[0].url_expired, true);
        assert.equal(expired.state, "pending");
        assert.equal(await activationAllowsPayments(shop.id), false);
        onboardingExpiration = "2050-01-01T00:00:00Z";
        await clearCooldown(shop.id);
        const renewed = await refreshPaymentActivation(owner);
        assert.equal(renewed.documents[0].url_expired, false);
        assert.equal(
          renewed.documents[0].url,
          "https://onboarding.asaas.com/verify/synthetic",
        );
        const activation = await db
          .prepare(
            "SELECT details_secret FROM payment_activations WHERE shop_id=?",
          )
          .get(shop.id);
        const details = JSON.parse(decryptSecret(activation.details_secret));
        details.documents[0].url_expires_at = "2025-03-04T00:00:00Z";
        await db
          .prepare(
            "UPDATE payment_activations SET details_secret=? WHERE shop_id=?",
          )
          .run(encryptSecret(JSON.stringify(details)), shop.id);
        const cached = await paymentActivation(owner);
        assert.equal(cached.documents[0].url, null);
        assert.equal(cached.documents[0].url_expired, true);
        await clearCooldown(shop.id);
        await refreshPaymentActivation(owner);
        assert.equal(posts, previousPosts);
      },
    );
    await t.test(
      "webhook autenticado consulta a instituição e não confia no payload",
      async () => {
        const token = decryptSecret(
          (
            await db
              .prepare(
                "SELECT webhook_secret FROM shop_payment_connections WHERE shop_id=?",
              )
              .get(shop.id)
          ).webhook_secret,
        );
        const event = {
          id: "evt_synthetic_approval",
          event: "ACCOUNT_STATUS_GENERAL_APPROVAL_APPROVED",
          account: { id: accounts[0].id },
          accountStatus: { general: "APPROVED" },
        };
        await assert.rejects(
          async () => await receiveAsaasEvent(shop.slug, "wrong-token", event),
          (e) => e.status === 401,
        );
        await receiveAsaasEvent(shop.slug, token, event);
        assert.equal((await paymentActivation(owner)).state, "pending");
        const previousReads = statusReads;
        await receiveAsaasEvent(shop.slug, token, event);
        assert.equal(statusReads, previousReads);
        await assert.rejects(
          async () =>
            await receiveAsaasEvent(shop.slug, token, {
              ...event,
              id: "evt_wrong_account",
              account: { id: "other_account" },
            }),
          (e) => e.status === 409,
        );
        accounts[0].status = {
          general: "APPROVED",
          commercialInfo: "APPROVED",
          bankAccountInfo: "APPROVED",
          documentation: "APPROVED",
        };
        await receiveAsaasEvent(shop.slug, token, {
          ...event,
          id: "evt_approved_real",
          accountStatus: { general: "PENDING" },
        });
        assert.equal((await paymentActivation(owner)).state, "approved");
        assert.equal((await publicPaymentInfo(shop.slug)).configured, true);
      },
    );
    await t.test(
      "expiração anual suspende novas cobranças e permite atualizar dados",
      async () => {
        const reads = statusReads;
        accounts[0].expired = true;
        await clearCooldown(shop.id);
        assert.equal(
          (await refreshPaymentActivation(owner)).state,
          "needs_update",
        );
        assert.equal(statusReads, reads);
        assert.equal(await activationAllowsPayments(shop.id), false);
        const updated = await updateActivationProfile(owner, {
          profile: {
            ...profile,
            income: "6000",
            address: "Nova Rua de Testes",
          },
          consent: true,
        });
        assert.equal(updated.state, "pending");
        assert.equal(accounts[0].incomeValue, 6000);
        assert.equal(accounts[0].site, "https://original.example.test");
        await assert.rejects(
          async () =>
            await updateActivationProfile(owner, {
              profile: { ...profile, document: "12345678909" },
              consent: true,
            }),
          (e) => e.status === 400,
        );
      },
    );
    await t.test(
      "resposta perdida bloqueia repetição e permite recuperação administrativa",
      async () => {
        await saveActivationDraft(other, {
          profile: {
            ...profile,
            email: "other@example.test",
            document: "11144477735",
          },
          step: 2,
        });
        timeout = true;
        await assert.rejects(
          async () => await submitPaymentActivation(other, consent),
          (e) => e.status === 502,
        );
        const count = posts;
        assert.equal((await paymentActivation(other)).state, "uncertain");
        await assert.rejects(
          async () => await submitPaymentActivation(other, consent),
          (e) => e.status === 409,
        );
        assert.equal(posts, count);
        await assert.rejects(
          async () =>
            await recoverPaymentActivation(owner, otherShop.id, {
              api_key: accounts[1].key,
            }),
          (e) => e.status === 403,
        );
        await assert.rejects(
          async () =>
            await recoverPaymentActivation(admin, otherShop.id, {
              api_key: accounts[0].key,
            }),
          (e) => e.status === 409,
        );
        await recoverPaymentActivation(admin, otherShop.id, {
          api_key: accounts[1].key,
        });
        assert.equal((await paymentActivation(other)).state, "pending");
        assert.equal(posts, count);
      },
    );
    await t.test(
      "titular duplicado, ambiente e recusa definitiva",
      async () => {
        await saveActivationDraft(third, { profile, step: 2 });
        await assert.rejects(
          async () => await submitPaymentActivation(third, consent),
          (e) => e.status === 409,
        );
        await assert.rejects(
          async () =>
            await configurePaymentPlatform(admin, {
              ...settings,
              environment: "production",
            }),
          (e) => e.status === 409 || e.status === 502,
        );
        await saveActivationDraft(fourth, {
          profile: {
            ...profile,
            document: "12345678909",
            email: "fourth@example.test",
          },
          step: 2,
        });
        reject = true;
        await assert.rejects(
          async () => await submitPaymentActivation(fourth, consent),
          (e) => e.status === 422,
        );
        assert.equal((await paymentActivation(fourth)).state, "draft");
        assert.equal(
          (await paymentActivation(fourth)).error_code,
          "provider_rejected",
        );
        assert.equal((await paymentConnection(owner)).configured, false);
        assert.ok(
          await db
            .prepare("SELECT version FROM schema_migrations WHERE version=?")
            .get(latestMigration),
        );
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    await globalThis.__agenbarberDatabase?.close();
    delete globalThis.__agenbarberDatabase;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("validação e links da ativação não aceitam origem externa nem aprovação parcial", () => {
  assert.equal(activationProfile(profile, true).income, "5000");
  assert.equal(activationProfile(profile, true).birthday, "1990-05-12");
  for (const update of [
    { document: "00000000000" },
    { income: "NaN" },
    { birthday: "31/02/1990" },
    { phone: "123" },
    { postal_code: "1" },
  ])
    assert.throws(
      () => activationProfile({ ...profile, ...update }, true),
      (e) => e.status === 400,
    );
  assert.equal(activationState({ general: "APPROVED" }), "pending");
  assert.equal(
    activationState({ general: "APPROVED", documentation: "REJECTED" }),
    "rejected",
  );
  for (const url of [
    "javascript:alert(1)",
    "https://asaas.com.evil.test",
    "https://user:pass@asaas.com/test",
    "http://asaas.com/test",
  ])
    assert.equal(safeOnboardingUrl(url), null);
});

test("validade do onboarding respeita o fuso informado e datas sem fuso", () => {
  const url = "https://sandbox.asaas.com/l/synthetic";
  const now = Date.parse("2026-12-12T12:00:00Z");
  assert.equal(
    activationDocumentLink(url, "2026-12-12T08:59:59-03:00", now).url,
    null,
  );
  assert.equal(
    activationDocumentLink(url, "2026-12-12T09:00:00-03:00", now).url_expired,
    true,
  );
  assert.equal(
    activationDocumentLink(url, "2026-12-12T09:00:01-03:00", now).url,
    url,
  );
  assert.equal(
    activationDocumentLink(url, "2025-03-04 00:00:00", now).url_expired,
    true,
  );
  assert.equal(
    activationDocumentLink(url, "2026-12-12 09:00:00", now).url,
    url,
  );
  assert.equal(activationDocumentLink(url, undefined, now).url, url);
  assert.equal(
    activationDocumentLink(url, "invalid", now).url_expires_at,
    null,
  );
  assert.equal(
    activationDocumentLink(
      "https://asaas.com.evil.test",
      "2050-01-01T00:00:00Z",
      now,
    ).url,
    null,
  );
});
