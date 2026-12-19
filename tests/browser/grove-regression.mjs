import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Independent of the game's map data. Change only after reviewing the new master and placement.
const defaultMaxGapMs = 250;
const master = "3f01c89de9ba3bf3abee5117fef9a681edf781659e4fbb21ac44619afd992eb2";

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
      if (image instanceof HTMLImageElement && image.naturalWidth === 512 && image.naturalHeight === 448 && args.length === 4 && args[2] === 512 && args[3] === 448) {
        state.terrain = this.canvas;
        // Capture the base before the renderer adds the separate underlay.
        state.pixels = this.getImageData(0, 0, 512, 448).data;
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
  assert.deepEqual(sample.placement, { destination: [0, 0, 512, 448], smoothing: false }, "Grove ground placement");
  assert.equal(sample.checked, 229376, "opaque Grove coverage");
  assert.equal(sample.wrong, 0, "Grove pixel mismatch");
  assert.equal(sample.fractional, false, "fractional terrain crop");
  const { frames } = sample;
  assert.ok(frames.length >= 3 && new Set(frames.map(([, x]) => x)).size > 1, "expected actual Grove camera pan");
  const gaps = frames.slice(1).map(([time], i) => time - frames[i][0]).sort((a, b) => a - b);
  const maxMs = gaps.at(-1);
  assert.ok(maxMs <= maxGap, `Grove draw gap ${maxMs} ms exceeded ${maxGap} ms`);
  return { frames: frames.length, maxMs, p95Ms: gaps[Math.ceil(0.95 * gaps.length) - 1], pixels: sample.checked };
}

export async function finishGrove(page) {
  const response = await page.request.get(new URL("/game/art/grove.webp", page.url()).href);
  const bytes = await response.body();
  assert.equal(createHash("sha256").update(bytes).digest("hex"), master, "unreviewed Grove art");
  const sample = await page.evaluate(async (png) => {
    const state = window.__groveRegression;
    state.stop();
    delete window.__groveRegression;
    if (!state.terrain) throw new Error("Missing Grove ground draw");
    const image = new Image();
    image.src = "data:image/webp;base64," + png;
    await image.decode();
    const ref = document.createElement("canvas");
    ref.width = 512;
    ref.height = 448;
    const ctx = ref.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const source = ctx.getImageData(0, 0, 512, 448).data;
    const actual = state.pixels;
    let checked = 0, wrong = 0;
    for (let i = 0; i < source.length; i += 4) {
      if (source[i + 3] !== 255) continue;
      checked++;
      if (source[i] !== actual[i] || source[i+1] !== actual[i+1] ||
          source[i+2] !== actual[i+2] || actual[i+3] !== 255) wrong++;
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
