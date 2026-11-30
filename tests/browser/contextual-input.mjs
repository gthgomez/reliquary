import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBeast } from "../../src/game/content.ts";
import { makeElderhallCandidate } from "../../src/game/maps/elderhall-candidate.ts";
import { elderhallBase } from "../../src/game/maps/registry.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const saveKey = "reliquary.save.v3";
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const menu = (page) => page.getByRole("button", { name: "Menu", exact: true });
const action = (page, name) => page.getByRole("button", { name, exact: true });
const dialogue = (page) => page.locator(".dialog");

async function play(position, exercise, options = {}) {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page, context) => {
      const lead = makeBeast("emberkit", 12, { random: () => 0.5 });
      const fixture = {
        version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", gold: 321, playTime: 0,
        party: [lead], box: [], inventory: {}, flags: { starter: true, starter_pact_emberkit: true }, seen: { emberkit: true },
        caught: { emberkit: true }, ...position,
      };
      await page.addInitScript(({ fixture, saveKey, classic }) => {
        localStorage.setItem(saveKey, JSON.stringify(fixture));
        if (classic) localStorage.setItem("reliquary-classic-touch", "1");
        Math.random = () => 0.99;
      }, { fixture, saveKey, classic: Boolean(options.classic) });
      await page.goto(baseUrl);
      await action(page, "Continue").click();
      await menu(page).waitFor();
      await exercise(page, context);
    }, { context: { ...phone, ...options.context }, textScale: options.textScale });
  } finally {
    server.close();
  }
}

async function savePosition(page) {
  await menu(page).tap();
  await action(page, "Save").tap();
  return page.evaluate((saveKey) => {
    const { mapId, x, y, dir } = JSON.parse(localStorage.getItem(saveKey));
    return { mapId, x, y, dir };
  }, saveKey);
}

test("movement pressed in Lantern expires with its owner even while the key repeats", async () => {
  const original = { mapId: "home", x: 5, y: 5, dir: 0 };
  await play(original, async (page) => {
    await menu(page).tap();
    const lantern = page.getByRole("dialog", { name: "Lantern", exact: true });
    await lantern.waitFor();
    await page.keyboard.down("ArrowLeft");
    await page.keyboard.press("Escape");
    await lantern.waitFor({ state: "detached" });
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(380);
    await page.keyboard.up("ArrowLeft");
    assert.deepEqual(await savePosition(page), original, "a direction held in Lantern must never reach the world");
  });
});

test("closing a shortcut-opened Lantern cannot steal a subsequent Tab before Enter", async () => {
  await play({ mapId: "home", x: 5, y: 5, dir: 0 }, async (page) => {
    await page.keyboard.press("KeyM");
    const lantern = page.getByRole("dialog", { name: "Lantern", exact: true });
    await lantern.waitFor();
    await page.waitForFunction(() => document.activeElement?.closest(".overlay-panel") != null);
    // Hold frame callbacks while keyboard events move focus. This represents
    // native Tab reaching the world before a slow rendering frame fires.
    await page.evaluate(() => {
      const request = window.requestAnimationFrame;
      const cancel = window.cancelAnimationFrame;
      const pending = new Map();
      let id = -1;
      window.requestAnimationFrame = (callback) => { pending.set(id, callback); return id--; };
      window.cancelAnimationFrame = (handle) => {
        if (handle < 0) pending.delete(handle);
        else cancel.call(window, handle);
      };
      window.resumeFixtureFrames = () => {
        window.requestAnimationFrame = request;
        window.cancelAnimationFrame = cancel;
        delete window.resumeFixtureFrames;
        for (const callback of pending.values()) callback(performance.now());
      };
    });
    const menuFocused = () => menu(page).evaluate((button) => document.activeElement === button);
    try {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector(".overlay-panel") == null, null, { polling: 20 });
      for (let i = 0; i < 6 && !await menuFocused(); i += 1) await page.keyboard.press("Tab");
      assert.equal(await menuFocused(), true, "native Tab reached Menu");
      await page.evaluate(() => window.resumeFixtureFrames());
      assert.equal(await menuFocused(), true, "the earlier close must never move focus off an active control");
      await page.keyboard.press("Enter");
      await lantern.waitFor();
    } finally {
      await page.evaluate(() => window.resumeFixtureFrames?.());
    }
  });
});

test("keyboard interaction shares the contextual action gate while crossing a tile", async () => {
  // The Inn sign's decorated tile is walkable and still has an action.
  const original = { mapId: "elderhall", x: 19, y: 3, dir: 0 };
  await play(original, async (page) => {
    const sign = action(page, "Read sign");
    await sign.waitFor();
    // Dispatch a keyboard action at the first DOM evidence that motion hid the
    // prompt. This synchronizes to the engine step on busy browsers as well.
    await page.evaluate(() => {
      const watch = new MutationObserver(() => {
        if (document.querySelector('.touch [aria-label="Read sign"]')) return;
        watch.disconnect();
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter", key: "Enter", cancelable: true }));
        window.dispatchEvent(new KeyboardEvent("keyup", { code: "Enter", key: "Enter" }));
      });
      watch.observe(document.querySelector(".touch"), { childList: true, subtree: true });
    });
    await page.keyboard.down("ArrowDown");
    await sign.waitFor({ state: "detached" });
    await page.keyboard.up("ArrowDown");
    await page.waitForTimeout(220);
    assert.equal(await dialogue(page).count(), 0, "Enter cannot bypass the motion gate and act on the departed tile");
    assert.deepEqual(await savePosition(page), { ...original, y: 4 });
  });
});

test("Classic has one reachable action and keeps keyboard activation", async () => {
  await play({ mapId: "elderhall", x: 19, y: 3, dir: 0 }, async (page) => {
    await page.locator('.touch .a-btn[aria-label="Read sign"]').waitFor();
    const sign = action(page, "Read sign");
    assert.equal(await sign.count(), 1, "Classic A owns the context action without a duplicate button");
    await sign.focus();
    await page.keyboard.press("Enter");
    await dialogue(page).waitFor();
    await dialogue(page).locator(".dialog-next").tap();
    await dialogue(page).waitFor({ state: "detached" });
    await page.keyboard.press("KeyZ");
    await dialogue(page).waitFor();
  }, { classic: true });
});

test("a pressed dialogue button cannot advance a newer dialogue page", async () => {
  const maren = makeElderhallCandidate(elderhallBase).npcs.find(({ id }) => id === "maren");
  assert.ok(maren);
  await play({ mapId: "elderhall", x: maren.x - 1, y: maren.y, dir: 2 }, async (page) => {
    await action(page, "Speak with Elder Maren").tap();
    const next = dialogue(page).locator(".dialog-next");
    await next.waitFor();
    const first = await next.boundingBox();
    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await page.mouse.down();
    await page.keyboard.press("KeyZ");
    await action(page, "Close").waitFor();
    const second = await next.boundingBox();
    await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2);
    await page.mouse.up();
    assert.equal(await dialogue(page).count(), 1, "the earlier press cannot act on the final page");
    assert.equal(await next.innerText(), "Close");
    await page.keyboard.press("Escape");
    assert.equal(await next.innerText(), "Next", "Escape moves back one dialogue page");
  });
});

test("releasing the keyboard leaves the matching physical touch held", async () => {
  await play({ mapId: "home", x: 4, y: 7, dir: 3 }, async (page, context) => {
    const north = await action(page, "North").boundingBox();
    const touch = await context.newCDPSession(page);
    await page.keyboard.down("KeyW");
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: north.x + north.width / 2, y: north.y + north.height / 2 }],
    });
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(640);
    await touch.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await page.waitForTimeout(340);
    const position = await savePosition(page);
    assert.equal(position.x, 4);
    assert.ok(position.y >= 2 && position.y <= 4, `touch must keep moving and then stop at cancellation, found row ${position.y}`);
  });
});

test("a direct vendor action identifies the shop and Escape closes it", async () => {
  await play({ mapId: "shop_in", x: 4, y: 5, dir: 3 }, async (page) => {
    await action(page, "Shop with Calder").tap();
    await page.locator(".shop-list").waitFor();
    assert.equal(await action(page, "North").count(), 0, "the shop owns the controls");
    await page.keyboard.press("Escape");
    await action(page, "Shop with Calder").waitFor();
  });
});

test("short landscape increases world framing and action toggles leave it stable", async () => {
  await play({ mapId: "elderhall", x: 19, y: 3, dir: 0 }, async (page) => {
    const read = action(page, "Read sign");
    await read.waitFor();
    const canvas = page.locator(".game-canvas");
    const framing = () => canvas.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, backingWidth: node.width };
    });
    const small = await framing();
    assert.ok(small.width >= 420 && small.height >= 315, `the 640 × 320 world frame draws ${small.width} × ${small.height}`);
    for (const name of ["North", "South", "West", "East", "Read sign", "Menu"]) {
      const target = await measureTargetVisibility(action(page, name));
      assert.ok(target.hitOk && target.fullyVisible && target.box.width >= 44 && target.box.height >= 44, name);
    }
    const readBox = await read.boundingBox();
    assert.ok(readBox.x >= small.x + small.width, "the contextual action stays beyond the world frame");
    await action(page, "South").tap();
    await read.waitFor({ state: "detached" });
    assert.deepEqual(await framing(), small, "removing the action must preserve CSS and canvas geometry");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => document.querySelector(".game-canvas").getBoundingClientRect().width >= 600);
    const wide = await framing();
    assert.ok(wide.backingWidth > small.backingWidth, "the wider handheld exposes additional in-world columns");
    assert.equal(wide.height, 390);
  }, { context: { viewport: { width: 640, height: 320 }, reducedMotion: "reduce" }, textScale: 2 });
});
