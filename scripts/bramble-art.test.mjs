import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pngjs from "pngjs";
import { collectGameAssets } from "../src/game/assets.ts";
import { BRAMBLE_ANIMATION } from "../src/game/world/bramble-art.ts";

const png = (url) => pngjs.PNG.sync.read(readFileSync(new URL(`../public${url}`, import.meta.url)), { checkCRC: true });

test("Bramble's native runtime art has a matching still, occupied cells and disciplined alpha", () => {
  const { atlasUrl, width, height, columns, stillFrame, clips, pivotX, pivotY } = BRAMBLE_ANIMATION;
  const atlas = png(atlasUrl);
  const still = png("/game/sprites/npc/bramble.png");
  assert.equal(atlas.width, width * columns);
  assert.equal(atlas.height % height, 0);
  assert.deepEqual([still.width, still.height], [width, height]);
  assert.ok(pivotX > 0 && pivotX < width && pivotY > 0 && pivotY <= height);
  const cell = (frame) => {
    const image = new pngjs.PNG({ width, height });
    pngjs.PNG.bitblt(atlas, image, (frame % columns) * width, Math.floor(frame / columns) * height, width, height, 0, 0);
    return image.data;
  };
  assert.deepEqual(cell(stillFrame), still.data);
  const usedFrames = new Set(Object.values(clips).flatMap(({ frames }) => frames.map(({ frame }) => frame)));
  for (const frame of usedFrames) {
    const rgba = cell(frame);
    for (let x = 0; x < width; x += 1) {
      assert.equal(rgba[x * 4 + 3], 0, `frame ${frame} keeps the raised cap inside the top edge`);
      assert.equal(rgba[((height - 1) * width + x) * 4 + 3], 0, `frame ${frame} keeps feet inside the bottom edge`);
    }
    for (let y = 0; y < height; y += 1) {
      assert.equal(rgba[(y * width) * 4 + 3], 0, `frame ${frame} keeps paws inside the left edge`);
      assert.equal(rgba[(y * width + width - 1) * 4 + 3], 0, `frame ${frame} keeps the tail inside the right edge`);
    }
  }
  for (const { frames } of Object.values(clips)) {
    assert.ok(frames.length);
    for (const { frame, durationMs } of frames) {
      assert.ok(Number.isInteger(frame) && frame >= 0 && frame < columns * atlas.height / height);
      assert.ok(Number.isInteger(durationMs) && durationMs > 0);
      assert.ok(cell(frame).some((alpha, channel) => channel % 4 === 3 && alpha === 255));
    }
  }
  for (const name of ["dance", "danceAlt"]) {
    const duration = clips[name].frames.reduce((sum, frame) => sum + frame.durationMs, 0);
    assert.ok(duration >= 2000 && duration <= 3000, `${name} duration: ${duration}`);
  }
  assert.ok(atlas.data.every((alpha, channel) => channel % 4 !== 3 || alpha === 0 || alpha === 255));
});

test("all six Bramble portraits are distinct transparent pixels in the normal asset inventory", () => {
  const entries = collectGameAssets({ elderhallCandidate: true }).filter(({ key }) => key.startsWith("portrait_bramble-"));
  assert.equal(entries.length, 6);
  const images = entries.map(({ url }) => png(url));
  assert.equal(new Set(images.map(({ data }) => Buffer.from(data).toString("base64"))).size, entries.length);
  for (const { width, height, data } of images) {
    assert.deepEqual([width, height], [240, 312]);
    assert.ok(data.some((alpha, channel) => channel % 4 === 3 && alpha === 0));
    assert.ok(data.some((alpha, channel) => channel % 4 === 3 && alpha === 255));
    assert.ok(data.every((alpha, channel) => channel % 4 !== 3 || alpha === 0 || alpha === 255));
  }
});
