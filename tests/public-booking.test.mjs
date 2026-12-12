import { testSchema } from "./helpers/database.mjs";
import {
  saveBlock,
  removeBlock,
} from "../src/server/services/business/blocks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import { saveService } from "../src/server/services/business/services.mjs";
import { saveBarber } from "../src/server/services/business/barbers.mjs";
import { saveClient } from "../src/server/services/business/clients.mjs";
import { listAppointments } from "../src/server/services/business/appointments.mjs";
import {
  publicCatalog,
  publicAvailability,
  createPublicBooking,
  publicReceipt,
} from "../src/server/services/public-booking.mjs";
import { localNow } from "../src/server/domain/schedule.mjs";

test("agendamento público: disponibilidade, privacidade, reservas e confirmação", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "agenbarber-public-booking-"));
  process.env.DATABASE_SCHEMA = testSchema(folder);
  const password = "TestePublico1234";
  try {
    await setupAdmin({ name: "Admin", email: "admin@test.example", password });
    await registerShop({
      name: "Responsável A",
      email: "a@test.example",
      password,
      shopName: "Loja A",
      phone: "11999990001",
    });
    await registerShop({
      name: "Responsável B",
      email: "b@test.example",
      password,
      shopName: "Loja B",
      phone: "11999990002",
    });
    const db = database();
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const owner = { id: 2, role: "owner" },
      other = { id: 3, role: "owner" };
    const hair = await saveService(owner, {
      name: "Corte",
      price_cents: 4000,
      duration: 30,
      category: "Cabelo",
    });
    const beard = await saveService(owner, {
      name: "Barba",
      price_cents: 3000,
      duration: 30,
      category: "Barba",
    });
    const foreign = await saveService(other, {
      name: "Serviço privado da outra loja",
      price_cents: 5000,
      duration: 30,
    });
    const profile = {
      name: "Rafael",
      phone: "11912345678",
      specialty: "Corte e barba",
      working_days: [0, 1, 2, 3, 4, 5, 6],
      opens: "09:00",
      closes: "18:00",
      break_start: "12:00",
      break_end: "13:00",
      all_services: true,
      service_ids: [],
      color: "#3659e3",
    };
    const barber = await saveBarber(owner, profile),
      second = await saveBarber(owner, { ...profile, name: "Bruno" }),
      foreignBarber = await saveBarber(other, profile);
    const existing = await saveClient(owner, {
      name: "Nome reservado do cliente",
      phone: "11988880002",
      email: "privado@cliente.example",
      notes: "Observação interna confidencial",
    });
    const day = new Date(localNow().slice(0, 10) + "T12:00:00Z");
    day.setUTCDate(day.getUTCDate() + 7);
    const date = day.toISOString().slice(0, 10);
    const base = {
      name: "Cliente público",
      phone: "11988880003",
      date,
      time: "09:00",
      barber_id: barber.id,
      service_ids: [hair.id, beard.id],
      quoted_total_cents: 7000,
      quoted_duration: 60,
      submission_key: randomUUID(),
    };
    let booked;
    await t.test(
      "catálogo só expõe identidade e informações necessárias para agendar",
      async () => {
        const catalog = await publicCatalog("loja-a");
        assert.equal(catalog.shop.can_book, true);
        assert.equal(catalog.services.length, 2);
        assert.equal(
          Object.getPrototypeOf(catalog.services[0]),
          Object.prototype,
        );
        assert.equal(
          Object.getPrototypeOf(catalog.barbers[0]),
          Object.prototype,
        );
        assert.equal(catalog.barbers[0].phone, undefined);
        assert.equal(catalog.shop.user_id, undefined);
        assert.equal(catalog.shop.status, undefined);
        assert.ok(!JSON.stringify(catalog).includes("confidencial"));
        assert.ok(!JSON.stringify(catalog).includes("privado@cliente"));
        await assert.rejects(async () => await publicCatalog("inexistente"), {
          status: 404,
        });
      },
    );
    await t.test(
      "horários respeitam duração e pausa sem expor atendimentos",
      async () => {
        const result = await publicAvailability("loja-a", {
          date,
          barber_id: barber.id,
          service_ids: `${hair.id},${beard.id}`,
          client_id: 999,
          exclude_id: 999,
        });
        assert.equal(result.total_cents, 7000);
        assert.equal(result.duration, 60);
        assert.ok(result.slots.includes("09:00"));
        assert.ok(!result.slots.includes("11:30"));
        assert.ok(!result.slots.includes("12:00"));
        assert.equal(result.appointments, undefined);
        await assert.rejects(
          async () =>
            await publicAvailability("loja-a", {
              date: "2099-01-01",
              barber_id: barber.id,
              service_ids: hair.id,
            }),
          { status: 400 },
        );
      },
    );
    await t.test(
      "reserva aparece na agenda do responsável e gera confirmação privada",
      async () => {
        booked = await createPublicBooking("loja-a", base);
        assert.equal(booked.token.length, 43);
        const receipt = await publicReceipt("loja-a", booked.token);
        assert.equal(receipt.public_name, base.name);
        assert.equal(receipt.total_cents, 7000);
        assert.equal(receipt.phone_suffix, "0003");
        assert.equal(receipt.id, undefined);
        assert.equal(receipt.notes, undefined);
        assert.equal(receipt.client_phone, undefined);
        const agenda = await listAppointments(owner, { date });
        assert.equal(agenda.appointments.length, 1);
        assert.equal(agenda.appointments[0].source, "online");
        assert.equal(agenda.appointments[0].client_name, base.name);
        await assert.rejects(
          async () => await publicReceipt("loja-b", booked.token),
          {
            status: 404,
          },
        );
        await assert.rejects(
          async () => await publicReceipt("loja-a", "a".repeat(43)),
          {
            status: 404,
          },
        );
        assert.deepEqual(
          (await listAppointments(other, { date })).appointments,
          [],
        );
      },
    );
    await t.test(
      "reenvio da mesma solicitação devolve a mesma confirmação sem duplicar",
      async () => {
        assert.deepEqual(await createPublicBooking("loja-a", base), booked);
        assert.equal(
          (await listAppointments(owner, { date })).appointments.length,
          1,
        );
        const slots = (
          await publicAvailability("loja-a", {
            date,
            barber_id: barber.id,
            service_ids: hair.id,
            exclude_id: 1,
          })
        ).slots;
        assert.ok(!slots.includes("09:00"));
      },
    );
    await t.test(
      "conflitos e registros de outra barbearia são bloqueados e não criam clientes órfãos",
      async () => {
        const before = (
          await db.prepare("SELECT count(*) AS total FROM clients").get()
        ).total;
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              phone: "11988880004",
              submission_key: randomUUID(),
            }),
          { status: 409 },
        );
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              barber_id: second.id,
              submission_key: randomUUID(),
            }),
          { status: 409 },
        );
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              phone: "11988880005",
              barber_id: foreignBarber.id,
              submission_key: randomUUID(),
            }),
          { status: 404 },
        );
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              phone: "11988880005",
              service_ids: [foreign.id],
              submission_key: randomUUID(),
            }),
          { status: 404 },
        );
        assert.equal(
          (await db.prepare("SELECT count(*) AS total FROM clients").get())
            .total,
          before,
        );
      },
    );
    await t.test(
      "telefone existente não permite sobrescrever cadastro nem ler dados privados",
      async () => {
        const result = await createPublicBooking("loja-a", {
          ...base,
          name: "Nome informado na reserva",
          phone: existing.phone,
          time: "11:00",
          service_ids: [hair.id],
          quoted_total_cents: 4000,
          quoted_duration: 30,
          submission_key: randomUUID(),
        });
        const preserved = await db
          .prepare("SELECT * FROM clients WHERE id=?")
          .get(existing.id);
        assert.equal(preserved.name, existing.name);
        assert.equal(preserved.notes, existing.notes);
        const receipt = await publicReceipt("loja-a", result.token);
        assert.equal(receipt.public_name, "Nome informado na reserva");
        assert.ok(!JSON.stringify(receipt).includes(existing.email));
        assert.ok(!JSON.stringify(receipt).includes(existing.name));
      },
    );
    await t.test(
      "preço é recalculado e mudanças no catálogo não alteram a confirmação existente",
      async () => {
        await db
          .prepare("UPDATE services SET price_cents=4500 WHERE id=?")
          .run(hair.id);
        const before = (
          await db.prepare("SELECT count(*) AS total FROM clients").get()
        ).total;
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              time: "14:00",
              phone: "11988880006",
              submission_key: randomUUID(),
            }),
          { status: 409 },
        );
        assert.equal(
          (await db.prepare("SELECT count(*) AS total FROM clients").get())
            .total,
          before,
        );
        assert.equal(
          (await publicReceipt("loja-a", booked.token)).total_cents,
          7000,
        );
        assert.deepEqual(await createPublicBooking("loja-a", base), booked);
      },
    );
    await t.test(
      "bloqueios internos também removem horários da página pública",
      async () => {
        await saveBlock(owner, {
          barber_id: barber.id,
          date,
          starts: "15:00",
          ends: "16:00",
          reason: "Motivo privado",
        });
        const result = await publicAvailability("loja-a", {
          date,
          barber_id: barber.id,
          service_ids: hair.id,
        });
        assert.ok(!result.slots.includes("15:00"));
        assert.ok(!JSON.stringify(result).includes("privado"));
      },
    );
    await t.test(
      "indisponibilidade da assinatura impede novas reservas e preserva confirmações",
      async () => {
        await db
          .prepare("UPDATE shops SET status='suspended' WHERE id=1")
          .run();
        assert.equal((await publicCatalog("loja-a")).shop.can_book, false);
        assert.deepEqual((await publicCatalog("loja-a")).services, []);
        await assert.rejects(
          async () =>
            await publicAvailability("loja-a", {
              date,
              barber_id: barber.id,
              service_ids: hair.id,
            }),
          { status: 409 },
        );
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              submission_key: randomUUID(),
            }),
          { status: 409 },
        );
        assert.equal(
          (await publicReceipt("loja-a", booked.token)).public_name,
          base.name,
        );
        await db.prepare("UPDATE shops SET status='active' WHERE id=1").run();
      },
    );
    await t.test(
      "limite de tentativas é persistente e não cria clientes em solicitações inválidas",
      async () => {
        const before = (
          await db.prepare("SELECT count(*) AS total FROM clients").get()
        ).total;
        for (let i = 0; i < 5; i++)
          await assert.rejects(
            async () =>
              await createPublicBooking("loja-a", {
                ...base,
                phone: "11955550000",
                time: "25:00",
                submission_key: randomUUID(),
              }),
            { status: 400 },
          );
        await assert.rejects(
          async () =>
            await createPublicBooking("loja-a", {
              ...base,
              phone: "11955550000",
              time: "25:00",
              submission_key: randomUUID(),
            }),
          { status: 429 },
        );
        assert.equal(
          (await db.prepare("SELECT count(*) AS total FROM clients").get())
            .total,
          before,
        );
      },
    );
  } finally {
    if (globalThis.__agenbarberDatabase) {
      await globalThis.__agenbarberDatabase.close();
      delete globalThis.__agenbarberDatabase;
    }
    rmSync(folder, { recursive: true, force: true });
  }
});
