import { latestMigration } from "../src/server/database/migrations.mjs";
import { testSchema } from "./helpers/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database/connection.mjs";
import { registerShop } from "../src/server/services/accounts.mjs";
import { saveService } from "../src/server/services/business/services.mjs";
import { saveBarber } from "../src/server/services/business/barbers.mjs";
import { saveClient } from "../src/server/services/business/clients.mjs";
import {
  saveAppointment,
  changeAppointmentStatus,
} from "../src/server/services/business/appointments.mjs";
import {
  listReminders,
  updateReminder,
} from "../src/server/services/business/reminders.mjs";

test("lembretes manuais: seleção, registro, reagendamento e isolamento", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "agenbarber-reminders-"));
  process.env.DATABASE_SCHEMA = testSchema(dir);
  try {
    for (const [index, name] of ["Barbearia A & Cia", "Barbearia B"].entries())
      await registerShop({
        name: `Responsável ${index}`,
        email: `owner${index}@example.test`,
        password: "TesteSomente1234",
        shopName: name,
        phone: `1199999000${index}`,
      });
    const db = database(),
      owner = { id: 1, role: "owner" },
      other = { id: 2, role: "owner" };
    await db
      .prepare("UPDATE shops SET status='active',expires_at='2099-12-31'")
      .run();
    const service = await saveService(owner, {
      name: "Corte & barba",
      price_cents: 5000,
      duration: 30,
      category: "Combos",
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
    const client = await saveClient(owner, {
      name: "João & Pedro",
      phone: "(47) 99999-0011",
      notes: "Anotação privada: nunca vai para a mensagem",
    });
    const date = "2090-06-05",
      now = "2090-06-04T15:00";
    const draft = {
      client_id: client.id,
      barber_id: barber.id,
      service_ids: [service.id],
      date,
      notes: "Anotação interna do atendimento",
    };
    const appointment = await saveAppointment(owner, {
      ...draft,
      time: "10:00",
    });
    const cancelled = await saveAppointment(owner, { ...draft, time: "11:00" });
    await changeAppointmentStatus(owner, cancelled.id, {
      status: "cancelled",
      version: 1,
    });
    const completed = await saveAppointment(owner, { ...draft, time: "14:00" });
    await changeAppointmentStatus(owner, completed.id, {
      status: "in_progress",
      version: 1,
    });
    await changeAppointmentStatus(owner, completed.id, {
      status: "completed",
      version: 2,
    });
    const noShow = await saveAppointment(owner, { ...draft, time: "15:00" });
    await changeAppointmentStatus(owner, noShow.id, {
      status: "no_show",
      version: 1,
    });
    const current = async () =>
      (await listReminders(owner, { date }, now)).items.find(
        (item) => item.id === appointment.id,
      );
    await t.test(
      "amanhã, ordenação e somente atendimentos futuros válidos",
      async () => {
        const list = await listReminders(owner, {}, now);
        assert.equal(list.date, date);
        assert.deepEqual(
          list.items.map((item) => item.id),
          [appointment.id],
        );
        assert.deepEqual(list.counts, {
          total: 1,
          pending: 1,
          sent: 0,
          skipped: 0,
        });
        assert.equal(
          (await listReminders(owner, { date }, date + "T10:00")).items.length,
          0,
        );
        await assert.rejects(
          async () => await listReminders(owner, { date: "2090-02-30" }, now),
          (e) => e.status === 400,
        );
        assert.equal(
          (await listReminders(owner, {}, "2090-12-31T23:59")).date,
          "2091-01-01",
        );
      },
    );
    await t.test(
      "WhatsApp com DDI, mensagem codificada e sem notas privadas",
      async () => {
        const row = await current(),
          url = new URL(row.whatsapp_url);
        assert.equal(url.origin, "https://wa.me");
        assert.equal(url.pathname, "/5547999990011");
        assert.equal(url.searchParams.get("text"), row.message);
        for (const text of [
          "João & Pedro",
          "Barbearia A & Cia",
          "Corte & barba",
          "10:00",
          "10:30",
          "Rafael",
        ])
          assert.ok(row.message.includes(text));
        assert.ok(!row.message.includes("Anotação"));
        assert.equal(row.notes, undefined);
        assert.equal(
          (
            await db
              .prepare("SELECT count(*) AS count FROM appointment_reminders")
              .get()
          ).count,
          0,
        );
        assert.equal((await current()).reminder_status, "pending");
      },
    );
    await t.test(
      "registro manual, confirmação do atendimento e dispensa",
      async () => {
        const row = await current();
        await updateReminder(
          owner,
          row.id,
          { status: "sent", fingerprint: row.fingerprint },
          now,
        );
        assert.equal((await current()).reminder_status, "sent");
        assert.ok((await current()).handled_at);
        await changeAppointmentStatus(owner, row.id, {
          status: "confirmed",
          version: 1,
        });
        assert.equal((await current()).reminder_status, "sent");
        assert.equal((await current()).fingerprint, row.fingerprint);
        await updateReminder(
          owner,
          row.id,
          { status: "skipped", fingerprint: row.fingerprint },
          now,
        );
        assert.equal((await current()).reminder_status, "skipped");
        await updateReminder(
          owner,
          row.id,
          { status: "pending", fingerprint: row.fingerprint },
          now,
        );
        assert.equal((await current()).reminder_status, "pending");
        await updateReminder(
          owner,
          row.id,
          { status: "sent", fingerprint: row.fingerprint },
          now,
        );
      },
    );
    await t.test(
      "reagendamento exige novo lembrete e rejeita tela desatualizada",
      async () => {
        const old = await current();
        await saveAppointment(
          owner,
          { ...draft, time: "10:30", version: 2 },
          appointment.id,
        );
        const next = await current();
        assert.equal(next.reminder_status, "pending");
        assert.notEqual(next.fingerprint, old.fingerprint);
        assert.equal(next.handled_at, null);
        await assert.rejects(
          async () =>
            await updateReminder(
              owner,
              old.id,
              { status: "sent", fingerprint: old.fingerprint },
              now,
            ),
          (e) => e.status === 409,
        );
        await updateReminder(
          owner,
          next.id,
          { status: "sent", fingerprint: next.fingerprint },
          now,
        );
      },
    );
    await t.test(
      "troca de telefone exige revisão do destinatário",
      async () => {
        const old = await current();
        await saveClient(
          owner,
          { name: "João & Pedro", phone: "47999990022" },
          client.id,
        );
        assert.equal((await current()).reminder_status, "pending");
        assert.ok(
          (await current()).whatsapp_url.startsWith(
            "https://wa.me/5547999990022?",
          ),
        );
        await assert.rejects(
          async () =>
            await updateReminder(
              owner,
              old.id,
              { status: "sent", fingerprint: old.fingerprint },
              now,
            ),
          (e) => e.status === 409,
        );
      },
    );
    await t.test("isolamento, assinatura e validação de situação", async () => {
      assert.deepEqual((await listReminders(other, { date }, now)).items, []);
      await assert.rejects(
        async () =>
          await updateReminder(
            other,
            appointment.id,
            { status: "sent", fingerprint: (await current()).fingerprint },
            now,
          ),
        (e) => e.status === 404,
      );
      await assert.rejects(
        async () =>
          await listReminders({ id: 1, role: "admin" }, { date }, now),
        (e) => e.status === 403,
      );
      await assert.rejects(
        async () =>
          await updateReminder(
            owner,
            appointment.id,
            { status: "delivered" },
            now,
          ),
        (e) => e.status === 400,
      );
      await assert.rejects(
        async () =>
          await updateReminder(owner, cancelled.id, { status: "sent" }, now),
        (e) => e.status === 409,
      );
      await assert.rejects(
        async () =>
          await updateReminder(
            owner,
            appointment.id,
            { status: "sent", fingerprint: (await current()).fingerprint },
            date + "T10:31",
          ),
        (e) => e.status === 409,
      );
      await db
        .prepare(
          "UPDATE shops SET status='pending',expires_at=NULL WHERE user_id=?",
        )
        .run(owner.id);
      assert.equal((await listReminders(owner, { date }, now)).items.length, 1);
      await assert.rejects(
        async () =>
          await updateReminder(
            owner,
            appointment.id,
            { status: "sent", fingerprint: (await current()).fingerprint },
            now,
          ),
        (e) => e.status === 402,
      );
      assert.ok(
        await db
          .prepare("SELECT version FROM schema_migrations WHERE version=?")
          .get(latestMigration),
      );
    });
  } finally {
    await globalThis.__agenbarberDatabase?.close();
    delete globalThis.__agenbarberDatabase;
    rmSync(dir, { recursive: true, force: true });
  }
});
