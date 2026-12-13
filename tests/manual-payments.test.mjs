import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../src/server/database/connection.mjs";
import { registerShop } from "../src/server/services/accounts.mjs";
import { registerCustomer } from "../src/server/services/customer/accounts.mjs";
import { saveService } from "../src/server/services/business/services.mjs";
import { saveBarber } from "../src/server/services/business/barbers.mjs";
import {
  saveCustomerPlan,
  membershipQuote,
  nextMonth,
} from "../src/server/services/customer/plans.mjs";
import {
  createPublicBooking,
  publicReceipt,
  publicCatalog,
} from "../src/server/services/public-booking.mjs";
import { changeAppointmentStatus } from "../src/server/services/business/appointments.mjs";
import { appointmentFinance } from "../src/server/services/customer/appointment-finance.mjs";
import {
  saveManualSettings,
  requestManualPlan,
  requestAppointmentPayment,
  manualPaymentDetails,
  reportManualReceipt,
  reviewManualPayment,
  manualFinance,
  endManualPlan,
  recordVisitPayment,
} from "../src/server/services/customer/manual-payments.mjs";
import {
  customerReminders,
  handleCustomerReminder,
} from "../src/server/services/business/customer-reminders.mjs";
import { localNow } from "../src/server/domain/schedule.mjs";

test("pagamentos manuais: conferência, renovação, isolamento e lembretes", async (t) => {
  process.env.DATABASE_SCHEMA = testSchema("manual-" + randomUUID());
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw Error("Manual workflow must not call a provider");
  };
  try {
    for (const [i, name] of ["Casa Manual", "Outra Casa Manual"].entries())
      await registerShop({
        name: "Responsável " + i,
        email: "manual" + i + "@example.test",
        password: "SomenteTeste1234",
        shopName: name,
        phone: "47999990001",
      });
    const db = database(),
      owner = { id: 1, role: "owner" },
      other = { id: 2, role: "owner" },
      slug = "casa-manual";
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    await registerCustomer(slug, {
      name: "Cliente manual",
      email: "cliente@example.test",
      phone: "47988880001",
      password: "SomenteTeste1234",
    });
    const account = await db
      .prepare("SELECT id FROM customer_accounts WHERE email=?")
      .get("cliente@example.test");
    const service = await saveService(owner, {
      name: "Corte",
      price_cents: 3000,
      duration: 30,
      category: "Cabelo",
    });
    const barber = await saveBarber(owner, {
      name: "Rafael",
      phone: "",
      working_days: [0, 1, 2, 3, 4, 5, 6],
      opens: "09:00",
      closes: "19:00",
      all_services: true,
      service_ids: [],
    });
    const settings = {
      pix_type: "EMAIL",
      pix_key: "pix@example.test",
      pix_holder: "Casa Manual",
      whatsapp: "(47) 99999-0001",
      return_days: 15,
      expiry_days: 3,
      return_enabled: true,
    };
    await saveManualSettings(owner, settings);
    const offer = {
      name: "Cuidado mensal",
      price_cents: 14000,
      description: "Seu corte",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      service_ids: [service.id],
      max_uses: 1,
    };
    const plan = await saveCustomerPlan(owner, offer);
    const shift = (date, n) => {
      const d = new Date(date + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const bookingDate = shift(localNow().slice(0, 10), 2);
    const beforeReturn = shift(bookingDate, 14) + "T12:00",
      returnDate = shift(bookingDate, 15) + "T12:00";
    const request = {
      plan_id: plan.id,
      quoted_price_cents: 14000,
      payment_method: "PIX_MANUAL",
      request_key: randomUUID(),
    };
    let charge, renewal, receipt, visitId;
    await t.test(
      "Pix e valores são configurados por barbearia, sem API",
      async () => {
        assert.equal((await publicCatalog(slug)).shop.pix_configured, true);
        assert.equal(
          (await publicCatalog("outra-casa-manual")).shop.pix_configured,
          false,
        );
        await assert.rejects(
          () => saveManualSettings(owner, { ...settings, whatsapp: "123" }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          () =>
            requestManualPlan(slug, account, {
              ...request,
              quoted_price_cents: 1,
            }),
          (e) => e.status === 409,
        );
        await assert.rejects(
          () =>
            requestManualPlan(slug, account, {
              ...request,
              payment_method: "CREDIT_CARD",
            }),
          (e) => e.status === 400,
        );
      },
    );
    await t.test(
      "solicitar e informar comprovante não liberam benefícios",
      async () => {
        const duplicates = await Promise.all([
          requestManualPlan(slug, account, request),
          requestManualPlan(slug, account, request),
        ]);
        assert.equal(duplicates[0].id, duplicates[1].id);
        charge = duplicates[0];
        assert.equal(charge.state, "pending");
        assert.equal(charge.environment, "manual");
        assert.equal(
          await membershipQuote(1, account, localNow().slice(0, 10), [service]),
          null,
        );
        assert.equal(
          (await reportManualReceipt(slug, account, charge.id)).state,
          "review",
        );
        assert.equal(
          (await reportManualReceipt(slug, account, charge.id)).state,
          "review",
        );
        assert.equal(
          await membershipQuote(1, account, localNow().slice(0, 10), [service]),
          null,
        );
        const details = await manualPaymentDetails(slug, account, charge.id);
        assert.equal(details.pix.key, settings.pix_key);
        assert.ok(
          new URL(details.whatsapp_url).searchParams
            .get("text")
            .includes(details.reference),
        );
      },
    );
    await t.test(
      "somente responsável da barbearia aprova após conferir",
      async () => {
        await assert.rejects(
          () =>
            reviewManualPayment(other, charge.id, {
              action: "approve",
              confirm_received: true,
            }),
          (e) => e.status === 404,
        );
        await assert.rejects(
          () =>
            reviewManualPayment(
              { id: account.id, role: "customer" },
              charge.id,
              { action: "approve", confirm_received: true },
            ),
          (e) => e.status === 403,
        );
        await assert.rejects(
          () => manualPaymentDetails("outra-casa-manual", account, charge.id),
          (e) => e.status === 401,
        );
        await assert.rejects(
          () => reviewManualPayment(owner, charge.id, { action: "approve" }),
          (e) => e.status === 400,
        );
        charge = await reviewManualPayment(owner, charge.id, {
          action: "approve",
          confirm_received: true,
        });
        const date = localNow().slice(0, 10);
        assert.equal(charge.cycle_from, date);
        assert.equal(charge.cycle_until, nextMonth(date));
        assert.equal(
          (await membershipQuote(1, account, date, [service])).discount_cents,
          3000,
        );
      },
    );
    await t.test(
      "aprovação e reenvio da solicitação são idempotentes",
      async () => {
        assert.deepEqual(
          await reviewManualPayment(owner, charge.id, {
            action: "approve",
            confirm_received: true,
          }),
          charge,
        );
        assert.equal(
          (await requestManualPlan(slug, account, request)).id,
          charge.id,
        );
        assert.equal(
          (await db.prepare("SELECT count(*) AS n FROM customer_charges").get())
            .n,
          1,
        );
      },
    );
    await t.test(
      "renovação antecipada preserva os dias e as condições do ciclo anterior",
      async () => {
        await saveCustomerPlan(
          owner,
          { ...offer, price_cents: 15000, max_uses: 2 },
          plan.id,
        );
        renewal = await requestManualPlan(slug, account, {
          ...request,
          quoted_price_cents: 15000,
          request_key: randomUUID(),
        });
        const rejected = await reviewManualPayment(owner, renewal.id, {
          action: "reject",
          note: "Confira o valor recebido.",
        });
        assert.equal(rejected.state, "rejected");
        const retryKey = randomUUID();
        assert.equal(
          (
            await requestManualPlan(slug, account, {
              ...request,
              quoted_price_cents: 15000,
              request_key: retryKey,
            })
          ).id,
          renewal.id,
        );
        renewal = await reviewManualPayment(owner, renewal.id, {
          action: "approve",
          confirm_received: true,
        });
        assert.equal(renewal.cycle_from, charge.cycle_until);
        assert.equal(renewal.cycle_until, nextMonth(charge.cycle_until));
        assert.equal(
          (
            await requestManualPlan(slug, account, {
              ...request,
              quoted_price_cents: 15000,
              request_key: retryKey,
            })
          ).id,
          renewal.id,
        );
        assert.equal(
          (await membershipQuote(1, account, charge.cycle_from, [service]))
            .remaining,
          1,
        );
        assert.equal(
          (await membershipQuote(1, account, renewal.cycle_from, [service]))
            .remaining,
          2,
        );
        await assert.rejects(
          () =>
            requestManualPlan(slug, account, {
              ...request,
              quoted_price_cents: 15000,
              request_key: randomUUID(),
            }),
          (e) => e.status === 409,
        );
      },
    );
    await t.test(
      "agendamento mostra a forma escolhida e mantém pagamento separado do status",
      async () => {
        receipt = await createPublicBooking(
          slug,
          {
            name: "Cliente manual",
            phone: "47988880001",
            service_ids: [service.id],
            barber_id: barber.id,
            date: bookingDate,
            time: "10:00",
            quoted_total_cents: 3000,
            quoted_duration: 30,
            quoted_due_cents: 3000,
            payment_method: "PIX_MANUAL",
            submission_key: randomUUID(),
          },
          account,
        );
        const confirmation = await publicReceipt(slug, receipt.token);
        assert.equal(confirmation.payment_method, "PIX_MANUAL");
        assert.equal(confirmation.outstanding_cents, 3000);
        visitId = (await db.prepare("SELECT id FROM appointments").get()).id;
        const payment = await requestAppointmentPayment(slug, account, {
          appointment_id: visitId,
          payment_method: "PIX_MANUAL",
        });
        assert.equal(
          (await reportManualReceipt(slug, account, payment.id)).state,
          "review",
        );
        assert.equal(
          (await appointmentFinance(db, visitId, 3000)).outstanding_cents,
          3000,
        );
        await reviewManualPayment(owner, payment.id, {
          action: "approve",
          confirm_received: true,
        });
        assert.equal(
          (await publicReceipt(slug, receipt.token)).payment_status,
          "paid",
        );
        assert.equal(
          (
            await db
              .prepare("SELECT status FROM appointments WHERE id=?")
              .get(visitId)
          ).status,
          "scheduled",
        );
      },
    );
    await t.test(
      "cancelamento de horário encerra solicitação manual e preserva histórico",
      async () => {
        const result = await createPublicBooking(
          slug,
          {
            name: "Cliente manual",
            phone: "47988880001",
            service_ids: [service.id],
            barber_id: barber.id,
            date: bookingDate,
            time: "11:00",
            quoted_total_cents: 3000,
            quoted_duration: 30,
            quoted_due_cents: 3000,
            payment_method: "CARD_AT_SHOP",
            submission_key: randomUUID(),
          },
          account,
        );
        const row = await db
          .prepare("SELECT id FROM appointments WHERE starts_at LIKE '%T11:00'")
          .get();
        await changeAppointmentStatus(owner, row.id, {
          status: "cancelled",
          version: 1,
        });
        assert.equal(
          (await publicReceipt(slug, result.token)).status,
          "cancelled",
        );
        assert.equal(
          (
            await db
              .prepare(
                "SELECT state FROM customer_charges WHERE appointment_id=?",
              )
              .get(row.id)
          ).state,
          "cancelled",
        );
        await assert.rejects(
          () =>
            recordVisitPayment(owner, row.id, {
              payment_method: "CASH",
              confirm_received: true,
            }),
          (e) => e.status === 409,
        );
      },
    );
    await t.test(
      "lembrete de retorno depende da última visita concluída e do prazo configurado",
      async () => {
        assert.equal(
          (await customerReminders(owner, beforeReturn)).items.filter(
            (i) => i.kind === "return",
          ).length,
          0,
        );
        await changeAppointmentStatus(owner, visitId, {
          status: "in_progress",
          version: 1,
        });
        await changeAppointmentStatus(owner, visitId, {
          status: "completed",
          version: 2,
        });
        assert.equal(
          (await customerReminders(owner, beforeReturn)).items.filter(
            (i) => i.kind === "return",
          ).length,
          0,
        );
        const due = await customerReminders(owner, returnDate);
        const reminder = due.items.find((i) => i.kind === "return");
        assert.ok(reminder);
        assert.ok(reminder.whatsapp_url);
        await handleCustomerReminder(
          owner,
          { fingerprint: reminder.fingerprint, status: "sent" },
          returnDate,
        );
        assert.equal(
          (await customerReminders(owner, returnDate)).items.find(
            (i) => i.fingerprint === reminder.fingerprint,
          ).reminder_status,
          "sent",
        );
        await assert.rejects(
          () =>
            handleCustomerReminder(
              other,
              { fingerprint: reminder.fingerprint, status: "sent" },
              returnDate,
            ),
          (e) => e.status === 409,
        );
        await createPublicBooking(
          slug,
          {
            name: "Cliente manual",
            phone: "47988880001",
            service_ids: [service.id],
            barber_id: barber.id,
            date: shift(bookingDate, 16),
            time: "10:00",
            quoted_total_cents: 3000,
            quoted_duration: 30,
            quoted_due_cents: 3000,
            payment_method: "CASH",
            submission_key: randomUUID(),
          },
          account,
        );
        assert.equal(
          (await customerReminders(owner, returnDate)).items.filter(
            (i) => i.kind === "return",
          ).length,
          0,
        );
      },
    );
    await t.test(
      "renovação paga retira aviso de vencimento antigo; encerramento preserva período pago",
      async () => {
        const expired = await customerReminders(
          owner,
          charge.cycle_until + "T12:00",
        );
        assert.equal(
          expired.items.filter((i) => i.kind === "expiry").length,
          0,
        );
        assert.ok(
          (
            await customerReminders(owner, renewal.cycle_until + "T12:00")
          ).items.some((i) => i.kind === "expiry" && i.expired),
        );
        await endManualPlan(slug, account, charge.membership_id);
        assert.equal(
          (await membershipQuote(1, account, charge.cycle_from, [service]))
            .discount_cents,
          3000,
        );
        assert.equal((await manualFinance(other)).charges.length, 0);
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
