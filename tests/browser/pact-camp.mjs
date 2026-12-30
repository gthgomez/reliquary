/** Ordinary controls on a four-member party. Test fixture contains no journey data from a player. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";
const { server, baseUrl } = await startStaticServer();
const output = process.env.RELIQUARY_CAMP_EVIDENCE;
const party = ["emberkit", "mirewhelp", "briarling", "mothwisp"]
  .map(species => makeBeast(species, 5, { random: () => .5, temperament: "keen" }));
const flags = { starter: true, starter_pact_emberkit: true, ["first_pact_uid:" + party[0].uid]: true };
const known = Object.fromEntries(party.map(b => [b.speciesId, true]));
const save = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
  mapId: "elderhall", x: 10, y: 11, dir: 3, gold: 103, playTime: 4, worldMinutes: 690,
  party, box: [], inventory: { tonic: 2 }, flags, seen: known, caught: known,
};
try {
  if (output) await mkdir(output, { recursive: true });
  await withBrowser(async page => {
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const shot = async name => {
      if (output) await page.screenshot({ path: join(output, name + ".png"), animations: "disabled" });
    };
    const getSave = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    const button = name => page.getByRole("button", { name, exact: true });
    const tap = name => button(name).tap();
    const ready = async () => {
      await tap("Continue");
      await button("Menu").waitFor();
      await page.evaluate(() => document.fonts.ready);
    };
    const camp = page.getByRole("dialog", { name: "Camp", exact: true });
    await page.goto(new URL("/game/manifest.json", baseUrl).href);
    await page.evaluate(({ key, journey }) => localStorage.setItem(key, JSON.stringify(journey)), { key: SAVE_KEY, journey: save });
    await page.goto(baseUrl);
    await ready();
    await page.waitForTimeout(660);
    await shot("arrival");
    await tap("Menu");
    await button("Camp").waitFor();
    await shot("lantern");
    const focused = target => target.evaluate(el => document.activeElement === el);
    for (let tab = 0; tab < 10 && !await focused(button("Camp")); tab++) await page.keyboard.press("Tab");
    assert.equal(await focused(button("Camp")), true, "Camp is reachable in the native tab order");
    await page.keyboard.press("KeyZ");
    await camp.waitFor();
    await shot("first");
    assert.match(await camp.innerText(), /Walking with you/);
    await tap("Pet");
    await tap("Feed");
    await tap("Play");
    await button("Cup").waitFor();
    await shot("acorn");
    await tap("Cup");
    assert.match(await camp.innerText(), /Try again/);
    await tap("Leaf");
    assert.match(await camp.innerText(), /You found it/);
    assert.equal(await button("Play").evaluate(el => document.activeElement === el), true);
    await button("Play").press("ArrowRight");
    assert.equal(await button("Rest").evaluate(el => document.activeElement === el), true);
    await page.keyboard.press("z");
    await tap("Rest");
    const album = camp.locator("summary");
    await album.press("Enter");
    assert.equal(await camp.locator("details").evaluate(el => el.open), true);
    await page.keyboard.press("Space");
    assert.equal(await camp.locator("details").evaluate(el => el.open), false);
    await album.tap();
    assert.equal(await camp.locator("ol li").count(), 5);
    const states = await getSave();
    assert.equal(states.party[0].bond, 4);
    assert.equal(states.gold, save.gold);
    assert.deepEqual(states.inventory, save.inventory);
    for (const b of party.slice(1)) {
      await tap(b.nickname);
      await tap("Walk with " + b.nickname);
      assert.equal((await getSave()).flags["pact:walking:" + b.uid], true);
    }
    await tap("Walk alone");
    assert.equal((await getSave()).flags["pact:resting"], true);
    await tap("Briarling");
    await tap("Walk with Briarling");
    await tap("Pet");
    await tap("Back");
    await tap("Close");
    await page.reload();
    await ready();
    await page.waitForTimeout(720);
    await shot("returned");
    const after = await getSave();
    assert.equal(after.flags["pact:walking:" + party[2].uid], true);
    assert.equal(after.party[2].bond, 1);
    assert.deepEqual(after.party.map(b => b.uid), party.map(b => b.uid));
    await tap("Menu");
    await tap("Camp");
    assert.equal(await button("Briarling").getAttribute("aria-pressed"), "true");
    await tap("Pet");
    assert.equal((await getSave()).party[2].bond, 1);
    for (const [width, height, scale] of [[390,844,1], [844,390,1], [320,568,2], [640,320,2]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(scale => document.documentElement.style.fontSize = scale * 100 + "%", scale);
      await page.waitForTimeout(180);
      assert.ok(await camp.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Camp dialog fits " + width);
      const body = camp.locator(".overlay-panel-body");
      assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Camp body fits " + width);
      await button("Play").scrollIntoViewIfNeeded();
      const visible = await measureTargetVisibility(button("Play"));
      await shot("viewport-" + width);
      assert.ok(visible.fullyVisible && visible.hitOk, "Play clipped " + JSON.stringify(visible));
      assert.ok((await measureTargetVisibility(button("Back"))).hitOk);
    }
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Lantern" }).waitFor();
    assert.deepEqual(errors, []);
    console.log("4 companions, acorn feedback, keyboard, saved selection, 4 viewport and text combinations passed.");
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
} finally {
  server.close();
}
