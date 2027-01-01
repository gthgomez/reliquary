import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBeast } from "../content.ts";
import { BRIAR_SIGHTING } from "../world/briar-habitats.ts";
import { trailInterest } from "../world/trail-interest.ts";
import { hasRoadLandmarks, waymarkSheet } from "./first-road.ts";

test("a missing or malformed road sheet leaves the painted world in place", () => {
  const sheet = { naturalWidth: 384, naturalHeight: 96 } as HTMLImageElement;
  assert.equal(waymarkSheet(sheet), sheet);
  assert.equal(waymarkSheet(undefined), undefined);
  assert.equal(waymarkSheet({ ...sheet, naturalHeight: 95 } as HTMLImageElement), undefined);
  assert.equal(waymarkSheet({ ...sheet, naturalWidth: 96 } as HTMLImageElement), undefined);
  assert.deepEqual(["elderhall", "grove", "briar_road", "inn"].map(hasRoadLandmarks), [true, true, true, false]);
});

test("the cart draws each starter's attention differently, and stops after the rescue", () => {
  const flags = { [BRIAR_SIGHTING.flag]: true };
  for (const [id, hint] of Object.entries({ emberkit: /spark/, mirewhelp: /trickle/, briarling: /tendrils/ })) {
    const beast = makeBeast(id, 5, { random: () => .5 });
    assert.match(trailInterest("briar_road", 14, 11, flags, beast)?.line ?? "", hint);
    assert.equal(trailInterest("briar_road", 14, 11, { ...flags, road_rescue: true }, beast), undefined);
    assert.equal(trailInterest("briar_road", 14, 25, flags, beast), undefined);
    assert.equal(trailInterest("inn", 14, 11, flags, beast), undefined);
  }
});

test("the north gate remembers a lit road and the discovery follows its own flag", () => {
  const beast = makeBeast("emberkit", 5, { random: () => .5 });
  const { x, y } = BRIAR_SIGHTING.object;
  assert.match(trailInterest("elderhall", 11, 7, {}, beast)?.line ?? "", /briars/);
  assert.match(trailInterest("elderhall", 11, 7, { road_waymark: true }, beast)?.line ?? "", /lamp/);
  assert.match(trailInterest("briar_road", x, y, {}, beast)?.line ?? "", /ears/);
  assert.equal(trailInterest("briar_road", x, y, { [BRIAR_SIGHTING.flag]: true, road_rescue: true }, beast), undefined);
});
