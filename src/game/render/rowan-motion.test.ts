import assert from "node:assert/strict";
import { test } from "node:test";
import { rowanMotion } from "./rowan-motion.generated.ts";
import { sampleRowanMotion, type RowanClip } from "./rowan-motion.ts";

test("the Blender bake spans all named Rowan performances with finite subframes", () => {
  for (const clip of Object.keys(rowanMotion.tracks) as RowanClip[]) {
    const { keys, poses } = rowanMotion.tracks[clip];
    assert.equal(keys.at(-1)?.[2], poses.length);
    for (let frame = 1; frame <= poses.length; frame += 0.25) {
      const { mix, t } = sampleRowanMotion(clip, frame);
      assert.ok(mix >= 0 && mix <= 1);
      assert.equal(t.length, 16 * 3);
      assert.ok(t.every(Number.isFinite));
    }
  }
});

test("the talisman follows Rowan's palm through the cast including depth", () => {
  const start = sampleRowanMotion("pact", 22).t;
  const thrust = sampleRowanMotion("pact", 29).t;
  assert.ok(thrust[45]! - start[45]! > 220);
  assert.ok(thrust[46]! < start[46]!);
  assert.ok(thrust[47]! - start[47]! > 6);
  assert.equal(thrust[37], 0, "back boot stays registered during the cast");
});

test("the held pose breathes above planted soles and closes seamlessly", () => {
  const start = sampleRowanMotion("idle", 1).t;
  const middle = sampleRowanMotion("idle", 19).t;
  const end = sampleRowanMotion("idle", 37).t;
  assert.deepEqual(start, end);
  assert.notDeepEqual(start.slice(9, 12), middle.slice(9, 12));
  assert.deepEqual(start.slice(36, 39), middle.slice(36, 39));
  assert.deepEqual(start.slice(42, 45), middle.slice(42, 45));
});

test("the charge and release use real atlas keys at both ends of each blend", () => {
  const key = sampleRowanMotion("signal", 27);
  assert.deepEqual(key.a, ["p", 4, 27]);
  assert.equal(key.mix, 0);
  const half = sampleRowanMotion("signal", 23.5);
  assert.ok(Math.abs(half.mix - 0.5) < 1e-7);
  assert.deepEqual(half.a, ["p", 3, 20]);
  assert.deepEqual(half.b, ["p", 4, 27]);
});
