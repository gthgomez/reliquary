import assert from "node:assert/strict";
import test from "node:test";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { SPECIAL_INTERACTIONS, WARP_TABLE, validateInteractions } from "./interactions.ts";
import { reachableTiles } from "./reachability.ts";
import { chapterRouteRows, woodlandPalette } from "../render/terrain-atlas.ts";
import { WESTROAD_BELL, WESTROAD_KEEPER, WESTROAD_TRAVELER, WESTROAD_WATCH } from "./westroad.ts";

test("Hollow Crown rumor opens a reachable west-road hamlet and two-room expedition", () => {
  const ash = MAPS.ashenbarrow!;
  const road = MAPS.westroad!;
  const gallery = MAPS.hollowmere_underway!;
  const heart = MAPS.westroad_heart!;
  assert.ok(ash.objects.some((object) => object.interact === "enter_westroad"));
  assert.ok(reachableTiles(ash, ash.spawn, {}).has("3,14"));
  assert.ok(reachableTiles(road, road.spawn, {}).has("14,7"));
  assert.ok(reachableTiles(gallery, gallery.spawn, {}).has("7,3"));
  assert.ok(heart, "the Quiet Heart is a separately authored second room");
  assert.ok(reachableTiles(heart, heart.spawn, {}).has("6,4"));
  assert.deepEqual(WARP_TABLE.enter_westroad?.to, "westroad");
  const keeper = SPECIAL_INTERACTIONS.underway_keeper;
  const traveler = SPECIAL_INTERACTIONS.underway_traveler;
  const stayer = SPECIAL_INTERACTIONS.underway_stayer;
  assert.ok(keeper?.kind === "world-switch");
  assert.equal(keeper.needsFlag, "ending_seen");
  assert.ok(traveler?.kind === "world-switch");
  assert.equal(traveler.needsFlag, WESTROAD_KEEPER);
  assert.ok(stayer?.kind === "world-switch");
  assert.equal(stayer.needsFlag, WESTROAD_TRAVELER);
  assert.equal(WARP_TABLE.enter_hollowmere_underway?.to, "hollowmere_underway");
  assert.equal(WARP_TABLE.enter_westroad_heart?.to, "westroad_heart");
  assert.ok(WARP_TABLE.enter_westroad_heart?.gate?.flag === WESTROAD_BELL);
  assert.deepEqual(validateInteractions(MAPS), []);
  assert.equal(woodlandPalette("westroad"), "briar");
  assert.deepEqual(chapterRouteRows("hollowmere_underway"), { cave: 3, wall: 4, water: 7 });
  assert.deepEqual(chapterRouteRows("westroad_heart"), { cave: 3, wall: 4, water: 7 });
});

test("the listening bell gates the repeatable watch and its durable first reward", () => {
  const watch = FIXED_ENCOUNTERS[WESTROAD_WATCH.id]!;
  assert.deepEqual(watch.requiredFlags, [WESTROAD_BELL]);
  assert.equal(watch.repeatable, true);
  assert.equal(watch.onceFlag, "westroad_watch_first_win");
  assert.deepEqual(watch.firstWinItems, { relic_sigil: 1 });
  const guardian = SPECIAL_INTERACTIONS.westroad_guardian;
  assert.ok(guardian?.kind === "encounter");
  assert.equal(guardian.needsFlag, WESTROAD_BELL);
  assert.equal(watch.mapId, "westroad_heart");
});

test("the Ashvale chapter opens after the Quiet Heart and keeps a safe retreat", () => {
  const road = MAPS.westroad!;
  const sanctuary = MAPS.autumn_sanctuary!;
  const manor = MAPS.ashvale_manor!;
  assert.ok(road.objects.some(({ interact }) => interact === "enter_ashvale_sanctuary"));
  assert.ok(reachableTiles(sanctuary, sanctuary.spawn, {}).has("9,8"));
  assert.ok(reachableTiles(manor, manor.spawn, {}).has("7,9"));
  assert.ok(manor.objects.some(({ interact }) => interact === "exit_ashvale_manor"));
  assert.equal(manor.warps.length, 0, "the blocked south wall is exited through the reachable door interaction");
  assert.equal(WARP_TABLE.exit_ashvale_manor?.to, "autumn_sanctuary");
  assert.ok(reachableTiles(manor, manor.spawn, {}).has("3,9"), "the manor reward is reachable from its approach");
  assert.equal(WARP_TABLE.enter_ashvale_sanctuary?.gate?.flag, "westroad_watch_first_win");
  assert.equal(WARP_TABLE.enter_ashvale_manor?.gate?.flag, "sela_pledged");
  assert.equal(SPECIAL_INTERACTIONS.sanctuary_lantern?.kind, "world-switch");
  assert.equal(SPECIAL_INTERACTIONS.manor_mirror?.kind, "world-switch");
  assert.deepEqual(validateInteractions(MAPS), []);
});
