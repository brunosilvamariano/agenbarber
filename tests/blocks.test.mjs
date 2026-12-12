import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database/connection.mjs";
import { setupAdmin, registerShop } from "../src/server/services/accounts.mjs";
import { saveBarber } from "../src/server/services/business/barbers.mjs";
import { saveService } from "../src/server/services/business/services.mjs";
import { saveClient } from "../src/server/services/business/clients.mjs";
import {
  saveAppointment,
  availability,
  listAppointments,
} from "../src/server/services/business/appointments.mjs";
import {
  saveBlock,
  removeBlock,
  blockDates,
} from "../src/server/services/business/blocks.mjs";
test("bloqueios por período: repetição, equipe, conflitos atômicos e liberação", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "agenbarber-blocks-"));
  process.env.DATABASE_SCHEMA = testSchema(folder);
  try {
    await setupAdmin({
      name: "Admin",
      email: "admin@test.example",
      password: "TesteSeguro1234",
    });
    await registerShop({
      name: "Responsável",
      email: "owner@test.example",
      password: "TesteSeguro1234",
      shopName: "Agenda de teste",
      phone: "11999990000",
    });
    await registerShop({
      name: "Outro",
      email: "other@test.example",
      password: "TesteSeguro1234",
      shopName: "Outra agenda",
      phone: "11999990001",
    });
    const db = database(),
      owner = { id: 2, role: "owner" },
      other = { id: 3, role: "owner" };
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const profile = {
      name: "Profissional",
      working_days: [0, 1, 2, 3, 4, 5, 6],
      opens: "09:00",
      closes: "19:00",
      color: "#3659e3",
      all_services: true,
      active: true,
    };
    const first = await saveBarber(owner, profile),
      second = await saveBarber(owner, {
        ...profile,
        name: "Segundo profissional",
      }),
      service = await saveService(owner, {
        name: "Corte",
        duration: 30,
        price_cents: 3000,
      }),
      client = await saveClient(owner, {
        name: "Cliente",
        phone: "11999991111",
      });
    const slots = async (date, barber = first.id) =>
      (
        await availability(owner, {
          date,
          barber_id: barber,
          service_ids: String(service.id),
        })
      ).slots;
    await t.test(
      "faixa de horário se repete apenas nos dias selecionados para toda equipe",
      async () => {
        const result = await saveBlock(owner, {
          barber_id: "all",
          date: "2090-06-01",
          until: "2090-06-30",
          weekdays: [1, 3],
          starts: "10:00",
          ends: "12:00",
          reason: "Rotina",
        });
        assert.equal(
          result.count,
          blockDates("2090-06-01", "2090-06-30", [1, 3]).length * 2,
        );
        assert.ok(!(await slots("2090-06-05")).includes("10:00"));
        assert.ok(!(await slots("2090-06-05", second.id)).includes("11:30"));
        assert.ok((await slots("2090-06-06")).includes("10:00"));
        const block = (await listAppointments(owner, { date: "2090-06-05" }))
          .blocks[0];
        assert.equal(block.series_count, result.count);
        await assert.rejects(
          async () => await removeBlock(other, block.id, "series"),
          (e) => e.status === 404,
        );
        await removeBlock(owner, block.id);
        assert.ok((await slots("2090-06-05")).includes("10:00"));
        assert.ok(!(await slots("2090-06-05", second.id)).includes("10:00"));
        const remaining = (
          await listAppointments(owner, { date: "2090-06-05" })
        ).blocks[0];
        assert.equal(
          (await removeBlock(owner, remaining.id, "series")).count,
          result.count - 1,
        );
        assert.ok((await slots("2090-06-07", second.id)).includes("10:00"));
      },
    );
    await t.test(
      "dia inteiro cobre todas as horas e pode bloquear um mês",
      async () => {
        const result = await saveBlock(owner, {
          barber_id: first.id,
          date: "2090-07-01",
          until: "2090-07-31",
          all_day: true,
        });
        assert.equal(result.count, 31);
        assert.deepEqual(await slots("2090-07-15"), []);
        assert.ok((await slots("2090-07-15", second.id)).length > 0);
        await removeBlock(owner, result.id, "series");
        assert.ok((await slots("2090-07-15")).length > 0);
      },
    );
    await t.test("conflito no último dia impede toda a gravação", async () => {
      await saveAppointment(owner, {
        client_id: client.id,
        barber_id: first.id,
        service_ids: [service.id],
        date: "2090-08-05",
        time: "13:00",
      });
      const before = (
        await db.prepare("SELECT count(*) AS count FROM barber_blocks").get()
      ).count;
      await assert.rejects(
        async () =>
          await saveBlock(owner, {
            barber_id: "all",
            date: "2090-08-01",
            until: "2090-08-05",
            all_day: true,
          }),
        (e) => e.status === 409 && e.message.includes("05/08/2090"),
      );
      assert.equal(
        (await db.prepare("SELECT count(*) AS count FROM barber_blocks").get())
          .count,
        before,
      );
      assert.equal(
        (await db.prepare("SELECT count(*) AS count FROM block_series").get())
          .count,
        0,
      );
    });
    await t.test(
      "valida datas, dias da semana, faixas e limite de um ano",
      async () => {
        assert.throws(
          () => blockDates("2090-01-01", "2092-01-01", [1]),
          (e) => e.status === 400,
        );
        assert.throws(() => blockDates("2090-01-02", "2090-01-01", [1]));
        assert.throws(() => blockDates("2090-01-01", "2090-01-03", []));
        assert.throws(() => blockDates("2090-01-01", "2090-01-03", [7]));
        await assert.rejects(
          async () =>
            await saveBlock(owner, {
              barber_id: first.id,
              date: "2090-08-06",
              starts: "14:00",
              ends: "13:00",
            }),
          (e) => e.status === 400,
        );
      },
    );
  } finally {
    await globalThis.__agenbarberDatabase?.close();
    globalThis.__agenbarberDatabase = undefined;
    rmSync(folder, { recursive: true, force: true });
  }
});
