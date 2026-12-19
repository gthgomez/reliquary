/** Exercise mandatory terrain, optional scene paintings, and offline installation in a real game build. */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gameImageIntegrity } from "../../scripts/game-image-integrity.mjs";
import { collectGameAssets } from "../../src/game/assets.ts";
import { elderhallEnvironmentUrl } from "../../src/game/elderhall-assets.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const required = elderhallEnvironmentUrl("grass-atlas");
const optional = "/game/art/elderhall.webp";
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const base = process.env.RELIQUARY_WORLD_EVIDENCE ?? "qa-evidence/world-art/recovery";
const save = JSON.stringify({
  version: SAVE_VERSION,
  worldRevision: 5,
  playerName: "Rowan",
  mapId: "elderhall",
  x: 12,
  y: 13,
  dir: 3,
  gold: 120,
  playTime: 0,
  inventory: {},
  party: [],
  box: [],
  flags: {},
  seen: {},
  caught: {},
  worldMinutes: 1200,
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const report = { errors: [] };
const isWorldImage = (url) => /^\/game\/(art|poses|surround|landscapes)\//.test(url);
const assets = collectGameAssets({ elderhallCandidate: true })
  .map(({ url }) => url)
  .filter(isWorldImage);
const integrity = gameImageIntegrity(fileURLToPath(new URL("../../", import.meta.url)), true);
const worldFiles = Object.keys(integrity).filter(isWorldImage);
assert.deepEqual(
  assets.sort(),
  worldFiles.sort(),
  "registered world inventory must match the files served",
);
assert(assets.includes(optional));
await mkdir(base, { recursive: true });
const output = await mkdtemp(join(base, "run-"));
console.log("[world-art-recovery] Evidence in", output);
let failed = required;
let failures = 0;
let requiredAttempts = 0;
const { server, baseUrl } = await startStaticServer(0, {
  cacheControl: () => "no-store",
  beforeResponse(path, res) {
    if (path === required) requiredAttempts++;
    if (path === failed) {
      failures++;
      res.writeHead(404, { "Cache-Control": "no-store" }).end("missing");
    }
  },
});

async function seed(page) {
  page.context().on("weberror", (error) => report.errors.push(String(error.error())));
  await page.addInitScript(
    ({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    },
    { key: SAVE_KEY, save },
  );
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
}

async function checkpoint(page) {
  await worldMap(page, "elderhall").waitFor();
  await button(page, "Menu").click();
  await button(page, "Save").click();
  const { mapId, x, y, gold } = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    SAVE_KEY,
  );
  assert.deepEqual([mapId, x, y, gold], ["elderhall", 12, 13, 120]);
  return { mapId, x, y, gold };
}

try {
  await withBrowser(
    async (page) => {
      await seed(page);
      const resume = button(page, "Continue");
      const retry = button(page, "Retry scene art");
      await retry.waitFor();
      assert.equal(await resume.isEnabled(), false);
      assert.equal(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY), save);
      await page.getByText("Download details").click();
      await page.getByText(`${required} · missing (404) · 1 attempt`).waitFor();
      await page.screenshot({ path: join(output, "failed-art.png") });
      assert.equal(failures, 1);
      failed = null;
      await retry.click();
      await resume.click();
      report.requiredRetry = await checkpoint(page);
      assert.equal(requiredAttempts, 2, "retry fetches the missing atlas once");
    },
    { context: mobile },
  );

  failed = optional;
  failures = 0;
  await withBrowser(
    async (page) => {
      await Promise.all([
        page.waitForResponse(
          (response) => new URL(response.url()).pathname === optional && response.status() === 404,
        ),
        seed(page).then(() => button(page, "Continue").click()),
      ]);
      report.optionalFallback = await checkpoint(page);
      await page.screenshot({ path: join(output, "fallback.png") });
    },
    { context: mobile },
  );

  failed = "/game/art/ashenbarrow.webp";
  failures = 0;
  await withBrowser(
    async (page, context) => {
      await seed(page);
      await button(page, "Download for offline play").click();
      const retry = button(page, "Retry offline download");
      await retry.waitFor({ timeout: 60_000 });
      assert(failures > 0);
      assert.equal(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), false);
      report.interrupted = failed;
      failed = null;
      await retry.click();
      await page.getByText("Available offline", { exact: true }).waitFor({ timeout: 60_000 });
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
      await page.close();
      await context.setOffline(true);
      const offline = await context.newPage();
      await offline.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await button(offline, "Continue").click();
      report.offline = await checkpoint(offline);
      await offline.screenshot({ path: join(output, "offline-night.png") });
      report.decoded = await offline.evaluate(
        async (entries) => {
          if (navigator.onLine || !navigator.serviceWorker.controller)
            throw new Error("offline check requires an installed worker");
          const cachesToCheck = await Promise.all(
            (await caches.keys())
              .filter((name) => name.startsWith("workbox-precache"))
              .map((name) => caches.open(name)),
          );
          const cached = new Set(
            (await Promise.all(cachesToCheck.map((cache) => cache.keys())))
              .flat()
              .map((entry) => new URL(entry.url).pathname),
          );
          for (const path of cached) {
            if (/\.art-references|Reliquary_Visual_References|\.zip$/i.test(path))
              throw new Error("Private inputs in precache: " + path);
          }
          for (const [path, integrity] of entries) {
            if (!cached.has(path)) throw new Error("Missing from precache: " + path);
            const response = await fetch(path, { integrity }).catch((cause) => {
              throw new Error("Integrity or network failure offline: " + path, { cause });
            });
            if (!response.ok) throw new Error("Offline fetch failed: " + path);
            const image = await createImageBitmap(await response.blob());
            image.close();
          }
          return entries.length;
        },
        assets.map((path) => [path, integrity[path]]),
      );
    },
    { context: { ...mobile, serviceWorkers: "allow" } },
  );
  assert.deepEqual(report.errors, []);
  console.log(
    `[world-art-recovery] required retry, optional fallback and ${report.decoded} offline world images passed`,
  );
} catch (error) {
  report.errors.push(String(error.stack ?? error));
  throw error;
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
