import test from "node:test";
import assert from "node:assert/strict";
import { inspectCommunication as inspect, inspectEmberkitDecision as decision } from "./gameplay-communication.mjs";

test("command attribution and live status are separate checks", () => {
  const event = { kind: "combat", remaining: 2, faltered: true };
  assert.deepEqual(inspect({ ...event, message: "Your Emberkit has Daze (3 turns)." }),
    ["daze-duration", "missing-action-result"]);
  assert.deepEqual(inspect({ ...event, message: "Strike faltered. Daze · 2 turns left." }), []);
  assert.deepEqual(inspect({ ...event, remaining: 0, message: "Strike faltered. Daze ended." }), []);
});
test("the same direction is correct before, but stale after, a warp", () => {
  const event = { kind: "navigation", message: "Return east to Elderhall." };
  assert.deepEqual(inspect({ ...event, map: "grove" }), []);
  assert.deepEqual(inspect({ ...event, map: "elderhall" }), ["obsolete-destination"]);
});
test("visible content and affordances must fit at the point of choice", () => {
  assert.deepEqual(inspect({ kind: "tutorial", clientHeight: 124, scrollHeight: 167 }), ["lesson-overflow"]);
  assert.deepEqual(inspect({ kind: "tutorial", clientHeight: 167, scrollHeight: 167 }), []);
  assert.deepEqual(inspect({ kind: "inspection", buttons: ["Cancel", "Bind Emberkit"] }), ["inspection-action"]);
  assert.throws(() => inspect({ kind: "tutorial" }));
  assert.throws(() => inspect({ kind: "missing" }));
});

test("an unrelated or missing cue cannot satisfy the Emberkit contract", () => {
  const event = { kind: "combat", remaining: 1, faltered: true };
  for (const message of ["", "Strike faltered.", "Enemy Strike faltered. Daze · 1 turn left.", "Daze ended."]) {
    assert.ok(decision({ ...event, message }).length);
  }
  assert.deepEqual(decision({ ...event, message: "Your Strike faltered. Daze · 1 turn left." }), []);
  assert.ok(decision({ ...event, remaining: 0, message: "Your Strike faltered." }).length);
  assert.ok(decision({ kind: "navigation", map: "elderhall", message: "Saved" }).length);
  assert.ok(decision({ kind: "inspection", buttons: ["Back", "Cancel", "Bind Nothing"] }).length);
  assert.ok(decision({ kind: "tutorial", clientHeight: 100, scrollHeight: 100, message: "" }).length);
});

test("malformed controls and contradictory combat feedback cannot pass", () => {
  assert.throws(() => inspect({ kind: "navigation", message: "Go east" }));
  assert.throws(() => inspect({ kind: "tutorial", clientHeight: "90", scrollHeight: "120" }));
  assert.throws(() => inspect({ kind: "combat", remaining: 0, message: "None" }));
  const event = { kind: "combat", remaining: 1, faltered: true, message: "Your Strike faltered. Daze · 1 turn left. Daze ended." };
  assert.deepEqual(decision(event), ["premature-expiry"]);
  assert.deepEqual(inspect({ ...event, remaining: 0, faltered: false, message: "Your Strike faltered." }), ["false-action-result"]);
});
