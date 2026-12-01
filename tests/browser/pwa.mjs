import assert from "node:assert/strict";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { makeBeast } from "../../src/game/content.ts";
import { openOfflineSettings, startStaticServer, withBrowser } from "./helpers.mjs";

const bed = "/game/props/bed.png";
const offlineOnly = "/game/bg/bg_cave.webp";
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "allow" };
const available = (page) => page.locator(".offline-menu-status").filter({ hasText: "Available offline" });
async function awaitOfflineAvailability(page) {
  await available(page).waitFor().catch(async (error) => {
    const state = await page.locator(".offline-menu-status").getByRole("status").textContent({ timeout: 1_000 }).catch(() => null);
    const worker = await page.evaluate(() => ({ online: navigator.onLine, controller: navigator.serviceWorker.controller?.state }));
    error.message += `\nOffline Settings state: ${JSON.stringify({ state, ...worker })}`;
    throw error;
  });
}
const offlineBattleSave = {
  version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId: "briar_road", x: 8, y: 21, dir: 1,
  gold: 140, playTime: 40, party: [makeBeast("emberkit", 5, { random: () => .5 })], box: [],
  inventory: {}, flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};

function savedProgress(text) {
  const { playTime: _elapsed, ...progress } = JSON.parse(text);
  return progress;
}

async function finishIntro(page) {
  for (let i = 0; i < 3; i++) await page.locator(".dialog-next").click();
}
async function corrupt(page, path, remove = false) {
  return page.evaluate(async ([path, remove]) => {
    const name = (await caches.keys()).find((key) => key.startsWith("workbox-precache"));
    const cache = await caches.open(name);
    const key = (await cache.keys()).find((entry) => new URL(entry.url).pathname === path);
    if (!key) return false;
    if (remove) return cache.delete(key);
    await cache.put(key, new Response("invalid image", { headers: { "Content-Type": "image/png" } }));
    return true;
  }, [path, remove]);
}

const startupRequests = new Map();
const startup = await startStaticServer(0, {
  cacheControl: () => "no-store",
  beforeResponse(path) {
    startupRequests.set(path, (startupRequests.get(path) ?? 0) + 1);
  },
});
try {
  await withBrowser(async (page, context) => {
    const title = page.getByRole("button", { name: "Start", exact: true });
    await page.goto(startup.baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Download for offline play", exact: true }).click();
    await page.getByText("Available offline", { exact: true }).waitFor();
    const modulePath = await page.locator('script[type="module"][src]').getAttribute("src");
    assert.equal(await corrupt(page, modulePath), true);
    assert.equal(await corrupt(page, "/index.html"), true);
    const htmlRequests = startupRequests.get("/index.html");
    const moduleRequests = startupRequests.get(modulePath);

    await page.reload({ waitUntil: "domcontentloaded" });
    await title.waitFor({ timeout: 8_000 });
    assert.equal(startupRequests.get("/index.html"), htmlRequests + 1, "recovered the cached document online");
    assert.equal(startupRequests.get(modulePath), moduleRequests + 1, "recovered the cached module online");

    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await title.waitFor();
    assert.equal(startupRequests.get("/index.html"), htmlRequests + 1, "repaired document boots offline");
    assert.equal(startupRequests.get(modulePath), moduleRequests + 1, "repaired module boots offline");
  }, { context: mobile });
} finally {
  startup.server.close();
}

let unblock;
const gate = new Promise((resolve) => { unblock = resolve; });
let caveDownload = gate;
let caveAvailable = true;
let manifestAvailable = true;
let offlineRequests = 0;
let bedRequests = 0;
const { server, baseUrl } = await startStaticServer(0, {
  beforeResponse(path, response) {
    if (path === "/manifest.webmanifest" && !manifestAvailable) response.destroy();
    if (path === bed) bedRequests++;
    if (path === offlineOnly) {
      offlineRequests++;
      if (!caveAvailable) {
        response.writeHead(503).end("Cave artwork temporarily unavailable");
        return;
      }
      return caveDownload;
    }
  },
});
try {
  await withBrowser(async (page, context) => {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    const download = page.getByRole("button", { name: "Download for offline play", exact: true });
    await download.waitFor();
    assert.equal(offlineRequests, 0, "a first title never starts the full download");
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
    await download.click();
    await page.locator(".title-offline-progress [role=status]").filter({ hasText: "Downloading Chapter One" }).waitFor();
    const start = page.getByRole("button", { name: "Start", exact: true });
    assert.equal(await start.isEnabled(), true, "full installation cannot hold Start");
    await start.click();
    await finishIntro(page);
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null, "an incomplete pack cannot become active");
    unblock();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
    const settings = await openOfflineSettings(page);
    await awaitOfflineAvailability(page);
    assert.equal(bedRequests, 1, "offline preparation reuses already verified cottage artwork");
    await settings.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const durable = await page.evaluate(() => localStorage.getItem("reliquary.save.v3"));
    assert.ok(durable);

    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await page.reload({ waitUntil: "domcontentloaded" });
    // Chromium can reset the new document's network indicator during a
    // service-worker navigation. Reapply the offline signal to the new page.
    const resumedConnection = await context.newCDPSession(page);
    const setResumedOffline = (offline) => resumedConnection.send("Network.overrideNetworkState", {
      offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
    });
    await setResumedOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=home]").waitFor();
    await openOfflineSettings(page);
    await awaitOfflineAvailability(page);

    // Receive a real successful worker reply, then deliver it only after the
    // cache is evicted and a newer foreground check has been requested.
    const stale = await page.evaluate(async () => {
      const worker = navigator.serviceWorker.controller;
      if (!worker || document.visibilityState !== "visible") {
        throw new Error(`Expected a visible controlled page, saw ${document.visibilityState} / ${worker?.state}`);
      }
      const postMessage = worker.postMessage;
      const reply = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("No worker reply to the foreground verification")), 5_000);
        worker.postMessage = function (message, ports) {
          if (message.type !== "RELIQUARY_VERIFY_OFFLINE") return postMessage.call(this, message, ports);
          delete worker.postMessage;
          const bridge = new MessageChannel();
          bridge.port1.onmessage = ({ data }) => {
            clearTimeout(timeout);
            bridge.port1.close();
            resolve({ ready: data, port: ports[0] });
          };
          postMessage.call(this, message, [bridge.port2]);
        };
      });
      const foreground = () => document.dispatchEvent(new Event("visibilitychange"));
      foreground();
      const { ready, port } = await reply;
      const name = (await caches.keys()).find((key) => key.startsWith("workbox-precache"));
      const evicted = await caches.delete(name);
      foreground();
      foreground();
      port.postMessage(ready);
      port.close();
      return { ready, evicted, online: navigator.onLine, visibility: document.visibilityState, worker: worker.state };
    });
    assert.deepEqual(stale, { ready: true, evicted: true, online: false, visibility: "visible", worker: "activated" });
    await page.locator(".offline-menu-status").getByText("Reconnect to prepare offline play.", { exact: true })
      .waitFor({ timeout: 7_000 }).catch(async (error) => {
        const state = await page.locator(".offline-menu-status").getByRole("status").textContent({ timeout: 1_000 });
        throw new Error(`Held verification and Settings: ${JSON.stringify({ ...stale, state })}`, { cause: error });
      });
    assert.equal(await available(page).count(), 0);
    await context.setOffline(false);
    await setResumedOffline(false);
    await page.waitForFunction(() => navigator.onLine);
    await resumedConnection.detach();
    await awaitOfflineAvailability(page);
    assert.deepEqual(savedProgress(await page.evaluate(() => localStorage.getItem("reliquary.save.v3"))), savedProgress(durable));

    await context.setOffline(true);
    manifestAvailable = false;
    assert.equal(await corrupt(page, "/manifest.webmanifest", true), true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".title-offline-progress").getByText(/Reconnect to prepare offline play|Offline play could not be verified/).waitFor();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=home]").waitFor();
    await openOfflineSettings(page);
    assert.equal(await available(page).count(), 0, "a controller alone does not establish verified offline availability");
    manifestAvailable = true;
    await context.setOffline(false);
    await page.waitForFunction(() => navigator.onLine);
    await awaitOfflineAvailability(page);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // The resumed, controlled world has completed reconnect recovery. Test
    // a manual retry here, after the cold Start's delayed preparation is gone.
    caveAvailable = false;
    const requestsAtEviction = offlineRequests;
    assert.equal(await corrupt(page, offlineOnly, true), true);
    const evictedSettings = await openOfflineSettings(page);
    const retry = evictedSettings.getByRole("button", { name: "Retry offline download", exact: true });
    await retry.waitFor({ timeout: 7_000 }).catch(async (error) => {
      const state = await evictedSettings.getByRole("status").textContent({ timeout: 1_000 }).catch(() => null);
      const cached = await page.evaluate(async (path) => {
        const name = (await caches.keys()).find((key) => key.startsWith("workbox-precache"));
        if (!name) return false;
        const cache = await caches.open(name);
        return (await cache.keys()).some((entry) => new URL(entry.url).pathname === path);
      }, offlineOnly);
      error.message += `\nEvicted asset state: ${JSON.stringify({ state, cached, requests: offlineRequests - requestsAtEviction })}`;
      throw error;
    });
    assert.equal(await available(page).count(), 0);
    let releaseManualRepair;
    caveDownload = new Promise((resolve) => { releaseManualRepair = resolve; });
    caveAvailable = true;
    try {
      await retry.click();
      await evictedSettings.getByText("Downloading Chapter One for offline play…", { exact: true }).waitFor();
    } finally {
      releaseManualRepair();
      caveDownload = gate;
    }
    await awaitOfflineAvailability(page);
    assert.ok(offlineRequests > requestsAtEviction, "manual retry fetched the evicted asset");
    await evictedSettings.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // Chromium's quota override affects Cache Storage inside the real worker.
    // A network repair can still deliver valid artwork to the active player.
    assert.equal(await corrupt(page, offlineOnly, true), true);
    const cdp = await context.newCDPSession(page);
    const origin = new URL(baseUrl).origin;
    await cdp.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: 1 });
    const quotaSettings = await openOfflineSettings(page);
    let releaseQuotaRepair;
    try {
      const received = await page.evaluate(async (path) => {
        const response = await fetch(`${path}?reliquary-art-retry=1`);
        return { status: response.status, type: response.headers.get("content-type") };
      }, offlineOnly);
      assert.deepEqual(received, { status: 200, type: "image/webp" }, "valid network artwork survives a denied cache write");
      const retry = quotaSettings.getByRole("button", { name: "Retry offline download", exact: true });
      await retry.waitFor();
      caveDownload = new Promise((resolve) => { releaseQuotaRepair = resolve; });
      await retry.click();
      await quotaSettings.getByText("Downloading Chapter One for offline play…", { exact: true }).waitFor();
      releaseQuotaRepair();
      await retry.waitFor();
      assert.equal(await available(page).count(), 0, "a quota error never reports that the pack is ready");
    } finally {
      releaseQuotaRepair?.();
      caveDownload = gate;
      await cdp.send("Storage.overrideQuotaForOrigin", { origin });
      await cdp.detach();
    }
    await quotaSettings.getByRole("button", { name: "Retry offline download", exact: true }).click();
    await awaitOfflineAvailability(page);

    // Store corrupt bytes under the exact revision key, then verify online recovery
    // revalidates the resource without touching the persisted save.
    assert.equal(await corrupt(page, bed), true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=home]").waitFor();
    assert.deepEqual(savedProgress(await page.evaluate(() => localStorage.getItem("reliquary.save.v3"))), savedProgress(durable));
    await openOfflineSettings(page);
    await awaitOfflineAvailability(page);

    // Complete a real encounter under the installed worker, with a fixture
    // one step outside Briar Road's encounter terrain. Normal controls enter
    // the grass and strike. Only the encounter roll is made repeatable.
    await page.addInitScript(() => { Math.random = () => .02; });
    await page.goto(new URL("/game/manifest.json", baseUrl).href);
    await page.evaluate((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), offlineBattleSave);
    await context.setOffline(true);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=briar_road]").waitFor();
    await page.keyboard.down("ArrowLeft");
    const strike = page.getByRole("button", { name: /^Strike/ });
    try {
      await strike.waitFor();
    } finally {
      await page.keyboard.up("ArrowLeft");
    }
    const foeName = await page.locator(".battler.foe .battle-status-name").innerText();
    const fighterIds = [offlineBattleSave.party[0].speciesId, foeName.toLowerCase().replaceAll(" ", "_")];
    const decodes = await page.evaluate(async (ids) => Promise.all(ids.map(async (id) => {
      const response = await fetch(`/game/sprites/${id}.png`);
      if (!response.ok) return false;
      const sprite = await createImageBitmap(await response.blob());
      const valid = sprite.width > 0 && sprite.height > 0;
      sprite.close();
      return valid;
    })), fighterIds);
    assert.deepEqual(decodes, [true, true], "both fighters’ original canvas sprites decode offline");
    assert.ok(await page.locator(".game-canvas").isVisible(), "the offline battle stage is visible");
    const foeHealth = page.locator(".battler.foe [role=meter]").first();
    const before = Number(await foeHealth.getAttribute("aria-valuenow"));
    await strike.click();
    await page.waitForFunction((hp) =>
      Number(document.querySelector(".battler.foe [role=meter]")?.getAttribute("aria-valuenow")) < hp, before);
  }, { context: mobile });
} finally {
  unblock();
  server.close();
}

let failInstall = true;
const interrupted = await startStaticServer(0, {
  beforeResponse(path, response) {
    if (path === offlineOnly && failInstall) response.destroy();
  },
});
try {
  await withBrowser(async (page, context) => {
    await page.goto(interrupted.baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Download for offline play", exact: true }).click();
    await page.getByRole("button", { name: "Retry offline download", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await finishIntro(page);
    failInstall = false;
    await context.setOffline(false);
    await openOfflineSettings(page);
    await awaitOfflineAvailability(page);
  }, { context: mobile });
} finally {
  interrupted.server.close();
}
console.log("[pwa] verified full offline install, readiness, resume, cache repair and interruption recovery");
