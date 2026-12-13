import { manualChargeDto, endManualPlan } from "./manual-payments.mjs";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "../business/access.mjs";
import { customerShop, accountForShop } from "./access.mjs";
import { publicPlans, nextMonth } from "./plans.mjs";
import { customerDigest } from "../../auth/customer-session.mjs";
import { encryptSecret, decryptSecret } from "../../integrations/secrets.mjs";
import {
  asaasRequest,
  safeInvoiceUrl,
  chargeState,
  validAsaasId,
} from "../../integrations/asaas.mjs";
import { localNow, validDate } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
import { text, integer } from "../business/validation.mjs";
import { subscriptionStatus } from "../../domain/subscription.mjs";
import { receiveTransferEvent } from "../business/wallet.mjs";
import { applicationUrl } from "../../config/environment.mjs";
import {
  activationAllowsPayments,
  assertPaymentActivation,
  reconcileActivationEvent,
} from "../payment-activation.mjs";

async function connection(shopId) {
  const row = await database()
    .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
    .get(shopId);
  if (!row)
    fail(
      409,
      "A barbearia ainda não conectou o Asaas. Combine o pagamento no local.",
    );
  return {
    ...row,
    apiKey: decryptSecret(row.api_secret),
    managed: !!(await database()
      .prepare("SELECT shop_id FROM payment_activations WHERE shop_id=?")
      .get(shopId)),
  };
}
function webhookUrl(slug) {
  try {
    const url = applicationUrl();
    return `${url.origin}/api/webhooks/asaas/${slug}`;
  } catch {
    return null;
  }
}
export async function publicPaymentInfo(slug) {
  const shop = await customerShop(slug),
    row = await database()
      .prepare(
        "SELECT environment FROM shop_payment_connections WHERE shop_id=?",
      )
      .get(shop.id);
  return {
    configured: !!row && (await activationAllowsPayments(shop.id)),
    environment: row?.environment || null,
  };
}
export async function paymentConnection(user) {
  const shop = await businessShop(user),
    row = await database()
      .prepare(
        "SELECT environment,webhook_secret,connected_at,last_webhook_at FROM shop_payment_connections WHERE shop_id=?",
      )
      .get(shop.id);
  const guided = !!(await database()
    .prepare("SELECT shop_id FROM payment_activations WHERE shop_id=?")
    .get(shop.id));
  return {
    configured: !!row && (await activationAllowsPayments(shop.id)),
    environment: row?.environment || "sandbox",
    webhook_url: webhookUrl(shop.slug),
    webhook_token: row && !guided ? decryptSecret(row.webhook_secret) : null,
    connected_at: row?.connected_at || null,
    last_webhook_at: row?.last_webhook_at || null,
  };
}
export async function connectPayments(user, body) {
  const currentShop = await businessShop(user, true);
  if (
    await database()
      .prepare("SELECT shop_id FROM payment_activations WHERE shop_id=?")
      .get(currentShop.id)
  )
    fail(
      409,
      "Esta conta utiliza a ativação guiada. Continue pela área de Recebimentos.",
    );
  const shop = await businessShop(user, true),
    environment = body.environment;
  if (!["sandbox", "production"].includes(environment))
    fail(400, "Escolha o ambiente de testes ou produção.");
  const apiKey = text(body.api_key, "a chave da API Asaas", 20, 1000),
    db = database();
  // Validate encryption before sending any credential to the official provider.
  const encrypted = encryptSecret(apiKey),
    previous = await db
      .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
      .get(shop.id);
  if (
    previous &&
    previous.environment !== environment &&
    ((await db
      .prepare("SELECT id FROM customer_charges WHERE shop_id=? LIMIT 1")
      .get(shop.id)) ||
      (await db
        .prepare("SELECT id FROM customer_memberships WHERE shop_id=? LIMIT 1")
        .get(shop.id)))
  )
    fail(
      409,
      "Este ambiente já possui cobranças. Mantenha testes e produção em bases separadas para preservar o financeiro.",
    );
  const candidate = { environment, apiKey };
  await asaasRequest(candidate, "/customers?limit=1");
  const sample = await db
    .prepare(
      "SELECT provider_id FROM customer_charges WHERE shop_id=? AND environment=? AND provider_id IS NOT NULL LIMIT 1",
    )
    .get(shop.id, environment);
  if (sample) await asaasRequest(candidate, `/payments/${sample.provider_id}`);
  const webhook = previous
    ? decryptSecret(previous.webhook_secret)
    : randomBytes(32).toString("hex");
  await transaction(
    async (db) =>
      await db
        .prepare(
          "INSERT INTO shop_payment_connections(shop_id,environment,api_secret,webhook_secret,webhook_hash) VALUES(?,?,?,?,?) ON CONFLICT(shop_id) DO UPDATE SET environment=excluded.environment,api_secret=excluded.api_secret,connected_at=CURRENT_TIMESTAMP",
        )
        .run(
          shop.id,
          environment,
          encrypted,
          encryptSecret(webhook),
          customerDigest(webhook),
        ),
    `shop:${shop.id}`,
  );
  return await paymentConnection(user);
}
export function validCpf(value) {
  if (typeof value !== "string") return false;
  const digits = value.replace(/\D/g, "");
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  for (let length = 9; length <= 10; length++) {
    let sum = 0;
    for (let i = 0; i < length; i++)
      sum += Number(digits[i]) * (length + 1 - i);
    const check = (sum * 10) % 11;
    if ((check === 10 ? 0 : check) !== Number(digits[length])) return false;
  }
  return true;
}
async function providerCustomer(conn, account, cpf) {
  const db = database(),
    prior = await db
      .prepare(
        "SELECT provider_id FROM asaas_customers WHERE account_id=? AND environment=?",
      )
      .get(account.id, conn.environment);
  if (prior) return prior.provider_id;
  if (!validCpf(cpf))
    fail(400, "Informe um CPF válido para gerar a cobrança no Asaas.");
  const externalReference = `agenbarber-customer-${account.shop_id}-${account.id}`;
  const found = await asaasRequest(
    conn,
    `/customers?externalReference=${encodeURIComponent(externalReference)}&limit=2`,
  );
  if ((found.data || []).length > 1)
    fail(
      409,
      "Há mais de um cadastro de cobrança para esta conta. Peça à barbearia para conferir no Asaas.",
    );
  const customer =
    found.data?.[0] ||
    (await asaasRequest(conn, "/customers", "POST", {
      name: account.name,
      email: account.email,
      mobilePhone: account.phone,
      cpfCnpj: cpf.replace(/\D/g, ""),
      externalReference,
      notificationDisabled: true,
    }));
  if (!validAsaasId(customer.id))
    fail(502, "O Asaas não retornou o identificador do pagador.");
  await db
    .prepare(
      "INSERT INTO asaas_customers(account_id,environment,provider_id) VALUES(?,?,?) ON CONFLICT DO NOTHING",
    )
    .run(account.id, conn.environment, customer.id);
  return customer.id;
}
function billingType(value) {
  if (!["PIX", "CREDIT_CARD"].includes(value))
    fail(400, "Escolha Pix ou cartão de crédito.");
  return value;
}
async function assertRemotePayment(db, conn, payment, accountId, amount) {
  if (!payment || !validAsaasId(payment.id))
    fail(502, "Cobrança não reconhecida no Asaas.");
  const payer = await db
    .prepare(
      "SELECT provider_id FROM asaas_customers WHERE account_id=? AND environment=?",
    )
    .get(accountId, conn.environment);
  if (
    !payer ||
    payment.customer !== payer.provider_id ||
    !Number.isFinite(payment.value) ||
    Math.round(payment.value * 100) !== amount
  )
    fail(
      409,
      "Os dados da cobrança no Asaas diferem do pedido. A barbearia precisa conferir o financeiro.",
    );
  validDate(payment.dueDate);
}
function chargeDto(row) {
  if (row.environment === "manual") return manualChargeDto(row);
  return {
    id: row.id,
    appointment_id: row.appointment_id,
    membership_id: row.membership_id,
    amount_cents: row.amount_cents,
    due_date: row.due_date,
    state: row.state,
    billing_type: row.billing_type,
    environment: row.environment,
    invoice_url: row.invoice_url,
  };
}
export async function customerCharges(slug, account) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  return (
    await database()
      .prepare(
        "SELECT * FROM customer_charges WHERE shop_id=? AND account_id=? ORDER BY due_date DESC,created_at DESC LIMIT 100",
      )
      .all(shop.id, account.id)
  ).map(chargeDto);
}
export async function shopFinance(user) {
  const shop = await businessShop(user),
    db = database();
  const charges = (
    await db
      .prepare(
        "SELECT c.*,a.name AS customer_name FROM customer_charges c JOIN customer_accounts a ON a.id=c.account_id WHERE c.shop_id=? ORDER BY c.created_at DESC LIMIT 200",
      )
      .all(shop.id)
  ).map((row) => ({ ...chargeDto(row), customer_name: row.customer_name }));
  const memberships = (
    await db
      .prepare(
        "SELECT m.id,m.snapshot,m.state,a.name AS customer_name FROM customer_memberships m JOIN customer_accounts a ON a.id=m.account_id WHERE m.shop_id=? ORDER BY m.created_at DESC LIMIT 100",
      )
      .all(shop.id)
  ).map((row) => ({
    id: row.id,
    state: row.state,
    customer_name: row.customer_name,
    plan: JSON.parse(row.snapshot),
  }));
  return { connection: await paymentConnection(user), charges, memberships };
}
export async function recordRemotePayment(conn, payment, local) {
  return await transaction(async (db) => {
    await assertRemotePayment(
      db,
      conn,
      payment,
      local.account_id,
      local.amount_cents,
    );
    if (
      local.appointment_id &&
      payment.externalReference !== local.external_reference
    )
      fail(409, "A referência da cobrança é diferente do agendamento.");
    if (local.membership_id) {
      const member = await db
        .prepare("SELECT * FROM customer_memberships WHERE id=? AND shop_id=?")
        .get(local.membership_id, local.shop_id);
      if (payment.subscription !== member?.provider_id)
        fail(409, "A cobrança não pertence a esta assinatura.");
    }
    const state = chargeState(payment),
      from = local.membership_id ? payment.dueDate : null,
      until = from ? nextMonth(from) : null;
    await db
      .prepare(
        "UPDATE customer_charges SET provider_id=?,state=?,invoice_url=?,due_date=?,billing_type=?,cycle_from=?,cycle_until=?,last_synced=? WHERE id=? AND shop_id=?",
      )
      .run(
        payment.id,
        state,
        safeInvoiceUrl(payment.invoiceUrl, conn.environment),
        payment.dueDate,
        payment.billingType || local.billing_type,
        from,
        until,
        Date.now(),
        local.id,
        local.shop_id,
      );
    if (state === "paid" && local.membership_id)
      await db
        .prepare(
          "UPDATE customer_memberships SET state='active' WHERE id=? AND state IN ('creating','pending','uncertain')",
        )
        .run(local.membership_id);
    return chargeDto(
      await db
        .prepare("SELECT * FROM customer_charges WHERE id=?")
        .get(local.id),
    );
  });
}
async function refreshCharge(conn, row) {
  let remote;
  if (row.provider_id)
    remote = await asaasRequest(conn, `/payments/${row.provider_id}`);
  else {
    const list = await asaasRequest(
      conn,
      `/payments?externalReference=${encodeURIComponent(row.external_reference)}&limit=2`,
    );
    if (list.data?.length > 1)
      fail(
        409,
        "Foram encontradas cobranças duplicadas. A barbearia precisa conferir no Asaas.",
      );
    remote = list.data?.[0];
    if (!remote)
      fail(
        409,
        "A solicitação está em conferência. Nenhuma nova cobrança será gerada até conciliar a tentativa anterior no Asaas.",
      );
  }
  return await recordRemotePayment(conn, remote, row);
}
export async function reconcileCharge(slug, account, id) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const row = await database()
    .prepare(
      "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND account_id=?",
    )
    .get(id, shop.id, account.id);
  if (!row) fail(404, "Cobrança não encontrada.");
  if (row.environment === "manual") return chargeDto(row);
  if (row.last_synced && Date.now() - row.last_synced < 10000)
    return chargeDto(row);
  const conn = await connection(shop.id);
  if (conn.environment !== row.environment)
    fail(409, "A cobrança pertence a outro ambiente Asaas.");
  return await refreshCharge(conn, row);
}
export async function payAppointment(slug, account, body) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  await assertPaymentActivation(shop.id);
  const conn = await connection(shop.id),
    db = database();
  const id = integer(
      body.appointment_id,
      "o agendamento",
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    billing = billingType(body.billing_type);
  let fresh = false;
  const row = await transaction(async (db) => {
    const appt = await db
      .prepare(
        "SELECT a.*,f.amount_cents FROM appointments a JOIN customer_appointments x ON x.appointment_id=a.id AND x.account_id=? LEFT JOIN appointment_finance f ON f.appointment_id=a.id WHERE a.id=? AND a.shop_id=?",
      )
      .get(account.id, id, shop.id);
    if (!appt) fail(404, "Agendamento não encontrado nesta conta.");
    if (["cancelled", "no_show"].includes(appt.status))
      fail(
        409,
        "Este atendimento foi encerrado. Fale com a barbearia sobre o pagamento.",
      );
    const amount = appt.amount_cents ?? appt.total_cents;
    if (amount <= 0)
      fail(409, "Este atendimento já está coberto pelo seu plano.");
    const prior = await db
      .prepare("SELECT * FROM customer_charges WHERE appointment_id=?")
      .get(id);
    if (prior) return prior;
    const chargeId = randomUUID(),
      reference = `agenbarber-${shop.id}-appointment-${chargeId}`;
    await db
      .prepare(
        "INSERT INTO customer_charges(id,shop_id,account_id,appointment_id,external_reference,amount_cents,due_date,billing_type,environment) VALUES(?,?,?,?,?,?,?,?,?)",
      )
      .run(
        chargeId,
        shop.id,
        account.id,
        id,
        reference,
        amount,
        localNow().slice(0, 10),
        billing,
        conn.environment,
      );
    fresh = true;
    return await db
      .prepare("SELECT * FROM customer_charges WHERE id=?")
      .get(chargeId);
  }, `shop:${shop.id}`);
  if (!fresh) {
    if (row.state === "creating")
      fail(
        409,
        "A cobrança está sendo preparada. Aguarde e consulte novamente.",
      );
    if (row.state !== "failed")
      return await transaction(async (db) => {
        const latest = await db
          .prepare("SELECT * FROM customer_charges WHERE id=?")
          .get(row.id);
        if (latest.state === "creating")
          fail(
            409,
            "A cobrança está sendo preparada. Aguarde e consulte novamente.",
          );
        const current = await refreshCharge(conn, latest);
        if (current.state !== "pending" || current.billing_type === billing)
          return current;
        const reconciled = await db
          .prepare("SELECT * FROM customer_charges WHERE id=?")
          .get(row.id);
        const remote = await asaasRequest(
          conn,
          `/payments/${reconciled.provider_id}`,
          "PUT",
          {
            billingType: billing,
            value: reconciled.amount_cents / 100,
            dueDate: reconciled.due_date,
          },
        );
        return await recordRemotePayment(conn, remote, reconciled);
      }, `shop:${shop.id}`);
    const claimed = await db
      .prepare(
        "UPDATE customer_charges SET state='creating' WHERE id=? AND state='failed'",
      )
      .run(row.id);
    if (!claimed.rowCount) fail(409, "A cobrança já está sendo preparada.");
  }
  try {
    const customer = await providerCustomer(conn, account, body.cpf);
    const remote = await asaasRequest(conn, "/payments", "POST", {
      customer,
      billingType: row.billing_type,
      value: row.amount_cents / 100,
      dueDate: row.due_date,
      description: `Atendimento na ${shop.name}`,
      externalReference: row.external_reference,
    });
    return await recordRemotePayment(conn, remote, row);
  } catch (error) {
    await db
      .prepare(
        "UPDATE customer_charges SET state=? WHERE id=? AND provider_id IS NULL",
      )
      .run(
        error.providerRejected || error.status === 400 ? "failed" : "uncertain",
        row.id,
      );
    throw error;
  }
}
async function membershipPayments(conn, member) {
  const db = database(),
    list = await asaasRequest(
      conn,
      `/subscriptions/${member.provider_id}/payments?limit=100`,
    ),
    snapshot = JSON.parse(member.snapshot);
  for (const payment of list.data || []) {
    await assertRemotePayment(
      db,
      conn,
      payment,
      member.account_id,
      snapshot.price_cents,
    );
    if (payment.subscription !== member.provider_id)
      fail(409, "Cobrança de outra assinatura.");
    let row = await db
      .prepare(
        "SELECT * FROM customer_charges WHERE shop_id=? AND environment=? AND provider_id=?",
      )
      .get(member.shop_id, conn.environment, payment.id);
    if (!row) {
      const id = randomUUID();
      await db
        .prepare(
          "INSERT INTO customer_charges(id,shop_id,account_id,membership_id,provider_id,external_reference,amount_cents,due_date,billing_type,environment) VALUES(?,?,?,?,?,?,?,?,?,?)",
        )
        .run(
          id,
          member.shop_id,
          member.account_id,
          member.id,
          payment.id,
          `agenbarber-${member.shop_id}-cycle-${payment.id}`,
          snapshot.price_cents,
          payment.dueDate,
          payment.billingType,
          conn.environment,
        );
      row = await db
        .prepare("SELECT * FROM customer_charges WHERE id=?")
        .get(id);
    }
    await recordRemotePayment(conn, payment, row);
  }
  return { ok: true };
}
export async function subscribePlan(slug, account, body) {
  const shop = await customerShop(slug);
  if (subscriptionStatus(shop) !== "active")
    fail(
      409,
      "A contratação de planos está indisponível no momento. Fale com a barbearia.",
    );
  account = await accountForShop(account, shop.id);
  await assertPaymentActivation(shop.id);
  const conn = await connection(shop.id),
    db = database();
  if (body.authorize_recurring !== true)
    fail(400, "Confirme a autorização para as cobranças mensais do plano.");
  const billing = billingType(body.billing_type),
    plan = (await publicPlans(slug)).find((plan) => plan.id === body.plan_id);
  if (!plan) fail(404, "Plano não disponível.");
  if (plan.price_cents !== body.quoted_price_cents)
    fail(
      409,
      "O preço do plano mudou. Atualize a página e confira as condições.",
    );
  let fresh = false;
  let member = await transaction(async (db) => {
    const existing = await db
      .prepare(
        "SELECT * FROM customer_memberships WHERE shop_id=? AND account_id=? AND state IN ('creating','pending','active','uncertain')",
      )
      .get(shop.id, account.id);
    if (existing) {
      if (existing.plan_id !== plan.id)
        fail(
          409,
          "Você já possui um plano em andamento. Cancele as próximas renovações antes de escolher outro.",
        );
      return existing;
    }
    const id = randomUUID(),
      reference = `agenbarber-${shop.id}-membership-${id}`;
    await db
      .prepare(
        "INSERT INTO customer_memberships(id,shop_id,account_id,plan_id,snapshot,environment,external_reference) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        id,
        shop.id,
        account.id,
        plan.id,
        JSON.stringify({
          ...plan,
          authorization: {
            accepted_at: new Date().toISOString(),
            billing_type: billing,
            monthly_cents: plan.price_cents,
            version: "2026-12-12",
          },
        }),
        conn.environment,
        reference,
      );
    fresh = true;
    return await db
      .prepare("SELECT * FROM customer_memberships WHERE id=?")
      .get(id);
  }, `shop:${shop.id}`);
  if (!fresh && member.state === "creating")
    fail(409, "Seu plano está sendo preparado. Aguarde um instante.");
  if (!member.provider_id) {
    try {
      let remote;
      if (!fresh) {
        const list = await asaasRequest(
          conn,
          `/subscriptions?externalReference=${encodeURIComponent(member.external_reference)}&limit=2`,
        );
        if (list.data?.length > 1)
          fail(
            409,
            "Assinatura duplicada no Asaas. Peça à barbearia para conferir.",
          );
        remote = list.data?.[0];
        if (!remote)
          fail(
            409,
            "A assinatura está em conferência. Consulte a tentativa anterior no Asaas antes de criar outra.",
          );
      }
      if (fresh) {
        const customer = await providerCustomer(conn, account, body.cpf);
        remote = await asaasRequest(conn, "/subscriptions", "POST", {
          customer,
          billingType: billing,
          value: plan.price_cents / 100,
          nextDueDate: localNow().slice(0, 10),
          cycle: "MONTHLY",
          description: `${plan.name} · ${shop.name}`,
          externalReference: member.external_reference,
        });
      }
      if (!remote || !validAsaasId(remote.id))
        fail(502, "O Asaas não retornou o identificador da assinatura.");
      const payer = await db
        .prepare(
          "SELECT provider_id FROM asaas_customers WHERE account_id=? AND environment=?",
        )
        .get(account.id, conn.environment);
      if (
        remote.customer !== payer?.provider_id ||
        Math.round(remote.value * 100) !== plan.price_cents ||
        remote.externalReference !== member.external_reference
      )
        fail(
          409,
          "A assinatura retornada precisa ser conferida pela barbearia.",
        );
      await db
        .prepare(
          "UPDATE customer_memberships SET provider_id=?,state='pending' WHERE id=?",
        )
        .run(remote.id, member.id);
      member = await db
        .prepare("SELECT * FROM customer_memberships WHERE id=?")
        .get(member.id);
    } catch (error) {
      await db
        .prepare(
          "UPDATE customer_memberships SET state=? WHERE id=? AND provider_id IS NULL",
        )
        .run(
          error.providerRejected || error.status === 400
            ? "failed"
            : "uncertain",
          member.id,
        );
      throw error;
    }
  }
  await membershipPayments(conn, member);
  return { ok: true, id: member.id };
}
export async function reconcileMembership(slug, account, id) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const member = await database()
    .prepare(
      "SELECT * FROM customer_memberships WHERE id=? AND shop_id=? AND account_id=?",
    )
    .get(id, shop.id, account.id);
  if (!member?.provider_id)
    fail(409, "A assinatura ainda está em conferência. Consulte a barbearia.");
  return await membershipPayments(await connection(shop.id), member);
}
export async function cancelMembership(slug, account, id) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const db = database();
  const member = await db
    .prepare(
      "SELECT * FROM customer_memberships WHERE id=? AND shop_id=? AND account_id=?",
    )
    .get(id, shop.id, account.id);
  if (!member) fail(404, "Plano não encontrado.");
  if (member.environment === "manual") return endManualPlan(slug, account, id);
  if (member.state === "cancelled") return { ok: true };
  if (!member.provider_id)
    fail(
      409,
      "O plano está em conferência. Peça à barbearia para verificar a assinatura antes de cancelar.",
    );
  await asaasRequest(
    await connection(shop.id),
    `/subscriptions/${member.provider_id}`,
    "DELETE",
  );
  await db
    .prepare("UPDATE customer_memberships SET state='cancelled' WHERE id=?")
    .run(id);
  await db
    .prepare(
      "UPDATE customer_charges SET state='cancelled' WHERE membership_id=? AND state IN ('pending','creating','uncertain','failed')",
    )
    .run(id);
  return { ok: true };
}
export async function cancelShopCharge(user, id) {
  const shop = await businessShop(user, true),
    db = database();
  const row = await db
    .prepare(
      "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND appointment_id IS NOT NULL",
    )
    .get(id, shop.id);
  if (!row?.provider_id) fail(404, "Cobrança de atendimento não encontrada.");
  const conn = await connection(shop.id),
    remote = await asaasRequest(conn, `/payments/${row.provider_id}`);
  const current = await recordRemotePayment(conn, remote, row);
  if (
    current.state === "paid" ||
    current.state === "refunded" ||
    current.state === "disputed"
  )
    fail(
      409,
      "O pagamento já teve movimentação financeira. Confira o estorno diretamente no Asaas.",
    );
  if (current.state === "cancelled") return current;
  const result = await asaasRequest(
    conn,
    `/payments/${row.provider_id}`,
    "DELETE",
  );
  if (result.deleted !== true)
    fail(
      409,
      "O Asaas não confirmou o cancelamento. Confira a cobrança antes de cancelar o atendimento.",
    );
  return await refreshCharge(conn, row);
}
export async function chargePix(slug, account, id) {
  const shop = await customerShop(slug);
  await accountForShop(account, shop.id);
  const row = await database()
    .prepare(
      "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND account_id=?",
    )
    .get(id, shop.id, account.id);
  if (!row || !row.provider_id) fail(404, "Cobrança não encontrada.");
  if (row.state !== "pending" || row.billing_type !== "PIX")
    fail(409, "Esta cobrança não está disponível para pagamento por Pix.");
  const pix = await asaasRequest(
    await connection(shop.id),
    `/payments/${row.provider_id}/pixQrCode`,
  );
  if (
    typeof pix.payload !== "string" ||
    typeof pix.encodedImage !== "string" ||
    !/^[A-Za-z0-9+/=]+$/.test(pix.encodedImage) ||
    pix.encodedImage.length > 500000
  )
    fail(502, "Não foi possível exibir o QR Code. Abra a fatura Asaas.");
  return {
    payload: pix.payload,
    encoded_image: pix.encodedImage,
    expiration_date: pix.expirationDate,
  };
}
export async function receiveAsaasEvent(slug, token, body) {
  const shop = await customerShop(slug),
    db = database(),
    row = await db
      .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
      .get(shop.id);
  if (
    !row ||
    typeof token !== "string" ||
    token.length > 255 ||
    !timingSafeEqual(
      Buffer.from(customerDigest(token)),
      Buffer.from(row.webhook_hash),
    )
  )
    fail(401, "Notificação não autorizada.");
  const id = text(body.id, "o evento", 3, 200),
    event = text(body.event, "o tipo do evento", 3, 100);
  if (
    await db
      .prepare(
        "SELECT event_id FROM asaas_events WHERE shop_id=? AND event_id=?",
      )
      .get(shop.id, id)
  )
    return { ok: true };
  const conn = { ...row, apiKey: decryptSecret(row.api_secret) };
  if (event.startsWith("ACCOUNT_STATUS_"))
    await reconcileActivationEvent(shop.id, body);
  if (event.startsWith("TRANSFER_"))
    await receiveTransferEvent(conn, shop.id, body.transfer);
  if (validAsaasId(body.payment?.id)) {
    // Fetch the actual current state: reordered or forged payload fields cannot grant a paid plan.
    const payment = await asaasRequest(conn, `/payments/${body.payment.id}`);
    const charge = await db
      .prepare(
        "SELECT * FROM customer_charges WHERE shop_id=? AND environment=? AND (provider_id=? OR external_reference=?)",
      )
      .get(
        shop.id,
        conn.environment,
        payment.id,
        payment.externalReference || "",
      );
    if (charge) await recordRemotePayment(conn, payment, charge);
    else if (payment.subscription) {
      const member = await db
        .prepare(
          "SELECT * FROM customer_memberships WHERE shop_id=? AND environment=? AND provider_id=?",
        )
        .get(shop.id, conn.environment, payment.subscription);
      if (member) await membershipPayments(conn, member);
    }
  }
  if (validAsaasId(body.subscription?.id)) {
    const member = await db
      .prepare(
        "SELECT id FROM customer_memberships WHERE shop_id=? AND provider_id=? AND environment=?",
      )
      .get(shop.id, body.subscription.id, conn.environment);
    if (
      member &&
      ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"].includes(event)
    ) {
      const remote = await asaasRequest(
        conn,
        `/subscriptions/${body.subscription.id}`,
      );
      if (remote.deleted || remote.status === "INACTIVE")
        await db
          .prepare(
            "UPDATE customer_memberships SET state='cancelled' WHERE id=?",
          )
          .run(member.id);
    }
  }
  await transaction(async (db) => {
    await db
      .prepare(
        "INSERT INTO asaas_events(shop_id,event_id,event_type) VALUES(?,?,?) ON CONFLICT DO NOTHING",
      )
      .run(shop.id, id, event);
    await db
      .prepare(
        "UPDATE shop_payment_connections SET last_webhook_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(shop.id);
  }, `shop:${shop.id}`);
  return { ok: true };
}
