/** Probe-free, matched environment capture. Adapted from #102 with Hollowmere walking positions from scene-art.mjs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps/registry.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const [commit, expectedArtifact, staticArg, outputArg, ...args] = process.argv.slice(2);
assert.ok(/^[0-9a-f]{40}$/.test(commit ?? "") && /^[0-9a-f]{64}$/.test(expectedArtifact ?? "") && staticArg && outputArg,
  "usage: node tests/browser/art-workflow-capture.mjs <source-commit> <artifact-sha256> <static-root> <new-evidence-directory> [map-id …] [--viewport=portrait|landscape|desktop] [--video]");
const staticRoot = await realpath(staticArg);
const requestedOutput = resolve(outputArg);
const output = join(await realpath(dirname(requestedOutput)), basename(requestedOutput));
assert.ok(output !== staticRoot && !output.startsWith(`${staticRoot}${sep}`), "evidence belongs outside the static tree");
assert.equal(elderhallArtifactDigest(staticRoot), expectedArtifact, "artifact digest does not match the locked build");

// Fixed before candidate review. Keep fixture definitions in the capture checkout
// when evaluating artifacts built from other revisions.
const scenes = [
  { id: "elderhall", x: 10, y: 9, dir: 3, walk: "North" },
  { id: "grove", x: 8, y: 8, dir: 3, walk: "North", unbound: true },
  { id: "briar_road", x: 12, y: 10, dir: 2, walk: "East" },
  { id: "wildwood", x: 10, y: 9, dir: 3, walk: "North" },
  { id: "crownpool", x: 12, y: 8, dir: 1, walk: "West" },
  { id: "mirefen", x: 10, y: 7, dir: 2, walk: "East", worldMinutes: 1150 },
  { id: "autumn_sanctuary", x: 9, y: 9, dir: 3, walk: "North", holdout: true },
  { id: "ashvale_manor", x: 7, y: 7, dir: 3, walk: "North", holdout: true },
  { id: "reedcrypt_intake", x: 7, y: 6, dir: 3, walk: "North", holdout: true },
];
// Current walkable positions for the remaining maps.
const worldExtension = [
  { id: "briar_camp", x: 5, y: 8, dir: 2, walk: "East" },
  { id: "thornkeep", x: 10, y: 14, dir: 3, walk: "North" },
  { id: "westroad", x: 3, y: 7, dir: 3, walk: "North" },
  { id: "westroad_heart", x: 6, y: 8, dir: 3, walk: "North" },
  { id: "ashenbarrow", x: 9, y: 14, dir: 3, walk: "North" },
  { id: "cairn_vault", x: 7, y: 9, dir: 3, walk: "North" },
  { id: "meridian_well", x: 7, y: 9, dir: 3, walk: "North" },
  { id: "elderhall_cellar", x: 7, y: 9, dir: 1, walk: "West" },
  { id: "warden_hall", x: 7, y: 10, dir: 3, walk: "North" },
  { id: "home", x: 5, y: 7, dir: 1, walk: "West" },
  { id: "inn_in", x: 6, y: 8, dir: 1, walk: "West" },
  { id: "shop_in", x: 5, y: 7, dir: 1, walk: "West" },
  { id: "guild_in", x: 6, y: 9, dir: 1, walk: "West" },
  { id: "keep_inn", x: 6, y: 8, dir: 1, walk: "West" },
  { id: "keep_shop", x: 5, y: 7, dir: 1, walk: "West" },
  { id: "reedcrypt_reservoir", x: 7, y: 10, dir: 3, walk: "North" },
  { id: "hollowmere_underway", x: 6, y: 9, dir: 3, walk: "North" },
];
const viewports = [
  { id: "portrait", width: 390, height: 844, touch: true },
  { id: "landscape", width: 844, height: 390, touch: true },
  { id: "desktop", width: 1280, height: 800, touch: false },
];
const directions = {
  North: { key: "KeyW", x: 0, y: -1 },
  East: { key: "KeyD", x: 1, y: 0 },
  West: { key: "KeyA", x: -1, y: 0 },
};
assert.equal(new Set(args).size, args.length, "Do not repeat maps or options");
const views = args.filter(arg => arg.startsWith("--viewport="));
assert.ok(views.length <= 1, "Select one viewport or omit --viewport for all three");
const selectedViews = views.length ? viewports.filter(v => views[0] === "--viewport=" + v.id) : viewports;
assert.ok(selectedViews.length, "Unknown viewport");
const record = args.includes("--video");
const ids = new Set(args.filter(arg => arg !== "--video" && !views.includes(arg)));
const presets = [...scenes, ...worldExtension];
assert.deepEqual(presets.map(({ id }) => id).sort(), Object.keys(MAPS).sort(), "Keep scene matrix aligned with the map registry");
for (const id of ids) assert.ok(presets.some((scene) => scene.id === id), `Unknown preset: ${id}`);
const selected = ids.size ? presets.filter(({ id }) => ids.has(id)) : presets;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (path) => readFile(join(staticRoot, path));
const shell = await read("index.html");
const modulePath = shell.toString().match(/src="(\/assets\/index-[A-Za-z0-9_-]+\.js)"/)?.[1];
assert.ok(modulePath, "static shell lacks a bundled game module");
const files = (await readdir(staticRoot, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !entry.name.endsWith(".map"));
const sizes = await Promise.all(files.map((entry) => stat(join(entry.parentPath, entry.name))));
await mkdir(output, { mode: 0o700 });

const report = {
  sourceCommit: commit,
  artifactSha256: expectedArtifact,
  shellSha256: sha256(shell),
  module: { path: modulePath, sha256: sha256(await read(modulePath)) },
  runtime: { files: files.length, bytes: sizes.reduce((sum, file) => sum + file.size, 0) },
  conditions: {
    zoom: 1, deviceScaleFactor: 1, motion: "no-preference", serviceWorkers: "block",
    random: 0.99, camera: "default immersive", fixtures: "prepared world revision 5 saves",
    clipViewport: record ? selectedViews.at(-1).id : null, stillFrameMs: 60_000,
    ...(record ? { clipSource: "world canvas, VP8, one ordinary step" } : {}), deviceEvidence: "Chromium emulation and desktop browser",
  },
  scenarios: selected,
  samples: [],
  errors: [],
};
function fixture(scene) {
  const lead = makeBeast("emberkit", 14, { nickname: "Kindling", random: () => 0.5 });
  lead.uid = "art-qualification-kindling";
  return {
    version: 12, worldRevision: 5, playerName: "Rowan", mapId: scene.id,
    x: scene.x, y: scene.y, dir: scene.dir, worldMinutes: scene.worldMinutes ?? 9 * 60,
    gold: 217, playTime: 0, inventory: { tonic: 3, common_sigil: 4 },
    party: scene.unbound ? [] : [lead], box: [],
    flags: scene.unbound ? {} : { starter: true, boss_slime: true, westroad_watch_first_win: true, sela_pledged: true },
    seen: scene.unbound ? {} : { emberkit: true }, caught: scene.unbound ? {} : { emberkit: true },
    journeySeed: 1,
  };
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const coords = ({ mapId, x, y, dir, worldMinutes }) => ({ mapId, x, y, dir, worldMinutes });

async function checkpoint(page, tap) {
  await tap(button(page, "Menu"));
  await tap(button(page, "Save"));
  await page.getByRole("dialog", { name: "Lantern", exact: true }).waitFor({ state: "hidden" });
  return coords(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY));
}

async function waitForQuiet(page) {
  await page.waitForFunction(() => ![...document.querySelectorAll(".location-arrival-banner, .toast, .app-status")]
    .some((node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden"),
  null, { timeout: 12_000 });
  await page.locator(".game-canvas").waitFor({ state: "visible" });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function framing(page) {
  return page.locator(".game-canvas").evaluate((canvas) => {
    const viewport = { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, scale: visualViewport.scale };
    const { x, y, width, height } = canvas.getBoundingClientRect();
    return { viewport, canvas: { x, y, width, height, backingWidth: canvas.width, backingHeight: canvas.height } };
  });
}

// Record only the game canvas during the matched step. Whole-page videos
// include title art, load delays and menus that can identify the build.
async function startClip(page) {
  return page.locator(".game-canvas").evaluateHandle(async canvas => {
    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    const chunks = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const finished = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = event => reject(event.error);
    });
    recorder.start();
    await new Promise(resolve => setTimeout(resolve, 300));
    return async () => {
      await new Promise(resolve => setTimeout(resolve, 300));
      recorder.stop();
      await finished;
      stream.getTracks().forEach(track => track.stop());
      const reader = new FileReader();
      return new Promise((resolve, reject) => {
        reader.onerror = () => reject(reader.error);
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(new Blob(chunks));
      });
    };
  });
}

async function finishClip(video, name) {
  const bytes = Buffer.from(await video.evaluate(stop => stop()), "base64");
  assert.equal(bytes.subarray(0, 4).toString("hex"), "1a45dfa3", "Missing WebM recording");
  const file = name + ".webm";
  await writeFile(join(output, file), bytes);
  return { file, sha256: sha256(bytes) };
}

async function moveInWorld(page, touch, scene) {
  const move = directions[scene.walk];
  const frames = page.evaluate(() => new Promise((done) => {
    const timestamps = [];
    function sample(timestamp) {
      timestamps.push(timestamp);
      if (timestamps.length === 37) done(timestamps.slice(1).map((time, i) => time - timestamps[i]));
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
  const input = touch ? button(page, scene.walk).tap() : page.keyboard.press(move.key, { delay: 85 });
  const [intervals] = await Promise.all([frames, input]);
  return intervals;
}

let server;
let browser;
try {
  const served = await startStaticServer(0, { getRoot: () => staticRoot });
  server = served.server;
  const { baseUrl } = served;
  for (const [path, digest] of [["/", report.shellSha256], [modulePath, report.module.sha256]]) {
    const response = await fetch(new URL(path, baseUrl));
    assert.ok(response.ok, `served ${path} could not be fetched`);
    assert.equal(sha256(Buffer.from(await response.arrayBuffer())), digest, `served ${path} differs from locked build`);
  }
  browser = await launchQaChrome();
  report.browser = browser.version();
  for (const { id, width, height, touch } of selectedViews) {
    const viewport = { width, height };
    for (const scene of selected) {
      const name = `${scene.id}-${id}`;
      const clip = id === report.conditions.clipViewport;
      const context = await browser.newContext({
        viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1,
        reducedMotion: "no-preference", serviceWorkers: "block",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
      });
      const tap = (locator) => touch ? locator.tap() : locator.click();
      const save = fixture(scene);
      const sample = {
        name, scene: scene.id, heldOut: Boolean(scene.holdout), viewport: id,
        fixtureSha256: sha256(JSON.stringify(save)), errors,
      };
      report.samples.push(sample);
      try {
        await page.addInitScript(({ key, save }) => {
          if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
          Math.random = () => 0.99;
        }, { key: SAVE_KEY, save });
        const start = performance.now();
        await page.goto(baseUrl, { waitUntil: "load", timeout: 30_000 });
        await tap(button(page, "Continue"));
        await worldMap(page, scene.id).waitFor({ timeout: 12_000 });
        await button(page, "Menu").waitFor();
        sample.navigationToWorldMs = Math.round(performance.now() - start);
        assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)), false,
          "probe-free artifact required");
        sample.start = await checkpoint(page, tap);
        assert.deepEqual(sample.start, coords(save), "active save differs from the fixed scene state");
        const art = ["art_" + scene.id, "art_" + scene.id + "-layers", "pose_rowan"];
        if (files.some(entry => entry.name === "rowanJ.webp")) art.push("pose_rowanJ");
        await page.waitForFunction(keys => keys.every(key =>
          performance.getEntriesByName("reliquary:image-decode:" + key).length), art);
        await waitForQuiet(page);
        // Hold a common timestamp just for the still. Browser frames continue
        // at their own cadence; preserve monotonic deltas when resuming.
        await page.evaluate(async target => {
          await document.fonts.ready;
          const next = window.requestAnimationFrame.bind(window);
          const tick = await new Promise(resolve => next(resolve));
          if (tick > target) throw new Error("Reference frame missed");
          let resume;
          window.requestAnimationFrame = callback => next(now => callback(target + (resume ? now - resume : 0)));
          await new Promise(resolve => next(() => next(() => next(resolve))));
          window.resumeArtCapture = () => { resume = document.timeline.currentTime; };
        }, report.conditions.stillFrameMs);
        sample.framing = await framing(page);
        assert.deepEqual(sample.framing.viewport, { width, height, dpr: 1, scale: 1 });
        sample.sampledCanvasColors = await page.locator(".game-canvas").evaluate((canvas) => {
          const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
          const colors = new Set();
          for (let y = 0; y < canvas.height; y += 16) {
            for (let x = 0; x < canvas.width; x += 16) {
              const i = (y * canvas.width + x) * 4;
              colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
            }
          }
          return colors.size;
        });
        assert.ok(sample.sampledCanvasColors > 4, "world canvas is blank or unpainted");
        const still = `${name}.png`;
        sample.still = { file: still, sha256: sha256(await page.screenshot({ path: join(output, still) })) };
        const video = clip ? await startClip(page) : null;
        await page.evaluate(() => window.resumeArtCapture());
        const move = directions[scene.walk];
        // Measure animation callback deltas during ordinary input, then verify the saved tile.
        sample.animationFrameIntervalsMs = await moveInWorld(page, touch, scene);
        if (video) sample.clip = await finishClip(video, name);
        sample.end = await checkpoint(page, tap);
        assert.deepEqual({ ...sample.end, worldMinutes: save.worldMinutes }, {
          ...coords(save), x: scene.x + move.x, y: scene.y + move.y,
        }, "ordinary input did not complete the matched step");
        assert.equal(sample.end.worldMinutes, sample.start.worldMinutes + 1, "the step did not advance the world clock by one minute");
        assert.deepEqual(errors, [], "browser reported failed assets or script errors");
      } catch (error) {
        errors.push(String(error?.stack ?? error));
        await page.screenshot({ path: join(output, `${name}-failure.png`) }).catch(() => {});
      } finally {
        await context.close();
      }
      console.log(`${name} ${errors.length ? "FAIL" : "PASS"}`);
      if (errors.length) console.error(errors[0]);
    }
  }
  assert.equal(elderhallArtifactDigest(staticRoot), expectedArtifact, "build changed during capture");
} catch (error) {
  report.errors.push(String(error?.stack ?? error));
  console.error(error);
} finally {
  await browser?.close();
  server?.close();
  const complete = report.samples.length === selected.length * selectedViews.length;
  report.status = complete && !report.errors.length && report.samples.every(({ errors }) => !errors.length)
    ? "PASS" : "FAIL";
  await writeFile(join(output, "receipt.json"), `${JSON.stringify(report, null, 2)}\n`);
}
if (report.status === "FAIL") process.exitCode = 1;
