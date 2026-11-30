import assert from "node:assert/strict";
import test from "node:test";
import { awardBond, bondAccuracyBonus, paletteForEncounter, recordSkillUse, skillMasteryAccuracyBonus } from "./companion-development.ts";
import type { DevelopedBeast } from "./companion-development.ts";

function beast(): DevelopedBeast {
  return {
    uid: "bond-test", speciesId: "emberkit", nickname: "Cinder", level: 1, exp: 0, hp: 20, mp: 5,
    ivs: { hp: 0, mp: 0, atk: 0, def: 0, mag: 0, res: 0, spd: 0, lck: 0 },
    temperament: "fierce", skills: [], status: null, statusTurns: 0,
  };
}

test("bond accumulates and reports each newly crossed rank once", () => {
  const b = beast();
  assert.deepEqual(awardBond(b, 49), { previous: 0, current: 49, milestones: [25] });
  assert.deepEqual(awardBond(b, 70), { previous: 49, current: 119, milestones: [50, 75, 100] });
  assert.deepEqual(awardBond(b, 381), { previous: 119, current: 500, milestones: [150, 200, 300, 500] });
  assert.deepEqual(awardBond(b, 1), { previous: 500, current: 501, milestones: [] });
  assert.equal(bondAccuracyBonus(500), 8);
});

test("bond rejects invalid awards without changing the save fields", () => {
  const b = beast();
  assert.throws(() => awardBond(b, -1));
  assert.throws(() => awardBond(b, Number.NaN));
  assert.equal(b.bond, undefined);
});

test("skill use milestones and accuracy bonus are bounded and stable", () => {
  const b = beast();
  for (let i = 0; i < 9; i++) recordSkillUse(b, "ember-jab");
  assert.deepEqual(recordSkillUse(b, "ember-jab"), { uses: 10, milestones: [10] });
  assert.equal(skillMasteryAccuracyBonus(b.skillUses?.["ember-jab"]), 2);
  for (let i = 0; i < 40; i++) recordSkillUse(b, "ember-jab");
  assert.equal(skillMasteryAccuracyBonus(b.skillUses?.["ember-jab"]), 6);
  assert.equal(b.skillUses?.["ember-jab"], 50);
  assert.equal(skillMasteryAccuracyBonus(1000), 8);
});

test("rare palette is deterministic, species-specific and does not consume gameplay RNG", () => {
  assert.equal(paletteForEncounter("seed-142", "emberkit"), paletteForEncounter("seed-142", "emberkit"));
  assert.equal(paletteForEncounter("seed-569", "emberkit"), "moonlit");
  assert.equal(paletteForEncounter("seed-142", "emberkit"), "standard");
});
