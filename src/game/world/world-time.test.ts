import assert from "node:assert/strict";
import { test } from "node:test";
import { collectGameAssets } from "../assets.ts";
import { SPECIES } from "../content.ts";
import { MAPS } from "../maps.ts";
import { pickInteractObject } from "./interaction.ts";
import { isOccupied } from "./movement.ts";
import { reachableTiles } from "./reachability.ts";
import {
  elderhallNightEncounterAt,
  HOLLOWMERE_LANTERN,
  inspectHollowmereLantern,
  withElderhallRevisited,
} from "./elderhall-revisited.ts";
import {
  advanceWorldMinutes,
  elderhallNightActivity,
  elderhallNightEncounters,
  INITIAL_WORLD_MINUTES,
  isNight,
  nightWashAlpha,
  restUntil,
  worldClockLabel,
} from "./world-time.ts";

test("the persistent clock advances committed minutes and rests to the next dawn or dusk", () => {
  assert.equal(INITIAL_WORLD_MINUTES, 8 * 60);
  assert.equal(advanceWorldMinutes(17 * 60 + 25), 17 * 60 + 30);
  assert.equal(restUntil(17 * 60 + 25, "dawn"), 30 * 60);
  assert.equal(restUntil(9 * 60, "dusk"), 18 * 60);
  assert.equal(restUntil(18 * 60, "dusk"), 42 * 60, "resting at dusk reaches the next dusk");
  assert.equal(worldClockLabel(0), "12:00 AM");
  assert.equal(worldClockLabel(19 * 60 + 5), "7:05 PM");
});

test("night lighting and village activity change at authored dusk and deep-night thresholds", () => {
  assert.equal(isNight(17 * 60 + 55), false);
  assert.equal(isNight(18 * 60), true);
  assert.equal(isNight(5 * 60 + 55), true);
  assert.equal(isNight(6 * 60), false);
  assert.equal(elderhallNightActivity(20 * 60), "lamps-lit");
  assert.equal(elderhallNightActivity(23 * 60), "deep-night");
  assert.ok(nightWashAlpha(23 * 60) > nightWashAlpha(20 * 60));
  assert.equal(nightWashAlpha(12 * 60), 0);
});

test("the lamp and night-only lamplighter are stable runtime additions that preserve the approved map", () => {
  const source = MAPS.elderhall;
  const before = JSON.stringify(source);
  const revisited = withElderhallRevisited(source, false);
  const night = withElderhallRevisited(source, true);
  assert.equal(JSON.stringify(source), before);
  assert.notEqual(revisited, source);
  assert.equal(revisited.objects.at(-1)?.id, HOLLOWMERE_LANTERN.id);
  assert.equal(revisited.npcs.some((npc) => npc.id === "tallow"), false);
  assert.equal(night.npcs.at(-1)?.talk, "tallow");
  assert.equal(withElderhallRevisited(source, false), revisited, "day map identity is stable for terrain caches");
  assert.equal(withElderhallRevisited(source, true), night, "night map identity is stable for terrain caches");
  assert.deepEqual(HOLLOWMERE_LANTERN.interactZone, { x: 0, y: 1, w: 1, h: 1 });
  assert.equal(HOLLOWMERE_LANTERN.solid, true, "the lamp post provides a clean stop to inspect it");
  assert.ok(collectGameAssets().some((asset) => asset.key === "npc_traveler"), "Tallow uses an already shipped NPC sprite");
  assert.equal(withElderhallRevisited(MAPS.grove), MAPS.grove);
  assert.equal(isOccupied(night, {}, 20, 13), true, "the player can face the lamp from the south approach");
  assert.equal(isOccupied(night, {}, 20, 14), false);
  assert.ok(reachableTiles(night, night.spawn, {}).has("20,14"), "the south approach remains reachable from the village spawn");
  const target = pickInteractObject(revisited.objects, 20, 13);
  assert.equal(
    target?.interact,
    "hollowmere_lantern",
    "the lamp is discovered by facing it and interacting",
  );
});

test("night grass supports rare owl encounters while the same spot is ordinary by day", () => {
  assert.equal(elderhallNightEncounterAt("elderhall", 19, 14, 17 * 60), null);
  const night = elderhallNightEncounterAt("elderhall", 19, 14, 20 * 60)!;
  assert.equal(night.rate, 0.12);
  assert.deepEqual(
    night.encounters.map((encounter) => encounter.species),
    ["mothwisp", "hollowowl"],
  );
  assert.ok(night.encounters.every((encounter) => Boolean(SPECIES[encounter.species])));
  assert.ok(
    night.encounters[0]!.w > night.encounters[1]!.w,
    "the Hollowowl remains rare among local nocturnal wildlife",
  );
  assert.deepEqual(elderhallNightEncounters(17 * 60), []);
  assert.deepEqual(
    elderhallNightEncounters(20 * 60).map(({ species }) => species),
    ["mothwisp", "hollowowl"],
  );
});

test("the Warden's Lamp discovery requires interaction and is permanent after its first claim", () => {
  assert.equal(
    inspectHollowmereLantern("elderhall", "hollowmere_lantern", false)?.id,
    "hollowmere_lantern",
  );
  assert.equal(inspectHollowmereLantern("elderhall", "hollowmere_lantern", true), null);
  assert.equal(inspectHollowmereLantern("elderhall", "another object", false), null);
  assert.equal(inspectHollowmereLantern("grove", "hollowmere_lantern", false), null);
});
