import assert from "node:assert/strict";
import test from "node:test";
import { oldRoad } from "./old-road.ts";

test("new journeys and absent clock inputs default to the painted sunset", () => {
  assert.deepEqual(oldRoad(null), { stage: "arrival", period: "sunset" });
  assert.deepEqual(oldRoad({ flags: { starter: true } }), { stage: "pact", period: "sunset" });
});

test("title and score follow the saved clock across midnight, dawn, sunset and dusk", () => {
  for (const [minute, period] of [
    [0, "night"], [359, "night"], [360, "day"], [959, "day"], [960, "sunset"],
    [1079, "sunset"], [1080, "night"], [1439, "night"],
  ] as const) {
    for (const day of [0, 1, 15]) {
      assert.equal(oldRoad({ flags: {}, worldMinutes: day * 1440 + minute }).period, period);
    }
  }
});

test("illuminate windows at the pact and reveal the beacon only after the ending", () => {
  const pact = Object.freeze({ starter: true, ending: true });
  assert.equal(oldRoad({ flags: pact, worldMinutes: 360 }).stage, "pact");
  assert.deepEqual(oldRoad({ flags: { ...pact, ending_seen: true }, worldMinutes: 0 }),
    { stage: "restored", period: "night" });
  assert.equal(oldRoad({ flags: {} }).stage, "arrival");
});
