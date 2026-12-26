/** Exercise the ordinary shop, Lantern, conversations and a wild capture on a static build. */
import assert from "node:assert/strict";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/save.ts";
import { enterBriarRoadBattle, measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const { server, baseUrl } = await startStaticServer();
const fixture = {
  version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", gold: 108, playTime: 0, worldMinutes: 540,
  party: [makeBeast("briarling", 8, { random: () => .5 })], box: [],
  inventory: { tonic: 2, relic_sigil: 2 }, flags: { starter: true },
  seen: { briarling: true }, caught: { briarling: true }, journeySeed: 144,
};
const button = (page, name) => page.getByRole("button", { name, exact: true });
const save = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);

async function resume(page, mapId, x, y, dir = 3) {
  await page.goto(new URL("/game/manifest.json", baseUrl).href);
  await page.evaluate(({ key, record }) => {
    localStorage.setItem(key, JSON.stringify(record));
    localStorage.setItem("reliquary.battle-speed", "instant");
  }, { key: SAVE_KEY, record: { ...fixture, mapId, x, y, dir } });
  await page.goto(baseUrl);
  await button(page, "Continue").tap();
  await button(page, "Menu").waitFor();
}

async function resize(page, width, height, scale) {
  await page.setViewportSize({ width, height });
  await page.evaluate(async scale => {
    document.documentElement.style.fontSize = scale * 100 + "%";
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, scale);
}

async function visible(target) {
  const geometry = await measureTargetVisibility(target);
  assert.ok(geometry.fullyVisible && geometry.hitOk, target + " " + JSON.stringify(geometry));
  return geometry.box;
}

async function swipe(page, scroller) {
  const { x, y, width, height } = await scroller.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  // A positive scrollTop can still be a fling. The next tap would stop it
  // instead of reaching the purchase button on some touch backends.
  const gesture = await scroller.evaluateHandle(el => {
    const state = { ended: false };
    el.addEventListener("scrollend", () => { state.ended = true; }, { once: true });
    return state;
  });
  try {
    for (let i = 0; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: x + width / 2, y: y + height * (.85 - i * .085) }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForFunction(state => state.ended, gesture);
    assert.ok(await scroller.evaluate(el => el.scrollTop > 0));
  } finally {
    await gesture.dispose();
    await cdp.detach();
  }
}

async function lantern(page) {
  let centers;
  let longText;
  for (const [map, x, y] of [["elderhall", 13, 11], ["keep_shop", 4, 5]]) {
    await resume(page, map, x, y);
    await button(page, "Menu").tap();
    const goal = page.getByRole("region", { name: "Current objective" });
    await visible(goal);
    await page.evaluate(() => document.fonts.ready);
    const text = await goal.innerText();
    const title = page.locator(".lantern-place > strong");
    const beforeTitle = await page.locator(".lantern-primary").boundingBox();
    // Exercise a wider two-line place title even on runners with narrow fonts.
    await title.evaluate(el => { el.style.fontFamily = "monospace"; });
    assert.equal((await page.locator(".lantern-primary").boundingBox()).y, beforeTitle.y);
    await title.evaluate(el => { el.style.removeProperty("font-family"); });
    const actions = await page.locator(".lantern-menu .menu-list button").evaluateAll(buttons => buttons.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    }));
    if (!centers) {
      centers = actions;
      longText = text;
    } else {
      assert.ok(text.length < longText.length, "the route hint changed");
      assert.deepEqual(actions, centers, "variable directions cannot move the controls");
    }
    await page.touchscreen.tap(...centers[0]);
    await page.getByRole("dialog", { name: "Party" }).waitFor();
    await button(page, "Back").tap();
    if (map === "elderhall") {
      await resize(page, 320, 568, 2);
      await button(page, "Close").press("Shift+Tab");
      const title = goal.getByRole("heading");
      assert.ok(await title.evaluate(el => document.activeElement === el));
      await visible(title);
      await page.keyboard.press("KeyZ");
      await page.keyboard.press("End");
      await page.waitForFunction(() => {
        const body = document.querySelector(".lantern-menu .overlay-panel-body");
        return body && body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
      });
      await visible(goal.locator("p").last());
    }
    await button(page, "Close").tap();
    await resize(page, 390, 844, 1);
  }
}

async function shop(page) {
  const start = await save(page);
  const stock = page.locator(".overlay-panel-body");
  const commit = button(page, "Buy for 20 cr");
  await page.keyboard.press("KeyZ");
  await commit.waitFor();
  await button(page, "Sell").press("KeyZ");
  await button(page, "Buy").press("KeyZ");
  const tonic = page.locator(".shop-row").first();
  await tonic.press("KeyZ");
  await tonic.press("Enter");
  for (const dimensions of [[390, 844, 1], [320, 568, 2], [568, 320, 2], [844, 390, 1]]) {
    await resize(page, ...dimensions);
    await visible(commit);
    await visible(button(page, "Leave"));
    await visible(page.locator(".shop-detail-name"));
    await visible(page.locator(".shop-purse"));
    assert.equal(await page.locator(".shop-detail-name").innerText(), "Field Tonic");
    assert.match(await page.locator(".shop-purse").innerText(), /108 cr/);
    assert.ok(await stock.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight >= 44));
  }
  await button(page, "Leave").press("KeyZ");
  await button(page, "Menu").waitFor();
  assert.deepEqual(await save(page), start, "mode, preview and leave cannot spend crowns or write a trade");
  await resize(page, 390, 844, 1);
  await page.keyboard.press("KeyZ");
  await tonic.tap();
  const anchor = await visible(commit);
  await swipe(page, stock);
  assert.deepEqual(await visible(commit), anchor);
  await visible(page.locator(".shop-detail-name"));
  await visible(page.locator(".shop-purse"));
  assert.deepEqual(await save(page), start);
  await commit.tap();
  // One tap only. Wait for the rendered purchase before checking its save.
  await page.getByText("Purse 88 cr", { exact: true }).waitFor();
  const bought = await save(page);
  assert.equal(bought.gold, start.gold - 20);
  assert.deepEqual(bought.inventory, { ...start.inventory, tonic: start.inventory.tonic + 1 });
  assert.match(await page.locator(".shop-purse").innerText(), /88 cr/);
  await button(page, "Leave").tap();
  await page.reload();
  await button(page, "Continue").tap();
  await button(page, "Menu").waitFor();
  assert.deepEqual((await save(page)).inventory, bought.inventory);
  assert.equal((await save(page)).gold, bought.gold);
}

async function readPage(page) {
  const text = page.locator(".dialog-content");
  const advance = page.locator(".dialog-next");
  const cue = button(page, "Scroll dialogue down");
  const original = await text.textContent();
  const ended = () => text.evaluate(el =>
    el.querySelector(".dialog-text").getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1);
  for (const dimensions of [[390, 844, 1], [390, 844, 2], [320, 568, 2], [568, 320, 2]]) {
    await resize(page, ...dimensions);
    if (await ended()) {
      assert.equal(await cue.count(), 0, "short pages have no cue");
      assert.equal(dimensions[2], 1, "the large text fixture exercises real overflow");
      continue;
    }
    await visible(advance);
    const box = await visible(cue);
    assert.ok(box.width >= 44 && box.height >= 44);
    assert.ok(await text.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await advance.press("End");
    assert.ok(await ended());
    await advance.press("Home");
    await cue.waitFor();
    await text.press("Shift+Tab");
    assert.ok(await cue.evaluate(el => el === document.activeElement));
    await page.keyboard.press("KeyZ");
    assert.ok(await text.evaluate(el => el.scrollTop > 0));
    await advance.press("Home");
    await swipe(page, text);
    assert.equal(await text.textContent(), original);
    await advance.press("Home");
    for (let i = 0; i < 20 && !await ended(); i++) await cue.tap();
    assert.ok(await ended(), "tapping the cue reveals the last line");
    await cue.waitFor({ state: "hidden" });
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await text.textContent(), original, "scrolling and tapping the former cue cannot advance");
    await advance.press("Home");
  }
  await resize(page, 390, 844, 1);
}

async function conversations(page) {
  await resume(page, "elderhall", 13, 11);
  await page.keyboard.press("KeyZ");
  await readPage(page);
  await page.locator(".dialog-next").tap();
  await readPage(page);
  await button(page, "Close").tap();
  await resume(page, "thornkeep", 11, 7);
  await page.keyboard.press("KeyZ");
  await button(page, "Next").tap();
  await readPage(page);
  await button(page, "Back").tap();
  await button(page, "Cancel").tap();
  await button(page, "Menu").waitFor();
  assert.equal(await page.locator(".battle-controls").count(), 0);
}

async function capture(page, nickname) {
  // The first grass step of seed 144 yields a level-two Dewslime.
  await resume(page, "briar_road", 4, 22, 2);
  await page.evaluate(() => { Math.random = () => .01; });
  await enterBriarRoadBattle(page);
  await button(page, "Bind").tap();
  await page.locator("[data-battle-row]").filter({ hasText: "Relic Sigil" }).tap();
  await page.locator(".battle-submenu-apply").tap();
  await page.locator(".battle-controls[data-battle-phase=win]").getByRole("button", { name: "Continue" }).tap();
  const bound = (await save(page)).party[1];
  assert.equal(bound.speciesId, "dewslime");
  for (const dimensions of [[320, 568, 2], [568, 320, 2], [390, 844, 1]]) {
    await resize(page, ...dimensions);
    await visible(button(page, "Keep name"));
    await visible(button(page, "Give a name"));
    assert.ok(await page.locator(".dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  if (nickname) {
    await button(page, "Give a name").tap();
    await page.getByRole("textbox", { name: "Creature name" }).fill(nickname);
    await button(page, "Confirm name").tap();
  } else {
    await button(page, "Keep name").tap();
  }
  await button(page, "Menu").waitFor();
  await page.reload();
  await button(page, "Continue").tap();
  await button(page, "Menu").tap();
  await button(page, "Party").tap();
  assert.equal(await page.locator(".rq-party-row strong").nth(1).innerText(), nickname ?? "Dewslime");
  const restored = await save(page);
  assert.equal(restored.party[1].uid, bound.uid);
  assert.equal(restored.party.length, 2);
  assert.equal(restored.inventory.relic_sigil, 1);
}

try {
  await withBrowser(async page => {
    const errors = [];
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => errors.push(error.message));
    await lantern(page);
    await shop(page);
    await conversations(page);
    await capture(page);
    await capture(page, "Ripple");
    assert.deepEqual(errors, []);
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
  console.log("[play02-menus] stable Lantern, explicit trade, scrollable dialogue and both wild names passed");
} finally {
  server.close();
}
