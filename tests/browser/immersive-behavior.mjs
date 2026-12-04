import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { elderhallBase } from "../../src/game/maps/registry.ts";
import { makeElderhallCandidate } from "../../src/game/maps/elderhall-candidate.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const saveKey = "reliquary.save.v3";
const map = (page, id) => page.locator(`[data-world-map="${id}"]`);
const menu = (page) => page.getByRole("button", { name: "Menu", exact: true });
const setting = (page) => page.getByRole("button", { name: "Settings", exact: true });
const banner = (page) => page.locator(".location-arrival-banner");
const warning = (page) => page.locator('.app-status[data-notice-kind="save"]');
const viewport = { width: 390, height: 844 };
const phone = { viewport, isMobile: true, hasTouch: true };
const offline = (page) => page.locator(".offline-menu-status");
const persistent = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);

async function clearIntro(page) {
  const next = page.locator(".dialog-next");
  for (let i = 0; i < 3; i += 1) await next.click();
  await menu(page).waitFor();
}

async function pressStep(page, key) {
  await page.keyboard.press(key, { delay: 82 });
  await page.waitForTimeout(170);
}

async function loadJourney(page, url, mapId, x, y, extra = {}) {
  const lead = makeBeast("emberkit", 12, { random: () => 0.5 });
  const save = {
    version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId, x, y, dir: 2,
    gold: 321, playTime: 20, party: [lead], box: [], inventory: { tonic: 3 },
    flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true }, ...extra,
  };
  await page.goto(new URL("/game/manifest.json", url).href);
  await page.evaluate(([key, record]) => localStorage.setItem(key, JSON.stringify(record)), [saveKey, save]);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await map(page, mapId).waitFor();
  await menu(page).waitFor();
}

async function saveFromMenu(page) {
  await menu(page).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await menu(page).waitFor();
  return persistent(page);
}

async function bounds(page) {
  return page.locator(".game-canvas").evaluate((canvas) => {
    const box = canvas.getBoundingClientRect();
    return [box.x, box.y, box.width, box.height, canvas.width, canvas.height];
  });
}

async function assertTopCenteredArrival(page, name, description) {
  const announcement = banner(page).filter({ hasText: name });
  await announcement.waitFor();
  const layout = await announcement.evaluate((element) => {
    const bannerBox = element.getBoundingClientRect();
    const overlay = element.parentElement;
    const viewport = overlay.parentElement.getBoundingClientRect();
    const canvas = overlay.parentElement.querySelector(".game-canvas").getBoundingClientRect();
    const lantern = overlay.parentElement.querySelector(".hud-menu").getBoundingClientRect();
    const title = element.querySelector(".location-arrival-name");
    const description = element.querySelector(".location-arrival-description");
    const hasCard = [element, overlay].some((node) => {
      const style = getComputedStyle(node);
      return style.backgroundColor !== "rgba(0, 0, 0, 0)" || style.backgroundImage !== "none" ||
        style.borderTopWidth !== "0px" || style.borderBottomWidth !== "0px" || style.boxShadow !== "none" ||
        style.backdropFilter !== "none";
    });
    return {
      visibleText: [...element.children]
        .filter((child) => child.getBoundingClientRect().height > 1)
        .map((child) => child.textContent),
      hasCard,
      centerOffset: Math.abs(bannerBox.x + bannerBox.width / 2 - canvas.x - canvas.width / 2),
      topGap: bannerBox.top - viewport.top,
      clearsLantern: bannerBox.right <= lantern.left || bannerBox.top >= lantern.bottom,
      smallerDescription: description && parseFloat(getComputedStyle(description).fontSize) < parseFloat(getComputedStyle(title).fontSize),
      descriptionBelow: description && description.getBoundingClientRect().top >= title.getBoundingClientRect().bottom,
      pointerEvents: getComputedStyle(element).pointerEvents,
    };
  });
  assert.equal(layout.hasCard, false, "the game art stays visible behind the announcement");
  assert.deepEqual(layout.visibleText, [name, description]);
  assert.ok(layout.centerOffset <= 1 && layout.topGap >= 0 && layout.topGap <= 32, "the announcement is centered near the top of the scene");
  assert.ok(layout.clearsLantern, "the announcement clears the Lantern control");
  assert.ok(layout.smallerDescription && layout.descriptionBelow, "smaller place lore sits below the location name");
  assert.equal(layout.pointerEvents, "none");
}

const { server, baseUrl } = await startStaticServer();
try {
  // Ordinary controls from a new game to the first outdoor location.
  await withBrowser(async (page) => {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await clearIntro(page);
    await banner(page).filter({ hasText: "Rowan's Cottage" }).waitFor();
    assert.equal(await page.locator(".hud-chip, .hud-objective-btn, .hud-gold").count(), 0);
    assert.equal(await menu(page).count(), 1);
    const initial = await persistent(page) ?? await saveFromMenu(page);
    const route = pathFor(MAPS.home, initial, { x: 5, y: 8 }, false);
    for (const step of route) await pressStep(page, step.key);
    await map(page, "elderhall").waitFor();
    await assertTopCenteredArrival(page, "Elderhall", "A village where the old roads meet.");
    const announced = await bounds(page);
    await banner(page).waitFor({ state: "detached" });
    assert.deepEqual(await bounds(page), announced, "location expiry leaves the canvas framing alone");
    const moved = await saveFromMenu(page);
    assert.equal(moved.mapId, "elderhall");
    assert.equal(await page.locator(".hud-place").count(), 0);
  }, { context: { viewport: { width: 1280, height: 800 } } });
  console.log("[immersive] new journey and natural Elderhall arrival passed");

  // A late chapter fixture avoids replaying the story, but the crossing,
  // controls, settings, progress and save outcomes are from the real game.
  await withBrowser(async (page) => {
    // Leave the Crownpool encounter tile available for separate battle tests.
    await page.addInitScript(() => { Math.random = () => 0.99; });
    await loadJourney(page, baseUrl, "mirefen", 18, 7);
    const east = page.getByRole("button", { name: "East", exact: true });
    await east.tap();
    await map(page, "crownpool").waitFor();
    await assertTopCenteredArrival(page, "Crownpool", "A relic basin fringed with reeds.");
    const announced = await bounds(page);
    await east.tap();
    await page.waitForTimeout(210);
    assert.equal(await banner(page).filter({ hasText: "Crownpool" }).count(), 1, "movement and announcement coexist");
    assert.deepEqual(await bounds(page), announced, "movement leaves the scene bounds stable");
    const cross = await saveFromMenu(page);
    assert.deepEqual([cross.mapId, cross.x, cross.y], ["crownpool", 2, 9]);
    await pressStep(page, "ArrowLeft");
    await pressStep(page, "ArrowLeft");
    await map(page, "mirefen").waitFor();
    const bank = await saveFromMenu(page);
    assert.equal(bank.mapId, "mirefen");
    for (const step of pathFor(MAPS.mirefen, bank, { x: 19, y: 7 }, true)) {
      await pressStep(page, step.key);
    }
    await map(page, "crownpool").waitFor({ timeout: 7000 });
    assert.equal(await banner(page).filter({ hasText: "Crownpool" }).count(), 0, "repeat crossing within the cooldown stays quiet");

    await menu(page).tap();
    const lantern = page.getByRole("dialog", { name: "Lantern", exact: true });
    await lantern.getByText("321 crowns", { exact: true }).waitFor();
    await lantern.getByText(/Crownpool/).waitFor();
    await lantern.getByRole("region", { name: "Current objective" }).waitFor();
    await lantern.getByRole("button", { name: "Party", exact: true }).tap();
    const party = page.getByRole("dialog", { name: "Party", exact: true });
    await party.getByText(/Emberkit/, { exact: false }).first().waitFor();
    await page.setViewportSize({ width: 844, height: 390 });
    const close = party.getByRole("button", { name: /Back|Close/, exact: true }).first();
    assert.equal((await measureTargetVisibility(close)).hitOk, true, "Party can be dismissed after rotation");
    await close.click();
    await setting(page).click();
    const classic = page.getByRole("radio", { name: /^Classic/ });
    await classic.check();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.locator(".hud-place").filter({ hasText: /^Crownpool$/ }).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator(".hud-place").filter({ hasText: /^Crownpool$/ }).waitFor();
  }, { context: phone });
  console.log("[immersive] Crownpool crossing, touch motion and display preferences passed");

  await withBrowser(async (page) => {
    const lead = makeBeast("emberkit", 12, { random: () => 0.5 });
    lead.hp = 1;
    const revisionFive = (await fetch(new URL("/game/elderhall/manifest.json", baseUrl))).ok;
    const village = revisionFive ? makeElderhallCandidate(elderhallBase) : elderhallBase;
    const maren = village.npcs.find((npc) => npc.id === "maren");
    assert.ok(maren);
    await loadJourney(page, baseUrl, "elderhall", maren.x - 1, maren.y, {
      party: [lead], worldRevision: revisionFive ? 5 : 2,
    });
    const speak = page.getByRole("button", { name: "Speak with Elder Maren", exact: true });
    await speak.waitFor();
    assert.equal(await speak.innerText(), "Speak", "touch shows the contextual verb without a key hint");
    await speak.tap();
    await page.locator(".dialog-name").filter({ hasText: "Elder Maren" }).waitFor();
    const next = page.locator(".dialog-next");
    for (let i = 0; i < 5 && await next.count(); i += 1) await next.tap();
    await page.locator(".dialog").waitFor({ state: "detached" });
    const health = page.locator('.app-status[data-notice-kind="health"]');
    await health.getByText("Emberkit is low on HP.", { exact: true }).waitFor();
    await health.waitFor({ state: "detached" });

    await menu(page).tap();
    const body = page.getByRole("dialog", { name: "Lantern" }).locator(".overlay-panel-body");
    await page.waitForFunction(() => document.activeElement?.classList.contains("overlay-panel-close"));
    const summary = await body.evaluate((surface) => {
      const purse = surface.querySelector(".rq-lantern-purse").getBoundingClientRect();
      const panel = surface.getBoundingClientRect();
      return { scroll: surface.scrollTop, purseInView: purse.top >= panel.top && purse.top < panel.bottom };
    });
    assert.deepEqual(summary, { scroll: 0, purseInView: true }, "pointer-opened Lantern shows its summary at 200%");
    await page.keyboard.press("Tab");
    assert.equal(await body.getByRole("button", { name: "Party", exact: true }).evaluate((button) =>
      document.activeElement === button), true);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Party", exact: true }).getByText(/low hp/i).first().waitFor();
  }, { textScale: 2, context: { ...phone, viewport: { width: 320, height: 568 } } });
} finally {
  server.close();
}

let failPack = true;
let blockedRequests = 0;
let watchingBackgroundAttempt = false;
let backgroundFailed;
const worldDownloadAttempt = new Promise((resolve) => { backgroundFailed = resolve; });
const interrupted = await startStaticServer(0, {
  beforeResponse(path, response) {
    if (path === "/game/bg/bg_cave.webp" && failPack) {
      blockedRequests += 1;
      response.writeHead(503).end("fixture download interrupted");
      if (watchingBackgroundAttempt) backgroundFailed();
    }
  },
});

try {
  await withBrowser(async (page, context) => {
    await page.goto(interrupted.baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Download for offline play", exact: true }).click();
    await page.getByRole("button", { name: "Retry offline download", exact: true }).waitFor();
    assert.ok(blockedRequests > 0, "an actual install asset was unavailable");
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
    watchingBackgroundAttempt = true;
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await clearIntro(page);
    // The first playable scene schedules its own attempt. Keep the asset
    // unavailable until that request fails, so the click proves explicit retry.
    await Promise.race([
      worldDownloadAttempt,
      delay(20_000, false, { ref: false }).then(() => { throw new Error("The automatic world download did not reach the blocked asset."); }),
    ]);
    await menu(page).click();
    assert.equal(await offline(page).count(), 0, "Lantern landing leaves offline status in Settings");
    await setting(page).click();
    const retry = offline(page).getByRole("button", { name: "Retry offline download", exact: true });
    await retry.waitFor();
    assert.match(await offline(page).innerText(), /incomplete|could not be verified|unavailable/i);
    failPack = false;
    await retry.click();
    await offline(page).getByText(/offline play ready|available offline/i).waitFor();
    console.log("[immersive] real offline download failed and verified on retry");
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller?.state), "activated");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.fixtureRejectSave && key.startsWith("reliquary.save.")) {
          throw new DOMException("Fixture storage quota", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
      window.fixtureRejectSave = true;
    });
    await saveFromMenu(page);
    await warning(page).waitFor();
    await page.waitForTimeout(5000);
    assert.equal(await warning(page).count(), 1, "a failed save remains actionable after routine notice expiry");
    await page.evaluate(() => { window.fixtureRejectSave = false; });
    await warning(page).getByRole("button", { name: /Retry save|Save again/i }).click();
    await warning(page).waitFor({ state: "detached" });
    const recovered = await persistent(page);
    assert.equal(recovered.mapId, "home");

    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await map(page, "home").waitFor();
    const reloaded = await persistent(page);
    assert.deepEqual([reloaded.mapId, reloaded.x, reloaded.y, reloaded.playerName],
      [recovered.mapId, recovered.x, recovered.y, recovered.playerName]);
    await menu(page).click();
    await setting(page).click();
    await offline(page).getByText(/offline play ready|available offline/i).waitFor();
  }, { context: { ...phone, serviceWorkers: "allow", reducedMotion: "reduce" } });
} finally {
  interrupted.server.close();
}

console.log("[immersive] natural movement, arrivals, rotation, settings, offline installation and save recovery passed");
