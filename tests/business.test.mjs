import { testSchema } from "./helpers/database.mjs";
import {
  saveBlock,
  removeBlock,
} from "../src/server/services/business/blocks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import {
  saveService,
  listServices,
} from "../src/server/services/business/services.mjs";
import {
  saveBarber,
  listBarbers,
} from "../src/server/services/business/barbers.mjs";
import {
  saveClient,
  listClients,
  clientHistory,
} from "../src/server/services/business/clients.mjs";
import {
  saveAppointment,
  listAppointments,
  availability,
  changeAppointmentStatus,
} from "../src/server/services/business/appointments.mjs";
import {
  inWorkingHours,
  minutes,
  overlaps,
} from "../src/server/domain/schedule.mjs";

test("rotina operacional: assinatura, cadastros, disponibilidade e isolamento", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "agenbarber-business-"));
  process.env.DATABASE_SCHEMA = testSchema(dir);
  const pass = "SomenteTeste1234";
  try {
    await setupAdmin({
      name: "Admin teste",
      email: "admin@example.test",
      password: pass,
    });
    await registerShop({
      name: "Responsável A",
      email: "a@example.test",
      password: pass,
      shopName: "Espaço A",
      phone: "11999990001",
    });
    await registerShop({
      name: "Responsável B",
      email: "b@example.test",
      password: pass,
      shopName: "Espaço B",
      phone: "11999990002",
    });
    const owner = { id: 2, role: "owner" },
      other = { id: 3, role: "owner" };
    const db = database();
    await t.test("assinatura pendente consulta e não altera", async () => {
      assert.deepEqual(await listServices(owner), []);
      await assert.rejects(
        async () =>
          await saveService(owner, {
            name: "Corte",
            price_cents: 4000,
            duration: 30,
          }),
        (error) => error.status === 402,
      );
    });
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const hair = await saveService(owner, {
        name: "Corte",
        price_cents: 4000,
        duration: 30,
        category: "Cabelo",
      }),
      beard = await saveService(owner, {
        name: "Barba",
        price_cents: 3000,
        duration: 30,
        category: "Barba",
      });
    const profile = {
      name: "Barbeiro A",
      phone: "",
      specialty: "Corte e barba",
      working_days: [0, 1, 2, 3, 4, 5, 6],
      opens: "09:00",
      closes: "19:00",
      break_start: "12:00",
      break_end: "13:00",
      all_services: true,
      service_ids: [],
      active: true,
      color: "#9b744f",
    };
    const barber = await saveBarber(owner, profile),
      barber2 = await saveBarber(owner, { ...profile, name: "Barbeiro B" });
    const client = await saveClient(owner, {
        name: "Cliente A",
        phone: "11988880001",
      }),
      client2 = await saveClient(owner, {
        name: "Cliente B",
        phone: "11988880002",
      });
    const date = "2090-06-05";
    let original;
    const input = {
      client_id: client.id,
      barber_id: barber.id,
      service_ids: [hair.id, beard.id],
      date,
      time: "09:00",
      notes: "Cuidado de teste",
    };
    const get = async () =>
      (await listAppointments(owner, { date })).appointments;
    await t.test("valida cadastros e telefones duplicados", async () => {
      await assert.rejects(
        async () =>
          await saveClient(owner, { name: "Duplicado", phone: "11988880001" }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        async () =>
          await saveService(owner, {
            name: "Inválido",
            price_cents: -1,
            duration: 30,
          }),
        (e) => e.status === 400,
      );
      assert.equal((await listBarbers(owner))[0].working_days.length, 7);
    });
    await t.test(
      "soma valores e duração e não confia no valor do cliente",
      async () => {
        const created = await saveAppointment(owner, {
          ...input,
          total_cents: 1,
        });
        original = (await get()).find((a) => a.id === created.id);
        assert.equal(original.total_cents, 7000);
        assert.equal(original.duration, 60);
        assert.equal(original.ends_at, date + "T10:00");
      },
    );
    await t.test(
      "bloqueia conflito de profissional e do mesmo cliente",
      async () => {
        await assert.rejects(
          async () =>
            await saveAppointment(owner, {
              ...input,
              client_id: client2.id,
              time: "09:30",
            }),
          (e) => e.status === 409,
        );
        await assert.rejects(
          async () =>
            await saveAppointment(owner, { ...input, barber_id: barber2.id }),
          (e) => e.status === 409,
        );
        const free = (
          await availability(owner, {
            date,
            barber_id: barber.id,
            service_ids: String(hair.id),
          })
        ).slots;
        assert.ok(!free.includes("09:15"));
        assert.ok(free.includes("10:00"));
      },
    );
    await t.test("respeita pausas, escala, duração e bloqueios", async () => {
      await assert.rejects(
        async () => await saveAppointment(owner, { ...input, time: "11:30" }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        async () => await saveAppointment(owner, { ...input, time: "18:30" }),
        (e) => e.status === 409,
      );
      const block = await saveBlock(owner, {
        barber_id: barber.id,
        date,
        starts: "14:00",
        ends: "15:00",
        reason: "Compromisso",
      });
      await assert.rejects(
        async () => await saveAppointment(owner, { ...input, time: "14:15" }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        async () =>
          await saveBlock(owner, {
            barber_id: barber.id,
            date,
            starts: "09:30",
            ends: "10:30",
          }),
        (e) => e.status === 409,
      );
      await removeBlock(owner, block.id);
      assert.ok(
        (
          await availability(owner, {
            date,
            barber_id: barber.id,
            service_ids: String(hair.id),
          })
        ).slots.includes("14:00"),
      );
    });
    await t.test(
      "preserva preço e duração no histórico e no reagendamento",
      async () => {
        await saveService(
          owner,
          { ...hair, price_cents: 5500, duration: 45 },
          hair.id,
        );
        await saveAppointment(
          owner,
          { ...input, time: "10:00", version: original.version },
          original.id,
        );
        original = (await get()).find((a) => a.id === original.id);
        assert.equal(original.total_cents, 7000);
        assert.equal(original.duration, 60);
        const quote = await availability(owner, {
          date,
          barber_id: barber.id,
          service_ids: [hair.id, beard.id].join(","),
          exclude_id: original.id,
        });
        assert.equal(quote.total_cents, 7000);
        assert.equal(quote.duration, 60);
      },
    );
    await t.test(
      "controle de versão, estados e histórico de visitas",
      async () => {
        await assert.rejects(
          async () =>
            await saveAppointment(
              owner,
              { ...input, time: "15:00", version: 1 },
              original.id,
            ),
          (e) => e.status === 409,
        );
        await assert.rejects(
          async () =>
            await changeAppointmentStatus(owner, original.id, {
              status: "completed",
              version: original.version,
            }),
          (e) => e.status === 409,
        );
        for (const status of ["confirmed", "in_progress", "completed"]) {
          await changeAppointmentStatus(owner, original.id, {
            status,
            version: original.version,
          });
          original = (await get()).find((a) => a.id === original.id);
        }
        assert.equal(
          (await listClients(owner)).find((c) => c.id === client.id).visits,
          1,
        );
        assert.equal(
          (await clientHistory(owner, client.id))[0].total_cents,
          7000,
        );
        await assert.rejects(
          async () =>
            await saveAppointment(
              owner,
              { ...input, time: "16:00", version: original.version },
              original.id,
            ),
          (e) => e.status === 409,
        );
      },
    );
    await t.test(
      "especialidades, inativos e isolamento entre barbearias",
      async () => {
        await saveBarber(
          owner,
          { ...profile, all_services: false, service_ids: [hair.id] },
          barber2.id,
        );
        await assert.rejects(
          async () =>
            await saveAppointment(owner, {
              ...input,
              barber_id: barber2.id,
              time: "16:00",
            }),
          (e) => e.status === 400,
        );
        await assert.rejects(
          async () =>
            await saveClient(
              other,
              { name: "Outra conta", phone: "11988880003" },
              client.id,
            ),
          (e) => e.status === 404,
        );
        await assert.rejects(
          async () => await clientHistory(other, client.id),
          (e) => e.status === 404,
        );
        assert.deepEqual(
          (await listAppointments(other, { date })).appointments,
          [],
        );
        await assert.rejects(
          async () => await saveAppointment(other, input),
          (e) => e.status === 404,
        );
        await saveService(owner, { ...beard, active: false }, beard.id);
        await assert.rejects(
          async () => await saveAppointment(owner, { ...input, time: "16:00" }),
          (e) => e.status === 404,
        );
        assert.equal((await get())[0].services.length, 2);
      },
    );
    await t.test(
      "cancelamento libera o horário e assinatura suspensa preserva consulta",
      async () => {
        const appt = await saveAppointment(owner, {
          ...input,
          service_ids: [hair.id],
          time: "16:00",
        });
        await changeAppointmentStatus(owner, appt.id, {
          status: "cancelled",
          version: 1,
        });
        assert.ok(
          (
            await availability(owner, {
              date,
              barber_id: barber.id,
              service_ids: String(hair.id),
            })
          ).slots.includes("16:00"),
        );
        await db
          .prepare("UPDATE shops SET status='suspended' WHERE user_id=?")
          .run(owner.id);
        assert.ok(
          (await listAppointments(owner, { date })).appointments.length > 0,
        );
        await assert.rejects(
          async () => await saveAppointment(owner, { ...input, time: "17:00" }),
          (e) => e.status === 402,
        );
      },
    );
    await t.test("dados persistem ao reabrir o banco", async () => {
      await db.close();
      globalThis.__agenbarberDatabase = undefined;
      assert.equal((await listClients(owner)).length, 2);
      assert.equal(
        (await listAppointments(owner, { date })).appointments.length,
        2,
      );
    });
  } finally {
    if (globalThis.__agenbarberDatabase) {
      await globalThis.__agenbarberDatabase.close();
      globalThis.__agenbarberDatabase = undefined;
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("limites de intervalos e expediente", () => {
  assert.equal(overlaps(540, 570, 570, 600), false);
  assert.equal(overlaps(540, 571, 570, 600), true);
  assert.equal(minutes("09:30"), 570);
  assert.throws(() => minutes("25:00"));
  assert.equal(
    inWorkingHours(
      {
        working_days: "[1]",
        opens: 540,
        closes: 1140,
        break_start: 720,
        break_end: 780,
      },
      "2090-06-05",
      540,
      600,
    ),
    true,
  );
});
