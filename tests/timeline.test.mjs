import test from "node:test";
import assert from "node:assert/strict";
import { layoutIntervals, minuteOfDay } from "../src/lib/timeline.mjs";

test("grade separa atendimentos simultâneos e reutiliza espaço em horários consecutivos", () => {
  const input = [
    { key: "a", start: 540, end: 600 },
    { key: "b", start: 555, end: 585 },
    { key: "c", start: 585, end: 615 },
    { key: "d", start: 660, end: 690 },
  ];
  const positioned = layoutIntervals(input);
  assert.deepEqual(positioned, [
    { key: "a", lane: 0, lanes: 2 },
    { key: "b", lane: 1, lanes: 2 },
    { key: "c", lane: 1, lanes: 2 },
    { key: "d", lane: 0, lanes: 1 },
  ]);
  assert.equal(input[0].start, 540);
  assert.equal(minuteOfDay("2026-12-12T09:45"), 585);
});
