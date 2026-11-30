import assert from "node:assert/strict";
import { test } from "node:test";
import { expToNext, makeBeast, SKILLS, SPECIES } from "../content.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { applyEvolution, awardExperience } from "../systems/progression.ts";
import { encounterAt } from "./encounters.ts";
import { reachableTiles } from "./reachability.ts";
import { RAFTER_MOTH } from "./ashvale-moths.ts";

test("Ashvale moths have a guided encounter and a walkable habitat for any party", () => {
  const map = MAPS.ashvale_manor!;
  assert.equal(FIXED_ENCOUNTERS[RAFTER_MOTH.id], RAFTER_MOTH);
  assert.deepEqual(RAFTER_MOTH.guideAffinities, ["gale", "spirit"]);
  assert.equal(RAFTER_MOTH.canBind, true);
  assert.ok(reachableTiles(map, map.spawn, { sela_pledged: true }).has("3,9"));
  assert.deepEqual(encounterAt(map, 3, 9)?.encounters[0], { species: "sootmantle", min: 20, max: 22, w: 5 });
  assert.ok(!encounterAt(map, map.spawn.x, map.spawn.y)?.encounters.some(({ species }) => species === "sootmantle"));
  assert.ok(Object.values(MAPS).every((region) => ![
    ...region.encounters, ...(region.encounterRegions ?? []).flatMap(({ encounters }) => encounters),
  ].some(({ species }) => species === "bellmantle")));
});

test("a developed Sootmantle evolves with the same pact and learns its signature technique", () => {
  const moth = makeBeast("sootmantle", 23, { random: () => 0.5, nickname: "Clove" });
  moth.exp = expToNext(23) - 1;
  moth.training = { res: 28 };
  moth.bond = 45;
  const uid = moth.uid;
  assert.equal(awardExperience(moth, 1).evolutionReady, true);
  assert.ok(applyEvolution(moth, "bellmantle"));
  assert.equal(moth.uid, uid);
  assert.equal(moth.nickname, "Clove");
  assert.deepEqual(moth.training, { res: 28 });
  assert.equal(moth.bond, 45);
  assert.deepEqual(SPECIES.bellmantle?.elements, ["spirit", "gale"]);
  assert.equal(SPECIES.bellmantle?.classification, "insect");
  assert.ok(moth.knownSkills?.includes("wake_dust"));
  assert.ok(moth.knownSkills?.includes("bellflight"));
  assert.equal(SKILLS.wake_dust?.status, "curse");
  assert.equal(SKILLS.bellflight?.mpDrain, 6);
});
