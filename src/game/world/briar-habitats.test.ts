import assert from "node:assert/strict";
import { test } from "node:test";
import { MAPS } from "../maps.ts";
import { isOccupied } from "./movement.ts";
import { reachableTiles } from "./reachability.ts";
import { BRIAR_SURVEY, BRIAR_SITES, BRIAR_SIGHTING, briarObservation, briarSurvey, startBriarSurvey, settleBriarSurvey, withBriarHabitats } from "./briar-habitats.ts";
import { objectHidden } from "./object-state.ts";

test("Briar wildlife changes with the journey clock without changing collision or encounter tables", () => {
  const road = MAPS.briar_road!;
  const day = withBriarHabitats(road, 17 * 60 + 59);
  const night = withBriarHabitats(road, 18 * 60);
  for (const [scene, expected] of [[day, "dewslime"], [night, "hollowowl"]] as const) {
    assert.equal(scene.encounters, road.encounters);
    assert.equal(scene.warps, road.warps);
    assert.deepEqual(scene.objects.flatMap((object) => BRIAR_SITES.some((site) => site.id === object.id) ? [object.sprite] : []), [expected]);
    const reachable = reachableTiles(scene, scene.spawn, {});
    for (const { object: { x, y } } of BRIAR_SITES) {
      assert.equal(isOccupied(scene, {}, x, y), false);
      assert.ok(reachable.has(`${x},${y}`));
    }
  }
  assert.equal(withBriarHabitats(road, 1200), night);
  assert.equal(withBriarHabitats(MAPS.home!, 1200), MAPS.home);
});

test("observations validate the habitat and time, and first discoveries never reset with surveys", () => {
  const [day, night] = BRIAR_SITES;
  let flags = { starter: true } as Record<string, boolean>;
  assert.equal(briarObservation(flags, "elderhall", day.id, 500), null);
  assert.equal(briarObservation(flags, "briar_road", night.id, 500), null);
  assert.equal(briarObservation({}, "briar_road", day.id, 500), null);
  const first = briarObservation(flags, "briar_road", day.id, 500)!;
  assert.equal(first.first, true);
  flags = first.flags;
  assert.equal(briarObservation(flags, "briar_road", day.id, 510), null);
  assert.equal(briarSurvey(flags).state, "available");
  flags = startBriarSurvey(flags)!;
  assert.equal(startBriarSurvey(flags), null);
  assert.equal(settleBriarSurvey(flags), null);
  const second = briarObservation(flags, "briar_road", day.id, 500)!;
  assert.equal(second.first, false);
  assert.equal(briarObservation(second.flags, "briar_road", day.id, 500), null);
  assert.deepEqual(briarSurvey(second.flags).missing.map(({ id }) => id), [night.id]);
  flags = briarObservation(second.flags, "briar_road", night.id, 1100)!.flags;
  assert.equal(briarSurvey(flags).state, "ready");
  const settled = settleBriarSurvey(flags)!;
  assert.equal(briarSurvey(settled).state, "available");
  assert.equal(settleBriarSurvey(settled), null);
  assert.equal(briarObservation(settled, "briar_road", night.id, 1100), null);
  assert.equal(BRIAR_SURVEY.id, "briar_field_survey");
});

test("the optional road sighting stays available after leaving and leaves only after engagement", () => {
  const scene = withBriarHabitats(MAPS.briar_road!, 12 * 60);
  const sighting = scene.objects.find(({ id }) => id === BRIAR_SIGHTING.id)!;
  assert.equal(sighting.sprite, "gutterrat");
  assert.equal(sighting.solid, false);
  assert.equal(objectHidden(sighting, {}), true);
  assert.equal(objectHidden(sighting, { starter: true }), false);
  assert.equal(objectHidden(sighting, { starter: true, [BRIAR_SIGHTING.flag]: true }), true);
  const reachable = reachableTiles(scene, scene.spawn, { starter: true });
  assert.ok(reachable.has(`${sighting.x},${sighting.y}`));
});
