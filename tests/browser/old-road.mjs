// E44. Exercise the installed title and real save/interaction routes without game probes.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { imageMatchesResource, measureTargetVisibility, startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_TITLE_CAPTURE_DIR;
if (output) mkdirSync(output, { recursive: true });
const fixture = JSON.parse(readFileSync(new URL("./fixtures/e17-briar.json", import.meta.url)));
const display = "Cormorant Garamond";
const body = "DM Sans";
const { server, baseUrl } = await startStaticServer();
const skies = new Set();
const tracks = new Set();

async function verifyFont(locator, family) {
  const result = await locator.evaluate(async el => {
    const style = getComputedStyle(el);
    // Force layout of newly mounted dialogue before awaiting the pending font set.
    el.getBoundingClientRect();
    await document.fonts.ready;
    const primary = style.fontFamily.split(",")[0].replace(/["']/g, "");
    // A fallback can pass FontFaceSet.check. Require a loaded @font-face as well.
    const loaded = [...document.fonts].some(face => face.family.replace(/["']/g, "") === primary &&
      face.style === style.fontStyle && face.weight === style.fontWeight && face.status === "loaded");
    return { primary, loaded, px: parseFloat(style.fontSize) };
  });
  assert.equal(result.primary, family, String(locator));
  assert.ok(result.loaded, family + " downloaded and decoded");
  if (family === body) assert.ok(result.px >= 16, "portrait conversation text at least 16 CSS pixels, got " + result.px);
}

async function layout(page, label) {
  // A light on a castle window must follow the same cover crop as the art.
  const layerError = await page.locator(".title-opening").evaluate(root => {
    const art = root.querySelector(".title-bg");
    const box = art.getBoundingClientRect();
    const overlay = root.querySelector(".old-road-paint").getBoundingClientRect();
    const scale = Math.max(box.width / art.naturalWidth, box.height / art.naturalHeight);
    const w = art.naturalWidth * scale, h = art.naturalHeight * scale;
    const [x, y] = getComputedStyle(art).objectPosition.split(" ").map(v => parseFloat(v) / 100);
    return Math.max(Math.abs(overlay.width - w), Math.abs(overlay.height - h),
      Math.abs(overlay.left - box.left - (box.width - w) * x),
      Math.abs(overlay.top - box.top - (box.height - h) * y));
  });
  assert.ok(layerError < 1, label + " overlay displacement " + layerError);
  const measurements = await page.locator(".title-opening").evaluate(root => {
    const bounds = root.getBoundingClientRect();
    return [...root.querySelectorAll(".title-word, .road-seal, .title-tag, .title-actions > button")].map(el => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = el.matches("svg") ? rect : range.getBoundingClientRect();
      return {
        name: el.classList[0],
        error: Math.abs(text.left + text.width / 2 - (bounds.left + bounds.width / 2)),
        fits: rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
          rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 && text.width > 0 &&
          text.left >= bounds.left - 1 && text.right <= bounds.right + 1,
        top: rect.top, bottom: rect.bottom,
        floating: !el.matches("button") || (style.backgroundImage === "none" &&
          style.backgroundColor === "rgba(0, 0, 0, 0)" && parseFloat(style.borderTopWidth) === 0 &&
          style.boxShadow === "none" && style.backdropFilter === "none"),
      };
    });
  });
  assert.equal(measurements.length, 5, label);
  let bottom = 0;
  for (const item of measurements) {
    const details = label + " " + JSON.stringify(item);
    assert.ok(item.fits && item.error <= 2 && item.floating, details);
    assert.ok(item.top >= bottom - 1, "Overlap " + details);
    bottom = item.bottom;
  }
  for (const button of await page.locator(".title-actions > button, button.title-score").all()) {
    const target = await measureTargetVisibility(button);
    assert.ok(target.fullyVisible && target.hitOk && target.box.width >= 44 && target.box.height >= 44,
      label + " " + JSON.stringify(target));
  }
  if (output) await page.screenshot({ path: join(output, label + ".png") });
}

async function verifyBlankTaps(page, button) {
  // Use real touch dispatch. DOM hit-testing alone misses mobile browsers
  // redirecting taps in empty space towards the nearest interactive element.
  const label = await button.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { left, right, top, height } = range.getBoundingClientRect();
    return { left, right, y: top + height / 2, name: el.innerText };
  });
  for (const x of [40, label.left - 18, label.left - 7, label.right + 7, label.right + 18, page.viewportSize().width - 40]) {
    await page.touchscreen.tap(x, label.y);
    assert.equal(await page.locator(".title-actions button:enabled").count(), 2,
      `blank tap at ${x} activated an action in the ${label.name} row`);
  }
}

async function verifySelection(page, selected) {
  await page.waitForFunction(index => {
    const buttons = [...document.querySelectorAll(".title-actions button")];
    return buttons.length === 2 && document.activeElement === buttons[index] &&
      buttons.every((el, i) => ["::before", "::after"].every(pseudo => {
        const style = getComputedStyle(el, pseudo);
        const shown = style.visibility === "visible" && style.content !== "none" && style.display !== "none";
        return shown === (i === index);
      }));
  }, selected, { timeout: 3000 });
}

async function verifyNavigation(page, action, journeys) {
  const first = await action.boundingBox();
  const second = await journeys.boundingBox();
  assert.ok(first.y + first.height < second.y, "options have a real non-interactive gap");
  await page.touchscreen.tap(first.x + first.width / 2, (first.y + first.height + second.y) / 2);
  assert.equal(await page.locator(".title-actions button:enabled").count(), 2, "tap between the options is inert");
  // No preceding focus() or Tab. The default highlight must be navigable.
  await page.keyboard.press("ArrowDown");
  await verifySelection(page, 1);
  await page.keyboard.press("ArrowUp");
  await verifySelection(page, 0);
  const touch = await page.context().newCDPSession(page);
  try {
    for (const [type, y] of [["touchStart", 460], ["touchMove", 425], ["touchMove", 390], ["touchEnd", null]]) {
      await touch.send("Input.dispatchTouchEvent", { type, touchPoints: y === null ? [] : [{ x: 206, y }] });
    }
  } finally {
    await touch.detach();
  }
  await verifySelection(page, 1);
  await journeys.hover();
  await page.mouse.wheel(0, -100);
  await verifySelection(page, 0);
  await action.hover();
  await journeys.hover();
  await verifySelection(page, 1);
  await action.hover();
  await verifySelection(page, 0);
}

async function verifyLargeText(page, period) {
  await page.setViewportSize({ width: 320, height: 568 });
  const rules = await page.addStyleTag({ content: "html{font-size:200% !important}" });
  const buttons = await page.locator(".title-actions > button:enabled").all();
  assert.equal(buttons.length, 2);
  for (const button of buttons) {
    await button.scrollIntoViewIfNeeded();
    const target = await measureTargetVisibility(button);
    assert.ok(target.hitOk && target.fullyVisible, "200% touch target " + JSON.stringify(target));
    assert.ok(await button.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const label = range.getBoundingClientRect(), box = el.getBoundingClientRect();
      return range.getClientRects().length === 1 && label.left >= box.left && label.right <= box.right &&
        label.top >= box.top && label.bottom <= box.bottom;
    }), "200% text fits on one line for " + await button.innerText());
    await verifyBlankTaps(page, button);
  }
  if (output) await page.screenshot({ path: join(output, period + "-large-text.png") });
  await rules.evaluate(el => el.remove());
}

async function scenario(period, stage, worldMinutes, reduced = false) {
  const save = worldMinutes === null ? null : {
    ...fixture, mapId: "guild_in", x: 6, y: 7, dir: 3, worldMinutes,
    flags: { ...fixture.flags, ending_seen: stage === "restored" },
  };
  const errors = [];
  await withBrowser(async page => {
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript((save) => {
      if (save) localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
      // Observe actual Web Audio graphs. No synthetic buffers or fake playback.
      window.loops = new Set();
      window.contexts = new Set();
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args);
        if (!this.loop) return;
        window.loops.add(this);
        window.contexts.add(this.context);
        this.addEventListener("ended", () => window.loops.delete(this), { once: true });
      };
    }, save);
    await page.goto(baseUrl);
    const action = page.getByRole("button", { name: save ? "Continue" : "Start", exact: true });
    const journeys = page.getByRole("button", { name: "Journeys", exact: true });
    const music = page.getByRole("button", { name: "Title music", exact: true });
    await page.waitForSelector(".title-actions .btn-primary:enabled");
    assert.ok(await action.isEnabled());
    const readyMs = await page.evaluate(() => Math.round(performance.now()));
    console.log("[old-road]", period, "title ready by", readyMs, "ms on local server");
    await verifyFont(page.locator(".title-opening .title-word"), display);
    await verifyFont(page.locator(".title-opening .title-tag"), display);
    assert.ok(await imageMatchesResource(page.locator(".title-opening .title-bg"), "game/bg/title.webp"));
    const road = page.locator(".old-road");
    assert.equal(await road.getAttribute("data-period"), period);
    assert.equal(await road.getAttribute("data-stage"), stage);
    assert.equal(await road.getAttribute("aria-hidden"), "true");
    skies.add(await road.locator(".old-road-sky").evaluate(el => getComputedStyle(el).background));
    assert.equal(await road.locator(".old-road-windows").count(), Number(stage !== "arrival"));
    assert.equal(await road.locator(".old-road-beacon").count(), Number(stage === "restored"));
    const motion = await road.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === "running" && a.effect.getTiming().iterations === Infinity).length);
    assert.equal(motion > 0, !reduced, "ambient motion respects the device preference");
    for (const [width, height] of [[384,726], [320,568], [568,320], [844,390], [1280,800], [412,850]]) {
      await page.setViewportSize({ width, height });
      await layout(page, period + "-" + width + "x" + height);
    }
    const offline = page.locator(".title-offline-progress button");
    assert.ok(await offline.evaluate(el => {
        const s = getComputedStyle(el);
        return parseFloat(s.borderTopWidth) === 0 && s.backgroundImage === "none" &&
          s.backgroundColor === "rgba(0, 0, 0, 0)" && s.boxShadow === "none";
      }), "offline download retains its borderless link treatment");
    for (const control of [offline, music]) {
      const box = await control.boundingBox();
      assert.ok(box);
      const clicks = await control.evaluateHandle(el => {
        const record = { count: 0 };
        el.addEventListener("click", () => record.count++);
        return record;
      });
      await page.touchscreen.tap(box.x - 5, box.y + box.height / 2);
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height + 5);
      assert.equal(await clicks.evaluate(record => record.count), 0, "outside tap reached " + control);
      await clicks.dispose();
    }
    await verifyBlankTaps(page, action);
    await verifyBlankTaps(page, journeys);
    await verifyLargeText(page, period);
    await page.setViewportSize({ width: 412, height: 850 });
    await verifyNavigation(page, action, journeys);
    await page.keyboard.press("ArrowDown");
    await verifySelection(page, 1);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Journeys" }).waitFor();
    assert.equal(await music.count(), 0, "no background music control in the modal accessibility tree");
    await page.keyboard.press("Escape");
    await verifySelection(page, 1);
    await journeys.tap();
    await page.getByRole("dialog", { name: "Journeys" }).waitFor();
    await page.keyboard.press("Escape");
    await verifySelection(page, 1);
    await page.keyboard.press("ArrowUp");
    assert.ok(await action.evaluate(el => el === document.activeElement));
    assert.equal(await page.evaluate(() => localStorage.getItem("reliquary.save.v3")), save && JSON.stringify(save));
    assert.equal(await music.getAttribute("aria-pressed"), "false");
    assert.equal(await page.evaluate(() => window.loops.size), 0, "no autoplay");
    for (const active of [true, false, true]) {
      await music.tap();
      await page.waitForFunction(on => window.loops.size === Number(on) &&
        document.querySelector(".title-score")?.getAttribute("aria-pressed") === String(on), active);
    }
    tracks.add(await page.evaluate(() => [...window.loops][0].buffer.duration));
    await action.tap();
    if (save) {
      await worldMap(page, "guild_in").waitFor();
      await page.locator(".location-arrival-banner").waitFor({ state: "detached" });
      await page.keyboard.press("KeyZ");
      await page.locator(".dialog-name").filter({ hasText: /Maren/i }).waitFor();
      await verifyFont(page.locator(".dialog-name"), display);
    } else {
      await page.locator(".dialog-text").filter({ hasText: "A lantern ticks" }).waitFor();
    }
    await verifyFont(page.locator(".dialog-text"), body);
    // The mono Old Road loop must yield to a single stereo field track.
    await page.waitForFunction(() => window.loops.size === 1 &&
      [...window.loops][0].buffer.numberOfChannels === 2);
    assert.equal(await page.evaluate(() => window.contexts.size), 1, "replaying shares one audio context");
    if (output) {
      await page.locator(".dialog-scene").evaluate(el => Promise.all(el.getAnimations({ subtree:true })
        .filter(animation => animation.effect.getTiming().iterations !== Infinity)
        .map(animation => animation.finished)));
      await page.screenshot({ path: join(output, period + "-dialogue.png") });
    }
    if (reduced) {
      await page.evaluate(() => localStorage.setItem("reliquary-muted", "1"));
      await page.reload();
      await music.waitFor();
      assert.ok(await music.isDisabled(), "persisted mute respected");
      assert.equal(await page.evaluate(() => window.loops.size), 0);
    }
  }, { context: { isMobile: true, hasTouch: true, viewport: { width: 384, height: 726 }, reducedMotion: reduced ? "reduce" : "no-preference" } });
  assert.deepEqual(errors, []);
  console.log("[old-road]", period, stage, reduced ? "reduced, muted" : "motion, audio", "passed");
}

try {
  await scenario("sunset", "arrival", null);
  await scenario("day", "pact", 720);
  await scenario("night", "restored", 1300, true);
  assert.equal(skies.size, 3, "all periods have distinct skies");
  assert.equal(tracks.size, 3, "each period plays a different arrangement");
} finally {
  server.close();
}
