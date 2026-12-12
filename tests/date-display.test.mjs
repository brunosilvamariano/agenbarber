import test from "node:test";
import assert from "node:assert/strict";
import { displayDate } from "../src/lib/date-display.mjs";
test("datas de auditoria aceitam os horários PostgreSQL e legados sem duplicar o fuso", () => {
  for (const value of [
    "2026-12-12",
    "2026-12-12 18:30:11.123456-03",
    "2026-12-12T21:30:11.123Z",
    "2026-12-12 21:30:11.123456+00",
    "2026-12-12 21:30:11",
  ])
    assert.equal(displayDate(value), "12/12/2026");
  assert.equal(displayDate("2026-12-13T01:30:00Z"), "12/12/2026");
});
test("datas ausentes ou inválidas não exibem Invalid Date", () => {
  for (const value of [null, undefined, "", "inválida"])
    assert.equal(displayDate(value), "—");
});
