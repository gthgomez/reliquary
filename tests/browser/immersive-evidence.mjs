/**
 * Matched, probe-free framing evidence. Each artifact starts with the same
 * labeled v5 fixture and the same keyboard or touch inputs. The report keeps
 * canvas, painted terrain, control overlays and reserved dock space separate.
 *
 * RELIQUARY_QA_CHROMIUM=/usr/bin/chromium node tests/browser/immersive-evidence.mjs \
 *   <label> <static-root> [evidence-root]
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { launchQaChrome, measureTargetVisibility, startStaticServer } from "./helpers.mjs";

const [label, rootArg, evidenceArg] = process.argv.slice(2);
assert.match(label ?? "", /^[a-z0-9-]+$/i, "provide a short artifact label");
const staticRoot = resolve(rootArg ?? ".vercel/output/static");
const evidenceRoot = resolve(evidenceArg ?? "qa-evidence/immersive-hud", label);
await mkdir(evidenceRoot, { recursive: true });

const matrix = [
  [320, 568], [360, 640], [390, 667], [390, 844], [412, 915],
  [640, 320], [844, 390], [1280, 800], [1440, 900], [1920, 1080],
];
const screenshotCases = new Set(["320x568", "390x844", "640x320", "844x390", "1280x800", "1920x1080"]);
const portrait = [390, 844];
const elderhall = { mapId: "elderhall", x: 12, y: 13, dir: 0 };
const crownpool = { mapId: "crownpool", x: 12, y: 11, dir: 0 };
const briar = { mapId: "briar_road", x: 10, y: 22, dir: 0 };
const maren = { mapId: "elderhall", x: 13, y: 11, dir: 3 };
const gate = { mapId: "elderhall", x: 11, y: 7, dir: 3 };
const slimeKing = { mapId: "crownpool", x: 13, y: 7, dir: 3 };
const mirefen = { mapId: "mirefen", x: 18, y: 7, dir: 2 };

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const shell = await readFile(join(staticRoot, "index.html"));
const modulePath = shell.toString("utf-8").match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(modulePath, "static shell must reference a bundled client module");
const report = {
  label, staticRoot,
  sourceCommit: process.env.RELIQUARY_EVIDENCE_SHA ?? null,
  artifactDigest: process.env.RELIQUARY_EVIDENCE_ARTIFACT ?? null,
  shellSha256: sha256(shell),
  module: { path: modulePath, sha256: sha256(await readFile(join(staticRoot, modulePath))) },
  fixture: "Matching v5 World Revision 5 saves per starting state. Stable UID, IVs, stage, EXP, inventory and coordinates. Ordinary input after Continue. Random draws are held at .99 to keep encounters out of traversal.",
  metrics: "Canvas is clipped to the CSS viewport. Painted world is sampled every four backing pixels, excluding exact #14110e renderer clear color. A visible overlay's clipped rectangle is a conservative visual obstruction, including translucent controls. Reserved stage padding is reported independently.",
  samples: [], movement: [], offline: null, errors: [],
};
let interruptOfflineDownload = false;
const { server, baseUrl } = await startStaticServer(0, {
  getRoot: () => staticRoot,
  beforeResponse(path, response) {
    if (interruptOfflineDownload && path === "/game/bg/bg_cave.webp") response.destroy();
  },
});
const browser = await launchQaChrome();
report.browser = browser.version();

function fixture(position, critical = false) {
  const lead = makeBeast("emberkit", 14, { nickname: "Kindling", random: () => 0.5 });
  const reserve = makeBeast("mirewhelp", 9, { nickname: "Ford", random: () => 0.5 });
  lead.uid = "immersive-kindling";
  reserve.uid = "immersive-ford";
  if (critical) lead.hp = 3;
  return {
    version: 5, worldRevision: 5, playerName: "Rowan", ...position, gold: 217, playTime: 0,
    inventory: { tonic: 3, etherdrop: 2, thorn_sigil: 4 },
    party: [lead, reserve], box: [],
    flags: { starter: true },
    seen: { emberkit: true, mirewhelp: true }, caught: { emberkit: true, mirewhelp: true },
  };
}
const pressed = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const menu = (page) => pressed(page, "Menu");
const map = (page, name) => page.locator(`.game-root[data-world-map="${name}"]`);
const dialog = (page) => page.locator(".dialog-scene");
const locationBanner = (page) => page.locator(".location-arrival-banner");
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
const pause = async (page, ms = 250) => { await page.waitForTimeout(ms); };
async function settle(page, installed = true) {
  if (installed) await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", undefined, { timeout: 60_000 });
  await locationBanner(page).waitFor({ state: "hidden", timeout: 6_000 });
  await page.waitForFunction(() => !Array.from(document.querySelectorAll(".app-status, .toast")).some((node) =>
    node.getClientRects().length && /lantern remembers|lantern is written|Downloading Chapter One|Available offline/.test(node.textContent)),
  undefined, { timeout: 60_000 });
}

const newContext = (touch) => browser.newContext({
  deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, serviceWorkers: "allow", reducedMotion: "reduce",
});

async function boot(position, size, scale, options = {}) {
  const [width, height] = size;
  const touch = options.touch ?? width <= 844;
  const context = options.context ?? await newContext(touch);
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  const initial = fixture(position, options.critical);
  if (options.context) {
    // A matrix lane can reuse verified artwork and the installed worker. Each
    // sample gets a new document and its original save bytes, including an
    // independent journey-slot choice and HUD settings.
    await page.goto(new URL("/game/manifest.json", baseUrl).href);
    await page.evaluate(() => localStorage.clear());
  }
  await page.addInitScript(({ initial, scale, hud }) => {
    if (!localStorage.getItem("reliquary.save.v3")) localStorage.setItem("reliquary.save.v3", JSON.stringify(initial));
    localStorage.setItem("reliquary.battle-speed", "instant");
    if (hud) localStorage.setItem("reliquary-exploration-hud", JSON.stringify(hud));
    Math.random = () => 0.99;
    if (scale !== 1) {
      const apply = () => document.documentElement.style.setProperty("font-size", `${scale * 100}%`, "important");
      if (document.documentElement) apply();
      else document.addEventListener("DOMContentLoaded", apply, { once: true });
    }
  }, { initial, scale, hud: options.hud });
  page.on("pageerror", (error) => report.errors.push(error.message));
  if (options.configure) await options.configure(page, context);
  await page.goto(baseUrl);
  if (options.onTitle) await options.onTitle(page);
  await pressed(page, "Continue").click();
  await map(page, position.mapId).waitFor();
  await menu(page).waitFor();
  assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)), false,
    "evidence lanes require a probe-free build");
  return { page, context, touch, scale, size, initial, ownContext: !options.context };
}

async function renderedGeometry(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector(".game-canvas");
    const stage = document.querySelector(".stage");
    const scene = document.querySelector(".viewport");
    const root = document.querySelector(".game-root");
    const css = getComputedStyle(stage);
    const size = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const device = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const intersection = (a, b) => ({
      left: Math.max(a.left, b.left), top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom),
    });
    const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
    const canvasRect = size(canvas);
    const stageRect = size(stage);
    const viewportRect = size(scene);
    const world = intersection(intersection(device, stageRect), canvasRect);
    const selector = [
      ".hud-chip", ".hud-menu", ".touch button", ".dpad", ".world-interaction-hint", ".world-interaction-action",
      ".app-status", ".toast", "[data-world-notice]", "[data-notice-kind]", ".location-arrival-banner", ".world-health-alert",
      '[data-world-action]', '[data-exploration-control]', '.game-root button[aria-label="Menu"]',
      '.overlay-panel', '.dialog', '.dialog-portrait', '.battle-controls',
    ].join(", ");
    const overlays = [...root.querySelectorAll(selector)].flatMap((node) => {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0 || !node.getClientRects().length) return [];
      let rect = intersection(world, size(node));
      for (let p = node.parentElement; p && p !== root; p = p.parentElement) {
        const layout = getComputedStyle(p);
        if (/(hidden|clip|scroll|auto)/.test(`${layout.overflowX} ${layout.overflowY}`)) rect = intersection(rect, size(p));
      }
      const kind = node.matches(".hud-chip") ? "information" : node.matches(".location-arrival-banner") ? "arrival"
        : node.matches(".app-status, .toast") ? node.getAttribute("data-notice-kind") ?? "activity"
          : node.matches(".overlay-panel, .dialog, .dialog-portrait, .battle-controls") ? "surface" : "control";
      return [{ kind, tag: node.getAttribute("aria-label") || node.getAttribute("data-world-notice") || node.textContent?.trim() || node.className,
        opacity: style.opacity, rect, area: area(rect) }];
    });
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let pixelSamples = 0, painted = 0, exposed = 0;
    for (let y = 2; y < canvas.height; y += 4) {
      for (let x = 2; x < canvas.width; x += 4) {
        const left = canvasRect.left + x * canvasRect.width / canvas.width;
        const top = canvasRect.top + y * canvasRect.height / canvas.height;
        if (left < world.left || left >= world.right || top < world.top || top >= world.bottom) continue;
        pixelSamples++;
        const i = (y * canvas.width + x) * 4;
        if (pixels[i] === 20 && pixels[i + 1] === 17 && pixels[i + 2] === 14) continue;
        painted++;
        if (!overlays.some(({ rect }) => left >= rect.left && left < rect.right && top >= rect.top && top < rect.bottom)) exposed++;
      }
    }
    const percent = (count) => Math.round((count / Math.max(1, pixelSamples) * area(world) / area(device)) * 1000) / 10;
    return {
      device: { w: innerWidth, h: innerHeight, rootTextPx: parseFloat(getComputedStyle(document.documentElement).fontSize) },
      map: root.dataset.worldMap ?? null,
      canvas: { rect: canvasRect, width: canvas.width, height: canvas.height, clippedWidth: world.right - world.left, clippedHeight: world.bottom - world.top },
      stage: stageRect, viewportRect,
      bottomReserveCssPx: parseFloat(css.paddingBottom), topReserveCssPx: parseFloat(css.paddingTop),
      worldCanvasPct: Math.round(area(world) / area(device) * 1000) / 10,
      paintedWorldPct: percent(painted), unobstructedWorldPct: percent(exposed),
      controlLabels: [...root.querySelectorAll(".touch button")].filter((node) => node.getClientRects().length &&
        getComputedStyle(node).visibility !== "hidden").map((node) => node.getAttribute("aria-label") ?? node.textContent?.trim()),
      hudMode: root.querySelector("[data-hud-mode]")?.getAttribute("data-hud-mode") ?? null,
      legacyHudText: root.querySelector(".hud-chip")?.textContent?.trim() ?? null,
      overlays: overlays.map(({ kind, tag, area, opacity }) => ({ kind, tag, area: Math.round(area), opacity })),
    };
  });
}

async function sample(run, scenario, retainScreenshot = true) {
  const { page, size, scale, initial } = run;
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const values = await renderedGeometry(page);
  const file = retainScreenshot ? `${scenario}-${size.join("x")}-${Math.round(scale * 100)}.png` : null;
  if (file) await page.screenshot({ path: join(evidenceRoot, file), animations: "disabled" });
  const targets = await Promise.all(["Menu", "North", "South", "West", "East"].map(async (name) => {
    const control = pressed(page, name);
    return [name, await control.isVisible() ? await measureTargetVisibility(control) : null];
  }));
  const action = page.locator("button.a-btn-context:visible, button.world-interaction-hint:visible");
  if (await action.isVisible()) targets.push(["Action", await measureTargetVisibility(action)]);
  const panel = page.locator(".overlay-panel-body");
  const panelGeometry = await panel.isVisible() ? await panel.evaluate((node) => ({
    scrollTop: node.scrollTop, maximumScroll: node.scrollHeight - node.clientHeight,
    focus: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim(),
  })) : null;
  report.samples.push({ scenario, viewport: size, textScale: scale, initial: [initial.mapId, initial.x, initial.y, initial.dir, initial.party[0].hp],
    fixtureSha256: sha256(JSON.stringify(initial)), file, ...values, targets: Object.fromEntries(targets), panelGeometry });
  return values;
}
async function closeModal(page) {
  const close = pressed(page, /^(Close|Back)$/).last();
  await close.click();
}
async function checkpoint(page) {
  await menu(page).click();
  await pressed(page, "Save").click();
  await menu(page).waitFor();
  const { mapId, x, y, dir } = await save(page);
  return { mapId, x, y, dir };
}
async function closeContext(run, work) {
  try { await work(run); }
  finally { await (run.ownContext ? run.context.close() : run.page.close()); }
}

async function openOfflineStatus(page) {
  await menu(page).click();
  const status = page.locator(".offline-menu-status");
  if (!await status.isVisible()) await pressed(page, "Settings").click();
  return status;
}

try {
  const sizeCases = [1, 2].flatMap((scale) => matrix.map((size) => [size, scale]));
  for (const touch of [true, false]) {
    const context = await newContext(touch);
    try {
      for (const [size, scale] of sizeCases.filter(([size]) => (size[0] <= 844) === touch)) {
        await closeContext(await boot(elderhall, size, scale, { context }), async (run) => {
          await settle(run.page);
          await sample(run, "elderhall-settled", screenshotCases.has(size.join("x")));
          if (size[0] === 320 || size[0] === 390 && size[1] === 844 || size[0] === 640 || size[0] === 1280) {
            if (run.touch) await menu(run.page).tap();
            else await menu(run.page).click();
            await run.page.getByRole("dialog", { name: "Lantern" }).waitFor();
            await sample(run, "lantern");
            await pressed(run.page, "Party").click();
            await run.page.getByRole("dialog", { name: "Party", exact: true }).waitFor();
            await sample(run, "party");
            await closeModal(run.page);
            await closeModal(run.page);
          }
        });
      }
    } finally {
      await context.close();
    }
  }
  for (const scale of [1, 2]) {
    for (const [position, scene] of [[crownpool, "crownpool"], [briar, "briar-road"]]) {
      await closeContext(await boot(position, portrait, scale), async (run) => {
        await settle(run.page);
        await sample(run, `${scene}-settled`);
      });
    }
  }
  await closeContext(await boot(maren, portrait, 1), async (run) => {
    const { page } = run;
    await settle(page);
    await page.keyboard.press("KeyW", { delay: 140 });
    await pause(page);
    await sample(run, "maren-context");
    await page.keyboard.press("KeyZ");
    await dialog(page).waitFor();
    assert.match(await dialog(page).innerText(), /Elder Maren/i);
    await sample(run, "maren-dialogue");
  });
  await closeContext(await boot(elderhall, portrait, 1, { critical: true }), async (run) => {
    await sample(run, "critical-lead");
    const { page } = run;
    const immersive = await page.locator('[data-hud-mode="immersive"]').isVisible();
    if (immersive) {
      const notice = page.locator('[data-notice-kind="health"]');
      await notice.waitFor({ timeout: 6_000 });
      assert.match(await notice.innerText(), /Kindling is low on HP/);
      await sample(run, "critical-lead-notice");
      await notice.waitFor({ state: "hidden", timeout: 6_000 });
    }
    await settle(page);
    await sample(run, "critical-lead-settled");
    await menu(page).tap();
    await pressed(page, "Party").tap();
    const party = page.getByRole("dialog", { name: "Party", exact: true });
    await party.waitFor();
    if (immersive) await party.getByText("Low HP", { exact: true }).waitFor();
    await sample(run, "critical-lead-party");
  });
  await closeContext(await boot(elderhall, portrait, 1, { critical: true, hud: { mode: "compact", trackObjective: true } }), async (run) => {
    await settle(run.page);
    await sample(run, "critical-lead-compact");
  });
  await closeContext(await boot(mirefen, portrait, 1), async (run) => {
    const { page } = run;
    await page.keyboard.down("KeyD");
    try { await map(page, "crownpool").waitFor({ timeout: 15_000 }); }
    finally { await page.keyboard.up("KeyD"); }
    const during = await sample(run, "crownpool-arrival");
    await pause(page);
    await settle(page);
    const after = await sample(run, "crownpool-arrival-settled");
    assert.deepEqual(after.canvas, during.canvas, "arrival title should not alter canvas projection geometry");
    assert.deepEqual(after.stage, during.stage, "arrival title should not alter stage geometry");
    const entered = await checkpoint(page);
    assert.equal(entered.mapId, "crownpool");
    report.movement.push({ type: "keyboard entrance", from: mirefen, to: entered });
  });
  for (const [size, scale] of [[portrait, 1], [[320, 568], 2], [[640, 320], 2]]) {
    await closeContext(await boot(slimeKing, size, scale), async (run) => {
      const { page } = run;
      const immersive = await page.locator('[data-hud-mode="immersive"]').isVisible();
      await page.keyboard.press("KeyW", { delay: 140 });
      await page.keyboard.press("KeyZ");
      await pressed(page, "Challenge").click();
      await page.locator('.battle-controls[data-battle-phase="command"]').waitFor();
      await page.locator(".battle-toast-resumed").waitFor({ state: "hidden" });
      await sample(run, "slime-king-battle");
      if (size[0] === 640 && immersive) {
        const details = page.locator(".battle-detail-expansion > summary");
        const target = await measureTargetVisibility(details);
        assert.ok(target.hitOk && target.fullyVisible && target.box.width >= 44 && target.box.height >= 44,
          "the landscape Details disclosure must have its own reachable touch target");
        assert.equal(await details.evaluate((summary) => {
          const description = summary.closest(".battle-details-panel")?.querySelector(":scope > .battle-details .battle-details-copy");
          if (!description) return false;
          const a = summary.getBoundingClientRect();
          const b = description.getBoundingClientRect();
          return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        }), false, "the landscape Details disclosure must not cover the action description");
        await details.tap();
        const opened = page.locator(".battle-detail-expansion[open] .battle-detail-expansion-body");
        await opened.waitFor();
        await sample(run, "slime-king-battle-details");
        await details.tap();
        await opened.waitFor({ state: "hidden" });
      }
    });
  }
  await closeContext(await boot(gate, [1280, 800], 1), async (run) => {
    const { page } = run;
    await page.keyboard.press("KeyW", { delay: 85 });
    await pause(page);
    const entered = await checkpoint(page);
    assert.ok(entered.mapId === "elderhall" && entered.y < gate.y, "the gate center admits a keyboard step");
    await sample(run, "gate-crossing-keyboard");
    report.movement.push({ type: "keyboard at gate", from: gate, to: entered });
  });
  for (const x of [9, 12]) {
    const post = { ...gate, x, y: 5, dir: 0 };
    await closeContext(await boot(post, [1280, 800], 1), async (run) => {
      const { page } = run;
      await settle(page);
      await page.keyboard.press("KeyS", { delay: 330 });
      await pause(page);
      const stopped = await checkpoint(page);
      assert.deepEqual([stopped.mapId, stopped.x, stopped.y], [post.mapId, post.x, post.y], "the gatepost must stop a southbound player");
      await sample(run, `gatepost-${x}-collision`);
      report.movement.push({ type: "keyboard collision at gatepost", from: post, to: stopped });
    });
  }
  await closeContext(await boot(maren, portrait, 2), async (run) => {
    const { page } = run;
    await settle(page);
    const action = pressed(page, /^(A\b|Speak\b)/);
    await action.waitFor();
    await sample(run, "maren-touch-action");
    await action.tap();
    await dialog(page).waitFor();
    assert.match(await dialog(page).innerText(), /Elder Maren/i);
    await sample(run, "maren-touch-dialogue");
    report.movement.push({ type: "touch interaction", from: maren, to: "Elder Maren dialogue" });
  });
  await closeContext(await boot(crownpool, portrait, 1), async (run) => {
    const { page, context } = run;
    const east = pressed(page, "East");
    const box = await east.boundingBox();
    assert.ok(box, "the east movement target must be visible");
    const touch = await context.newCDPSession(page);
    try {
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
      await pause(page, 140);
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pause(page);
    } finally {
      await touch.detach();
    }
    const moved = await checkpoint(page);
    assert.ok(moved.mapId === crownpool.mapId && moved.x > crownpool.x && moved.y === crownpool.y, "touch hold moves east along the matched bank");
    await pause(page, 400);
    assert.deepEqual(await checkpoint(page), moved, "touch release leaves settled coordinates");
    await sample(run, "crownpool-touch-walk");
    report.movement.push({ type: "touch hold and release", from: crownpool, to: moved, target: box });
  });
  interruptOfflineDownload = true;
  await closeContext(await boot(elderhall, portrait, 1, {
    onTitle: async (page) => {
      await pressed(page, "Download for offline play").click();
      await pressed(page, "Retry offline download").waitFor({ timeout: 60_000 });
      assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
    },
  }), async (run) => {
    const { page, context } = run;
    await settle(page, false);
    await sample(run, "offline-failed-world");
    const offlineStatus = await openOfflineStatus(page);
    await pressed(page, "Retry offline download").waitFor();
    await sample(run, "offline-failed-recovery");
    interruptOfflineDownload = false;
    await pressed(page, "Retry offline download").click();
    await offlineStatus.getByText("Available offline", { exact: true }).waitFor({ timeout: 60_000 });
    await sample(run, "offline-verified");
    const before = await save(page);
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await pressed(page, "Continue").click();
    await map(page, elderhall.mapId).waitFor();
    await settle(page);
    const after = await save(page);
    assert.deepEqual([before.mapId, before.x, before.y, before.party[0].uid], [after.mapId, after.x, after.y, after.party[0].uid]);
    await sample(run, "offline-resumed");
    report.offline = { interruptedResource: "/game/bg/bg_cave.webp", verifiedStatus: "Available offline", resumed: [after.mapId, after.x, after.y, after.party[0].uid] };
  });
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.errors.push(error.stack ?? String(error));
  throw error;
} finally {
  await browser.close();
  server.close();
  await writeFile(join(evidenceRoot, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(`[immersive-evidence] ${label}: ${report.samples.length} measured samples, ${report.movement.length} ordinary-input movements`);
