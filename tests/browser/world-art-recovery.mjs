/** Verify the authored world uses existing download and offline recovery. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { collectGameAssets } from "../../src/game/assets.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const target = "/game/props/world-settlement-elderhall-ground.png";
const output = process.env.RELIQUARY_WORLD_EVIDENCE ?? "qa-evidence/world-art/recovery";
const save = JSON.stringify({
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
  mapId: "elderhall", x: 12, y: 13, dir: 3, gold: 120, playTime: 0,
  inventory: {}, party: [], box: [], flags: {}, seen: {}, caught: {}, worldMinutes: 1200,
});
const report = {};
let requests = 0;
const { server, baseUrl } = await startStaticServer(0, {
  beforeResponse(path, response) {
    if (path === target && ++requests === 1) {
      response.writeHead(404);
      response.end();
    }
  },
});
await mkdir(output, { recursive: true });

async function seed(page) {
  await page.addInitScript(({ key, save }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
  }, { key: SAVE_KEY, save });
}

try {
  const precache = await (await fetch(new URL("/sw.js", baseUrl))).text();
  const releases = collectGameAssets().filter(({ url }) => url.startsWith("/game/props/world-"));
  assert.ok(releases.length > 0);
  for (const { url } of releases) assert.ok(precache.includes(url.slice(1)), url);
  assert.doesNotMatch(precache, /\.art-references|Reliquary_Visual_References|\.zip"/i);
  report.precachedWorldArtFiles = releases.length;

  await withBrowser(async page => {
    await seed(page);
    await page.goto(baseUrl);
    const resume = page.getByRole("button", { name: "Continue", exact: true });
    const retry = page.getByRole("button", { name: "Retry scene art", exact: true });
    await retry.waitFor();
    assert.equal(await resume.isEnabled(), false);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), save);
    await page.getByText("Download details").click();
    await page.getByText(`${target} · missing (404) · 1 attempt`).waitFor();
    await page.screenshot({ path: join(output, "failed-art.png") });
    await retry.click();
    await resume.click();
    await worldMap(page, "elderhall").waitFor();
    assert.equal(requests, 2);
    report.missingImage = { url: target, attempts: requests, saveUnchanged: true, retryEnteredMap: true };
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });

  await withBrowser(async (page, context) => {
    await seed(page);
    await page.goto(baseUrl);
    await page.getByRole("button", { name: "Download for offline play", exact: true }).click();
    await page.getByText("Available offline", { exact: true }).waitFor({ timeout: 60_000 });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await worldMap(page, "elderhall").waitFor();
    assert.equal(await page.evaluate(async (target) => {
      const cacheName = (await caches.keys()).find(name => name.startsWith("workbox-precache"));
      const cache = await caches.open(cacheName);
      return (await cache.keys()).some(request => new URL(request.url).pathname === target);
    }, target), true);
    await page.close();
    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto(baseUrl);
    await offline.getByRole("button", { name: "Continue", exact: true }).click();
    await worldMap(offline, "elderhall").waitFor();
    await offline.getByRole("button", { name: "Menu", exact: true }).click();
    await offline.getByRole("button", { name: "Save", exact: true }).click();
    const restored = await offline.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    assert.deepEqual([restored.mapId, restored.x, restored.y, restored.gold], ["elderhall", 12, 13, 120]);
    await offline.screenshot({ path: join(output, "offline-night.png") });
    report.offline = { map: restored.mapId, x: restored.x, y: restored.y, gold: restored.gold };
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "allow" } });
} finally {
  await new Promise(resolve => server.close(resolve));
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
