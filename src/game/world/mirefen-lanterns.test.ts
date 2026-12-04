import assert from "node:assert/strict";
import { test } from "node:test";
import { SPECIES } from "../content.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { encounterAt } from "./encounters.ts";
import { FEEDING_SKATER, withMirefenLanterns } from "./mirefen-lanterns.ts";

test("the Lantern Skater family is bound through a named optional Mirefen encounter", () => {
  const skater = SPECIES.lantern_skater;
  const adult = SPECIES.lockwarden;
  assert.equal(skater?.evolves?.into, "lockwarden");
  assert.equal(skater.rarity, "uncommon");
  assert.equal(adult?.classification, "insect");
  assert.ok(MAPS.mirefen.objects.some(({ interact }) => interact === "mirefen_lantern_pool"));
  const encounter = FIXED_ENCOUNTERS.mirefen_lantern_pool;
  assert.equal(encounter.requiresNight, true);
  assert.equal(encounter.canBind, true);
  assert.equal(encounter.repeatable, true);
  assert.deepEqual(encounter.requiredFlags, ["starter"]);
});

test("only the eastern Mirefen reeds gain Skaters at dusk without losing ordinary ecology", () => {
  const publicMap = MAPS.mirefen;
  const day = withMirefenLanterns(publicMap, 12 * 60);
  const night = withMirefenLanterns(publicMap, 21 * 60);
  assert.equal(day.objects.some(({ id }) => id === FEEDING_SKATER.id), false);
  assert.equal(night.objects.some(({ id }) => id === FEEDING_SKATER.id), true);
  assert.deepEqual(encounterAt(night, 3, 10), encounterAt(day, 3, 10));
  const ordinary = encounterAt(day, 15, 10)!;
  const reeds = encounterAt(night, 15, 10)!;
  assert.equal(reeds.rate, ordinary.rate);
  assert.deepEqual(reeds.encounters.slice(0, -1), ordinary.encounters);
  assert.deepEqual(reeds.encounters.at(-1), { species: "lantern_skater", min: 9, max: 11, w: 2 });
});
