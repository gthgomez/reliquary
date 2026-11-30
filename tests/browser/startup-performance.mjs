/**
 * Production startup measurement. Run against a copied production build or an
 * explicitly supplied URL. No app test flags or private runtime hooks are used.
 *
 *   RELIQUARY_STATIC_ROOT=/path/to/build node tests/browser/startup-performance.mjs
 *   RELIQUARY_PERF_URL=https://... RELIQUARY_PERF_PROFILE=broadband node ...
 *   RELIQUARY_PERF_CI=1 RELIQUARY_STATIC_ROOT=/path/to/build node ...
 *
 * Emits concise JSON progress to stdout and a complete waterfall report to
 * RELIQUARY_PERF_OUT (default /workspace/shared/downloads/reliquary/startup-performance.json).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { startStaticServer, launchQaChrome, waitForGameBoot, worldMap } from "./helpers.mjs";

const targetUrl = process.env.RELIQUARY_PERF_URL;
const staticRoot = targetUrl ? null : resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const ciMode = process.env.RELIQUARY_PERF_CI === "1";
const repeats = Number(process.env.RELIQUARY_PERF_REPEATS ?? 1);
const outputPath = resolve(process.env.RELIQUARY_PERF_OUT ?? "/workspace/shared/downloads/reliquary/startup-performance.json");
const profiles = {
  broadband: { latencyMs: 20, downloadBps: 10_000_000, uploadBps: 5_000_000, cpuRate: 1 },
  mobile: { latencyMs: 65, downloadBps: 1_250_000, uploadBps: 750_000, cpuRate: 4 },
  constrained: { latencyMs: 250, downloadBps: 400_000, uploadBps: 150_000, cpuRate: 4 },
};
const selectedProfiles = (process.env.RELIQUARY_PERF_PROFILE ?? (ciMode ? "broadband" : Object.keys(profiles).join(","))).split(",").map((value) => value.trim()).filter(Boolean);
const requireNearbyOnly = process.env.RELIQUARY_PERF_REQUIRE_NEARBY_ONLY === "1" || ciMode;
const distantAsset = /\/game\/(?:bg\/bg_cave\.(?:jpg|webp)|sprites\/npc\/warden\.png|sprites\/(?:gravegnaw|rootwight|cairnmaw|vesperion)\.png|props\/(?:boulder|crate|cairn-hearth|meridian-basin)\.png)$/;
const seededSave = {
  version: 3, worldRevision: 1, playerName: "Rowan", mapId: "elderhall", x: 12, y: 14, dir: 0,
  gold: 137, playTime: 0,
  party: [{ uid: "perf1", speciesId: "emberkit", nickname: "Ember", level: 5, exp: 0, hp: 24, mp: 17,
    ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 }, temperament: "fierce",
    skills: ["nip", "cinder"], status: null, statusTurns: 0 }],
  box: [], inventory: { tonic: 1 }, flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};
const results = [];
const waitForPlayableWorld = (page, mapId, timeout) =>
  worldMap(page, mapId).getByRole("button", { name: "Menu", exact: true }).waitFor({ timeout });
const { server, baseUrl } = targetUrl ? { server: null, baseUrl: targetUrl } : await startStaticServer(0, {
  cacheControl(path) {
    if (/^\/(?:assets|game|icons)\//.test(path)) return "public, max-age=600";
    if (path === "/" || path.endsWith(".html")) return "no-cache";
    return undefined;
  },
});
const browser = await launchQaChrome();

function identifyStaticBuild(root) {
  if (!root) return null;
  const rows = [];
  let bytes = 0;
  const visit = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(directory, entry.name);
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(path, relativePath);
      else {
        const content = readFileSync(path);
        bytes += content.length;
        rows.push(`${relativePath}\0${createHash("sha256").update(content).digest("hex")}`);
      }
    }
  };
  visit(root);
  return { root, fileCount: rows.length, bytes, treeSha256: createHash("sha256").update(rows.join("\n")).digest("hex") };
}

const buildIdentity = identifyStaticBuild(staticRoot);

function summarizeRequests(requests) {
  const total = requests.reduce((n, r) => n + (r.encodedBytes ?? r.responseEncodedBytes ?? 0), 0);
  const byType = {};
  for (const r of requests) {
    const row = byType[r.type] ??= { count: 0, encodedBytes: 0 };
    row.count++;
    row.encodedBytes += r.encodedBytes ?? r.responseEncodedBytes ?? 0;
  }
  return {
    count: requests.length,
    httpRequestCount: requests.filter((r) => /^https?:/i.test(r.url)).length,
    httpImageRequestCount: requests.filter((r) => /^https?:/i.test(r.url) && r.type === "Image").length,
    nonHttpRequestCount: requests.filter((r) => !/^https?:/i.test(r.url)).length,
    encodedBytes: total,
    pendingCount: requests.filter((r) => !r.finished && !r.failed).length,
    failedCount: requests.filter((r) => r.failed).length,
    byType,
    requests,
  };
}

async function browserResources(page) {
  return page.evaluate(() => {
    const resources = performance.getEntriesByType("resource");
    const decodes = performance.getEntriesByType("measure").filter((entry) => entry.name.startsWith("reliquary:image-decode:"));
    return {
      httpResourceEntries: resources.filter((entry) => /^https?:/i.test(entry.name)).length,
      blobResourceEntries: resources.filter((entry) => entry.name.startsWith("blob:")).length,
      blobImageDecodeEntries: decodes.length,
      imageDecodeDurationsMs: decodes.map((entry) => entry.duration),
    };
  });
}

async function browserMetrics(session) {
  const { metrics } = await session.send("Performance.getMetrics");
  return Object.fromEntries(metrics.filter(({ name }) => [
    "Timestamp", "ScriptDuration", "TaskDuration", "JSHeapUsedSize", "JSHeapTotalSize", "LayoutDuration", "RecalcStyleDuration", "Nodes",
  ].includes(name)).map(({ name, value }) => [name, value]));
}

async function run(profileName, profile, iteration, mode = "cold") {
  const context = await browser.newContext({
    viewport: profileName === "mobile" ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    deviceScaleFactor: profileName === "mobile" ? 2 : 1,
    serviceWorkers: mode === "offline" ? "allow" : "block",
  });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Performance.enable");
  await session.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuRate });
  await session.send("Network.setCacheDisabled", { cacheDisabled: mode === "cold" });
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latencyMs, downloadThroughput: profile.downloadBps, uploadThroughput: profile.uploadBps, connectionType: profileName === "mobile" ? "cellular4g" : "wifi" });

  const requests = new Map();
  const completed = [];
  const exceptions = [];
  let navigationEpoch = 0;
  session.on("Network.requestWillBeSent", (e) => {
    if (e.type === "Document") navigationEpoch++;
    requests.set(e.requestId, { url: e.request.url, method: e.request.method, type: e.type, initialPriority: e.request.initialPriority, priority: e.request.initialPriority, start: e.timestamp, initiator: e.initiator?.type, epoch: navigationEpoch });
  });
  session.on("Network.responseReceived", (e) => {
    const r = requests.get(e.requestId);
    if (r) Object.assign(r, { status: e.response.status, mimeType: e.response.mimeType, responseEncodedBytes: e.response.encodedDataLength, fromDiskCache: e.response.fromDiskCache, fromServiceWorker: e.response.fromServiceWorker, protocol: e.response.protocol, cacheControl: e.response.headers["cache-control"] ?? e.response.headers["Cache-Control"] });
  });
  session.on("Network.resourceChangedPriority", (e) => {
    const r = requests.get(e.requestId);
    if (r) { r.priority = e.newPriority; (r.priorityChanges ??= []).push({ priority: e.newPriority, timestamp: e.timestamp }); }
  });
  session.on("Network.requestServedFromCache", (e) => {
    const r = requests.get(e.requestId);
    if (r) r.servedFromCache = true;
  });
  session.on("Network.loadingFinished", (e) => { const r = requests.get(e.requestId); if (r) { r.finished = true; r.encodedBytes = e.encodedDataLength; r.durationMs = (e.timestamp - r.start) * 1000; completed.push(r); } });
  session.on("Network.loadingFailed", (e) => { const r = requests.get(e.requestId); if (r) Object.assign(r, { failed: e.errorText, canceled: e.canceled }); });
  page.on("pageerror", (error) => exceptions.push(String(error)));
  await page.addInitScript(() => {
    window.__startupPerf = { longTasks: [], inputs: [] };
    try { new PerformanceObserver((list) => window.__startupPerf.longTasks.push(...list.getEntries().map((e) => ({ startTime: e.startTime, duration: e.duration }))))
      .observe({ type: "longtask", buffered: true }); } catch { /* unsupported */ }
    for (const name of ["click", "pointerdown", "keydown", "touchstart"]) addEventListener(name, (e) => window.__startupPerf.inputs.push({ type: name, time: performance.now(), target: e.target?.textContent?.trim().slice(0, 60) }), { capture: true, passive: true });
  });
  await page.addInitScript((save) => {
    if (!localStorage.getItem("reliquary.save.v3")) localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
  }, seededSave);

  const started = Date.now();
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const domContentLoadedMs = Date.now() - started;
    const titleReadyStart = Date.now();
    await page.getByRole("button", { name: /^(Start|Continue|New Game)$/ }).first().waitFor({ state: "visible", timeout: 60_000 });
    const titleActionVisibleMs = Date.now() - titleReadyStart;
    await page.waitForFunction(() => {
      const button = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === "Continue");
      return Boolean(button && !button.disabled);
    }, null, { timeout: 60_000 });
    const continueActionableMs = Date.now() - started;
    await waitForGameBoot(page);
    const bootMs = Date.now() - started;
    const readiness = await page.locator("body").innerText().catch(() => "");
    const buttons = await page.locator("button").allTextContents();
    const titleLabels = buttons.map((v) => v.trim()).filter(Boolean);
    const report = {
      profile: profileName, iteration, mode, url: baseUrl, viewport: page.viewportSize(),
      networkProfile: profile, cacheMode: mode === "offline" ? "service-worker-controlled" : "cold-http-cache-disabled-sw-blocked",
      cpuThrottleRate: profile.cpuRate, domContentLoadedMs, titleActionVisibleMs, continueActionableMs, gameBootMs: bootMs,
      titleLabels, availableOfflineText: /Available offline/.test(readiness),
      serviceWorker: await page.evaluate(async () => ({ supported: "serviceWorker" in navigator, controller: !!navigator.serviceWorker?.controller, registrations: (await navigator.serviceWorker?.getRegistrations?.() ?? []).length })),
      network: summarizeRequests(completed.filter((r) => r.epoch === 1)), errors: exceptions,
    };

    // Warm navigation stays in this browser context, letting the production
    // worker and browser cache serve the exact same build on reload.
    {
      const action = page.getByRole("button", { name: "Continue", exact: true });
      if (mode === "offline") {
        await action.waitFor({ state: "visible", timeout: 15_000 });
        await action.click();
        await waitForPlayableWorld(page, seededSave.mapId, 15_000);
        // First load installs the worker; reload once online so it takes
        // control, then turn off the network and use the real Continue button.
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload({ waitUntil: "domcontentloaded", timeout: 20_000 });
        await page.waitForFunction(() => !!navigator.serviceWorker?.controller, { timeout: 20_000 });
        await session.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0, connectionType: "none" });
        await page.reload({ waitUntil: "domcontentloaded", timeout: 20_000 });
        await page.getByRole("button", { name: "Continue", exact: true }).waitFor({ state: "visible", timeout: 20_000 });
        await page.getByRole("button", { name: "Continue", exact: true }).click();
        await waitForPlayableWorld(page, seededSave.mapId, 20_000);
        report.offlineContinue = { successful: true, realClickVerified: true, serviceWorkerControlledBeforeDisconnect: true };
        report.offlineRuntime = await page.evaluate(() => ({ longTasks: window.__startupPerf.longTasks, inputs: window.__startupPerf.inputs }));
        report.offlineResources = await browserResources(page);
        report.offlineNetwork = summarizeRequests(completed.filter((r) => r.epoch === 3));
      } else {
        const before = Date.now();
        await action.click({ timeout: 15_000 });
        await waitForPlayableWorld(page, seededSave.mapId, 20_000);
        report.continueAction = { inputToWorldMs: Date.now() - before, successful: true, realClickVerified: true };
        report.coldRuntime = await page.evaluate(() => ({ longTasks: window.__startupPerf.longTasks, inputs: window.__startupPerf.inputs }));
        report.coldResources = await browserResources(page);
        report.coldBrowserMetrics = await browserMetrics(session);
        await session.send("Network.setCacheDisabled", { cacheDisabled: false });
        await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
        await page.getByRole("button", { name: "Continue", exact: true }).waitFor({ state: "visible", timeout: 20_000 });
        await page.waitForFunction(() => {
          const button = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === "Continue");
          return Boolean(button && !button.disabled);
        }, null, { timeout: 20_000 });
        const warmSeedRequests = summarizeRequests(completed.filter((r) => r.epoch === 2));
        const timedWarmStart = Date.now();
        await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
        await page.getByRole("button", { name: "Continue", exact: true }).waitFor({ state: "visible", timeout: 20_000 });
        await page.waitForFunction(() => {
          const button = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === "Continue");
          return Boolean(button && !button.disabled);
        }, null, { timeout: 20_000 });
        const warmTitleMs = Date.now() - timedWarmStart;
        const warmContinueStart = Date.now();
        await page.getByRole("button", { name: "Continue", exact: true }).click({ timeout: 15_000 });
        await waitForPlayableWorld(page, seededSave.mapId, 20_000);
        report.warm = {
          titleMs: warmTitleMs, continueToWorldMs: Date.now() - warmContinueStart,
          cacheMode: "http-cache-enabled-sw-blocked",
          unmeasuredCacheSeed: warmSeedRequests,
          httpCacheHits: completed.filter((r) => r.epoch === 3 && (r.servedFromCache || r.fromDiskCache)).length,
          httpDiskCacheHits: completed.filter((r) => r.epoch === 3 && r.fromDiskCache).length,
          successful: true, realClickVerified: true,
          serviceWorkerControlled: await page.evaluate(() => !!navigator.serviceWorker?.controller),
          requests: summarizeRequests(completed.filter((r) => r.epoch === 3)),
          browserMetrics: await browserMetrics(session),
          resources: await browserResources(page),
          runtime: await page.evaluate(() => ({ longTasks: window.__startupPerf.longTasks, inputs: window.__startupPerf.inputs })),
        };
        if (ciMode && !targetUrl) assert.ok(report.warm.httpCacheHits > 0, "timed warm reload did not hit the browser HTTP cache");
      }
    }
    if (mode !== "offline") report.network = summarizeRequests(completed.filter((r) => r.epoch === 1));
    assert.equal(report.errors.length, 0, `page errors: ${report.errors.join(" | ")}`);
    return report;
  } finally {
    await context.close();
  }
}

async function runNewGame(profileName, profile, iteration) {
  const context = await browser.newContext({
    viewport: profileName === "mobile" ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    deviceScaleFactor: profileName === "mobile" ? 2 : 1,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Performance.enable");
  await session.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuRate });
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latencyMs, downloadThroughput: profile.downloadBps, uploadThroughput: profile.uploadBps, connectionType: profileName === "mobile" ? "cellular4g" : "wifi" });
  const requests = new Map();
  const finished = [];
  const errors = [];
  let epoch = 0;
  session.on("Network.requestWillBeSent", (e) => {
    if (e.type === "Document") epoch++;
    requests.set(e.requestId, { url: e.request.url, type: e.type, initialPriority: e.request.initialPriority, priority: e.request.initialPriority, start: e.timestamp, initiator: e.initiator?.type, epoch });
  });
  session.on("Network.responseReceived", (e) => {
    const r = requests.get(e.requestId);
    if (r) Object.assign(r, { status: e.response.status, mimeType: e.response.mimeType, responseEncodedBytes: e.response.encodedDataLength, fromDiskCache: e.response.fromDiskCache, fromServiceWorker: e.response.fromServiceWorker, protocol: e.response.protocol, cacheControl: e.response.headers["cache-control"] ?? e.response.headers["Cache-Control"] });
  });
  session.on("Network.resourceChangedPriority", (e) => {
    const r = requests.get(e.requestId);
    if (r) { r.priority = e.newPriority; (r.priorityChanges ??= []).push({ priority: e.newPriority, timestamp: e.timestamp }); }
  });
  session.on("Network.loadingFinished", (e) => {
    const r = requests.get(e.requestId);
    if (r) { r.finished = true; r.encodedBytes = e.encodedDataLength; r.durationMs = (e.timestamp - r.start) * 1000; finished.push(r); }
  });
  session.on("Network.loadingFailed", (e) => { const r = requests.get(e.requestId); if (r) r.failed = e.errorText; });
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript(() => {
    window.__startupPerf = { longTasks: [], inputs: [] };
    try { new PerformanceObserver((list) => window.__startupPerf.longTasks.push(...list.getEntries().map((e) => ({ startTime: e.startTime, duration: e.duration }))))
      .observe({ type: "longtask", buffered: true }); } catch { /* unsupported */ }
    for (const name of ["click", "pointerdown", "keydown", "touchstart"]) addEventListener(name, (e) => window.__startupPerf.inputs.push({ type: name, time: performance.now(), target: e.target?.textContent?.trim().slice(0, 60) }), { capture: true, passive: true });
  });

  const started = Date.now();
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const start = page.getByRole("button", { name: "Start", exact: true });
    await start.waitFor({ state: "visible", timeout: 60_000 });
    await page.waitForFunction(() => {
      const button = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === "Start");
      return Boolean(button && !button.disabled);
    }, null, { timeout: 60_000 });
    const startActionableMs = Date.now() - started;
    const titleRequests = summarizeRequests([...requests.values()].filter((r) => r.epoch === 1).map((r) => ({ ...r })));
    const titleResources = await browserResources(page);
    const distantRequestsBeforeStart = titleRequests.requests.filter((r) => distantAsset.test(new URL(r.url).pathname));
    if (requireNearbyOnly) {
      assert.equal(distantRequestsBeforeStart.length, 0, `distant assets requested before Start: ${distantRequestsBeforeStart.map((r) => new URL(r.url).pathname).join(", ")}`);
    }
    const startBoundaryMetrics = await browserMetrics(session);
    const startClickedAt = Date.now();
    await start.click();
    await page.getByText(/A lantern ticks on the sill/).waitFor({ timeout: 15_000 });
    const introPages = [];
    for (let i = 0; i < 3; i++) {
      introPages.push((await page.locator(".dialog-text").innerText()).trim());
      await page.locator(".dialog-next").click();
    }
    await page.getByText("Rowan's Cottage", { exact: true }).waitFor({ timeout: 20_000 });
    const firstPlayableMs = Date.now() - started;
    const introDismissalMs = Date.now() - startClickedAt;
    const playableRequests = summarizeRequests([...requests.values()].filter((r) => r.epoch === 1).map((r) => ({ ...r })));
    const playableResources = await browserResources(page);
    const firstPlayableMetrics = await browserMetrics(session);
    const initialView = await page.screenshot();

    // Eight ordinary one-tile keyboard inputs lead from the cottage spawn to
    // the bookshelf. This exercises real movement and the engine's real save.
    for (const key of [...Array(3).fill("ArrowRight"), ...Array(5).fill("ArrowUp")]) {
      await page.keyboard.press(key, { delay: 85 });
      await page.waitForTimeout(180);
    }
    await page.keyboard.press("ArrowUp", { delay: 85 });
    await page.waitForTimeout(180);
    await page.keyboard.press("Enter");
    await page.locator(".dialog-text").waitFor({ timeout: 10_000 });
    const interactionText = (await page.locator(".dialog-text").innerText()).trim();
    assert.ok(interactionText.length > 0, "ordinary Enter input opens the nearby world interaction");
    await page.locator(".dialog-next").click();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("The lantern is written.", { exact: true }).waitFor({ timeout: 10_000 });
    const savedPosition = await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem("reliquary.save.v3") ?? "null");
      return save && { mapId: save.mapId, x: save.x, y: save.y, dir: save.dir };
    });
    assert.ok(savedPosition && savedPosition.mapId === "home", `movement must persist a cottage position: ${JSON.stringify(savedPosition)}`);
    assert.ok(savedPosition.x !== 5 || savedPosition.y !== 7, `saved position must differ from the cottage spawn: ${JSON.stringify(savedPosition)}`);
    for (const key of [...Array(5).fill("ArrowDown"), ...Array(3).fill("ArrowLeft")]) {
      await page.keyboard.press(key, { delay: 85 });
      await page.waitForTimeout(180);
    }
    const transitionStart = Date.now();
    await page.keyboard.press("ArrowDown", { delay: 85 });
    const elderhall = worldMap(page, "elderhall");
    await waitForPlayableWorld(page, "elderhall", 45_000);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("The lantern is written.", { exact: true }).waitFor({ timeout: 10_000 });
    const adjacentTransition = {
      to: await elderhall.getAttribute("data-world-map"),
      elapsedMs: Date.now() - transitionStart,
      savedPosition: await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem("reliquary.save.v3") ?? "null");
        return save && { mapId: save.mapId, x: save.x, y: save.y };
      }),
    };
    assert.equal(adjacentTransition.savedPosition.mapId, "elderhall", "ordinary door movement saves the adjacent map transition");
    const finalView = await page.screenshot();
    assert.notDeepEqual(initialView, finalView, "the ordinary movement journey changes the visible game scene");
    assert.equal(errors.length, 0, `page errors: ${errors.join(" | ")}`);
    return {
      profile: profileName, iteration, mode: "new-game", url: baseUrl, viewport: page.viewportSize(),
      networkProfile: profile, serviceWorkers: "blocked", startActionableMs, firstPlayableMs, introDismissalMs, introPages,
      titleRequests, distantRequestsBeforeStart, startBoundaryMetrics, playableRequests, firstPlayableMetrics,
      titleResources, playableResources,
      interactionText, savedPosition, adjacentTransition,
      runtime: await page.evaluate(() => ({ longTasks: window.__startupPerf.longTasks, inputs: window.__startupPerf.inputs })),
      errors,
    };
  } finally {
    await context.close();
  }
}

try {
  for (const profile of selectedProfiles) {
    const emulation = profiles[profile];
    if (!emulation) throw new Error(`Unknown profile: ${profile}`);
    for (let i = 1; i <= repeats; i++) {
      const newGame = await runNewGame(profile, emulation, i);
      results.push(newGame);
      console.log(JSON.stringify({ event: "startup-new-game", profile, iteration: i,
        startActionableMs: newGame.startActionableMs, firstPlayableMs: newGame.firstPlayableMs,
        introDismissalMs: newGame.introDismissalMs, startBytes: newGame.titleRequests.encodedBytes,
        playableBytes: newGame.playableRequests.encodedBytes, savedPosition: newGame.savedPosition,
        distantAssetCount: newGame.distantRequestsBeforeStart.length, pendingAtStart: newGame.titleRequests.pendingCount,
        adjacentTransitionMs: newGame.adjacentTransition.elapsedMs, inputEvents: newGame.runtime.inputs.length }));
      const result = await run(profile, emulation, i, "cold");
      results.push(result);
      console.log(JSON.stringify({ event: "startup-performance", profile, iteration: i, coldTitleMs: result.gameBootMs,
        coldBytes: result.network.encodedBytes, coldRequests: result.network.count,
        continueActionableMs: result.continueActionableMs,
        continueToWorldMs: result.continueAction.inputToWorldMs,
        warmTitleMs: result.warm?.titleMs, warmContinueToWorldMs: result.warm?.continueToWorldMs,
        realInputVerified: result.continueAction.realClickVerified && result.warm?.realClickVerified }));
    }
  }
  // Offline control: attempt a real reload only after app has had a chance to
  // register/cache its worker; this may be unavailable on localhost builds.
  const offline = await run("broadband", profiles.broadband, 1, "offline").catch((error) => {
    if (ciMode) throw error;
    return { profile: "broadband", mode: "offline", unavailable: String(error) };
  });
  results.push(offline);
  const final = {
    schema: "reliquary.startup-performance.v1",
    runnerMode: ciMode ? "ci-deterministic-seeded-save" : "manual",
    recordedAt: new Date().toISOString(),
    revision: process.env.RELIQUARY_PERF_REVISION ?? null,
    buildIdentity,
    browser: await browser.version(),
    networkThroughputUnits: "bytes/second",
    selectedProfiles,
    repeats,
    nearbyOnlyRequired: requireNearbyOnly,
    results,
  };
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(final, null, 2)}\n`);
  console.log(JSON.stringify({ event: "report-written", outputPath, runs: results.length }));
} finally {
  await browser.close();
  server?.close();
}
