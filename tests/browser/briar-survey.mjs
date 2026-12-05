import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const saveKey = "reliquary.save.v3";
const fixture = {
  version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId: "briar_road", x: 11, y: 16, dir: 2,
  gold: 25, worldMinutes: 17 * 60 + 38, playTime: 0, inventory: {},
  party: [makeBeast("mirewhelp", 5, { random: () => 0.5 })], box: [],
  flags: { starter: true }, seen: { mirewhelp: true }, caught: { mirewhelp: true },
};
const output = process.env.RELIQUARY_BRIAR_EVIDENCE;
if (output) await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async (page) => {
    await page.addInitScript(() => { Math.random = () => 0.99; });
    await page.goto(new URL("/game/manifest.json", baseUrl).href);
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [saveKey, fixture]);
    await page.goto(baseUrl);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const menu = button("Menu");
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
    async function save() {
      await menu.click();
      await button("Save").click();
      await menu.waitFor();
      return saved();
    }
    async function step(key) {
      await page.keyboard.press(key);
      await page.waitForTimeout(240);
    }
    async function walk(x, y) {
      let arrived = await save();
      for (let attempt = 0; (arrived.x !== x || arrived.y !== y) && attempt < 3; attempt++) {
        const route = pathFor(MAPS.briar_road, arrived, { x, y }, true);
        for (const { key } of route) await step(key);
        arrived = await save();
      }
      assert.deepEqual([arrived.mapId, arrived.x, arrived.y], ["briar_road", x, y]);
      return arrived;
    }
    async function nextUntil(name) {
      const final = button(name);
      for (let i = 0; i < 5 && !await final.isVisible(); i += 1) await button("Next").click();
      await final.click();
    }
    async function openWorldAction(label) {
      await button(label).waitFor();
      await page.keyboard.press("KeyZ");
    }
    const capture = async (name) => {
      if (output) await page.screenshot({ path: join(output, name + ".png") });
    };

    await button("Continue").click();
    await menu.waitFor();
    await openWorldAction("Speak with Wayfarer");
    await nextUntil("Accept survey");
    await button("Close").click();

    await walk(6, 19);
    await step("ArrowRight");
    await button("Observe Dewslime").waitFor();
    assert.equal((await saved()).seen.dewslime, undefined, "being near the habitat must not count as a sighting");
    const beforeDay = await save();
    await capture("daylight-stone-seep");
    await button("Observe Dewslime").tap();
    await page.keyboard.press("Escape");
    assert.equal((await saved()).seen.dewslime, undefined, "cancelled observation must not touch the save");
    await openWorldAction("Observe Dewslime");
    await button("Record observation").click();
    await page.getByText(/Mirewhelp moved quietly with you and grew closer/).waitFor();
    await button("Close").click();

    const day = await saved();
    assert.equal(day.seen.dewslime, true);
    assert.equal(day.caught.dewslime, undefined);
    assert.equal(day.party[0].bond, beforeDay.party[0].bond + 2);
    assert.deepEqual(day.habitats.dewslime, ["Briar Road"]);
    assert.equal(day.chronicle.counters["discovery:briar_road:briar_seep"], 1);
    assert.equal(day.chronicle.counters["contract:briar_field_survey"], undefined);

    // Start before dusk and use only normal movement to advance journey time.
    const approaching = await walk(12, 21);
    assert.ok(approaching.worldMinutes < 18 * 60);
    await step("ArrowRight");
    assert.equal(await button("Observe Hollowowl").count(), 0, "the perch is empty during daylight");
    let atDusk = await save();
    for (let pair = 0; atDusk.worldMinutes < 18 * 60 && pair < 12; pair++) {
      await step("ArrowLeft");
      await step("ArrowRight");
      atDusk = await save();
    }
    assert.ok(atDusk.worldMinutes >= 18 * 60, "ordinary movement advances the clock to dusk");
    if (atDusk.x !== 13 || atDusk.y !== 21 || atDusk.dir !== 2) {
      await walk(12, 21);
      await step("ArrowRight");
      atDusk = await save();
    }
    assert.deepEqual([atDusk.mapId, atDusk.x, atDusk.y, atDusk.dir], ["briar_road", 13, 21, 2],
      "Rowan faces Cedar Perch from its western approach after dusk");
    await button("Observe Hollowowl").waitFor();
    await capture("dusk-cedar-perch");
    await openWorldAction("Observe Hollowowl");
    await button("Record observation").click();
    await button("Close").click();
    const night = await saved();
    assert.equal(night.seen.hollowowl, true);
    assert.deepEqual(night.habitats.hollowowl, ["Briar Road"]);
    assert.equal(night.chronicle.counters["discovery:briar_road:briar_perch"], 1);
    assert.equal(night.gold, fixture.gold, "observation is distinct from payout");

    await walk(11, 16);
    await step("ArrowRight"); // Face the Wayfarer without moving onto their tile.
    await openWorldAction("Speak with Wayfarer");
    await button("Hand in survey").click();
    await page.getByText(/Received 18 crowns and a Field Tonic/).waitFor();
    await button("Close").click();
    const paid = await saved();
    assert.equal(paid.gold, fixture.gold + 18);
    assert.equal(paid.inventory.tonic, 1);
    assert.equal(paid.chronicle.counters["contract:briar_field_survey"], 1);
    assert.equal(paid.party[0].uid, fixture.party[0].uid);
    assert.deepEqual(paid.party[0].skills, fixture.party[0].skills);
    await menu.click();
    await button("Chronicle").click();
    await page.getByRole("option", { name: "Briar Road Naturalist", exact: true }).waitFor({ state: "attached" });
    await button("Back").click();
    await button("Reliquary").click();
    const codex = page.getByRole("dialog", { name: "Reliquary", exact: true });
    await codex.getByRole("button", { name: "Open Dewslime field entry", exact: true }).tap();
    assert.equal(await codex.locator("[data-reliquary-entry-title]").textContent(), "Dewslime");
    await codex.getByText("Briar Road · Stone Seep · Daylight", { exact: true }).waitFor();
    assert.equal(await codex.locator(".rq-stats-grid").count(), 0, "a field observation does not unlock bound attributes");
    await button("Back to collection").tap();
    await codex.getByRole("button", { name: "Open Hollowowl field entry", exact: true }).tap();
    assert.equal(await codex.locator("[data-reliquary-entry-title]").textContent(), "Hollowowl");
    await codex.getByText("Briar Road · Cedar Perch · After dusk", { exact: true }).waitFor();
    await capture("recorded-cedar-perch");

    await page.reload();
    await button("Continue").click();
    await menu.waitFor();
    await openWorldAction("Speak with Wayfarer");
    await nextUntil("Accept survey");
    await button("Close").click();
    await openWorldAction("Speak with Wayfarer");
    assert.equal(await button("Hand in survey").count(), 0, "a new contract never pays for notes from an earlier contract");
    const reopened = await saved();
    assert.equal(reopened.gold, paid.gold);
    assert.equal(reopened.inventory.tonic, paid.inventory.tonic);
    assert.equal(reopened.chronicle.counters["contract:briar_field_survey"], 1);
    assert.deepEqual(reopened.habitats, paid.habitats);
    assert.equal(reopened.chronicle.counters["discovery:briar_road:briar_seep"], 1);
    assert.equal(reopened.chronicle.counters["discovery:briar_road:briar_perch"], 1);
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
} finally {
  server.close();
}
console.log("[briar-survey] prepared clock, real traversal, confirmed sightings, contract reward and reload passed");
