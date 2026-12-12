/** Render matched, real-input journeys against an immutable static game build.
 * node --experimental-strip-types tests/browser/scene-art.mjs <static> <sha256> <evidence> [presets...]
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { isNight } from "../../src/game/world/world-time.ts";
import { surroundFor } from "../../src/game/render/scene-art.ts";
import { studies } from "../../src/game/render/pose-art.generated.ts";
import { drawings } from "../../src/game/render/scene-art.generated.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const [root, digest, output, ...presets] = process.argv.slice(2);
assert.ok(root && /^[a-f0-9]{64}$/.test(digest) && output);
const hash = (data) => createHash("sha256").update(data).digest("hex");
const staticRoot = resolve(root);
assert.equal(elderhallArtifactDigest(staticRoot), digest);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const directions = {
  North: ["KeyW", 0, -1, "South"], East: ["KeyD", 1, 0, "West"],
  South: ["KeyS", 0, 1, "North"], West: ["KeyA", -1, 0, "East"],
};
const scenes = {
  grove: [8, 8, "North"], elderhall: [10, 9, "North"], crownpool: [12, 8, "West"],
  briar_road: [12, 10, "East"], wildwood: [10, 9, "North"], mirefen: [10, 7, "East", 1150],
  autumn_sanctuary: [9, 9, "North"], ashvale_manor: [7, 7, "North"], reedcrypt_intake: [7, 6, "North"],
  home: [5, 7, "West"], inn_in: [6, 8, "West"], shop_in: [5, 7, "West"], guild_in: [6, 9, "West"],
  elderhall_cellar: [7, 9, "West"], ashenbarrow: [9, 14, "North"], cairn_vault: [7, 9, "North"],
  hollowmere_underway: [6, 9, "North"], keep_inn: [6, 8, "West"], keep_shop: [5, 7, "West"],
  meridian_well: [7, 9, "North"], reedcrypt_reservoir: [7, 10, "North"], thornkeep: [10, 14, "North"],
  warden_hall: [7, 10, "North"], westroad: [3, 7, "North"], westroad_heart: [6, 8, "North"],
  briar_camp: [5, 8, "East"],
  "grove-oak": [11, 3, "East"], "grove-sign": [7, 9, "East"],
  "elderhall-night": [10, 9, "North", 1310], "crownpool-grate": [5, 15, "North"],
  "elderhall-market": [17, 6, "East"], "elderhall-lamps": [17, 6, "East", 1310],
  "elderhall-post": [10, 6, "East"], "crownpool-echo": [13, 7, "East"],
  "grove-dusk": [8, 8, "North", 1079], "grove-dawn": [8, 8, "North", 359],
};
// Keep the route unchanged for the night comparisons.
for (const map of Object.keys(drawings)) {
  if (surroundFor(map) !== "canopy") continue;
  scenes[map + "-midnight"] = [...scenes[map].slice(0, 3), 1350];
}
const views = [
  ["portrait", 390, 844, true], ["landscape", 844, 390, true], ["desktop", 1280, 800, false],
];
const mode = process.env.SCENE_ART_MODE ?? "candidate";
const clip = process.env.SCENE_ART_VIDEO === "1";
const reduced = process.env.SCENE_ART_REDUCED === "1";
const report = { digest, mode, reduced, clip, samples: [], input: "keyboard or touch, prepared v12 save, fixed encounter roll" };
function fixture(id, x, y, worldMinutes, walk) {
  const wild = id === "grove";
  const lead = makeBeast("emberkit", 14, { nickname: "Kindling", random: () => .5 });
  lead.uid = "art-qualification-kindling";
  return {
    version: 12, worldRevision: 5, playerName: "Rowan", mapId: id, x, y,
    dir: walk === "East" ? 2 : walk === "West" ? 1 : 3, worldMinutes,
    gold: 217, playTime: 0, inventory: { tonic: 3, common_sigil: 4 },
    party: wild ? [] : [lead], box: [],
    flags: wild ? {} : { starter: true, boss_slime: true, westroad_watch_first_win: true, sela_pledged: true },
    seen: wild ? {} : { emberkit: true }, caught: wild ? {} : { emberkit: true }, journeySeed: 1,
  };
}

async function run(browser, url, preset, [view, width, height, touch]) {
  const id = preset.split("-")[0];
  const [x, y, walk, minute = 540] = scenes[preset];
  const save = fixture(id, x, y, minute, walk);
  if (preset === "crownpool-echo") save.flags.defeated_slime_king = true;
  const name = preset + "-" + view;
  const errors = [];
  const sample = { name, width, height, id, errors, fixture: hash(JSON.stringify(save)) };
  report.samples.push(sample);
  const viewport = { width, height };
  const context = await browser.newContext({
    viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, serviceWorkers: "block",
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(clip && (!touch || view === process.env.SCENE_ART_VIEW) ? { recordVideo: { dir: output, size: viewport } } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const video = page.video();
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + new URL(r.url()).pathname); });
  const activate = (target) => touch ? target.tap() : target.click();
  async function commit() {
    await activate(button(page, "Menu"));
    await activate(button(page, "Save"));
    await page.getByRole("dialog", { name: "Lantern", exact: true }).waitFor({ state: "hidden" });
    const { mapId, x, y, worldMinutes } = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    return [mapId, x, y, worldMinutes];
  }
  async function quiet() {
    await page.waitForFunction(() => ![...document.querySelectorAll(".location-arrival-banner, .toast, .app-status")]
      .some(node => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden"));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  async function step(dir) {
    const cadence = page.evaluate(() => new Promise(resolve => {
      const times = [];
      const tick = now => {
        times.push(now);
        if (times.length === 37) resolve(times.slice(1).map((v, i) => +(v - times[i]).toFixed(2)));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    if (touch) await button(page, dir).tap();
    else await page.keyboard.press(directions[dir][0], { delay: 70 });
    return cadence;
  }
  try {
    if (mode === "fallback") {
      sample.aborts = 0;
      await page.route("**/game/art/" + id + "-layers.webp*", r => { sample.aborts++; return r.abort(); });
    }
    const checkLight = mode === "candidate" && ["grove-midnight", "wildwood-midnight"].includes(preset);
    if (checkLight) {
      const { sheet, layers } = drawings[id];
      const source = layers.find(layer => layer.effect === "vesper").source;
      const { size, clips, cell } = studies.rowan;
      // A non-idle crop can only be shown during movement. Check the
      // scenery layer, the exact Rowan crop and the final visible draw in
      // that order, excluding the grade and stationary companion masks.
      const strides = Object.values(clips).flatMap(clip => clip.slice(1));
      const { size: groveSheet, cell: groveCell, clips: { briarling } } = studies.grovekin;
      await page.addInitScript(({ sheet, source, size, strides, cell, groveSheet, groveCell, briarling }) => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        const walker = new WeakMap(), passes = new WeakMap();
        const kin = new WeakSet(), grade = new WeakMap();
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          const out = this.canvas;
          if (args.length === 8 && image.naturalWidth === size[0] && image.naturalHeight === size[1]
              && out.width === cell[0] && out.height === cell[1]
              && strides.some(([x, y]) => x === args[0] && y === args[1])) {
            walker.set(out, args.slice(0, 2));
          }
          // The scheduler decodes object URLs. Identify the sheet and the
          // precise registered crop, just as for the moving player above.
          if (args.length === 8 && image.naturalWidth === groveSheet[0] && image.naturalHeight === groveSheet[1]
              && out.width === groveCell[0] && out.height === groveCell[1]
              && args[2] === groveCell[0] && args[3] === groveCell[1]
              && briarling.some(([x, y]) => x === args[0] && y === args[1])) kin.add(out);
          if (!window.checkingStride) return draw.call(this, image, ...args);
          // Check the separate multiply layer. The russet starter keeps some
          // of the blue wash but its face must separate from the dark bank.
          if (this.globalCompositeOperation === "destination-out" && kin.has(image)
              && !window.gradedKin && this.globalAlpha < 1) {
            const [x, y, w, h] = args.slice(-4);
            const before = this.getImageData(x, y, w, h).data;
            draw.call(this, image, ...args);
            const after = this.getImageData(x, y, w, h).data;
            let pixels = 0;
            for (let i = 3; i < before.length; i += 4) {
              if (before[i] === 255 && after[i] >= 32 && after[i] <= 64) pixels++;
            }
            grade.set(out, pixels);
            return;
          }
          if (out.classList.contains("game-canvas") && this.globalCompositeOperation === "multiply" && grade.has(image)) {
            window.gradedKin = grade.get(image);
            grade.delete(image);
          }
          if (image.naturalWidth === sheet[0] && image.naturalHeight === sheet[1]
              && source.every((value, index) => value === args[index])) {
            passes.set(out, { pixels: 0 });
          }
          if (out.classList.contains("game-canvas") && passes.has(image)) {
            const pass = passes.get(image);
            if (pass.pixels > (window.maskedLight?.pixels ?? 0)) window.maskedLight = pass;
            passes.delete(image);
          }
          if (this.globalCompositeOperation !== "destination-out" || !passes.has(out) || !walker.has(image)) {
            return draw.call(this, image, ...args);
          }
          const [x, y, w, h] = args.slice(-4);
          const before = this.getImageData(x, y, w, h).data;
          draw.call(this, image, ...args);
          const after = this.getImageData(x, y, w, h).data;
          let pixels = 0;
          for (let i = 3; i < before.length; i += 4) {
            if (before[i] > 24 && after[i] === 0) pixels++;
          }
          passes.set(out, { pixels, stride: walker.get(image) });
        };
      }, { sheet, source, size, strides, cell, groveSheet, groveCell, briarling });
    }
    await page.addInitScript(({ key, save }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
      Math.random = () => .99;
      // Record entry before the save menu or quiet-screen wait can conceal a
      // flash of the old floor. This code lives only in the browser harness.
      const observer = new MutationObserver(() => {
        if (!document.querySelector("[data-world-map]")) return;
        observer.disconnect();
        requestAnimationFrame(() => { performance.mark("test:first-world-frame"); });
      });
      observer.observe(document, { childList: true, subtree: true, attributeFilter: ["data-world-map"] });
    }, { key: SAVE_KEY, save });
    const start = performance.now();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await activate(button(page, "Continue"));
    await worldMap(page, id).waitFor();
    await button(page, "Menu").waitFor();
    sample.toWorld = Math.round(performance.now() - start);
    assert.equal(await page.evaluate(() => !!(window.__controlsTest || window.__reliquary?.startBattleWith)), false);
    sample.start = await commit();
    assert.deepEqual(sample.start, [id, x, y, minute]);
    const layers = ["art_" + id];
    if (drawings[id]?.sheet) layers.push("art_" + id + "-layers");
    if (mode === "candidate") {
      await page.waitForFunction(keys => keys.every(key =>
        performance.getEntriesByName("reliquary:image-decode:" + key).length), layers);
      sample.entry = await page.evaluate(keys => {
        const first = performance.getEntriesByName("test:first-world-frame")[0].startTime;
        const at = key => {
          const e = performance.getEntriesByName("reliquary:image-decode:" + key)[0];
          return e ? Math.round(e.startTime + e.duration - first) : null;
        };
        return { firstFrameMs: Math.round(first), paintingMs: Math.max(...keys.map(at)), playerMs: at("pose_rowan") };
      }, layers);
    }
    await quiet();
    if (mode === "fallback") assert.ok(sample.aborts > 0);
    sample.frame = await page.locator(".game-canvas").evaluate(canvas =>
      [canvas.width, canvas.height, document.documentElement.scrollWidth - innerWidth]);
    assert.ok(sample.frame[2] <= 0);
    sample.border = await page.locator(".game-canvas").evaluate(c => {
      const ctx = c.getContext("2d");
      const bottom = [...ctx.getImageData(1, c.height-1, 1, 1).data];
      const rect = c.getBoundingClientRect();
      return { bottom, css: getComputedStyle(c).backgroundColor, viewport: getComputedStyle(c.parentElement).backgroundColor,
        stack: document.elementsFromPoint(22, rect.bottom - 10).map(e => [e.className, getComputedStyle(e).backgroundColor]),
        position: [rect.top, rect.bottom] };
    });
    if (mode === "candidate" && view === "portrait") {
      assert.ok(sample.frame[1] <= drawings[id].size[1], "portrait extends beyond painted map");
      assert.ok(sample.border.bottom[3] > 0, "empty band below painted map");
    }
    async function verifyNight(at) {
      if (mode !== "candidate") return;
      const expected = surroundFor(id) === "canopy" && isNight(at);
      assert.equal(await worldMap(page, id).getAttribute("data-night"), expected ? "true" : null, name);
    }
    await verifyNight(minute);
    sample.still = hash(await page.screenshot({ path: join(output, name + ".png") }));
    const [, dx, dy, back] = directions[walk];
    if (checkLight) await page.evaluate(() => { window.checkingStride = true; });
    sample.forward = await step(walk);
    if (checkLight) {
      const mask = await page.evaluate(() => {
        window.checkingStride = false;
        return window.maskedLight;
      });
      sample.shielded = mask?.pixels ?? 0;
      sample.stride = mask?.stride;
      if (preset === "grove-midnight") {
        sample.gradedBriarling = await page.evaluate(() => window.gradedKin ?? 0);
        assert.ok(sample.gradedBriarling >= 48, "Briarling needs a readable silhouette in the night shade");
      }
      assert.ok(sample.shielded >= 32, name + ": scenery light must clear Rowan mid-stride, got " + sample.shielded);
    }
    sample.at = await commit();
    assert.deepEqual(sample.at, [id, x+dx, y+dy, minute+1]);
    await quiet();
    await verifyNight(minute+1);
    await page.screenshot({ path: join(output, name + "-step.png") });
    sample.reverse = await step(back);
    sample.end = await commit();
    assert.deepEqual(sample.end, [id, x, y, minute+2]);
  } catch (e) {
    errors.push(String(e.stack || e));
    await page.screenshot({ path: join(output, name + "-error.png") }).catch(() => {});
  } finally {
    await context.close();
    if (video) {
      await video.saveAs(join(output, name + ".webm"));
      await video.delete();
    }
  }
  console.log(name, errors.length ? errors[0] : "PASS");
  await writeFile(join(output, "results.json"), JSON.stringify(report, null, 2));
}

await mkdir(output);
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => staticRoot });
let browser;
try {
  browser = await launchQaChrome();
  report.browser = browser.version();
  for (const v of views) {
    if (process.env.SCENE_ART_VIEW && v[0] !== process.env.SCENE_ART_VIEW) continue;
    for (const preset of presets.length ? presets : Object.keys(drawings)) await run(browser, baseUrl, preset, v);
  }
  assert.ok(report.samples.length && report.samples.every(sample => !sample.errors.length), "Check results.json");
  assert.equal(elderhallArtifactDigest(staticRoot), digest);
} finally {
  await browser?.close();
  server.close();
}
