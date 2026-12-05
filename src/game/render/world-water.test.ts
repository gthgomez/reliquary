import assert from "node:assert/strict";
import { test } from "node:test";
import { MAPS } from "../maps.ts";
import { paintWorldWater } from "./world-water.ts";

test("water movement stays within visible deep water and follows reduced motion", () => {
  const map = MAPS.mirefen!;
  const marks: number[][] = [];
  const context = {
    canvas: { width: 320 },
    save() {},
    restore() {},
    fillRect(...rect: number[]) { marks.push(rect); },
  } as unknown as CanvasRenderingContext2D;
  const tile = 32;
  const cameraX = 6 * tile + 7;
  const cameraY = 3 * tile;
  const bottom = 14 * tile;
  paintWorldWater(context, map, tile, cameraX, cameraY, cameraY, bottom, 0, true);
  assert.equal(marks.length, 0);
  paintWorldWater(context, map, tile, cameraX, cameraY, cameraY, bottom, 0, false);
  assert.ok(marks.length > 0);
  for (const [left, top, width, height] of marks) {
    const x = Math.floor((left! + cameraX) / tile);
    const y = Math.floor((top! + cameraY) / tile);
    assert.equal(map.ground[y]?.[x], "w");
    assert.equal(Math.floor((left! + width! - 1 + cameraX) / tile), x);
    assert.equal(Math.floor((top! + height! - 1 + cameraY) / tile), y);
  }
  const first = marks.splice(0);
  paintWorldWater(context, map, tile, cameraX, cameraY, cameraY, bottom, 720, false);
  assert.notDeepEqual(marks, first);
});
