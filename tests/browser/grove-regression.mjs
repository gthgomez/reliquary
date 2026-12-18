import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Independent of the game's map data. Change only after reviewing the new master and placement.
const defaultMaxGapMs = 250;
const master = "2424f6023e96436eed9df608662cf2fa72fe107330e349ed69f0dad0a785bd35";

export async function observeGrove(page) {
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const draw = proto.drawImage;
    // The scheduler decodes blob URLs. Track the terrain canvas by object identity
    // and compare its pixels with the separately pinned master after the pan.
    const state = { terrain: null, placement: null, frames: [], fractional: false };
    window.__groveRegression = state;
    proto.drawImage = function (image, ...args) {
      const result = draw.call(this, image, ...args);
      if (image instanceof HTMLImageElement && image.naturalWidth === 160 && image.naturalHeight === 48) {
        state.terrain = this.canvas;
        state.placement = { destination: args.slice(-4), smoothing: this.imageSmoothingEnabled };
      } else if (image === state.terrain && this.canvas.classList.contains("game-canvas") && args[3] > 1) {
        state.fractional ||= !args.every(Number.isInteger);
        state.frames.push([performance.now(), args[0]]);
      }
      return result;
    };
    state.stop = () => { proto.drawImage = draw; };
  });
}

export function checkGrove(sample, maxGap = defaultMaxGapMs) {
  assert.ok(Number.isFinite(maxGap) && maxGap > 0, "invalid Grove frame budget");
  assert.deepEqual(sample.placement, { destination: [96, 152, 320, 96], smoothing: false }, "ritual ground placement");
  assert.equal(sample.checked, 9016, "opaque ritual coverage");
  assert.equal(sample.wrong, 0, "ritual pixel mismatch");
  assert.equal(sample.fractional, false, "fractional terrain crop");
  const { frames } = sample;
  assert.ok(frames.length >= 3 && new Set(frames.map(([, x]) => x)).size > 1, "expected actual Grove camera pan");
  const gaps = frames.slice(1).map(([time], i) => time - frames[i][0]).sort((a, b) => a - b);
  const maxMs = gaps.at(-1);
  assert.ok(maxMs <= maxGap, `Grove draw gap ${maxMs} ms exceeded ${maxGap} ms`);
  return { frames: frames.length, maxMs, p95Ms: gaps[Math.ceil(0.95 * gaps.length) - 1], pixels: sample.checked };
}

export async function finishGrove(page) {
  const response = await page.request.get(new URL("/game/props/grove-ritual.png", page.url()).href);
  const bytes = await response.body();
  assert.equal(createHash("sha256").update(bytes).digest("hex"), master, "unreviewed Grove art");
  const sample = await page.evaluate(async (png) => {
    const state = window.__groveRegression;
    state.stop();
    delete window.__groveRegression;
    if (!state.terrain) throw new Error("Missing ritual ground draw");
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const ref = document.createElement("canvas");
    ref.width = 160;
    ref.height = 48;
    const ctx = ref.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const source = ctx.getImageData(0, 0, 160, 48).data;
    const actual = state.terrain.getContext("2d").getImageData(96, 152, 320, 96).data;
    let checked = 0, wrong = 0;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 320; x++) {
      const i = ((y >> 1) * 160 + (x >> 1)) * 4;
      if (source[i + 3] !== 255) continue; // translucent pixels depend on underlying grass
      const j = (y * 320 + x) * 4;
      checked++;
      if (source.subarray(i, i + 4).some((value, c) => value !== actual[j + c])) wrong++;
    }
    return { checked, wrong, placement: state.placement, frames: state.frames, fractional: state.fractional };
  }, bytes.toString("base64"));
  return checkGrove(sample, Number(process.env.RELIQUARY_GROVE_MAX_GAP_MS ?? defaultMaxGapMs));
}

export function checkUnbound(before, after) {
  assert.equal(after.mapId, "grove");
  assert.deepEqual([after.x, after.y], [4, 7], "walked across the starter row");
  assert.equal(after.party.length, 0, "crossing must not grant a starter");
  assert.ok(!after.flags.starter, "crossing must not commit a pact");
  assert.equal(after.gold, before.gold);
  assert.deepEqual(after.inventory, before.inventory, "crossing must not change inventory");
}
