import assert from "node:assert/strict";
import { test } from "node:test";
import {
  openingIndexData,
  openingVertexData,
  briarPlantData,
  crossingPlantData,
} from "./opening-stage.generated.ts";
import { drawOpeningStage, openingView } from "./opening-stage.ts";
import { stagePulse } from "./road-stage.ts";
import type { BattleGate, FramePlan } from "./battle-director.ts";

test("the opening moves through 35 degrees and lands on the reference camera", () => {
  const start = openingView(915, 412, 0);
  assert.ok(Math.abs((Math.atan2(start.sine, start.cosine) * 180) / Math.PI - 35) < 0.0001);
  let previous = start.sine;
  for (let index = 1; index < 31; index++) {
    const camera = openingView(915, 412, index / 30);
    assert.ok(camera.sine < previous);
    assert.ok(Math.abs(Math.hypot(camera.x, camera.y - 4.8) - 4.8) < 0.0001);
    previous = camera.sine;
  }
  const end = openingView(915, 412, 1);
  assert.equal(Math.abs(end.x), 0);
  assert.equal(end.y, 0);
  assert.equal(end.cosine, 1);
  assert.deepEqual(openingView(915, 412, 3), end);
});

test("the portrait opening holds the painted arch inside its framing", () => {
  const portrait = openingView(412, 915, 1);
  const archXAtRest = 0.59;
  const projected = (archXAtRest - 0.5) * 2 * portrait.cropX + portrait.center;
  assert.ok(projected > -0.3 && projected < 0.3);
  assert.equal(portrait.cropY, 1);
  assert.ok(portrait.cropX > 1);
});

test("Blender exports valid ground, stone front and rear/return geometry", () => {
  const vertices = Buffer.from(openingVertexData, "base64");
  const indices = Buffer.from(openingIndexData, "base64");
  assert.equal(vertices.length % 24, 0);
  assert.equal(indices.length % 6, 0);
  const materials = new Set<number>();
  for (let index = 0; index < vertices.length; index += 24) {
    for (let j = 0; j < 6; j++) assert.ok(Number.isFinite(vertices.readFloatLE(index + j * 4)));
    materials.add(vertices.readFloatLE(index + 20));
  }
  assert.deepEqual(materials, new Set([0, 1, 2]));
  const vertexCount = vertices.length / 24;
  for (let index = 0; index < indices.length; index += 2) {
    assert.ok(indices.readUInt16LE(index) < vertexCount);
  }
  assert.ok(indices.length / 6 < 15_000);
});

test("SSR politely defers to the existing painted stage", () => {
  assert.equal(drawOpeningStage({} as CanvasRenderingContext2D, 915, 412, 0, 0), false);
});

test("authored verge sets use finite, rooted geometry and bounded batch sizes", () => {
  for (const packed of [briarPlantData, crossingPlantData]) {
    const bytes = Buffer.from(packed, "base64");
    assert.equal(bytes.length % 72, 0);
    assert.ok(bytes.length >= 3600 && bytes.length / 72 < 2600);
    const weights = new Set<number>();
    for (let offset = 0; offset < bytes.length; offset += 24) {
      for (let j = 0; j < 5; j++) assert.ok(Number.isFinite(bytes.readFloatLE(offset + j * 4)));
      assert.ok(
        bytes.readFloatLE(offset + 4) >= 2.1,
        "all plants occupy the near shot before the horizon",
      );
      weights.add(bytes[offset + 23]!);
    }
    assert.ok(weights.has(0) && weights.has(255) && weights.size > 2);
  }
});

test("wind pulses follow contact and binding while quiet turns have no impulse", () => {
  const gate = { w: 915, h: 412 } as BattleGate;
  const base = { actor: "player", foe: { x: 695, y: 263 }, recovery: 0.25 } as FramePlan;
  assert.equal(stagePulse(gate, base)[3], 0);
  const hit = stagePulse(gate, { ...base, hurt: true });
  assert.equal(hit[0], 695 / 915);
  assert.equal(hit[1], 263 / 412);
  assert.equal(hit[3], 0.5625);
  assert.equal(stagePulse(gate, { ...base, hurt: true, recovery: 1 })[3], 0);
  assert.equal(stagePulse(gate, { ...base, binding: true, progress: 0.5 })[3], 0.73);
});
