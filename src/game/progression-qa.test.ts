import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, expToNext, makeBeast } from "./content.ts";
import { applyEvolution, awardExperience, equipKnownSkill, evolutionTarget } from "./systems/progression.ts";

test("the historical Gutterrat journey earns 38 carryover EXP and defers transformation", () => {
  const rat = makeBeast("gutterrat", 11);
  rat.exp = 293;
  assert.equal(expToNext(11), 396);
  for (const [reward, expected] of [[44, 337], [33, 370], [20, 390]] as const) {
    assert.equal(awardExperience(rat, reward).levels.length, 0);
    assert.equal(rat.exp, expected);
  }
  const before = currentStats(rat);
  const gain = awardExperience(rat, 44);
  assert.equal(rat.level, 12);
  assert.equal(rat.exp, 38);
  assert.equal(rat.speciesId, "gutterrat");
  assert.equal(rat.nickname, "Gutterrat");
  assert.equal(evolutionTarget(rat)?.id, "gravegnaw");
  assert.deepEqual(gain.levels.map(({ beforeStats, afterStats, previousExp, consumedExp, remainingExp }) =>
    ({ beforeStats, afterStats, previousExp, consumedExp, remainingExp })), [
    { beforeStats: before, afterStats: currentStats(rat), previousExp: 390, consumedExp: 396, remainingExp: 38 },
  ]);
  const growth = applyEvolution(rat, "gravegnaw");
  assert.ok(growth);
  assert.equal(growth.fromSpeciesId, "gutterrat");
  assert.equal(growth.nickname, "Gutterrat");
  assert.deepEqual(growth.beforeStats, gain.levels[0]!.afterStats);
  assert.deepEqual(growth.afterStats, currentStats(rat));
  assert.equal(rat.nickname, "Gravegnaw");
  assert.equal(rat.exp, 38);
  assert.equal(applyEvolution(rat, "gravegnaw"), null);
});

test("cap and delayed chained evolution retain identity and never revive a companion", () => {
  const beast = makeBeast("emberkit", 5, { nickname: "Candle" });
  beast.hp = 0;
  const result = awardExperience(beast, 1_000_000);
  assert.equal(result.levels.length, 35);
  assert.equal(beast.level, 40);
  assert.equal(beast.exp, 0);
  assert.equal(awardExperience(beast, 50).amount, 0);
  assert.equal(beast.speciesId, "emberkit");
  assert.equal(applyEvolution(beast, "crownwyrm"), null);
  assert.ok(applyEvolution(beast, "pyrefox"));
  assert.equal(evolutionTarget(beast)?.id, "crownwyrm");
  assert.ok(applyEvolution(beast, "crownwyrm"));
  assert.equal(beast.nickname, "Candle");
  assert.equal(beast.hp, 0);
  assert.equal(evolutionTarget(beast), null);
  assert.throws(() => awardExperience(beast, Infinity));
  assert.throws(() => awardExperience(beast, -1));
});

test("learning with a full loadout keeps every skill and leaves equipment intact", () => {
  const beast = makeBeast("emberkit", 17);
  const equipped = [...beast.skills];
  assert.equal(equipped.length, 4);
  const result = awardExperience(beast, expToNext(17));
  assert.deepEqual(beast.skills, equipped);
  assert.ok(result.learnedSkills.includes("flare"));
  assert.ok(beast.knownSkills?.includes("flare"));
  assert.deepEqual(beast.pendingSkills, ["flare"]);
  awardExperience(beast, 1_000_000);
  assert.ok(applyEvolution(beast, "pyrefox"));
  assert.ok(applyEvolution(beast, "crownwyrm"));
  for (const skill of [...equipped, "flare", "howl", "tempest"]) {
    assert.ok(beast.knownSkills?.includes(skill), skill);
  }
  assert.equal(new Set(beast.knownSkills).size, beast.knownSkills?.length);
  assert.deepEqual(beast.skills, equipped);
});

test("equipping and restoring a skill does not delete either learned ability", () => {
  const beast = makeBeast("emberkit", 17);
  awardExperience(beast, expToNext(17));
  const original = beast.skills[0]!;
  assert.equal(equipKnownSkill(beast, "flare", 0), true);
  assert.equal(beast.skills[0], "flare");
  assert.equal(equipKnownSkill(beast, original, 0), true);
  assert.ok(beast.knownSkills?.includes("flare"));
  assert.equal(equipKnownSkill(beast, "invalid-skill", 0), false);
  assert.equal(equipKnownSkill(beast, "flare", 4), false);
});
