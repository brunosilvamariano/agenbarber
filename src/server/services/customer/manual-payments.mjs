import { randomUUID } from "node:crypto";
import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "../business/access.mjs";
import { customerShop, accountForShop } from "./access.mjs";
import { integer, text } from "../business/validation.mjs";
import { pixKey } from "../../domain/shop-wallet.mjs";
import { localNow } from "../../domain/schedule.mjs";
import { fail } from "../../http/errors.mjs";
import { appointmentFinance } from "./appointment-finance.mjs";
import { publicPlans, nextMonth } from "./plans.mjs";
import { phoneDigits } from "../../../lib/contact.mjs";
import { paymentMethods } from "../../../lib/manual-payments.mjs";

const today = () => localNow().slice(0, 10);
const audit = (db, user, action) =>
  db
    .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
    .run(user.id, action);
export async function manualSettings(shop) {
  const saved = await database()
    .prepare("SELECT * FROM shop_manual_settings WHERE shop_id=?")
    .get(shop.id);
  const row = {
    pix_type: "EMAIL",
    pix_key: "",
    pix_holder: "",
    whatsapp: phoneDigits(shop.phone || ""),
    return_days: 15,
    expiry_days: 3,
    return_enabled: 0,
    ...saved,
  };
  return {
    ...row,
    pix_configured: !!(row.pix_key && row.pix_holder),
    configured: true,
    environment: "manual",
  };
}
export async function publicManualInfo(slug) {
  const settings = await manualSettings(await customerShop(slug));
  return {
    configured: true,
    environment: "manual",
    pix_configured: settings.pix_configured,
  };
}
export async function saveManualSettings(user, body) {
  const shop = await businessShop(user, true);
  const holder = text(body.pix_holder || "", "o favorecido do Pix", 0, 120);
  const key = body.pix_key
    ? pixKey(body.pix_type, body.pix_key)
    : { type: "EMAIL", key: "" };
  const whatsapp = phoneDigits(body.whatsapp || "");
  if (whatsapp && !/^\d{10,11}$/.test(whatsapp))
    fail(400, "Informe o WhatsApp com DDD.");
  if (key.key && (!holder || !whatsapp))
    fail(400, "Informe o favorecido e o WhatsApp para receber comprovantes.");
  const returnDays = integer(body.return_days, "os dias para retorno", 1, 365);
  const expiryDays = integer(
    body.expiry_days,
    "os dias de antecedência do vencimento",
    1,
    30,
  );
  return await transaction(async (db) => {
    await db
      .prepare(
        `INSERT INTO shop_manual_settings(shop_id,pix_type,pix_key,pix_holder,whatsapp,return_days,expiry_days,return_enabled)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(shop_id) DO UPDATE SET pix_type=excluded.pix_type,pix_key=excluded.pix_key,
      pix_holder=excluded.pix_holder,whatsapp=excluded.whatsapp,return_days=excluded.return_days,expiry_days=excluded.expiry_days,return_enabled=excluded.return_enabled`,
      )
      .run(
        shop.id,
        key.type,
        key.key,
        holder,
        whatsapp,
        returnDays,
        expiryDays,
        body.return_enabled === true ? 1 : 0,
      );
    await audit(db, user, "manual.settings_updated");
    return manualSettings(shop);
  }, `shop:${shop.id}`);
}
export async function saveManualPixSettings(user, body) {
  const shop = await businessShop(user, true);
  return transaction(async () => {
    const current = await manualSettings(shop);
    return saveManualSettings(user, {
      ...current,
      return_enabled: !!current.return_enabled,
      pix_type: body.pix_type,
      pix_key: body.pix_key,
      pix_holder: body.pix_holder,
      whatsapp: body.whatsapp,
    });
  }, `shop:${shop.id}`);
}
export function manualChargeDto(row) {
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
    cycle_from: row.cycle_from,
    cycle_until: row.cycle_until,
    receipt_reported_at: row.receipt_reported_at,
    reviewed_at: row.reviewed_at,
    review_note: row.review_note || "",
    reference: "PG-" + row.id.slice(0, 8).toUpperCase(),
  };
}
export function manualMethod(value, settings) {
  if (!paymentMethods.some((m) => m.value === value) && value !== "AT_SHOP")
    fail(400, "Escolha como deseja pagar à barbearia.");
  if (value === "PIX_MANUAL" && !settings.pix_configured)
    fail(409, "A barbearia ainda não cadastrou o Pix. Escolha pagar no local.");
  return value;
}
export async function requestAppointmentPayment(slug, account, body) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  const id = integer(
    body.appointment_id,
    "o agendamento",
    1,
    Number.MAX_SAFE_INTEGER,
  );
  const method = manualMethod(body.payment_method, await manualSettings(shop));
  return transaction(async (db) => {
    const appt = await db
      .prepare(
        `SELECT a.* FROM appointments a JOIN customer_appointments x ON x.appointment_id=a.id
      WHERE a.id=? AND a.shop_id=? AND x.account_id=?`,
      )
      .get(id, shop.id, account.id);
    if (!appt) fail(404, "Agendamento não encontrado nesta conta.");
    if (["cancelled", "no_show"].includes(appt.status))
      fail(409, "Este atendimento foi encerrado. Fale com a barbearia.");
    return prepareVisit(db, shop, appt, method, account.id);
  }, `shop:${shop.id}`);
}
async function prepareVisit(db, shop, appt, method, accountId) {
  const prior = await db
    .prepare(
      "SELECT * FROM customer_charges WHERE appointment_id=? AND shop_id=?",
    )
    .get(appt.id, shop.id);
  if (prior?.state === "paid") return manualChargeDto(prior);
  if (prior && prior.environment !== "manual")
    fail(
      409,
      "Existe uma cobrança online anterior. Peça à barbearia para conferir ou cancelar essa cobrança antes de registrar outro pagamento.",
    );
  const finance = await appointmentFinance(db, appt.id, appt.total_cents);
  if (finance.outstanding_cents <= 0)
    fail(409, "Este atendimento já está pago ou coberto pelo plano.");
  if (prior?.state === "review" && prior.billing_type !== method)
    fail(
      409,
      "Seu comprovante está em conferência. Aguarde a barbearia antes de alterar a forma de pagamento.",
    );
  if (prior && prior.state === "review") return manualChargeDto(prior);
  const id = prior?.id || randomUUID();
  if (prior)
    await db
      .prepare(
        "UPDATE customer_charges SET billing_type=?,amount_cents=?,state='pending',review_note='',receipt_reported_at=NULL WHERE id=? AND shop_id=?",
      )
      .run(method, finance.outstanding_cents, id, shop.id);
  else
    await db
      .prepare(
        `INSERT INTO customer_charges(id,shop_id,account_id,appointment_id,external_reference,amount_cents,due_date,state,billing_type,environment)
    VALUES(?,?,?,?,?,?,?,'pending',?,'manual')`,
      )
      .run(
        id,
        shop.id,
        accountId || null,
        appt.id,
        "manual-" + id,
        finance.outstanding_cents,
        today(),
        method,
      );
  await db
    .prepare(
      "UPDATE appointments SET payment_method=? WHERE id=? AND shop_id=?",
    )
    .run(method, appt.id, shop.id);
  return manualChargeDto(
    await db.prepare("SELECT * FROM customer_charges WHERE id=?").get(id),
  );
}
export async function requestManualPlan(slug, account, body) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  // A suspended SaaS account cannot sell new plans.
  await businessShop({ id: shop.user_id, role: "owner" }, true);
  if (
    typeof body.request_key !== "string" ||
    !/^[a-zA-Z0-9_-]{32,80}$/.test(body.request_key)
  )
    fail(400, "Atualize a página para solicitar o plano.");
  const method = manualMethod(body.payment_method, await manualSettings(shop));
  return transaction(async (db) => {
    const reference = "manual-request-" + account.id + "-" + body.request_key;
    const repeated = await db
      .prepare(
        "SELECT c.* FROM manual_payment_requests r JOIN customer_charges c ON c.id=r.charge_id AND c.shop_id=r.shop_id WHERE r.shop_id=? AND r.account_id=? AND r.request_key=?",
      )
      .get(shop.id, account.id, body.request_key);
    if (repeated) return manualChargeDto(repeated);
    const plan = (await publicPlans(slug)).find((p) => p.id === body.plan_id);
    if (!plan) fail(404, "Plano não disponível.");
    if (body.quoted_price_cents !== plan.price_cents)
      fail(
        409,
        "O valor do plano mudou. Atualize a página e confira as condições.",
      );
    let member = await db
      .prepare(
        "SELECT * FROM customer_memberships WHERE shop_id=? AND account_id=? AND state IN ('creating','pending','active','uncertain')",
      )
      .get(shop.id, account.id);
    if (
      member &&
      (member.environment !== "manual" || member.plan_id !== plan.id)
    )
      fail(
        409,
        "Você já tem outro plano em andamento. Fale com a barbearia para ajustar a contratação.",
      );
    if (!member) {
      member = await db
        .prepare(
          "SELECT * FROM customer_memberships WHERE shop_id=? AND account_id=? AND plan_id=? AND environment='manual' ORDER BY created_at DESC LIMIT 1",
        )
        .get(shop.id, account.id, plan.id);
      if (member)
        await db
          .prepare("UPDATE customer_memberships SET state='pending' WHERE id=?")
          .run(member.id);
    }
    if (!member) {
      member = { id: randomUUID() };
      await db
        .prepare(
          `INSERT INTO customer_memberships(id,shop_id,account_id,plan_id,snapshot,environment,state,external_reference)
        VALUES(?,?,?,?,?,'manual','pending',?)`,
        )
        .run(
          member.id,
          shop.id,
          account.id,
          plan.id,
          JSON.stringify(plan),
          "manual-" + member.id,
        );
    }
    const prior = await db
      .prepare(
        "SELECT * FROM customer_charges WHERE membership_id=? AND shop_id=? AND environment='manual' AND state IN ('pending','review','rejected')",
      )
      .get(member.id, shop.id);
    if (prior) {
      await db
        .prepare(
          "INSERT INTO manual_payment_requests(shop_id,account_id,request_key,charge_id) VALUES(?,?,?,?)",
        )
        .run(shop.id, account.id, body.request_key, prior.id);
      if (prior.state !== "review")
        await db
          .prepare(
            "UPDATE customer_charges SET billing_type=?,state='pending',review_note='' WHERE id=?",
          )
          .run(method, prior.id);
      return manualChargeDto(
        await db
          .prepare("SELECT * FROM customer_charges WHERE id=?")
          .get(prior.id),
      );
    }
    const future = await db
      .prepare(
        "SELECT id FROM customer_charges WHERE membership_id=? AND state='paid' AND cycle_from>? LIMIT 1",
      )
      .get(member.id, today());
    if (future)
      fail(
        409,
        "Sua próxima mensalidade já está aprovada. Aguarde o início desse ciclo antes de renovar novamente.",
      );
    const id = randomUUID();
    await db
      .prepare(
        `INSERT INTO customer_charges(id,shop_id,account_id,membership_id,external_reference,amount_cents,due_date,state,billing_type,environment,plan_snapshot)
      VALUES(?,?,?,?,?,?,?,'pending',?,'manual',?)`,
      )
      .run(
        id,
        shop.id,
        account.id,
        member.id,
        reference,
        plan.price_cents,
        today(),
        method,
        JSON.stringify(plan),
      );
    await db
      .prepare(
        "INSERT INTO manual_payment_requests(shop_id,account_id,request_key,charge_id) VALUES(?,?,?,?)",
      )
      .run(shop.id, account.id, body.request_key, id);
    return manualChargeDto(
      await db.prepare("SELECT * FROM customer_charges WHERE id=?").get(id),
    );
  }, `shop:${shop.id}`);
}
export async function manualPaymentDetails(slug, account, id) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  const row = await database()
    .prepare(
      "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND account_id=? AND environment='manual'",
    )
    .get(id, shop.id, account.id);
  if (!row) fail(404, "Pagamento não encontrado.");
  const settings = await manualSettings(shop),
    charge = manualChargeDto(row);
  const value = (row.amount_cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const message = `Olá, ${shop.name}! Sou ${account.name}. Estou enviando o comprovante de ${value} referente ${row.membership_id ? "à mensalidade do meu plano" : "ao meu atendimento"}. Referência: ${charge.reference}. Por favor, confira o recebimento.`;
  return {
    ...charge,
    pix: settings.pix_configured
      ? {
          type: settings.pix_type,
          key: settings.pix_key,
          holder: settings.pix_holder,
        }
      : null,
    whatsapp_url: /^\d{10,11}$/.test(settings.whatsapp)
      ? `https://wa.me/55${settings.whatsapp}?text=${encodeURIComponent(message)}`
      : null,
  };
}
export async function reportManualReceipt(slug, account, id) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  return transaction(async (db) => {
    const row = await db
      .prepare(
        "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND account_id=? AND environment='manual'",
      )
      .get(id, shop.id, account.id);
    if (!row) fail(404, "Pagamento não encontrado.");
    if (["paid", "review"].includes(row.state)) return manualChargeDto(row);
    if (
      !["pending", "rejected"].includes(row.state) ||
      row.billing_type !== "PIX_MANUAL"
    )
      fail(409, "Este pagamento não aceita envio de comprovante.");
    await db
      .prepare(
        "UPDATE customer_charges SET state='review',receipt_reported_at=?,review_note='' WHERE id=?",
      )
      .run(new Date().toISOString(), id);
    return manualChargeDto(
      await db.prepare("SELECT * FROM customer_charges WHERE id=?").get(id),
    );
  }, `shop:${shop.id}`);
}
export async function reviewManualPayment(user, id, body) {
  const shop = await businessShop(user, true);
  if (!["approve", "reject"].includes(body.action))
    fail(400, "Escolha aprovar ou recusar o pagamento.");
  const note = text(
    body.note || "",
    "o motivo da conferência",
    body.action === "reject" ? 3 : 0,
    300,
  );
  return transaction(async (db) => {
    const row = await db
      .prepare(
        "SELECT * FROM customer_charges WHERE id=? AND shop_id=? AND environment='manual'",
      )
      .get(id, shop.id);
    if (!row) fail(404, "Pagamento não encontrado.");
    if (row.state === "paid") {
      if (body.action === "approve") return manualChargeDto(row);
      fail(409, "Um pagamento confirmado não pode ser recusado.");
    }
    if (!["pending", "review", "rejected"].includes(row.state))
      fail(409, "Este pagamento não está disponível para conferência.");
    if (body.action === "approve" && body.confirm_received !== true)
      fail(400, "Confirme que conferiu o recebimento antes de aprovar.");
    if (row.appointment_id && body.action === "approve") {
      const appt = await db
        .prepare("SELECT * FROM appointments WHERE id=? AND shop_id=?")
        .get(row.appointment_id, shop.id);
      if (!appt || ["cancelled", "no_show"].includes(appt.status))
        fail(
          409,
          "Atendimento cancelado ou não realizado. Confira a devolução diretamente com o cliente.",
        );
      const finance = await appointmentFinance(db, appt.id, appt.total_cents);
      if (row.amount_cents !== finance.outstanding_cents)
        fail(
          409,
          "O valor do atendimento mudou. Atualize a forma de pagamento antes de confirmar.",
        );
    }
    const receivedMethod =
      body.action === "approve" && body.payment_method
        ? manualMethod(body.payment_method, { pix_configured: true })
        : row.billing_type;
    let from = null,
      until = null;
    if (row.membership_id && body.action === "approve") {
      const last = await db
        .prepare(
          "SELECT max(cycle_until) AS until FROM customer_charges WHERE membership_id=? AND shop_id=? AND state='paid'",
        )
        .get(row.membership_id, shop.id);
      from = last?.until && last.until > today() ? last.until : today();
      until = nextMonth(from);
      await db
        .prepare(
          "UPDATE customer_memberships SET state='active',snapshot=? WHERE id=? AND shop_id=?",
        )
        .run(row.plan_snapshot, row.membership_id, shop.id);
    }
    await db
      .prepare(
        "UPDATE customer_charges SET state=?,cycle_from=?,cycle_until=?,reviewed_at=?,reviewed_by=?,review_note=?,billing_type=? WHERE id=? AND shop_id=?",
      )
      .run(
        body.action === "approve" ? "paid" : "rejected",
        from,
        until,
        new Date().toISOString(),
        user.id,
        note,
        receivedMethod,
        id,
        shop.id,
      );
    if (row.appointment_id && body.action === "approve")
      await db
        .prepare(
          "UPDATE appointments SET payment_method=? WHERE id=? AND shop_id=?",
        )
        .run(receivedMethod, row.appointment_id, shop.id);
    await audit(db, user, `manual.${body.action} charge=${id}`);
    return manualChargeDto(
      await db.prepare("SELECT * FROM customer_charges WHERE id=?").get(id),
    );
  }, `shop:${shop.id}`);
}
export async function recordVisitPayment(user, id, body) {
  const shop = await businessShop(user, true);
  const method = manualMethod(body.payment_method, await manualSettings(shop));
  return transaction(async (db) => {
    const appt = await db
      .prepare("SELECT * FROM appointments WHERE id=? AND shop_id=?")
      .get(id, shop.id);
    if (!appt) fail(404, "Atendimento não encontrado.");
    if (["cancelled", "no_show"].includes(appt.status))
      fail(409, "Atendimento encerrado sem realização.");
    const link = await db
      .prepare(
        "SELECT account_id FROM customer_appointments WHERE appointment_id=?",
      )
      .get(id);
    const charge = await prepareVisit(db, shop, appt, method, link?.account_id);
    return reviewManualPayment(user, charge.id, { ...body, action: "approve" });
  }, `shop:${shop.id}`);
}
export async function manualFinance(user) {
  const shop = await businessShop(user),
    db = database();
  const rows = await db
    .prepare(
      `SELECT c.*,COALESCE(ac.name,cl.name) AS customer_name,a.starts_at,m.snapshot
    FROM customer_charges c LEFT JOIN customer_accounts ac ON ac.id=c.account_id AND ac.shop_id=c.shop_id
    LEFT JOIN appointments a ON a.id=c.appointment_id AND a.shop_id=c.shop_id LEFT JOIN clients cl ON cl.id=a.client_id
    LEFT JOIN customer_memberships m ON m.id=c.membership_id AND m.shop_id=c.shop_id
    WHERE c.shop_id=? ORDER BY c.created_at DESC LIMIT 300`,
    )
    .all(shop.id);
  const unpaid = await db
    .prepare(
      `SELECT a.id,a.starts_at,a.payment_method,cl.name AS customer_name,
      a.total_cents-CASE WHEN pc.state='paid' THEN COALESCE(f.plan_discount,0) ELSE 0 END
        -CASE WHEN pay.state='paid' THEN pay.amount_cents ELSE 0 END AS outstanding_cents
    FROM appointments a JOIN clients cl ON cl.id=a.client_id AND cl.shop_id=a.shop_id
    LEFT JOIN appointment_finance f ON f.appointment_id=a.id
    LEFT JOIN customer_charges pc ON pc.id=f.plan_charge_id AND pc.shop_id=a.shop_id
    LEFT JOIN customer_charges pay ON pay.appointment_id=a.id AND pay.shop_id=a.shop_id
    WHERE a.shop_id=? AND a.status NOT IN ('cancelled','no_show')
      AND a.total_cents-CASE WHEN pc.state='paid' THEN COALESCE(f.plan_discount,0) ELSE 0 END
        -CASE WHEN pay.state='paid' THEN pay.amount_cents ELSE 0 END > 0
    ORDER BY a.starts_at DESC LIMIT 300`,
    )
    .all(shop.id);
  const charges = rows.map((r) => ({
    ...manualChargeDto(r),
    customer_name: r.customer_name,
    starts_at: r.starts_at,
    plan_name: r.snapshot ? JSON.parse(r.snapshot).name : null,
  }));
  const remote = await db
    .prepare(
      "SELECT count(*) AS total FROM customer_memberships WHERE shop_id=? AND environment<>'manual' AND state IN ('creating','pending','active','uncertain')",
    )
    .get(shop.id);
  return {
    settings: await manualSettings(shop),
    charges,
    unpaid_visits: unpaid,
    legacy_subscriptions: remote.total,
  };
}
export async function endManualPlan(slug, account, id) {
  const shop = await customerShop(slug);
  account = await accountForShop(account, shop.id);
  return transaction(async (db) => {
    const member = await db
      .prepare(
        "SELECT id FROM customer_memberships WHERE id=? AND shop_id=? AND account_id=? AND environment='manual'",
      )
      .get(id, shop.id, account.id);
    if (!member) fail(404, "Plano não encontrado.");
    await db
      .prepare(
        "UPDATE customer_memberships SET state='cancelled' WHERE id=? AND shop_id=?",
      )
      .run(id, shop.id);
    await db
      .prepare(
        "UPDATE customer_charges SET state='cancelled',review_note='Solicitação encerrada pelo cliente. Combine qualquer devolução diretamente com a barbearia.' WHERE membership_id=? AND shop_id=? AND state IN ('pending','review','rejected')",
      )
      .run(id, shop.id);
    return { ok: true };
  }, `shop:${shop.id}`);
}
