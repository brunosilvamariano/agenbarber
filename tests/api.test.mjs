import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

test("cadastro, isolamento, Pix manual, aprovação única e renovação", async () => {
  const dir = mkdtempSync(join(tmpdir(), "barberia-test-"));
  const port = 32000 + Math.floor(Math.random() * 10000);
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        DATABASE_URL_POOLED: "",
        PORT: String(port),
        DATABASE_SCHEMA: testSchema(dir),
        DATABASE_AUTO_MIGRATE: "true",
        COOKIE_SECURE: "false",
        APP_URL: `http://127.0.0.1:${port}`,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  const base = `http://127.0.0.1:${port}/api`;
  async function request(
    path,
    method = "GET",
    body,
    cookie,
    origin = new URL(base).origin,
  ) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      status: response.status,
      data: await response.json(),
      cookie: response.headers.get("set-cookie")?.split(";")[0],
    };
  }
  async function assertRedirect(response, destination) {
    if (response.headers.has("location")) {
      assert.equal(response.headers.get("location"), destination);
    } else {
      // After streaming begins, Next sends its redirect action in the RSC stream.
      const html = await response.text();
      assert.ok(
        html.includes(`NEXT_REDIRECT;replace;${destination};307;`) ||
          (html.includes('http-equiv="refresh"') &&
            html.includes(`url=${destination}`)),
        `Expected a Next.js redirect to ${destination}`,
      );
    }
  }
  try {
    let started = false;
    for (let i = 0; i < 200; i++) {
      try {
        await request("/public");
        started = true;
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.ok(started, output);
    assert.equal(
      (await request("/login", "POST", {}, undefined, "https://outro.example"))
        .status,
      403,
    );
    const admin = {
      name: "Administrador teste",
      email: "admin@example.test",
      password: "SenhaTesteForte123",
    };
    assert.equal((await request("/setup", "POST", admin)).status, 200);
    assert.equal((await request("/setup", "POST", admin)).status, 409);
    assert.equal((await request("/admin")).status, 401);
    const adminSession = (await request("/login", "POST", admin)).cookie;
    assert.ok(adminSession);
    assert.equal(
      (
        await request(
          "/settings",
          "PUT",
          {
            pixKey: "teste@example.test",
            pixName: "Teste",
            pixBank: "Banco de teste",
          },
          adminSession,
        )
      ).status,
      200,
    );
    const owner = {
      name: "João Teste",
      email: "owner@example.test",
      password: "SenhaTesteForte123",
      shopName: "Barbearia de teste",
      phone: "11999999999",
      logo: `data:image/png;base64,${(
        await sharp({
          create: {
            width: 900,
            height: 300,
            channels: 3,
            background: "#3659e3",
          },
        })
          .png()
          .toBuffer()
      ).toString("base64")}`,
    };
    assert.equal((await request("/register", "POST", owner)).status, 200);
    const ownerSession = (await request("/login", "POST", owner)).cookie;
    const logoResponse = await fetch(base + "/business/profile/logo", {
      headers: { cookie: ownerSession },
    });
    assert.equal(logoResponse.status, 200);
    assert.equal(logoResponse.headers.get("content-type"), "image/webp");
    const logoMetadata = await sharp(
      Buffer.from(await logoResponse.arrayBuffer()),
    ).metadata();
    assert.equal(logoMetadata.width, 512);
    assert.equal(logoMetadata.height, 512);
    assert.equal((await request("/business/profile/logo")).status, 401);
    assert.equal(
      (await request("/business/profile/logo", "GET", undefined, adminSession))
        .status,
      403,
    );
    assert.equal(
      (
        await request(
          "/business/profile",
          "PUT",
          { name: owner.shopName, phone: owner.phone },
          ownerSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await request(
          "/business/profile",
          "PUT",
          {
            name: owner.shopName,
            phone: owner.phone,
            logo: "data:image/png;base64,bm90LWFuLWltYWdl",
          },
          ownerSession,
        )
      ).status,
      400,
    );
    assert.equal(
      (await request("/admin", "GET", undefined, ownerSession)).status,
      403,
    );
    assert.equal(
      (await request("/settings", "PUT", {}, ownerSession)).status,
      403,
    );
    assert.equal(
      (
        await request(
          "/business/services",
          "POST",
          { name: "Corte", price_cents: 4000, duration: 30 },
          ownerSession,
        )
      ).status,
      402,
    );
    assert.equal(
      (await request("/business", "GET", undefined, adminSession)).status,
      403,
    );
    assert.equal(
      (
        await request(
          "/payments",
          "POST",
          { note: "Pagamento de teste", amount: 1 },
          ownerSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (await request("/payments", "POST", {}, ownerSession)).status,
      409,
    );
    const pending = (await request("/admin", "GET", undefined, adminSession))
      .data.payments[0];
    assert.equal(pending.amount, 5000);
    assert.equal(
      (
        await request(
          `/payments/${pending.id}/review`,
          "POST",
          { decision: "approve" },
          ownerSession,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await request(
          `/payments/${pending.id}/review`,
          "POST",
          { decision: "approve" },
          adminSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await request(
          `/payments/${pending.id}/review`,
          "POST",
          { decision: "approve" },
          adminSession,
        )
      ).status,
      409,
    );
    const active = (await request("/me", "GET", undefined, ownerSession)).data;
    assert.match(active.shop.logo_url, /^\/api\/business\/profile\/logo\?v=/);
    assert.equal(active.shop.status, "active");
    assert.equal(active.shop.slug, "barbearia-de-teste");
    assert.equal(active.payments[0].status, "approved");
    assert.equal((await request("/admin/payment-platform")).status, 401);
    assert.equal(
      (await request("/admin/payment-platform", "GET", undefined, ownerSession))
        .status,
      403,
    );
    const platformSetup = await request(
      "/admin/payment-platform",
      "GET",
      undefined,
      adminSession,
    );
    assert.equal(platformSetup.status, 200);
    assert.equal(platformSetup.data.configured, false);
    const activationPath = "/business/finance/activation";
    assert.equal(
      (await request(activationPath, "GET", undefined, adminSession)).status,
      403,
    );
    const activation = await request(
      activationPath,
      "GET",
      undefined,
      ownerSession,
    );
    assert.equal(activation.data.state, "not_started");
    assert.equal(activation.data.available, false);
    assert.equal(
      (
        await request(
          activationPath,
          "PUT",
          { profile: { name: "Titular HTTP", phone: "47999990011" }, step: 0 },
          ownerSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (await request(activationPath, "GET", undefined, ownerSession)).data
        .state,
      "draft",
    );
    assert.equal(
      (
        await request(
          activationPath,
          "POST",
          { consent: true, consent_version: activation.data.consent_version },
          ownerSession,
        )
      ).status,
      409,
    );
    const serviceResult = await request(
      "/business/services",
      "POST",
      { name: "Corte premium", price_cents: 4000, duration: 30 },
      ownerSession,
    );
    assert.equal(serviceResult.status, 200);
    const service = serviceResult.data;
    const professionalResult = await request(
      "/business/barbers",
      "POST",
      {
        name: "Profissional teste",
        phone: "",
        working_days: [0, 1, 2, 3, 4, 5, 6],
        opens: "09:00",
        closes: "18:00",
        break_start: "12:00",
        break_end: "13:00",
        all_services: true,
        service_ids: [],
      },
      ownerSession,
    );
    assert.equal(professionalResult.status, 200);
    const customerResult = await request(
      "/business/clients",
      "POST",
      { name: "Cliente da agenda", phone: "11977770001" },
      ownerSession,
    );
    assert.equal(customerResult.status, 200);
    const publicBase = `/booking/${active.shop.slug}`;
    const clientRegistration = await request(
      `/customer/${active.shop.slug}/register`,
      "POST",
      {
        name: "Cliente online HTTP",
        email: "customer@test.example",
        phone: "11966660001",
        password: "ClienteHttp1234",
      },
    );
    assert.equal(clientRegistration.status, 200);
    const phoneLogin = await request(
      `/customer/${active.shop.slug}/login`,
      "POST",
      { identifier: "(11) 96666-0001", password: "ClienteHttp1234" },
    );
    assert.equal(phoneLogin.status, 200);
    const clientSession = phoneLogin.cookie;
    assert.equal(
      (await request(publicBase, "POST", {}, undefined)).status,
      401,
    );
    assert.equal(
      (
        await request(
          `/customer/${active.shop.slug}/overview`,
          "GET",
          undefined,
          ownerSession,
        )
      ).status,
      401,
    );
    const publicCatalog = await request(publicBase);
    assert.equal(publicCatalog.status, 200);
    assert.equal(publicCatalog.data.shop.can_book, true);
    assert.equal(publicCatalog.data.barbers[0].phone, undefined);
    const publicPage = await fetch(
      new URL(base).origin + `/agenbarber/${active.shop.slug}/agendar`,
      { redirect: "manual" },
    );
    assert.equal(publicPage.status, 200);
    assert.ok(
      (await publicPage.text()).includes("Agende seu próximo cuidado."),
    );
    const publicDay = new Date();
    publicDay.setUTCDate(publicDay.getUTCDate() + 7);
    const publicDate = publicDay.toISOString().slice(0, 10);
    const publicBody = {
      name: "Cliente online HTTP",
      phone: "11966660001",
      date: publicDate,
      time: "13:00",
      barber_id: professionalResult.data.id,
      service_ids: [service.id],
      quoted_total_cents: 4000,
      quoted_duration: 30,
      submission_key: randomUUID(),
    };
    const publicSlots = await request(
      `${publicBase}/availability?date=${publicDate}&barber_id=${professionalResult.data.id}&service_ids=${service.id}&exclude_id=999&client_id=999`,
    );
    assert.equal(publicSlots.status, 200);
    assert.ok(publicSlots.data.slots.includes("13:00"));
    const attempts = await Promise.all([
      request(publicBase, "POST", publicBody, clientSession),
      request(
        publicBase,
        "POST",
        {
          ...publicBody,
          phone: "11966660002",
          submission_key: randomUUID(),
        },
        clientSession,
      ),
    ]);
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
    const publicResult = attempts.find((result) => result.status === 200);
    const receipt = await request(
      `${publicBase}/confirmation/${publicResult.data.token}`,
    );
    assert.equal(receipt.status, 200);
    assert.equal(receipt.data.total_cents, 4000);
    assert.equal(receipt.data.client_phone, undefined);
    assert.equal(receipt.data.notes, undefined);
    const customerOverview = await request(
      `/customer/${active.shop.slug}/overview`,
      "GET",
      undefined,
      clientSession,
    );
    assert.equal(customerOverview.status, 200);
    assert.equal(customerOverview.data.visits.length, 1);
    assert.equal(customerOverview.data.visits[0].notes, undefined);

    // Manual checkout must stay separated from customer and owner authentication.
    assert.equal((await request("/business/finance")).status, 401);
    assert.equal(
      (await request("/business/finance", "GET", undefined, clientSession))
        .status,
      401,
    );
    assert.equal(
      (
        await request(
          "/business/finance/manual/settings",
          "PUT",
          {
            pix_type: "EMAIL",
            pix_key: "barbearia@example.test",
            pix_holder: "Barbearia HTTP",
            whatsapp: "11999990001",
            return_days: 20,
            expiry_days: 3,
            return_enabled: true,
          },
          ownerSession,
        )
      ).status,
      200,
    );
    const manualPayment = await request(
      `/customer/${active.shop.slug}/charges`,
      "POST",
      {
        appointment_id: customerOverview.data.visits[0].id,
        payment_method: "PIX_MANUAL",
        amount_cents: 1,
      },
      clientSession,
    );
    assert.equal(manualPayment.status, 200);
    assert.equal(manualPayment.data.amount_cents, 4000);
    assert.equal(manualPayment.data.state, "pending");
    assert.equal(
      (
        await request(
          `/customer/${active.shop.slug}/manual/${manualPayment.data.id}`,
          "PATCH",
          {},
          clientSession,
        )
      ).data.state,
      "review",
    );
    const approvalPath = `/business/finance/manual/charges/${manualPayment.data.id}`;
    assert.equal(
      (
        await request(
          approvalPath,
          "PATCH",
          { action: "approve", confirm_received: true },
          clientSession,
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await request(
          approvalPath,
          "PATCH",
          { action: "approve", confirm_received: true },
          ownerSession,
          "https://outro.example",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await request(
          approvalPath,
          "PATCH",
          { action: "approve" },
          ownerSession,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await request(
          approvalPath,
          "PATCH",
          {
            action: "approve",
            confirm_received: true,
            payment_method: "PIX_MANUAL",
          },
          ownerSession,
        )
      ).data.state,
      "paid",
    );
    assert.equal(
      (
        await request(
          approvalPath,
          "PATCH",
          { action: "approve", confirm_received: true },
          ownerSession,
        )
      ).data.state,
      "paid",
    );
    const manualOverview = await request(
      `/customer/${active.shop.slug}/overview`,
      "GET",
      undefined,
      clientSession,
    );
    assert.equal(manualOverview.data.visits[0].payment_status, "paid");
    assert.equal(manualOverview.data.visits[0].outstanding_cents, 0);

    const confirmationPage = await fetch(
      new URL(base).origin +
        `/agenbarber/${active.shop.slug}/agendar/confirmacao/${publicResult.data.token}`,
      { redirect: "manual" },
    );
    assert.equal(confirmationPage.status, 200);
    assert.ok(
      (await confirmationPage.text()).includes("Seu horário está reservado."),
    );
    const onlineAgenda = await request(
      `/business/appointments?date=${publicDate}`,
      "GET",
      undefined,
      ownerSession,
    );
    assert.equal(onlineAgenda.data.appointments.length, 1);
    assert.equal(onlineAgenda.data.appointments[0].source, "online");
    const remindersPath = `/business/reminders?date=${publicDate}`;
    assert.equal((await request(remindersPath)).status, 401);
    assert.equal(
      (await request(remindersPath, "GET", undefined, adminSession)).status,
      403,
    );
    const reminders = await request(
      remindersPath,
      "GET",
      undefined,
      ownerSession,
    );
    assert.equal(reminders.status, 200);
    assert.equal(reminders.data.items.length, 1);
    const reminder = reminders.data.items[0];
    assert.equal(reminder.id, onlineAgenda.data.appointments[0].id);
    assert.equal(reminder.reminder_status, "pending");
    assert.equal(new URL(reminder.whatsapp_url).origin, "https://wa.me");
    assert.equal(
      (
        await request(
          "/business/reminders/summary",
          "GET",
          undefined,
          ownerSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await request(
          `/business/reminders/${reminder.id}`,
          "PATCH",
          { status: "sent", fingerprint: "outdated" },
          ownerSession,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await request(
          `/business/reminders/${reminder.id}`,
          "PATCH",
          { status: "sent", fingerprint: reminder.fingerprint },
          ownerSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (await request(remindersPath, "GET", undefined, ownerSession)).data.counts
        .sent,
      1,
    );
    assert.equal(
      (
        await request(
          publicBase,
          "POST",
          publicBody,
          undefined,
          "https://outro.example",
        )
      ).status,
      403,
    );
    const booking = {
      client_id: customerResult.data.id,
      barber_id: professionalResult.data.id,
      service_ids: [service.id],
      date: "2090-06-05",
      time: "09:00",
      notes: "Teste HTTP",
    };
    const available = await request(
      `/business/availability?date=${booking.date}&barber_id=${booking.barber_id}&service_ids=${service.id}`,
      "GET",
      undefined,
      ownerSession,
    );
    assert.ok(available.data.slots.includes("09:00"));
    const simultaneous = await Promise.all([
      request("/business/appointments", "POST", booking, ownerSession),
      request("/business/appointments", "POST", booking, ownerSession),
    ]);
    assert.deepEqual(
      simultaneous.map((result) => result.status).sort(),
      [200, 409],
    );
    const schedule = await request(
      `/business/appointments?date=${booking.date}`,
      "GET",
      undefined,
      ownerSession,
    );
    assert.equal(schedule.data.appointments.length, 1);
    let bookingVersion = schedule.data.appointments[0].version;
    const bookingId = schedule.data.appointments[0].id;
    for (const status of ["confirmed", "in_progress", "completed"]) {
      assert.equal(
        (
          await request(
            `/business/appointments/${bookingId}`,
            "PATCH",
            { status, version: bookingVersion },
            ownerSession,
          )
        ).status,
        200,
      );
      bookingVersion++;
    }
    const history = await request(
      `/business/clients/${customerResult.data.id}`,
      "GET",
      undefined,
      ownerSession,
    );
    assert.equal(history.data[0].status, "completed");
    assert.equal(history.data[0].total_cents, 4000);
    const other = {
      ...owner,
      name: "Outro",
      email: "other@example.test",
      shopName: "Outra barbearia",
      logo: null,
    };
    await request("/register", "POST", other);
    const otherSession = (await request("/login", "POST", other)).cookie;
    assert.equal(
      (
        await request(
          `/business/reminders/${reminder.id}`,
          "PATCH",
          { status: "pending", fingerprint: reminder.fingerprint },
          otherSession,
        )
      ).status,
      402,
    );
    assert.deepEqual(
      (await request(remindersPath, "GET", undefined, otherSession)).data.items,
      [],
    );
    assert.equal(
      (await request("/business/profile/logo", "GET", undefined, otherSession))
        .status,
      404,
    );
    const isolated = (await request("/me", "GET", undefined, otherSession))
      .data;
    assert.equal(isolated.payments.length, 0);
    assert.notEqual(isolated.shop.id, active.shop.id);
    assert.equal(isolated.shop.slug, "outra-barbearia");
    assert.equal(
      (
        await request(
          `/booking/${isolated.shop.slug}/confirmation/${publicResult.data.token}`,
        )
      ).status,
      404,
    );
    assert.deepEqual(
      (
        await request(
          `/business/appointments?date=${booking.date}`,
          "GET",
          undefined,
          otherSession,
        )
      ).data.appointments,
      [],
    );
    assert.equal(
      (
        await request(
          `/business/clients/${customerResult.data.id}`,
          "GET",
          undefined,
          otherSession,
        )
      ).status,
      404,
    );
    const workspace = await fetch(
      `http://127.0.0.1:${port}/agenbarber/${active.shop.slug}`,
      { headers: { cookie: ownerSession } },
    );
    assert.equal(workspace.status, 200);
    assert.ok((await workspace.text()).includes("agenbarber"));
    const forbiddenWorkspace = await fetch(
      `http://127.0.0.1:${port}/agenbarber/${isolated.shop.slug}`,
      { headers: { cookie: ownerSession } },
    );
    assert.ok(
      (await forbiddenWorkspace.text()).includes("Página não encontrada"),
    );
    const adminPage = await fetch(`http://127.0.0.1:${port}/admin/barbearias`, {
      headers: { cookie: ownerSession },
      redirect: "manual",
    });
    await assertRedirect(adminPage, `/agenbarber/${active.shop.slug}`);
    const oldWorkspace = await fetch(`http://127.0.0.1:${port}/barbearia`, {
      headers: { cookie: ownerSession },
      redirect: "manual",
    });
    await assertRedirect(oldWorkspace, `/agenbarber/${active.shop.slug}`);
    assert.equal(
      (
        await request(
          `/shops/${active.shop.id}/status`,
          "POST",
          { status: "suspended" },
          adminSession,
        )
      ).status,
      200,
    );
    assert.equal(
      (await request("/me", "GET", undefined, ownerSession)).data.shop.status,
      "suspended",
    );
    await request("/logout", "POST", {}, ownerSession);
    assert.equal(
      (await request("/me", "GET", undefined, ownerSession)).status,
      401,
    );
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((r) => child.once("exit", r));
      child.kill();
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  }
});
