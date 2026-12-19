import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { measureTargetVisibility, startStaticServer, selectClassicHud, withBrowser, waitForGameBoot } from "./helpers.mjs";

const artifactDir = process.env.RELIQUARY_BROWSER_ARTIFACTS
  ? resolve(process.env.RELIQUARY_BROWSER_ARTIFACTS)
  : null;
if (artifactDir) mkdirSync(artifactDir, { recursive: true });

async function dismissIntro(page) {
  for (let i = 0; i < 16; i += 1) {
    if ((await page.locator(".dialog").count()) === 0) break;
    await page.locator(".dialog-next").click({ timeout: 2000 }).catch(() => page.keyboard.press("Enter"));
    await page.waitForTimeout(120);
  }
}

async function waitForPortraitTown(page, tall) {
  // The short view covers the same fraction of the stage in either camera.
  // The tall view stops at the last of Elderhall's 18 rows.
  await page.waitForFunction(({ tall, width }) => {
    const canvas = document.querySelector(".game-canvas");
    if (canvas?.width !== width) return false;
    const ratio = canvas.height / width;
    return tall ? canvas.height === 576 : ratio > 1.25 && ratio < 1.5;
  }, { tall, width: process.env.VITE_ELDERHALL_CANDIDATE === "1" ? 352 : 320 });
}

async function waitForObjectiveSafeArea(page, checkPlayer) {
  await page.waitForFunction((shouldCheckPlayer) => {
    const chrome = document.querySelector(".top-stack");
    const viewport = document.querySelector(".viewport");
    const canvas = document.querySelector(".game-canvas");
    if (!chrome || !viewport || !canvas || !chrome.getClientRects().length) return false;
    const pop = chrome.getBoundingClientRect();
    const view = viewport.getBoundingClientRect();
    const safe = Number.parseFloat(getComputedStyle(viewport).getPropertyValue("--ui-safe-top-px"));
    if (safe < pop.bottom - view.top + 3) return false;
    if (!shouldCheckPlayer) return true;
    const report = window.__worldCameraReport;
    const canvasRect = canvas.getBoundingClientRect();
    const popBottomCanvas = (pop.bottom - canvasRect.top) * canvas.height / canvasRect.height;
    return report && report.canvasH === canvas.height && report.hudInsetBottom >= popBottomCanvas
      && report.effectivePlayerHeadCanvasY >= popBottomCanvas
      && report.effectivePlayerHeadCanvasY + 48 <= canvas.height + 1;
  }, checkPlayer, { timeout: 10_000 });
}

async function revealCottageDoorHint(page) {
  for (const x of [5, 4]) {
    await page.evaluate((doorX) => {
      window.__controlsTest.warp("elderhall", doorX, 15);
      window.__controlsTest.setKeys(["KeyW"]);
    }, x);
    await page.waitForTimeout(80);
    await page.evaluate(() => window.__controlsTest.setKeys([]));
    const visible = await page.getByRole("button", { name: "Enter Rowan's Cottage", exact: true })
      .waitFor({ timeout: 900 }).then(() => true, () => false);
    if (visible) return x;
    await page.evaluate(() => window.__controlsTest.setKeys([]));
    await page.waitForTimeout(80);
  }
  throw new Error("Could not reveal the cottage doorway interaction hint");
}

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  { width: 390, height: 667 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 568, height: 320 },
  { width: 640, height: 320 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
];

const { server, baseUrl } = await startStaticServer(0);

try {
  for (const viewport of VIEWPORTS) {
    await withBrowser(async (page) => {
      await selectClassicHud(page);
      await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
      await waitForGameBoot(page);
      await page.setViewportSize(viewport);
      await page.click("text=Start");
      await dismissIntro(page);
      await page.waitForSelector(".hud-menu", { timeout: 15_000 });
      if (viewport.width === 390 && (viewport.height === 844 || viewport.height === 667)) {
        // Test-only warp establishes repeatable framing; this is not journey proof.
        await page.evaluate(() => window.__controlsTest.warp("elderhall", 12, 12));
        await waitForPortraitTown(page, viewport.height === 844);
        const geometry = await page.evaluate(() => {
          const canvas = document.querySelector(".game-canvas");
          const stage = document.querySelector(".stage");
          const controls = document.querySelector(".touch-full");
          const canvasRect = canvas.getBoundingClientRect();
          const stageRect = stage.getBoundingClientRect();
          const controlRect = controls.getBoundingClientRect();
          return {
            logicalWidth: canvas.width, logicalHeight: canvas.height,
            width: canvasRect.width, height: canvasRect.height,
            stageWidth: stageRect.width, canvasBottom: canvasRect.bottom, controlTop: controlRect.top,
          };
        });
        assert.ok(geometry.width >= geometry.stageWidth - 2, `exploration uses available width: ${JSON.stringify(geometry)}`);
        assert.ok(geometry.canvasBottom <= geometry.controlTop + 1, `world stays above touch controls: ${JSON.stringify(geometry)}`);
        assert.ok(Math.abs(geometry.width / geometry.logicalWidth - geometry.height / geometry.logicalHeight) < 0.005,
          `canvas preserves its proportions: ${JSON.stringify(geometry)}`);
        // At the north edge the camera cannot scroll any farther; check that
        // its existing HUD relief makes the player's head visible after it settles.
        const previousReportTime = await page.evaluate(() => {
          const previous = window.__worldCameraReport?.ts ?? 0;
          window.__controlsTest.warp("elderhall", 11, 1);
          return previous;
        });
        await page.waitForFunction((previous) => {
          const report = window.__worldCameraReport;
          return report && report.ts > previous && report.hudInsetBottom > 20 && report.effectivePlayerHeadCanvasY >= report.hudInsetBottom + 3;
        }, previousReportTime);
        await page.evaluate(() => window.__controlsTest.warp("elderhall", 12, 12));
        if (viewport.height === 844) {
          // The cottage fits the authored room, then a return to Elderhall
          // reapplies the map-sized view even without a window resize.
          await page.evaluate(() => window.__controlsTest.warp("home", 5, 6));
          await page.waitForFunction(() => document.querySelector(".game-canvas")?.height === 288);
          await page.evaluate(() => window.__controlsTest.warp("elderhall", 12, 12));
          await waitForPortraitTown(page, true);
          // ResizeObserver must update and then restore the exploration view.
          await page.setViewportSize({ width: 390, height: 667 });
          await waitForPortraitTown(page, false);
          await page.setViewportSize(viewport);
          await waitForPortraitTown(page, true);
        }
      }
      await page.waitForFunction(() => typeof window.__reliquary?.openMenu === "function");
      assert.match((await page.locator(".hud-place").textContent()) ?? "", /Cottage|Hollowmere|Elderhall/i);
      assert.ok((await page.locator(".hud-region").textContent())?.trim(), "region is populated from current map");
      assert.equal((await page.locator(".hud-companion").textContent())?.trim(), "No pact yet", "fresh game has no fabricated companion");
      await page.evaluate(() => window.__reliquary.setGold(321));
      assert.match((await page.locator(".hud-gold").textContent()) ?? "", /321\s*cr/, "HUD follows current currency");
      const objective = await page.locator(".hud-objective-preview").evaluate((el) => ({
        text: el.textContent ?? "", clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
        clientWidth: el.clientWidth, scrollWidth: el.scrollWidth,
        compact: getComputedStyle(el).clipPath !== "none",
        lineClamp: getComputedStyle(el).webkitLineClamp || getComputedStyle(el).lineClamp,
        truncated: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      }));
      const inCottage = (await page.locator(".hud-place").innerText()).includes("Cottage");
      assert.equal(objective.text, inCottage ? "Leave the cottage" : "Go west to Binding Grove",
        "the persistent HUD gives a compact, accurate next step for the current map");
      assert.ok(
        objective.compact || (objective.clientHeight > 0 &&
          (objective.lineClamp === "2" || objective.scrollHeight <= objective.clientHeight + 1) &&
          objective.scrollWidth <= objective.clientWidth + 1),
        `the starting objective fits at ${viewport.width}x${viewport.height}: ${JSON.stringify(objective)}`,
      );
      const objectiveTarget = await page.locator(".hud-objective-btn").boundingBox();
      assert.ok(objectiveTarget && objectiveTarget.height >= 44, "objective has a 44px touch target");
      if (await page.locator(".touch-full").isVisible()) {
        assert.equal(await page.getByRole("button", { name: "B — Cancel", exact: true }).count(), 0,
          "opting into classic information leaves the default contextual controller active");
        for (const button of await page.locator(".touch-full button").all()) {
          const target = await button.boundingBox();
          assert.ok(target && target.width >= 44 && target.height >= 44, "touch control bounding boxes are at least 44px; clipped hit regions require separate verification");
        }
      }
      // The stage must fit the viewport (no sideways scroll) and the HUD pieces
      // must not sit on top of each other.
      const fit = await page.evaluate(() => {
        const rects = [...document.querySelectorAll(".hud-chip, .hud-menu, .toast, .app-status")]
          .filter((el) => el.getClientRects().length)
          .map((el) => ({ name: el.className, r: el.getBoundingClientRect() }));
        const overlaps = [];
        for (let i = 0; i < rects.length; i += 1)
          for (let j = i + 1; j < rects.length; j += 1) {
            const a = rects[i].r;
            const b = rects[j].r;
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
              overlaps.push(`${rects[i].name} / ${rects[j].name}`);
          }
        const vp = document.querySelector(".viewport")?.getBoundingClientRect();
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          vpLeft: vp?.left ?? 0,
          vpRight: vp?.right ?? 0,
          overlaps,
        };
      });
      assert.ok(fit.scrollWidth <= fit.innerWidth, `no horizontal overflow (${fit.scrollWidth} > ${fit.innerWidth})`);
      assert.ok(fit.vpLeft >= -1 && fit.vpRight <= fit.innerWidth + 1, "game viewport inside the window");
      assert.deepEqual(fit.overlaps, [], "HUD elements do not overlap");
      if (await page.locator(".hud-objective-btn").count()) {
        const checkPlayer = viewport.width === 390 && (viewport.height === 844 || viewport.height === 667);
        if (checkPlayer) await page.evaluate(() => window.__controlsTest.warp("elderhall", 11, 1));
        await waitForObjectiveSafeArea(page, checkPlayer);
        const before = await page.evaluate(() => window.__controlsTest.getPos());
        await page.locator(".hud-objective-btn").click();
        const panel = page.getByRole("dialog", { name: "Lantern", exact: true });
        const guidance = await panel.getByRole("region", { name: "Current objective", exact: true }).innerText();
        assert.match(guidance, /Speak a pact at the Binding Grove, west of Elderhall\./);
        assert.match(guidance, inCottage ? /then follow the village path west\./ : /Binding Grove is west.*opening beside the grove sign.*optional guidance/i);
        const close = panel.getByRole("button", { name: "Close", exact: true });
        assert.ok((await measureTargetVisibility(close)).hitOk, "Lantern dismissal remains reachable");
        assert.ok(await page.locator(".hud").evaluate((el) => el.inert), "Lantern owns exploration input");
        if (viewport.width === 390 && viewport.height === 844) {
          await page.setViewportSize({ width: 360, height: 844 });
          assert.ok((await measureTargetVisibility(close)).fullyVisible, "Lantern Close remains visible after resizing");
          await page.setViewportSize(viewport);
        }
        await page.keyboard.press("Escape");
        await panel.waitFor({ state: "detached" });
        await page.waitForFunction(() => document.activeElement?.classList.contains("hud-objective-btn"));
        assert.deepEqual(await page.evaluate(() => window.__controlsTest.getPos()), before, "Lantern preserves the world position");
        await waitForObjectiveSafeArea(page, checkPlayer);
      }
      if ((viewport.width === 320 && viewport.height === 568)
        || (viewport.width === 568 && viewport.height === 320)
        || (viewport.width === 640 && viewport.height === 320)
        || (viewport.width === 390 && viewport.height === 844)) {
        const doorX = await revealCottageDoorHint(page);
        const hintGeometry = await page.getByRole("button", { name: "Enter Rowan's Cottage", exact: true }).evaluate((node) => {
          const touchParent = node.closest(".touch");
          const hint = node.getBoundingClientRect();
          const viewport = (touchParent ?? document.querySelector(".viewport"))?.getBoundingClientRect();
          const status = document.querySelector(".app-status")?.getBoundingClientRect();
          const objective = document.querySelector(".hud")?.getBoundingClientRect();
          const controls = [...document.querySelectorAll(".touch-full .dpad")]
            .filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect());
          const overlaps = (a, b) => !!a && !!b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          return {
            insideViewport: !!hint && !!viewport && hint.left >= viewport.left - 1 && hint.right <= viewport.right + 1
              && hint.top >= viewport.top - 1 && hint.bottom <= viewport.bottom + 1,
            overlapsStatus: overlaps(hint, status),
            overlapsObjective: overlaps(hint, objective),
            overlapsTouch: controls.some((rect) => overlaps(hint, rect)),
            bottomEdge: !!hint && !!viewport && viewport.bottom - hint.bottom <= 16,
            rightCorner: !!hint && !!viewport && viewport.right - hint.right <= 16,
            touch: Boolean(touchParent),
            hint: hint && { x: hint.x, y: hint.y, width: hint.width, height: hint.height },
          };
        });
        assert.equal(hintGeometry.insideViewport, true, `interaction hint stays in the game viewport: ${JSON.stringify(hintGeometry)}`);
        assert.equal(hintGeometry.overlapsStatus, false, `interaction hint clears offline status: ${JSON.stringify(hintGeometry)}`);
        assert.equal(hintGeometry.overlapsObjective, false, `interaction hint clears the objective HUD: ${JSON.stringify(hintGeometry)}`);
        assert.equal(hintGeometry.overlapsTouch, false, `interaction hint clears touch controls: ${JSON.stringify(hintGeometry)}`);
        if (hintGeometry.touch) {
          assert.ok(hintGeometry.hint.width >= 44 && hintGeometry.hint.height >= 44, "contextual touch control is usable");
        } else {
          assert.equal(hintGeometry.bottomEdge, true, `interaction hint stays at the bottom edge: ${JSON.stringify(hintGeometry)}`);
          assert.equal(hintGeometry.rightCorner, true, `interaction hint stays at the right corner: ${JSON.stringify(hintGeometry)}`);
        }
        if (viewport.width === 390 && viewport.height === 844) {
          if (artifactDir) {
            await page.screenshot({ path: join(artifactDir, "interaction-hint-cottage-door-390x844.png") });
          }
          assert.ok(doorX === 4 || doorX === 5);
        }
      }
      await page.evaluate(() => window.__controlsTest.warp("elderhall", 2, 7));
      await page.evaluate(() => window.__controlsTest.setKeys([]));
      await page.locator(".world-interaction-hint:visible, .touch .a-btn:visible").waitFor({ timeout: 3000 });
      await page.keyboard.press("z");
      await page.waitForSelector(".dialog", { timeout: 3000 });
      assert.equal(await page.locator(".world-interaction-hint").count(), 0, "dialogue hides the world interaction hint");
      await dismissIntro(page);
      await page.evaluate(() => {
        window.__reliquary?.openMenu?.();
      });
      await page.waitForSelector(".overlay-panel", { timeout: 10_000 });
      assert.equal(await page.locator(".world-interaction-hint").count(), 0, "menus hide the world interaction hint");
      const modalChrome = await page.evaluate(() => {
        const touch = document.querySelector(".touch");
        return {
          isModal: document.querySelector(".game-root")?.classList.contains("is-ui-modal"),
          touchHidden: !touch || getComputedStyle(touch).display === "none",
          explorePad: document.querySelector(".touch .dpad") != null,
          hudHidden: document.querySelector(".hud")?.classList.contains("hud-dormant") === true,
        };
      });
      assert.equal(modalChrome.isModal, true, "menu open sets ui modal class");
      assert.equal(modalChrome.touchHidden, true, "exploration touch hidden in menu");
      assert.equal(modalChrome.explorePad, false, "walk pad hidden in menu");
      assert.equal(modalChrome.hudHidden, true, "world HUD dormant under menu sheet");
      if (viewport.width === 390 && (viewport.height === 844 || viewport.height === 667)) {
        await page.waitForFunction(() => document.querySelector(".game-canvas")?.height === 512);
      }
      const panel = page.locator(".overlay-panel, .sheet").first();
      const box = await panel.boundingBox();
      assert.ok(box, "overlay panel visible");
      assert.ok(box.width <= viewport.width, "panel fits viewport width");
      assert.ok(box.y + box.height <= viewport.height + 2, "panel fits viewport height");
      const menuBtn = page.locator(".overlay-panel .menu-list button, .sheet .menu-list button").first();
      const target = await menuBtn.boundingBox();
      assert.ok(target, "menu action visible");
      // The sheet animates in; poll until the first menu button is hit-testable.
      const hit = await page
        .waitForFunction(
          () => {
            const btn = document.querySelector(".overlay-panel .menu-list button, .sheet .menu-list button");
            if (!btn) return false;
            const r = btn.getBoundingClientRect();
            const el = document.elementFromPoint(r.x + 4, r.y + 4);
            return el?.closest("button") != null;
          },
          undefined,
          { timeout: 5000 },
        )
        .then(() => true, () => false);
      assert.equal(hit, true, "menu button receives pointer hits");
      await page.locator(".overlay-panel .menu-list button").filter({ hasText: "Reliquary" }).click();
      await page.waitForSelector(".overlay-panel-foot .btn-ghost", { timeout: 5000 });
      await page.locator(".overlay-panel-body").evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      const backSticky = await page
        .locator(".overlay-panel-foot .btn-ghost")
        .first()
        .boundingBox();
      assert.ok(backSticky, "collection back control present after scroll");
      assert.ok(backSticky.y + backSticky.height <= viewport.height + 2, "back stays on screen while grid scrolls");
    });
    console.log(`[layout] ok ${viewport.width}x${viewport.height}`);
  }
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 640, height: 320 }]) {
    await withBrowser(async (page) => {
      await selectClassicHud(page);
      await page.setViewportSize(viewport);
      await page.goto(baseUrl);
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await dismissIntro(page);
      const objective = page.locator(".hud-objective-btn");
      const box = await objective.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.height <= 88,
        `objective target fits at 200% text, ${viewport.width}x${viewport.height}: ${JSON.stringify(box)}`);
      assert.ok(await page.locator(".hud-chip").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "enlarged location and status fit their HUD card");
      await objective.tap();
      const panel = page.getByRole("dialog", { name: "Lantern", exact: true });
      assert.match(await panel.innerText(), /Binding Grove/);
      const panelBox = await panel.boundingBox();
      assert.ok(panelBox && panelBox.y + panelBox.height <= viewport.height + 1,
        `Lantern fits at 200% text, ${viewport.width}x${viewport.height}`);
      const close = panel.getByRole("button", { name: "Close", exact: true });
      assert.ok((await measureTargetVisibility(close)).hitOk, "Lantern dismissal remains reachable with 200% text");
      await close.tap();
      await panel.waitFor({ state: "detached" });
    }, { textScale: 2, context: { hasTouch: true } });
    console.log(`[layout] ok ${viewport.width}x${viewport.height} at 200% text`);
  }
} finally {
  server.close();
}

console.log("[layout] all viewport checks passed");
