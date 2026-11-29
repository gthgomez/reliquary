import assert from "node:assert/strict";
import test from "node:test";
import { ITEMS, SKILLS, SPECIES } from "../content.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { CROWNPOOL_REMATCH } from "./crownpool-rematch.ts";

test("Crownpool rematch is optional until the story king is defeated", () => {
	assert.deepEqual(CROWNPOOL_REMATCH.requiredFlags, [FIXED_ENCOUNTERS.slime_king!.onceFlag]);
	assert.equal(CROWNPOOL_REMATCH.mapId, "crownpool");
	assert.equal(CROWNPOOL_REMATCH.id, "crownpool_rematch");
});

test("Crownpool rematch uses a fixed two-foe status setup with authored skills", () => {
	assert.equal(CROWNPOOL_REMATCH.foes.length, 2);
	assert.deepEqual(CROWNPOOL_REMATCH.foes.map((foe) => foe.speciesId), ["bogslime", "slime_king"]);
	for (const foe of CROWNPOOL_REMATCH.foes) {
		assert.ok(SPECIES[foe.speciesId], `unknown species ${foe.speciesId}`);
		assert.ok(foe.level > 0 && Number.isInteger(foe.level));
	}
	assert.ok(SKILLS.soak, "Bogslime can apply soak before the King's tide attacks");
	assert.ok(SKILLS.tideburst, "Slime King has its signature heavier tide attack");
	assert.ok(CROWNPOOL_REMATCH.intro.some((line) => line.includes("Bogslime")));
});

test("repeatable rewards and the one-time reward have independent identity and modest value", () => {
	assert.ok(CROWNPOOL_REMATCH.rewards.gold > 0);
	assert.ok(CROWNPOOL_REMATCH.rewards.gold < FIXED_ENCOUNTERS.slime_king!.rewards.gold);
	assert.equal(CROWNPOOL_REMATCH.rewards.items.thorn_sigil, 1);
	assert.equal(CROWNPOOL_REMATCH.uniqueReward.items.relic_sigil, 1);
	assert.ok(ITEMS.relic_sigil!.price > ITEMS.thorn_sigil!.price);
	assert.notEqual(CROWNPOOL_REMATCH.uniqueReward.flag, FIXED_ENCOUNTERS.slime_king!.onceFlag);
	assert.equal(CROWNPOOL_REMATCH.uniqueReward.id, "crownpool_rematch_relic_sigil");
});
