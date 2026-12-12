import test from "node:test";
import assert from "node:assert/strict";
import {
  addMonth,
  nextExpiry,
  subscriptionStatus,
} from "../src/server/domain/subscription.mjs";
test("renovação preserva o vencimento futuro", () =>
  assert.equal(nextExpiry("2027-01-12", "2026-12-12"), "2027-02-12"));
test("assinatura vencida renova a partir de hoje", () =>
  assert.equal(nextExpiry("2026-11-12", "2026-12-12"), "2027-01-12"));
test("primeira ativação concede um mês", () =>
  assert.equal(nextExpiry(null, "2026-12-12"), "2027-01-12"));
test("fim do mês e ano bissexto", () => {
  assert.equal(addMonth("2027-01-31"), "2027-02-28");
  assert.equal(addMonth("2028-01-31"), "2028-02-29");
  assert.equal(addMonth("2026-12-31"), "2027-01-31");
});
test("suspensão tem prioridade e validade inclui o dia final", () => {
  assert.equal(
    subscriptionStatus(
      { status: "suspended", expires_at: "2027-01-01" },
      "2026-12-12",
    ),
    "suspended",
  );
  assert.equal(
    subscriptionStatus(
      { status: "active", expires_at: "2026-12-12" },
      "2026-12-12",
    ),
    "active",
  );
  assert.equal(
    subscriptionStatus(
      { status: "active", expires_at: "2026-12-11" },
      "2026-12-12",
    ),
    "expired",
  );
});
