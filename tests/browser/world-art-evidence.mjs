/** Capture ordinary, probe-free gameplay from reproducible saves. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { parseSave, SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_WORLD_EVIDENCE ?? "qa-evidence/world-art";
const viewports = [
  { width: 390, height: 844, mobile: true, name: "portrait" },
  { width: 844, height: 390, mobile: true, name: "landscape" },
  { width: 1280, height: 800, mobile: false, name: "desktop" },
];
const focalPositions = {
  elderhall: [12, 13], grove: [8, 9], briar_road: [11, 21], wildwood: [10, 16],
  mirefen: [12, 7], ashenbarrow: [8, 12], thornkeep: [10, 12],
  elderhall_cellar: [7, 8], crownpool: [12, 11], westroad: [9, 5],
  hollowmere_underway: [6, 7], westroad_heart: [6, 7], autumn_sanctuary: [6, 9],
  ashvale_manor: [7, 8], reedcrypt_intake: [7, 9], reedcrypt_reservoir: [7, 9],
  briar_camp: [7, 8], cairn_vault: [7, 8], meridian_well: [7, 8],
};
const focus = process.env.RELIQUARY_WORLD_MAPS?.split(",");
const viewportFilter = process.env.RELIQUARY_WORLD_VIEWPORTS?.split(",");
const sceneFilter = process.env.RELIQUARY_WORLD_SCENES?.split(",");
const measurePacing = process.env.RELIQUARY_WORLD_FRAME_PACING === "1";
const allScenes = Object.values(MAPS).filter(map => !focus || focus.includes(map.id)).flatMap(map => {
  const [x, y] = focalPositions[map.id] ?? [map.spawn.x, map.spawn.y];
  return [{ mapId: map.id, x, y, name: map.id, minutes: 540 }];
});
for (const [mapId, x, y, name, minutes] of [
  ["elderhall", 12, 13, "elderhall-night", 1320],
  ["grove", 10, 9, "grove-pact-oak", 540],
  ["elderhall", 19, 10, "elderhall-market", 540],
  ["elderhall", 19, 10, "elderhall-market-night", 1200],
  ["thornkeep", 14, 6, "thornkeep-warden-hall", 540],
  ["briar_road", 11, 10, "briar-road-cart-track", 540],
  ["crownpool", 6, 7, "crownpool-shore", 540],
  ["mirefen", 14, 9, "mirefen-lantern-pool", 1320],
  ["meridian_well", 7, 8, "meridian-well-night", 1320],
  ["warden_hall", 7, 5, "warden-hall-seat", 540],
  ["ashvale_manor", 7, 4, "ashvale-manor-locked-door", 540],
  ["westroad", 14, 5, "westroad-crossing", 540],
  ["ashenbarrow", 10, 7, "ashenbarrow-ore", 540],
]) {
  if (!focus || focus.includes(mapId)) allScenes.push({ mapId, x, y, name, minutes });
}

const scenes = allScenes.filter(scene => !sceneFilter || sceneFilter.includes(scene.name));
assert.ok(scenes.length, "No world art scenes selected");
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
const report = { revision: process.env.RELIQUARY_WORLD_REVISION, browser: browser.version(), samples: [] };
const selectedViewports = viewports.filter(v => !viewportFilter || viewportFilter.includes(v.name));
await mkdir(output, { recursive: true });

async function capture(scene, viewport) {
  const { mapId, x, y, name, minutes } = scene;
  const { width, height, mobile } = viewport;
  const file = `${name}-${viewport.name}.png`;
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400 && new URL(response.url()).pathname.startsWith("/game/")) {
        failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
    const companion = makeBeast("mirewhelp", 14, { random: () => 0.5 });
    companion.uid = "world-art-evidence";
    const prePact = mapId === "grove";
    const save = {
      version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId, x, y, dir: 3,
      gold: 120, playTime: 0, party: prePact ? [] : [companion], box: [],
      inventory: { tonic: 2 }, flags: prePact ? {} : { starter: true, trial: true, ending: true, ending_seen: true },
      seen: prePact ? {} : { mirewhelp: true }, caught: prePact ? {} : { mirewhelp: true }, worldMinutes: minutes,
    };
    const verified = parseSave(JSON.stringify(save));
    assert.deepEqual([verified?.mapId, verified?.x, verified?.y], [mapId, x, y], `Invalid scene save: ${file}`);
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
      Math.random = () => 0.99;
    }, { key: SAVE_KEY, save });
    await page.goto(baseUrl);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await worldMap(page, mapId).waitFor();
    await page.getByRole("button", { name: "Menu", exact: true }).waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden", timeout: 6000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)), false);
    const png = await page.screenshot({ path: join(output, file), animations: "disabled" });
    const canvas = await page.locator(".game-root canvas").boundingBox();
    assert.deepEqual(failures, [], file);
    const framePacing = measurePacing ? await sampleFramePacing(page) : undefined;
    report.samples.push({ file, mapId, x, y, minutes, width, height, canvas, framePacing,
      sha256: createHash("sha256").update(png).digest("hex") });
    console.log(file);
  } finally {
    await context.close();
  }
}

async function sampleFramePacing(page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  return page.evaluate(async () => {
    const samples = [];
    let previous = await new Promise(resolve => requestAnimationFrame(resolve));
    for (let i = 0; i < 90; i++) {
      const now = await new Promise(resolve => requestAnimationFrame(resolve));
      samples.push(now - previous);
      previous = now;
    }
    samples.sort((a, b) => a - b);
    return {
      samples: samples.length,
      p50Ms: Number(samples[44].toFixed(1)),
      p95Ms: Number(samples[85].toFixed(1)),
      over34Ms: samples.filter(ms => ms > 34).length,
    };
  });
}

try {
  const batchSize = measurePacing ? 1 : 3;
  for (const viewport of selectedViewports) {
    for (let index = 0; index < scenes.length; index += batchSize) {
      const results = await Promise.allSettled(scenes.slice(index, index + batchSize).map(scene => capture(scene, viewport)));
      for (const [offset, result] of results.entries()) {
        if (result.status === "rejected") {
          const file = `${scenes[index + offset].name}-${viewport.name}.png`;
          console.error(file, result.reason);
          (report.failures ??= []).push({ file, error: String(result.reason) });
        }
      }
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.samples.sort((a, b) => a.file.localeCompare(b.file));
  await writeFile(join(output, "captures.json"), JSON.stringify(report, null, 2) + "\n");
}
assert.equal(report.failures?.length ?? 0, 0);
