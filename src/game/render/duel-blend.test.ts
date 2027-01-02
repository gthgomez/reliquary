import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transition, track, blendPose } from "./duel-blend.ts";
import { decodeRig } from "./duel-rig.ts";
import { createSurface, frameRig, rasterize } from "./duel-raster.ts";

test("a second interruption starts at the last displayed pose and socket positions", () => {
  const last = new Float32Array([0.5, 1, 3, -0.8]),
    tr = track(4);
  assert.equal(transition(tr, last, "idle", 0, false), undefined);
  const mix = transition(tr, last, "cast", 20, false)!;
  assert.equal(mix.weight, 1);
  const next = new Float32Array(4);
  blendPose(next, mix);
  assert.deepEqual(next, last);
  const middle = transition(tr, next, "cast", 72, false)!;
  assert.ok(middle.weight > 0.45 && middle.weight < 0.55);
  const held = new Float32Array(4);
  blendPose(held, middle);
  const again = transition(tr, held, "recoil", 75, false)!;
  assert.deepEqual(again.source, held);
  assert.equal(transition(tr, held, "recoil", 120, false), undefined);
});
test("cut through long gaps and honor the animated contact marker", () => {
  const a = track(2),
    v = new Float32Array(2);
  transition(a, v, "idle", 10, false);
  assert.equal(transition(a, v, "strike", 40, false, 40)?.weight, 1);
  assert.equal(transition(a, v, "strike", 80, false, 0), undefined);
  assert.equal(transition(a, v, "cast", 110, true), undefined);
  assert.equal(transition(a, v, "idle", 1200, false), undefined);
  assert.equal(transition(a, v, "strike", 0, false), undefined);
});
for (const id of ["emberkit", "gutterrat"])
  test(id + " transitions retain the exact release and illuminate the coat", () => {
    const rig = decodeRig(
      Uint8Array.from(
        readFileSync(new URL("../../../public/game/cinema/" + id + ".rig", import.meta.url)),
      ).buffer,
    );
    const surface = createSurface(rig),
      view = frameRig(rig, 0.22, 0.1, 300, 190);
    const a = rasterize(surface, view, "idle", 0.1),
      saved = surface.pose.slice();
    const b = rasterize(surface, view, "cast", 0.29, undefined, { source: saved, weight: 1 });
    assert.deepEqual(a.mouth, b.mouth);
    const c = rasterize(surface, view, "cast", 0.29);
    const plain = surface.pixels.slice();
    const d = rasterize(surface, view, "cast", 0.29, undefined, undefined, 1);
    assert.deepEqual(c.mouth, d.mouth);
    assert.notDeepEqual(c.mouth, b.mouth);
    assert.ok(plain.some((value, i) => surface.pixels[i] > value + 10));
  });
