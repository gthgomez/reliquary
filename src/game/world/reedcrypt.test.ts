import assert from "node:assert/strict";
import test from "node:test";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { createChronicleState, getChronicleAchievements, reduceChronicle } from "../systems/chronicle.ts";
import { SPECIAL_INTERACTIONS, WARP_TABLE } from "./interactions.ts";
import { isOccupied } from "./movement.ts";
import { reachableTiles } from "./reachability.ts";

test("Reedcrypt offers two reachable rooms and a retreat to the unchanged Crownpool approach", () => {
  const pool = MAPS.crownpool!;
  const intake = MAPS.reedcrypt_intake;
  const reservoir = MAPS.reedcrypt_reservoir;
  assert.ok(intake && reservoir, "both authored rooms are registered");
  const hatch = pool.objects.find((object) => object.interact === "enter_reedcrypt");
  assert.ok(hatch);
  assert.ok(!isOccupied(pool, {}, hatch.x, hatch.y), "the new landmark preserves existing saved positions");
  assert.ok(reachableTiles(pool, pool.spawn, {}).has(`${hatch.x},${hatch.y + 1}`));
  assert.deepEqual(WARP_TABLE.enter_reedcrypt, { to: intake.id, ...intake.spawn });

  const intakeAccess = reachableTiles(intake, intake.spawn, {});
  assert.ok(intakeAccess.has("4,6"), "the clue is reachable");
  assert.ok(intakeAccess.has("10,6"), "the bypass wheel is reachable");
  assert.ok(intakeAccess.has("7,3"), "the inner gate is reachable");
  assert.equal(WARP_TABLE.enter_reedcrypt_reservoir?.gate?.flag, "reedcrypt_sluice_open");
  assert.deepEqual(WARP_TABLE.enter_reedcrypt_reservoir?.to, reservoir.id);
  assert.equal(SPECIAL_INTERACTIONS.reedcrypt_sluice?.kind, "world-switch");

  const reservoirAccess = reachableTiles(reservoir, reservoir.spawn, {});
  assert.ok(reservoirAccess.has("7,4"), "the waterkeepers can be reached without crossing an encounter patch");
  assert.ok(reservoir.encounterRegions?.some((region) => region.encounters.some((entry) => entry.species === "bogwallow")));
  for (const [map, destination] of [[reservoir, intake], [intake, pool]] as const) {
    const exit = map.warps.find((warp) => warp.to === destination.id);
    assert.ok(exit);
    assert.ok(reachableTiles(map, map.spawn, {}).has(`${exit.x},${exit.y}`));
    assert.ok(!isOccupied(destination, {}, exit.tx, exit.ty));
  }
});

test("Reedcrypt has separately defined repeat loot, first victory loot and a committed discovery title", () => {
  const watch = FIXED_ENCOUNTERS.reedcrypt_watch;
  assert.ok(watch?.repeatable && watch.canFlee && !watch.canBind);
  assert.deepEqual(watch.requiredFlags, ["defeated_slime_king", "reedcrypt_sluice_open"]);
  assert.deepEqual(watch.firstWinItems, { relic_sigil: 1 });
  assert.deepEqual(watch.rewards, { gold: 42, items: { greater_tonic: 1 } });

  const state = createChronicleState();
  assert.ok(!getChronicleAchievements(state).some(({ id }) => id === "reedcrypt-sluice"));
  const committed = reduceChronicle(state, {
    type: "discovery", committed: true, locationId: "reedcrypt_intake", discoveryId: "reedcrypt_sluice_open",
  });
  assert.ok(getChronicleAchievements(committed).some(({ id }) => id === "reedcrypt-sluice"));
});
