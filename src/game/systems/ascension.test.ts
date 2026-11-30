import assert from "node:assert/strict";
import test from "node:test";
import * as development from "./companion-development.ts";
import * as content from "../content.ts";
import * as chronicle from "./chronicle.ts";

const starter = () => content.makeBeast("emberkit", 15, { random: () => .42 });

test("individual training continues at exceptional values without granting natural stats to another member of the lineage", () => {
  const beast = starter();
  const peer = { ...beast, uid: "peer" };
  const before = content.currentStats(beast);
  development.recordAttributeTraining(beast, "def", 400);
  assert.equal(content.currentStats(beast).def, before.def + 100);
  assert.equal(content.currentStats(beast).atk, before.atk);
  assert.deepEqual(content.currentStats(peer), before);
  development.recordAttributeTraining(beast, "def", Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isSafeInteger(content.currentStats(beast).def));
  assert.ok(content.currentStats(beast).def > 1_000_000_000_000);
});

test("Ascension requires earned readiness and changes only the selected individual without resetting identity or history", () => {
  const beast = { ...starter(), nickname: "Flint", bond: 50, deeds: 12, skillUses: { cinder: 64 }, evolutionHistory: ["emberkit"] };
  const original = structuredClone(beast);
  const before = content.currentStats(beast);
  assert.equal(development.ascendCompanion(beast, "bulwark", false), false);
  assert.deepEqual(beast, original);
  assert.equal(development.ascendCompanion(beast, "bulwark", true), true);
  assert.equal(development.ascendCompanion(beast, "vanguard", true), false);
  assert.deepEqual(beast, { ...original, ascension: "bulwark" });
  assert.equal(content.currentStats(beast).def, before.def + 12);
  assert.equal(content.currentStats(beast).mag, before.mag);
  assert.equal(development.ascensionDamageTakenMultiplier(beast), .95);
});

test("committed affinity tracks are independent and stack earned power independently of displayed title", () => {
  const empty = chronicle.createChronicleState();
  const event = { type: "affinityUse", affinityId: "ember", amount: 100, committed: true } as const;
  assert.equal(chronicle.reduceChronicle(empty, { ...event, committed: false }), empty);
  const used = chronicle.reduceChronicle(empty, event);
  const victorious = chronicle.reduceChronicle(used, { type: "affinityVictory", affinityId: "ember", amount: 10, committed: true });
  const researched = chronicle.reduceChronicle(victorious, { type: "affinityResearch", affinityId: "ember", amount: 4, committed: true });
  assert.deepEqual(chronicle.getAffinityProgress(researched, "ember"), { uses: 100, victories: 10, research: 4, bonus: .08 });
  assert.equal(chronicle.getAffinityProgress(researched, "tide").bonus, 0);
  assert.ok(chronicle.getAvailableChronicleTitles(researched).includes("First Flame"));
  assert.equal(chronicle.getAffinityProgress(chronicle.selectChronicleTitle(researched, "First Flame"), "ember").bonus, .08);
});
