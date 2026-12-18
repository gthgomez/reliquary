import assert from "node:assert/strict";
import { test } from "node:test";
import { checkGrove, checkUnbound } from "../tests/browser/grove-regression.mjs";

const clean = {
  placement: { destination: [0, 0, 512, 448], smoothing: false },
  checked: 229376, wrong: 0, fractional: false,
  frames: [[100, 50], [116, 48], [133, 45]],
};

test("Grove accepts an intact pan and reports draw intervals", () => {
  assert.deepEqual(checkGrove(clean), { frames: 3, maxMs: 17, p95Ms: 17, pixels: 229376 });
  assert.throws(() => checkGrove({ ...clean, frames: [[0, 4], [251, 5], [267, 6]] }), /draw gap/);
  for (const budget of [0, -10, NaN, Infinity]) assert.throws(() => checkGrove(clean, budget), /budget/);
});

for (const [name, change, reason] of [
  ["one pixel shift", { placement: { ...clean.placement, destination: [1, 0, 512, 448] } }, /placement/],
  ["smoothing", { placement: { ...clean.placement, smoothing: true } }, /placement/],
  ["wrong background pixel", { wrong: 1 }, /pixel mismatch/],
  ["incomplete coverage", { checked: 229375 }, /coverage/],
  ["fractional crop", { fractional: true }, /fractional/],
  ["missing frames", { frames: [] }, /camera pan/],
  ["frozen camera", { frames: [[10, 0], [26, 0], [42, 0]] }, /camera pan/],
  ["105 ms stall under a 70 ms budget", { frames: [[0, 4], [105, 5], [121, 6]] }, /draw gap/],
]) {
  test(`Grove rejects ${name}`, () => assert.throws(() => checkGrove({ ...clean, ...change }, 70), reason));
}

test("walking past the starters must not change inventory, party, crowns or consent", () => {
  const record = { mapId: "grove", x: 4, y: 7, inventory: { common_sigil: 5 }, gold: 0, party: [], flags: {} };
  checkUnbound(record, structuredClone(record));
  for (const patch of [{ inventory: {} }, { gold: 40 }, { party: [{}] }, { flags: { starter: true } }, { x: 5 }, { mapId: "home" }]) {
    assert.throws(() => checkUnbound(record, { ...record, ...patch }), assert.AssertionError);
  }
});
