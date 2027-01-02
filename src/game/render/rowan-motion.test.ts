import assert from "node:assert/strict";
import { test } from "node:test";
import { rowanMotion } from "./rowan-motion.generated.ts";
import { sampleRowanMotion, sampleRowanTurn, type RowanClip } from "./rowan-motion.ts";

test("the Blender bake spans all named Rowan performances with finite subframes", () => {
  for (const clip of Object.keys(rowanMotion.tracks) as RowanClip[]) {
    const { keys, poses } = rowanMotion.tracks[clip];
    assert.equal(keys.at(-1)?.[2], poses.length);
    for (let frame = 1; frame <= poses.length; frame += 0.25) {
      const { mix, t } = sampleRowanMotion(clip, frame);
      assert.ok(mix >= 0 && mix <= 1);
      assert.equal(t.length, 20 * 3);
      assert.ok(t.every(Number.isFinite));
    }
  }
});

test("the angle sheet changes the opening and greeting silhouettes while the supporting sole holds", () => {
  for (const [clip, cel, matchFrame, heldThrough, direction] of [
    ["signal", 0, 4, 7, -1],
    ["greet", 1, 6, 12, 1],
  ] as const) {
    const turn = sampleRowanTurn(clip, matchFrame, true);
    assert.deepEqual(turn.a, ["r", cel, matchFrame]);
    assert.ok(turn.heading * direction > 0.2);
    const plant = sampleRowanTurn(clip, 1, true).t.slice(42, 45);
    for (let frame = 1; frame <= heldThrough; frame += .25) {
      const sample = sampleRowanTurn(clip, frame, true);
      assert.deepEqual(sample.t.slice(42, 45), plant);
      assert.ok(sample.t.every(Number.isFinite));
    }
    assert.deepEqual(sampleRowanTurn(clip, matchFrame, false), sampleRowanMotion(clip, matchFrame));
    assert.ok(sampleRowanTurn(clip, heldThrough, true).heading * direction < 0.15);
  }
});

test("the collar, hair tip, near sleeve and free glove travel relative to their supporting bones", () => {
  const before = sampleRowanTurn("greet", 6, true).t;
  const after = sampleRowanTurn("greet", 16, true).t;
  for (const [part, parent] of [[16, 4], [17, 5], [18, 2], [19, 6]] as const) {
    const local = (positions: number[]) => positions.slice(part * 3, part * 3 + 3)
      .map((value, axis) => value - positions[parent * 3 + axis]!);
    assert.notDeepEqual(local(before), local(after));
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

test("Rowan pushes off one planted foot and lifts the other into the cast", () => {
  for (const [clip, anticipation, passing, contact] of [
    ["signal", 20, 25, 27],
    ["pact", 22, 27, 29],
  ] as const) {
    const prep = sampleRowanMotion(clip, anticipation).t;
    const lifted = sampleRowanMotion(clip, passing).t;
    const planted = sampleRowanMotion(clip, contact).t;
    assert.deepEqual(prep.slice(36, 39), planted.slice(36, 39));
    assert.ok(lifted[43]! < planted[43]! - 15);
  }
});

test("the cape follows the command and cast after the arm makes contact", () => {
  for (const [clip, contact, trailing] of [
    ["signal", 27, 29],
    ["pact", 29, 33],
    ["command", 16, 20],
  ] as const) {
    const at = sampleRowanMotion(clip, contact).t;
    const after = sampleRowanMotion(clip, trailing).t;
    assert.ok(after[30]! < at[30]! - 20);
    assert.ok(after[32]! < at[32]! - 15);
    assert.ok(Math.abs(after[45]! - at[45]!) < 8);
  }
});

test("the greeting settles forward over the same planted front foot", () => {
  const offer = sampleRowanMotion("greet", 22).t;
  const settle = sampleRowanMotion("greet", 42).t;
  assert.deepEqual(offer.slice(42, 45), settle.slice(42, 45));
  assert.ok(settle[10]! > offer[10]! + 20);
});
