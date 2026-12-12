import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import {
  registerCustomer,
  loginCustomer,
  claimBooking,
  customerVisits,
} from "../src/server/services/customer/accounts.mjs";
import {
  getCustomer,
  requireCustomer,
  customerCookie,
} from "../src/server/auth/customer-session.mjs";
import {
  saveCustomerPlan,
  membershipQuote,
  nextMonth,
} from "../src/server/services/customer/plans.mjs";
import {
  connectPayments,
  paymentConnection,
  subscribePlan,
  customerCharges,
  payAppointment,
  receiveAsaasEvent,
  cancelMembership,
  cancelShopCharge,
  chargePix,
} from "../src/server/services/customer/payments.mjs";
import { saveService } from "../src/server/services/business/services.mjs";
import { saveBarber } from "../src/server/services/business/barbers.mjs";
import {
  listAppointments,
  changeAppointmentStatus,
  saveAppointment,
} from "../src/server/services/business/appointments.mjs";
import {
  createPublicBooking,
  publicAvailability,
  publicReceipt,
} from "../src/server/services/public-booking.mjs";
import { localNow } from "../src/server/domain/schedule.mjs";
import {
  safeInvoiceUrl,
  chargeState,
  validAsaasId,
} from "../src/server/integrations/asaas.mjs";

test("cliente, planos e Asaas: contrato HTTP, histórico privado, cobrança e benefícios", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "agenbarber-customer-"));
  process.env.DATABASE_SCHEMA = testSchema(folder);
  process.env.INTEGRATION_ENCRYPTION_KEY = "ab".repeat(32);
  process.env.APP_URL = "http://127.0.0.1:3002";
  const originalFetch = globalThis.fetch,
    customers = [],
    payments = [],
    subscriptions = [];
  let paymentPosts = 0,
    paymentUpdates = 0,
    subscriptionPosts = 0,
    timeoutAfterPayment = false;
  const nextPaymentId = () =>
    payments.length % 2 === 0
      ? `pay_${payments.length % 10}_${String(payments.length + 1).padStart(14, "0")}`
      : `pay_${String(payments.length + 1).padStart(16, "0")}`;
  globalThis.fetch = async (url, options = {}) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://api-sandbox.asaas.com");
    assert.equal(
      options.headers.access_token,
      "synthetic-asaas-token-for-contract-tests",
    );
    const path = parsed.pathname.replace("/v3", ""),
      method = options.method || "GET",
      body = options.body ? JSON.parse(options.body) : {};
    let result;
    if (path === "/customers" && method === "GET")
      result = {
        data: parsed.searchParams.has("externalReference")
          ? customers.filter(
              (row) =>
                row.externalReference ===
                parsed.searchParams.get("externalReference"),
            )
          : customers.slice(0, 1),
      };
    else if (path === "/customers" && method === "POST") {
      result = { ...body, id: `cus_test${customers.length + 1}` };
      customers.push(result);
    } else if (path === "/subscriptions" && method === "POST") {
      subscriptionPosts++;
      result = {
        ...body,
        id: `sub_test${subscriptions.length + 1}`,
        status: "ACTIVE",
      };
      subscriptions.push(result);
      payments.push({
        id: nextPaymentId(),
        customer: body.customer,
        value: body.value,
        dueDate: body.nextDueDate,
        billingType: body.billingType,
        subscription: result.id,
        externalReference: body.externalReference,
        status: "PENDING",
        invoiceUrl: "https://sandbox.asaas.com/i/test",
      });
    } else if (path === "/subscriptions" && method === "GET")
      result = {
        data: subscriptions.filter(
          (row) =>
            row.externalReference ===
            parsed.searchParams.get("externalReference"),
        ),
      };
    else if (/^\/subscriptions\/sub_\w+\/payments$/.test(path))
      result = {
        data: payments.filter((row) => row.subscription === path.split("/")[2]),
      };
    else if (/^\/subscriptions\/sub_\w+$/.test(path)) {
      result = subscriptions.find((row) => row.id === path.split("/")[2]);
      if (method === "DELETE") {
        result.deleted = true;
        result.status = "INACTIVE";
      }
    } else if (path === "/payments" && method === "POST") {
      paymentPosts++;
      result = {
        ...body,
        id: nextPaymentId(),
        status: "PENDING",
        invoiceUrl: "https://sandbox.asaas.com/i/test",
      };
      payments.push(result);
      if (timeoutAfterPayment) {
        timeoutAfterPayment = false;
        throw new Error("synthetic timeout after committed charge");
      }
    } else if (path === "/payments" && method === "GET")
      result = {
        data: payments.filter(
          (row) =>
            row.externalReference ===
            parsed.searchParams.get("externalReference"),
        ),
      };
    else if (/^\/payments\/pay_\w+\/pixQrCode$/.test(path))
      result = {
        payload: "synthetic-pix-payload",
        encodedImage: Buffer.from("synthetic-image").toString("base64"),
        expirationDate: "2090-01-01 00:00:00",
      };
    else if (/^\/payments\/pay_\w+$/.test(path)) {
      result = payments.find((row) => row.id === path.split("/")[2]);
      if (method === "PUT") {
        paymentUpdates++;
        assert.equal(result.status, "PENDING");
        assert.equal(body.value, result.value);
        assert.equal(body.dueDate, result.dueDate);
        Object.assign(result, body);
      }
      if (method === "DELETE") result.deleted = true;
    } else throw new Error(`Unexpected provider call ${method} ${path}`);
    return Response.json(result ?? { errors: [{ description: "not found" }] }, {
      status: result ? 200 : 404,
    });
  };
  try {
    await setupAdmin({
      name: "Admin",
      email: "admin@test.example",
      password: "ClienteTeste1234",
    });
    for (const [name, email, shopName] of [
      ["Responsável", "owner@test.example", "Casa de Testes"],
      ["Outro", "other@test.example", "Outra Casa"],
    ])
      await registerShop({
        name,
        email,
        password: "ClienteTeste1234",
        shopName,
        phone: "11999990000",
      });
    const db = database(),
      owner = { id: 2, role: "owner" },
      other = { id: 3, role: "owner" };
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const slug = "casa-de-testes",
      otherSlug = "outra-casa",
      password = "ClienteTeste1234";
    const request = (token) =>
      new Request("http://internal", {
        headers: { cookie: customerCookie(token).split(";")[0] },
      });
    let account, second;
    await t.test(
      "cadastro e sessão do cliente são separados da gestão e da outra barbearia",
      async () => {
        const token = await registerCustomer(slug, {
          name: "Cliente de teste",
          email: "cliente@test.example",
          phone: "11977776666",
          password,
        });
        account = await getCustomer(request(token), slug);
        assert.equal(account.name, "Cliente de teste");
        assert.equal(account.password, undefined);
        assert.equal(await getCustomer(request(token), otherSlug), null);
        await assert.rejects(
          async () =>
            await requireCustomer(new Request("http://internal"), slug),
          (e) => e.status === 401,
        );
        assert.ok(
          await getCustomer(
            request(
              await loginCustomer(slug, {
                email: "CLIENTE@test.example",
                password,
              }),
            ),
            slug,
          ),
        );
        await assert.rejects(
          async () =>
            await loginCustomer(otherSlug, {
              email: "cliente@test.example",
              password,
            }),
          (e) => e.status === 401,
        );
        const secondToken = await registerCustomer(slug, {
          name: "Outra pessoa",
          email: "segunda@test.example",
          phone: "11977776667",
          password,
        });
        second = await getCustomer(request(secondToken), slug);
        // Simulate legacy duplicate phones without allowing new duplicates through signup.
        await db
          .prepare("UPDATE customer_accounts SET phone=? WHERE id=?")
          .run(account.phone, second.id);
      },
    );
    const hair = await saveService(owner, {
        name: "Corte",
        price_cents: 3000,
        duration: 30,
      }),
      extra = await saveService(owner, {
        name: "Barba",
        price_cents: 2000,
        duration: 30,
      });
    const barber = await saveBarber(owner, {
      name: "Profissional",
      working_days: [0, 1, 2, 3, 4, 5, 6],
      opens: "09:00",
      closes: "19:00",
      color: "#3659e3",
      all_services: true,
    });
    const today = localNow().slice(0, 10),
      nextDay = new Date(today + "T12:00:00Z");
    do {
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    } while (![1, 2, 3, 4].includes(nextDay.getUTCDay()));
    const allowedDay = nextDay.toISOString().slice(0, 10);
    const body = (time = "09:00", service_ids = [hair.id]) => ({
      name: "Ignorado",
      phone: "11911110000",
      date: allowedDay,
      time,
      barber_id: barber.id,
      service_ids,
      quoted_total_cents: service_ids.includes(extra.id) ? 5000 : 3000,
      quoted_duration: service_ids.includes(extra.id) ? 60 : 30,
      submission_key: randomUUID(),
    });
    let legacy;
    await t.test(
      "telefone igual não revela histórico e link importa apenas a própria reserva",
      async () => {
        legacy = await createPublicBooking(slug, {
          ...body("15:00"),
          name: "Visita anterior",
          phone: account.phone,
        });
        assert.deepEqual(await customerVisits(slug, account), []);
        await claimBooking(slug, account, legacy.token);
        assert.equal((await customerVisits(slug, account)).length, 1);
        assert.equal((await customerVisits(slug, second)).length, 0);
        await assert.rejects(
          async () => await claimBooking(slug, second, legacy.token),
          (e) => e.status === 409,
        );
        await assert.rejects(
          async () => await claimBooking(otherSlug, account, legacy.token),
          (e) => e.status === 401,
        );
      },
    );
    let plan;
    await t.test(
      "barbeiro configura preço, dias, serviços e usos com isolamento",
      async () => {
        plan = await saveCustomerPlan(
          owner,
          {
            name: "Essencial",
            price_cents: 14000,
            weekdays: [1, 2, 3, 4],
            service_ids: [hair.id],
            max_uses: 2,
          },
          undefined,
        );
        assert.equal(plan.price_cents, 14000);
        assert.equal(plan.max_uses, 2);
        await assert.rejects(
          async () => await saveCustomerPlan(other, { ...plan }, plan.id),
          (e) => e.status === 404,
        );
        await assert.rejects(
          async () =>
            await saveCustomerPlan(owner, { ...plan, weekdays: [] }, plan.id),
          (e) => e.status === 400,
        );
        assert.equal(nextMonth("2027-01-31"), "2027-02-28");
        assert.equal(nextMonth("2028-01-31"), "2028-02-29");
      },
    );
    let webhook, member, cycle;
    await t.test(
      "conexão valida a chave e guarda o segredo criptografado",
      async () => {
        await connectPayments(owner, {
          environment: "sandbox",
          api_key: "synthetic-asaas-token-for-contract-tests",
        });
        const info = await paymentConnection(owner);
        webhook = info.webhook_token;
        assert.ok(webhook.length >= 32);
        assert.equal(info.api_key, undefined);
        assert.ok(
          !JSON.stringify(
            await db.prepare("SELECT * FROM shop_payment_connections").get(),
          ).includes("synthetic-asaas-token"),
        );
      },
    );
    await t.test(
      "assinatura exige consentimento e preço correto, sem liberar benefício antes do pagamento",
      async () => {
        const input = {
          plan_id: plan.id,
          quoted_price_cents: 14000,
          billing_type: "PIX",
          cpf: "52998224725",
          authorize_recurring: true,
        };
        await assert.rejects(
          async () =>
            await subscribePlan(slug, account, {
              ...input,
              authorize_recurring: false,
            }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          async () =>
            await subscribePlan(slug, account, {
              ...input,
              quoted_price_cents: 1,
            }),
          (e) => e.status === 409,
        );
        const result = await subscribePlan(slug, account, input);
        member = await db
          .prepare("SELECT * FROM customer_memberships WHERE id=?")
          .get(result.id);
        cycle = (await customerCharges(slug, account)).find(
          (charge) => charge.membership_id === member.id,
        );
        assert.equal(cycle.amount_cents, 14000);
        assert.equal(cycle.state, "pending");
        assert.equal(
          await membershipQuote(account.shop_id, account, allowedDay, [hair]),
          null,
        );
        await subscribePlan(slug, account, input);
        assert.equal(subscriptionPosts, 1);
      },
    );
    await t.test(
      "webhook valida token e consulta o estado real sem confiar no payload",
      async () => {
        const payment = payments.find(
          (row) => row.subscription === member.provider_id,
        );
        await assert.rejects(
          async () =>
            await receiveAsaasEvent(slug, "token-incorreto", {
              id: "evt_wrong",
              event: "PAYMENT_RECEIVED",
              payment,
            }),
          (e) => e.status === 401,
        );
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_forged",
          event: "PAYMENT_RECEIVED",
          payment: { ...payment, status: "RECEIVED" },
        });
        assert.equal(
          (await customerCharges(slug, account)).find(
            (row) => row.id === cycle.id,
          ).state,
          "pending",
        );
        payment.status = "RECEIVED";
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_paid",
          event: "PAYMENT_RECEIVED",
          payment,
        });
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_paid",
          event: "PAYMENT_RECEIVED",
          payment,
        });
        assert.equal(
          (await customerCharges(slug, account)).find(
            (row) => row.id === cycle.id,
          ).state,
          "paid",
        );
        assert.equal(
          (
            await db
              .prepare(
                "SELECT count(*) AS count FROM customer_charges WHERE membership_id=?",
              )
              .get(member.id)
          ).count,
          1,
        );
        assert.equal(
          (await membershipQuote(account.shop_id, account, allowedDay, [hair]))
            .discount_cents,
          3000,
        );
      },
    );
    let firstVisit;
    await t.test(
      "reserva usa os dados da conta, cobre serviços do plano e cobra apenas extras",
      async () => {
        const quote = await publicAvailability(
          slug,
          {
            date: allowedDay,
            barber_id: barber.id,
            service_ids: [hair.id, extra.id].join(","),
          },
          account,
        );
        assert.equal(quote.benefit.discount_cents, 3000);
        const receipt = await createPublicBooking(
          slug,
          {
            ...body("09:00", [hair.id, extra.id]),
            use_plan: true,
            quoted_due_cents: 2000,
          },
          account,
        );
        const saved = await publicReceipt(slug, receipt.token);
        assert.equal(saved.public_name, account.name);
        assert.equal(saved.outstanding_cents, 2000);
        assert.equal(saved.plan_discount_cents, 3000);
        firstVisit = (await customerVisits(slug, account)).find((visit) =>
          visit.starts_at.endsWith("09:00"),
        );
        assert.equal(firstVisit.plan_name, "Essencial");
        assert.equal((await customerVisits(slug, second)).length, 0);
        assert.ok(
          (await listAppointments(owner, { date: today })).upcoming.some(
            (visit) => visit.id === firstVisit.id,
          ),
        );
      },
    );
    await t.test(
      "limite é reservado atomicamente e cancelamento devolve uma visita",
      async () => {
        await createPublicBooking(
          slug,
          { ...body("10:00"), use_plan: true, quoted_due_cents: 0 },
          account,
        );
        const before = (
          await db.prepare("SELECT count(*) AS count FROM appointments").get()
        ).count;
        await assert.rejects(
          async () =>
            await createPublicBooking(
              slug,
              { ...body("11:00"), use_plan: true, quoted_due_cents: 0 },
              account,
            ),
          (e) => e.status === 409,
        );
        assert.equal(
          (await db.prepare("SELECT count(*) AS count FROM appointments").get())
            .count,
          before,
        );
        const otherVisit = (
          await listAppointments(owner, {
            date: allowedDay,
          })
        ).appointments.find((row) => row.starts_at.endsWith("10:00"));
        await changeAppointmentStatus(owner, otherVisit.id, {
          status: "cancelled",
          version: otherVisit.version,
        });
        assert.equal(
          (await membershipQuote(account.shop_id, account, allowedDay, [hair]))
            .remaining,
          1,
        );
        const friday = new Date(allowedDay + "T12:00:00Z");
        while (friday.getUTCDay() !== 5)
          friday.setUTCDate(friday.getUTCDate() + 1);
        assert.equal(
          await membershipQuote(
            account.shop_id,
            account,
            friday.toISOString().slice(0, 10),
            [hair],
          ),
          null,
        );
      },
    );
    await t.test(
      "reagendamento respeita os dias do plano e não consome outra visita",
      async () => {
        const original = (
          await listAppointments(owner, {
            date: allowedDay,
          })
        ).appointments.find((row) => row.id === firstVisit.id);
        const friday = new Date(allowedDay + "T12:00:00Z");
        while (friday.getUTCDay() !== 5)
          friday.setUTCDate(friday.getUTCDate() + 1);
        await assert.rejects(
          async () =>
            await saveAppointment(
              owner,
              {
                client_id: original.client_id,
                barber_id: original.barber_id,
                service_ids: [hair.id, extra.id],
                date: friday.toISOString().slice(0, 10),
                time: "09:00",
                version: original.version,
              },
              original.id,
            ),
          (e) => e.status === 409,
        );
        assert.equal(
          (
            await listAppointments(owner, { date: allowedDay })
          ).appointments.find((row) => row.id === firstVisit.id).starts_at,
          original.starts_at,
        );
        await saveAppointment(
          owner,
          {
            client_id: original.client_id,
            barber_id: original.barber_id,
            service_ids: [hair.id, extra.id],
            date: allowedDay,
            time: "09:15",
            version: original.version,
          },
          original.id,
        );
        assert.equal(
          (await membershipQuote(account.shop_id, account, allowedDay, [hair]))
            .remaining,
          1,
        );
      },
    );
    await t.test(
      "pagamento de extras usa o valor do servidor e um timeout não duplica a cobrança",
      async () => {
        timeoutAfterPayment = true;
        await assert.rejects(
          async () =>
            await payAppointment(slug, account, {
              appointment_id: firstVisit.id,
              billing_type: "PIX",
              cpf: "52998224725",
              amount_cents: 1,
            }),
          (e) => e.status === 502,
        );
        assert.equal(paymentPosts, 1);
        const charge = await payAppointment(slug, account, {
          appointment_id: firstVisit.id,
          billing_type: "PIX",
          cpf: "52998224725",
        });
        assert.equal(charge.amount_cents, 2000);
        assert.equal(paymentPosts, 1);
        const qr = await chargePix(slug, account, charge.id);
        assert.equal(qr.payload, "synthetic-pix-payload");
        await assert.rejects(
          async () => await chargePix(slug, second, charge.id),
          (e) => e.status === 404,
        );
        const storedCharge = await db
          .prepare("SELECT provider_id FROM customer_charges WHERE id=?")
          .get(charge.id);
        const payment = payments.find(
          (row) => row.id === storedCharge.provider_id,
        );
        payment.status = "RECEIVED";
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_extras",
          event: "PAYMENT_RECEIVED",
          payment,
        });
        assert.equal(
          (await customerVisits(slug, account)).find(
            (row) => row.id === firstVisit.id,
          ).outstanding_cents,
          0,
        );
      },
    );
    await t.test(
      "cartão gera fatura com identificador novo e confirma apenas após retorno oficial",
      async () => {
        // Independent payment scenarios must not consume the earlier booking rate-limit fixture.
        await db.prepare("DELETE FROM booking_limits").run();
        await createPublicBooking(
          slug,
          { ...body("16:00"), quoted_due_cents: 3000 },
          account,
        );
        const visit = (await customerVisits(slug, account)).find((row) =>
          row.starts_at.endsWith("16:00"),
        );
        const previousPosts = paymentPosts;
        const charge = await payAppointment(slug, account, {
          appointment_id: visit.id,
          billing_type: "CREDIT_CARD",
          cpf: "52998224725",
        });
        assert.equal(charge.billing_type, "CREDIT_CARD");
        assert.equal(charge.state, "pending");
        assert.ok(charge.invoice_url);
        const stored = await db
          .prepare("SELECT provider_id FROM customer_charges WHERE id=?")
          .get(charge.id);
        const payment = payments.find((row) => row.id === stored.provider_id);
        await payAppointment(slug, account, {
          appointment_id: visit.id,
          billing_type: "CREDIT_CARD",
          cpf: "52998224725",
        });
        assert.equal(paymentPosts, previousPosts + 1);
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_card_pending",
          event: "PAYMENT_CONFIRMED",
          payment: { ...payment, status: "CONFIRMED" },
        });
        assert.equal(
          (await customerCharges(slug, account)).find(
            (row) => row.id === charge.id,
          ).state,
          "pending",
        );
        payment.status = "CONFIRMED";
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_card_confirmed",
          event: "PAYMENT_CONFIRMED",
          payment,
        });
        assert.equal(
          (await customerCharges(slug, account)).find(
            (row) => row.id === charge.id,
          ).state,
          "paid",
        );
        assert.equal(
          (await customerVisits(slug, account)).find(
            (row) => row.id === visit.id,
          ).outstanding_cents,
          0,
        );
        await assert.rejects(
          async () => chargePix(slug, account, charge.id),
          (error) => error.status === 409,
        );
      },
    );
    await t.test(
      "troca de Pix para cartão atualiza a mesma cobrança pendente e preserva pagamentos confirmados",
      async () => {
        await createPublicBooking(
          slug,
          { ...body("17:00"), quoted_due_cents: 3000 },
          account,
        );
        const visit = (await customerVisits(slug, account)).find((row) =>
          row.starts_at.endsWith("17:00"),
        );
        const input = {
          appointment_id: visit.id,
          billing_type: "PIX",
          cpf: "52998224725",
        };
        const pix = await payAppointment(slug, account, input);
        const stored = await db
          .prepare("SELECT provider_id FROM customer_charges WHERE id=?")
          .get(pix.id);
        const previousPosts = paymentPosts,
          previousUpdates = paymentUpdates;
        const card = await payAppointment(slug, account, {
          ...input,
          billing_type: "CREDIT_CARD",
        });
        assert.equal(card.id, pix.id);
        assert.equal(card.billing_type, "CREDIT_CARD");
        assert.equal(paymentPosts, previousPosts);
        assert.equal(paymentUpdates, previousUpdates + 1);
        assert.equal(
          (
            await db
              .prepare("SELECT provider_id FROM customer_charges WHERE id=?")
              .get(pix.id)
          ).provider_id,
          stored.provider_id,
        );
        await assert.rejects(
          async () => chargePix(slug, account, pix.id),
          (error) => error.status === 409,
        );
        const payment = payments.find((row) => row.id === stored.provider_id);
        payment.status = "CONFIRMED";
        const paid = await payAppointment(slug, account, input);
        assert.equal(paid.state, "paid");
        assert.equal(paymentUpdates, previousUpdates + 1);
        assert.equal(paymentPosts, previousPosts);
      },
    );
    await t.test(
      "cancelamento de atendimento exige conciliar a cobrança e não estorna valores pagos",
      async () => {
        const reservation = await createPublicBooking(
          slug,
          { ...body("13:00"), quoted_due_cents: 3000 },
          account,
        );
        const visit = (await customerVisits(slug, account)).find((row) =>
          row.starts_at.endsWith("13:00"),
        );
        const charge = await payAppointment(slug, account, {
          appointment_id: visit.id,
          billing_type: "PIX",
          cpf: "52998224725",
        });
        await assert.rejects(
          async () =>
            await changeAppointmentStatus(owner, visit.id, {
              status: "cancelled",
              version: 1,
            }),
          (error) => error.status === 409,
        );
        assert.equal(
          (await cancelShopCharge(owner, charge.id)).state,
          "cancelled",
        );
        await changeAppointmentStatus(owner, visit.id, {
          status: "cancelled",
          version: 1,
        });
        const paid = (await customerCharges(slug, account)).find(
          (row) => row.appointment_id === firstVisit.id,
        );
        await assert.rejects(
          async () => await cancelShopCharge(owner, paid.id),
          (error) => error.status === 409,
        );
      },
    );
    await t.test(
      "edições não alteram contratos e cancelamento interrompe a recorrência preservando o ciclo pago",
      async () => {
        await saveCustomerPlan(
          owner,
          {
            ...plan,
            price_cents: 15000,
            weekdays: [5, 6, 0, 1, 2],
            max_uses: null,
          },
          plan.id,
        );
        assert.equal(
          JSON.parse(
            (
              await db
                .prepare("SELECT snapshot FROM customer_memberships WHERE id=?")
                .get(member.id)
            ).snapshot,
          ).price_cents,
          14000,
        );
        await cancelMembership(slug, account, member.id);
        assert.equal(
          (
            await db
              .prepare("SELECT state FROM customer_memberships WHERE id=?")
              .get(member.id)
          ).state,
          "cancelled",
        );
        assert.ok(
          await membershipQuote(account.shop_id, account, allowedDay, [hair]),
        );
      },
    );
    await t.test(
      "estorno remove benefícios e um evento antigo não restaura o pagamento",
      async () => {
        const payment = payments.find(
          (row) => row.subscription === member.provider_id,
        );
        payment.status = "REFUNDED";
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_refund",
          event: "PAYMENT_REFUNDED",
          payment,
        });
        assert.equal(
          await membershipQuote(account.shop_id, account, allowedDay, [hair]),
          null,
        );
        await receiveAsaasEvent(slug, webhook, {
          id: "evt_old_paid",
          event: "PAYMENT_RECEIVED",
          payment: { ...payment, status: "RECEIVED" },
        });
        assert.equal(
          (await customerCharges(slug, account)).find(
            (row) => row.id === cycle.id,
          ).state,
          "refunded",
        );
      },
    );
    await t.test(
      "valida URLs de pagamento e confirmação cautelar do Pix",
      () => {
        assert.equal(
          safeInvoiceUrl("https://asaas.com.evil.example/i/test", "production"),
          null,
        );
        assert.equal(safeInvoiceUrl("javascript:alert(1)", "production"), null);
        assert.equal(
          chargeState({ status: "CONFIRMED", billingType: "PIX" }),
          "pending",
        );
        assert.equal(
          chargeState({ status: "CONFIRMED", billingType: "CREDIT_CARD" }),
          "paid",
        );
      },
    );
    assert.equal(
      chargeState({ status: "PENDING", deleted: true, billingType: "PIX" }),
      "cancelled",
    );
    assert.equal(
      chargeState({ status: "RECEIVED", deleted: true, billingType: "PIX" }),
      "paid",
    );
  } finally {
    globalThis.fetch = originalFetch;
    await globalThis.__agenbarberDatabase?.close();
    globalThis.__agenbarberDatabase = undefined;
    rmSync(folder, { recursive: true, force: true });
  }
});

test("identificadores Asaas aceitam formatos antigos e novos sem permitir alterar a rota", () => {
  for (const id of [
    "pay_a1B2c3D4e5F6g7H8",
    "pay_1_a1B2c3D4e5F6g7",
    "opaque-resource_123",
    "cus_test_1",
    "sub_test_1",
  ])
    assert.equal(validAsaasId(id), true);
  for (const id of [
    undefined,
    null,
    123,
    "",
    "../payments",
    "pay_test/other",
    "pay_test?x=1",
    "pay_test#x",
    "pay_%2F",
    "pay_\n",
    "a".repeat(201),
  ])
    assert.equal(validAsaasId(id), false);
});
