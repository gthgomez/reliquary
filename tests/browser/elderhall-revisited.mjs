/** Probe-free Elderhall revisit. Ordinary controls create and reload the record. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { packagedMaps } from "./packaged-maps.mjs";
import { withElderhallRevisited } from "../../src/game/world/elderhall-revisited.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { measureTargetVisibility, startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const dir = process.env.RELIQUARY_REVISIT_EVIDENCE ?? "qa-evidence/elderhall-revisited";
await mkdir(dir, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const evidence = { captures: [], steps: [] };

try {
  const MAPS = await packagedMaps(baseUrl);
  await withBrowser(async (page) => {
    const name = (text) => page.getByRole("button", { name: text, exact: true });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const observe = () => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    const location = async () => {
      await name("Menu").click();
      await name("Save").click();
      const save = await observe();
      assert.ok(save);
      return save;
    };
    const shot = async (label) => {
      const path = join(dir, label + ".png");
      if (label.startsWith("0") && !label.includes("discovery") && !label.includes("chronicle")) {
        await page.locator('[data-notice-kind="activity"]').waitFor({ state: "hidden", timeout: 4000 }).catch(() => {});
      }
      await page.screenshot({ path, animations: "disabled" });
      evidence.captures.push(path);
    };
    const key = async (value) => {
      await page.keyboard.press(value, { delay: 85 });
      await page.waitForTimeout(210);
    };
    const walk = async (mapId, target, destination = mapId) => {
      let position = await location();
      assert.equal(position.mapId, mapId);
      const map = withElderhallRevisited(MAPS[mapId], position.worldMinutes % 1440 >= 1080);
      for (let attempt = 0; attempt < 3 && position.mapId === mapId; attempt += 1) {
        for (const step of pathFor(map, position, target, position.flags)) {
          await key(step.key);
        }
        position = await location();
        if (destination === mapId && position.x === target.x && position.y === target.y) break;
      }
      assert.equal(position.mapId, destination, JSON.stringify([mapId, target, position.mapId, position.x, position.y]));
      if (mapId === destination) assert.deepEqual([position.x, position.y], [target.x, target.y]);
      return position;
    };

    await page.goto(baseUrl);
    await name("Start").click();
    for (let i = 0; i < 3; i += 1) await page.locator(".dialog-next").click();
    await walk("home", { x: 5, y: 8 }, "elderhall");
    await walk("elderhall", { x: 0, y: 10 }, "grove");
    await walk("grove", { x: 4, y: 7 });
    await key("KeyW");
    await page.keyboard.press("KeyZ");
    for (let i = 0; i < 3; i += 1) await page.locator(".dialog-next").click();
    const confirmation = page.getByRole("dialog", { name: "Make your first pact with Emberkit?", exact: true });
    const no = confirmation.getByRole("button", { name: "No", exact: true });
    const yes = confirmation.getByRole("button", { name: "Yes", exact: true });
    await no.waitFor();
    assert.ok(await no.evaluate((button) => button === document.activeElement), "No is selected when the pact opens");
    await yes.click();
    await confirmation.waitFor({ state: "detached" });
    await page.getByRole("button", { name: /^Keep Emberkit/ }).click();
    for (let i = 0; i < 2; i += 1) await page.locator(".dialog-next").click();
    await page.evaluate(() => { Math.random = () => 0.5; });
    await walk("grove", { x: 15, y: 7 }, "elderhall");
    const daylight = await walk("elderhall", { x: 16, y: 5 });
    await shot("01-daylight-inn");
    await key("KeyW");
    await worldMap(page, "inn_in").waitFor();
    await walk("inn_in", { x: 4, y: 5 });
    await key("KeyW");
    await page.keyboard.press("KeyZ");
    await page.locator(".dialog-text").getByText(/Rest until dusk/).waitFor();
    await name("Rest for 15 crowns").click();
    await page.locator(".dialog-next").click();
    const rested = await location();
    assert.equal(rested.gold, daylight.gold - 15);
    assert.ok(rested.worldMinutes % 1440 >= 1080);
    evidence.steps.push({ duskRest: rested.worldMinutes, gold: rested.gold });

    await walk("inn_in", { x: 6, y: 9 }, "elderhall");
    await name("Menu").click();
    const lantern = page.getByRole("dialog", { name: "Lantern", exact: true });
    assert.match(await lantern.locator(".rq-lantern-meta").innerText(), /Elderhall\s+\d{1,2}:\d{2} PM/i);
    await lantern.getByRole("button", { name: "Close", exact: true }).click();
    await shot("02-dusk-inn");
    const lamp = await walk("elderhall", { x: 20, y: 14 });
    await shot("03-watch-lamp");
    await key("KeyW");
    await name("Inspect Watch Lamp").click();
    await page.locator(".dialog-text").getByText(/Tallow's old rumor was true/).waitFor();
    await page.locator(".dialog-next").click();
    await page.getByText(/Received a Relic Sigil and learned Restrain/).waitFor();
    await shot("04-discovery");
    await page.locator(".dialog-next").click();
    const achievementNotice = page.locator('[data-notice-kind="achievement"]');
    await achievementNotice.getByText(/Chronicle unlocked Keeper of the Watch Lamp/).waitFor();
    await shot("04b-achievement-notice");
    const discovered = await location();
    const keyId = "discovery:elderhall:hollowmere_lantern";
    assert.equal(discovered.chronicle.counters[keyId], 1);
    assert.equal(discovered.chronicle.counters["discovery:elderhall:first-visit"], 1);
    assert.equal(discovered.inventory.relic_sigil, (lamp.inventory.relic_sigil ?? 0) + 1);
    assert.equal(discovered.flags.hollowmereLanternFound, true);
    await name("Menu").click();
    await name("Chronicle").click();
    await page.locator(".rq-chronicle-achievements").getByText("Keeper of the Watch Lamp", { exact: true }).waitFor();
    const discoveries = page.locator(".rq-chronicle-summary div").filter({ hasText: "Discoveries" });
    assert.match(await discoveries.innerText(), /Discoveries\s+2/);
    await shot("05-living-chronicle");
    await page.setViewportSize({ width: 320, height: 568 });
    const visibleTitleLabel = page.locator(".rq-chronicle-title-select > span");
    assert.equal((await measureTargetVisibility(visibleTitleLabel)).fullyVisible, true);
    await shot("05a-chronicle-320x568");
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    const achievement = page.locator(".rq-chronicle-achievements").getByText("Keeper of the Watch Lamp", { exact: true });
    await achievement.scrollIntoViewIfNeeded();
    assert.equal((await measureTargetVisibility(achievement)).fullyVisible, true);
    await shot("05b-chronicle-achievement-320x568");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    await page.reload();
    await name("Continue").click();
    await worldMap(page, "elderhall").waitFor();
    assert.ok((await observe()).worldMinutes % 1440 >= 1080, "Continue preserves the saved night state");
    assert.equal(await achievementNotice.count(), 0, "Continue does not replay earned achievement notices");
    await page.keyboard.press("KeyZ");
    await page.getByText("The wardens' old watch burns again.", { exact: true }).waitFor();
    await page.locator(".dialog-next").click();
    const repeated = await location();
    assert.equal(repeated.chronicle.counters[keyId], 1);
    assert.equal(repeated.inventory.relic_sigil, discovered.inventory.relic_sigil);
    assert.equal(await achievementNotice.count(), 0, "repeat inspection does not unlock the same achievement");
    evidence.steps.push({ lamp: [repeated.x, repeated.y], discoveries: repeated.chronicle.counters[keyId], sigils: repeated.inventory.relic_sigil });
    await page.evaluate(() => {
      const draws = [0.01, 0.98, 0.01];
      Math.random = () => draws.shift() ?? 0.05;
    });
    await key("KeyD");
    await page.locator(".battler.foe").getByText("Hollowowl", { exact: true }).waitFor();
    await name("Skills").click();
    await page.getByRole("button", { name: /^Restrain/ }).first().waitFor();
    await shot("06-hollowowl");
    assert.deepEqual(errors, []);
    evidence.steps.push({ nightEncounter: "hollowowl", restrainAvailable: true });
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" } });
} finally {
  server.close();
  await writeFile(join(dir, "report.json"), JSON.stringify(evidence, null, 2) + "\n");
}
console.log("[elderhall-revisited] pact, dusk rest, discovery, Chronicle, repeat inspection and rare night encounter passed");
