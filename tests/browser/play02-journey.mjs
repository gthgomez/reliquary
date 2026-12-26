// Run against the public shell. Seed a normal save, then use player controls.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/save.ts";
import { launchQaChrome, startStaticServer } from "./helpers.mjs";

const output = process.env.RELIQUARY_BROWSER_ARTIFACTS;
if (output) await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
const page = await browser.newPage({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  reducedMotion: "reduce", serviceWorkers: "block",
});
page.setDefaultTimeout(12_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const capture = async name => {
  if (output) await page.screenshot({ path: join(output, name + ".png") });
};
const step = async key => {
  await page.keyboard.press("Arrow" + key, { delay: 80 });
  await page.waitForTimeout(190);
};
const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
async function resume(mapId, x, y, dir, extra = {}) {
  const lead = makeBeast("emberkit", 1, { random: () => 0.5 });
  lead.hp = 1;
  const journey = {
    version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId, x, y, dir,
    gold: 100, playTime: 30, party: [lead], box: [], inventory: { tonic: 1 },
    flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true }, ...extra,
  };
  await page.goto(new URL("/game/manifest.json", baseUrl).href);
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [SAVE_KEY, journey]);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await button("Continue").tap();
  await page.locator(`[data-world-map="${mapId}"]`).waitFor();
  await button("Menu").waitFor();
  await page.waitForTimeout(350);
}
async function position() {
  await button("Menu").tap();
  await button("Save").tap();
  await button("Menu").waitFor();
  const { x, y } = await saved();
  return [x, y];
}

try {
  for (const [name, worldMinutes] of [["day", 720], ["dusk", 1140]]) {
    await resume("elderhall", 5, 15, 0, { flags: {}, worldMinutes });
    for (let i = 0; i < 4; i++) await step("Left");
    await capture(name + "-verge");
    for (let i = 0; i < 6; i++) await step("Up");
    await capture(name + "-trunk");
    assert.deepEqual(await position(), [1, 14]);
    await step("Right");
    await capture(name + "-gap");
    for (let i = 0; i < 5; i++) await step("Up");
    await page.getByRole("button", { name: /Read/ }).waitFor();
    await capture(name + "-sign");
    assert.deepEqual(await position(), [2, 9]);
  }
  console.log("[PLAY-02] Trunk solid, west gap to Read open by day and at dusk");
  for (const [x, y, key] of [[3, 12, "Up"], [3, 10, "Down"], [2, 11, "Right"], [4, 11, "Left"]]) {
    await resume("briar_road", x, y, 0);
    await step(key);
    await capture("well-" + key);
    assert.deepEqual(await position(), [x, y]);
  }
  console.log("[PLAY-02] Well solid from four open sides");
  const next = page.locator(".dialog-next");
  for (const route of ["Thornkeep", "Elderhall"]) {
    await resume("thornkeep", 11, 7, 3, { flags: { starter: true, restedThornkeep: true } });
    await page.getByRole("button", { name: /Speak with Warden Cael/ }).tap();
    await next.tap();
    assert.match(await page.locator(".dialog").innerText(), /Metal.*Fire or Lightning.*Flickerspark after Soak/s);
    await capture("advice");
    await next.tap();
    await next.tap();
    for (let turn = 0; turn < 5; turn++) {
      await page.locator('[data-battle-phase="command"], [data-battle-phase="lose"]').waitFor();
      if (await page.locator('[data-battle-phase="lose"]').count()) break;
      await page.locator('[data-command="Strike"]').tap();
    }
    const wake = button("Wake in " + route);
    await wake.waitFor();
    await capture("defeat");
    assert.match(await page.locator(".battle-outcome").innerText(), /15 crowns/);
    if (route === "Thornkeep") {
      await wake.focus();
      await page.keyboard.press("z");
    } else await wake.tap();
    await page.locator(".dialog").filter({ hasText: "wake in " + route }).waitFor();
    const result = await saved();
    assert.equal(result.mapId, route.toLowerCase());
    assert.equal(result.gold, 85);
    assert.ok(result.party[0].hp > 1 && !result.flags.trial && !result.progressionReward);
    await capture("wake-" + route);
  }
  assert.deepEqual(errors, []);
  console.log("[PLAY-02] Cael advice, both wakes and persisted costs passed");
} catch (error) {
  await capture("failure");
  console.error((await page.locator("body").innerText()).slice(-500), errors);
  throw error;
} finally {
  await browser.close();
  server.close();
}
