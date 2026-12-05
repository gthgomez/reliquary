/** Probe-free, matched environment capture. See docs/ART_WORKFLOW_QUALIFICATION.md. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const [commit, expectedArtifact, staticArg, outputArg, ...requested] = process.argv.slice(2);
assert.ok(/^[0-9a-f]{40}$/.test(commit ?? "") && /^[0-9a-f]{64}$/.test(expectedArtifact ?? "") && staticArg && outputArg,
  "usage: node tests/browser/art-workflow-capture.mjs <source-commit> <artifact-sha256> <static-root> <new-evidence-directory> [map-id …]");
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
// Explicit opt-in keeps the frozen comparative matrix above intact.
const worldExtension = [
  { id: "briar_camp", x: 8, y: 8, dir: 2, walk: "East" },
  { id: "thornkeep", x: 11, y: 8, dir: 3, walk: "North" },
  { id: "westroad", x: 8, y: 5, dir: 2, walk: "East" },
  { id: "westroad_heart", x: 6, y: 7, dir: 3, walk: "North" },
  { id: "ashenbarrow", x: 9, y: 14, dir: 3, walk: "North" },
  { id: "cairn_vault", x: 7, y: 7, dir: 3, walk: "North" },
  { id: "meridian_well", x: 7, y: 8, dir: 3, walk: "North" },
  { id: "elderhall_cellar", x: 7, y: 7, dir: 3, walk: "North" },
  { id: "warden_hall", x: 7, y: 7, dir: 3, walk: "North" },
  { id: "home", x: 5, y: 6, dir: 3, walk: "North" },
  { id: "inn_in", x: 6, y: 7, dir: 3, walk: "North" },
  { id: "shop_in", x: 5, y: 6, dir: 3, walk: "North" },
  { id: "guild_in", x: 6, y: 8, dir: 3, walk: "North" },
  { id: "keep_inn", x: 6, y: 7, dir: 3, walk: "North" },
  { id: "keep_shop", x: 5, y: 6, dir: 3, walk: "North" },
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
const ids = new Set(requested);
const presets = [...scenes, ...worldExtension];
for (const id of ids) assert.ok(presets.some((scene) => scene.id === id), `Unknown preset: ${id}`);
const selected = ids.size ? presets.filter(({ id }) => ids.has(id)) : scenes;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (path) => readFile(join(staticRoot, path));
const shell = await read("index.html");
const modulePath = shell.toString().match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(modulePath, "static shell lacks a bundled game module");
const files = (await readdir(staticRoot, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !entry.name.endsWith(".map"));
const sizes = await Promise.all(files.map((entry) => stat(join(entry.parentPath, entry.name))));
await mkdir(output);

const report = {
  sourceCommit: commit,
  artifactSha256: expectedArtifact,
  shellSha256: sha256(shell),
  module: { path: modulePath, sha256: sha256(await read(modulePath)) },
  runtime: { files: files.length, bytes: sizes.reduce((sum, file) => sum + file.size, 0) },
  conditions: {
    zoom: 1, deviceScaleFactor: 1, motion: "no-preference", serviceWorkers: "block",
    random: 0.99, camera: "default immersive", fixtures: "prepared world revision 5 saves",
    clipViewport: "desktop", deviceEvidence: "Chromium emulation and desktop browser",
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
  for (const { id, width, height, touch } of viewports) {
    const viewport = { width, height };
    for (const scene of selected) {
      const name = `${scene.id}-${id}`;
      const clip = id === report.conditions.clipViewport;
      const context = await browser.newContext({
        viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1,
        reducedMotion: "no-preference", serviceWorkers: "block",
        ...(clip ? { recordVideo: { dir: output, size: viewport } } : {}),
      });
      const page = await context.newPage();
      const video = page.video();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
      });
      const tap = (locator) => touch ? locator.tap() : locator.click();
      const save = fixture(scene);
      const sample = { name, scene: scene.id, heldOut: Boolean(scene.holdout), viewport: id, fixtureSha256: sha256(JSON.stringify(save)), errors };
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
        await waitForQuiet(page);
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
        const move = directions[scene.walk];
        // Record the animation callback cadence during ordinary input without
        // modifying the render loop. Saving checks that the same tile was reached.
        sample.animationFrameIntervalsMs = await moveInWorld(page, touch, scene);
        sample.end = await checkpoint(page, tap);
        assert.deepEqual({ ...sample.end, worldMinutes: save.worldMinutes }, {
          ...coords(save), x: scene.x + move.x, y: scene.y + move.y,
        }, "ordinary input did not complete the matched step");
        assert.equal(sample.end.worldMinutes, sample.start.worldMinutes + 1, "the step did not advance the world clock by one minute");
        await waitForQuiet(page);
        assert.deepEqual(errors, [], "browser reported failed assets or script errors");
      } catch (error) {
        errors.push(String(error?.stack ?? error));
        await page.screenshot({ path: join(output, `${name}-failure.png`) }).catch(() => {});
      } finally {
        await context.close();
        if (video) {
          const file = `${name}.webm`;
          await video.saveAs(join(output, file));
          await video.delete();
          sample.clip = { file, sha256: sha256(await readFile(join(output, file))) };
        }
      }
      console.log(`${name} ${errors.length ? "FAIL" : "PASS"}`);
    }
  }
  assert.equal(elderhallArtifactDigest(staticRoot), expectedArtifact, "build changed during capture");
} catch (error) {
  report.errors.push(String(error?.stack ?? error));
} finally {
  await browser?.close();
  server?.close();
  report.status = report.errors.length || report.samples.some(({ errors }) => errors.length) ? "FAIL" : "PASS";
  await writeFile(join(output, "receipt.json"), `${JSON.stringify(report, null, 2)}\n`);
}
if (report.status === "FAIL") process.exitCode = 1;
