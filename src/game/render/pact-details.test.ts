import assert from "node:assert/strict";
import { test } from "node:test";
import { paintPactDetails } from "./pact-details.ts";
import { drawings } from "./scene-art.generated.ts";

function capture(map: string, showPennants = true) {
  const pixels = new Map<number, string>();
  let depth = 0;
  const [width, height] = drawings[map]!.size;
  const brush = {
    fillStyle: "",
    save() { depth++; },
    restore() { depth--; },
    fillRect(x: number, y: number, w: number, h: number) {
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
      for (let j = y; j < y+h; j++) for (let i = x; i < x+w; i++) pixels.set(j*width+i, this.fillStyle);
    },
  };
  paintPactDetails(brush as unknown as CanvasRenderingContext2D, map, showPennants);
  assert.equal(depth, 0);
  return Array.from(pixels, ([p, color]) => ({ x: p % width, y: Math.floor(p / width), color }));
}

test("the three pact colors and embroidery hang above the stone circle", () => {
  const pixels = capture("grove");
  for (const [x, dye] of [[209,"#d85920"],[253,"#137b86"],[294,"#8b9728"]] as const) {
    const cloth = pixels.filter(p => Math.abs(p.x-x) <= 10 && p.y < 145);
    assert.ok(cloth.some(p => p.color === dye));
    assert.ok(cloth.filter(p => p.color === "#ffe6a2").length > 20);
  }
  assert.ok(!pixels.some(p => p.x >= 96 && p.x < 416 && p.y >= 160 && p.y <= 248));
});

test("Elderhall keeps the gate lane clear and the well apron centered", () => {
  const town = capture("elderhall");
  assert.ok(!town.some(p => p.x >= 320 && p.x < 384));
  for (const x of [420,508]) assert.ok(town.some(p => p.x === x && p.y === 349));
  assert.deepEqual(capture("wildwood"), []);
});

test("animated emblems retain the three hangers without doubling the painted cloth", () => {
  const pixels = capture("grove", false);
  for (const [x,y] of [[209,95],[253,87],[294,80]]) {
    assert.ok(pixels.some(p => p.x === x && p.y === y - 31));
    assert.ok(pixels.some(p => p.x === x && p.y === y - 2 && p.color === "#da9e49"));
    assert.ok(!pixels.some(p => p.x === x && p.y === y + 10));
  }
});
