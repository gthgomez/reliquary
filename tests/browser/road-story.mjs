import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const evidence = process.env.RELIQUARY_ROAD_EVIDENCE;
if (evidence) await mkdir(evidence, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async (page) => {
    page.setDefaultTimeout(10_000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const tap = async (name) => {
      const target = button(name);
      await target.waitFor();
      if (name !== "Continue") {
        const { fullyVisible, hitOk } = await measureTargetVisibility(target);
        assert.ok(fullyVisible && hitOk, name + " must be visible and tappable");
      }
      await target.tap();
    };
    const captured = (name) => evidence && page.screenshot({ path: join(evidence, name + ".png") });
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    const continueGame = async () => {
      await tap("Continue");
      await button("Menu").waitFor();
    };
    // Each case begins with an ordinary save in a disposable browser context.
    async function load(mapId, x, y, dir, species, story = {}, worldMinutes = 520) {
      const save = {
        version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId, x, y, dir,
        gold: 25, worldMinutes, playTime: 0, inventory: {}, box: [],
        party: species ? [makeBeast(species, 5, { random: () => .5 })] : [],
        flags: { ...story, ...(species ? { starter: true } : {}) },
        seen: species ? { [species]: true } : {}, caught: species ? { [species]: true } : {},
      };
      await page.goto(new URL("/game/manifest.json", baseUrl).href);
      await page.evaluate(([key, data]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(data));
      }, [SAVE_KEY, save]);
      await page.goto(baseUrl);
      await continueGame();
    }

    await load("home", 5, 4, 3);
    await button("Read Aunt Lise’s note").waitFor();
    await captured("letter");
    if (evidence) {
      await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
      await captured("letter-settled");
    }
    await tap("Read Aunt Lise’s note");
    await tap("Keep the note");
    assert.equal((await saved()).flags.road_letter, true);
    await tap("Close");

    for (const [species, label, method] of [
      ["emberkit", "Warm the axle", "ember"],
      ["briarling", "Lift with vines", "verdant"],
      ["mirewhelp", "Float the wheel", "tide"],
    ]) {
      await load("briar_road", 14, 11, 2, species);
      if (evidence && species === "emberkit") {
        await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
        await captured("wheel");
      }
      await tap("Inspect the clicking cart");
      await tap("Next");
      await button(label).waitFor();
      await page.keyboard.press("Escape");
      assert.ok(!(await saved()).flags.road_rescue);
      const before = (await saved()).party[0].bond ?? 0;
      await tap("Inspect the clicking cart");
      await tap("Next");
      await tap(label);
      await button("Next").waitFor();
      await captured(species);
      const state = await saved();
      assert.equal(state.flags["road_rescue_" + method], true);
      assert.equal(state.party[0].bond, before + 2);
      await page.reload();
      await continueGame();
      await button("Inspect the empty cart").waitFor();
      assert.equal((await saved()).party[0].bond, before + 2);
      console.log("Cancelled, rescued, reloaded", species);
    }

    await load("briar_road", 12, 11, 2, "gutterrat");
    await tap("Inspect the hauling rope");
    await tap("Next");
    await tap("Pull the rope");
    await tap("Next");
    await tap("Next");
    await tap("Close");
    await tap("Inspect the road post");
    await tap("Hang the lamp");
    assert.equal((await saved()).flags.road_waymark, true);
    assert.equal((await saved()).flags.road_rescue_rope, true);
    const lise = MAPS.elderhall.npcs.find(n => n.talk === "lise");
    await load("elderhall", lise.x - 1, lise.y, 2, "briarling", { road_rescue: true });
    await tap("Speak with Aunt Lise");
    await tap("Build the shelter");
    const shelter = (await saved()).flags;
    assert.ok(shelter.road_shelter && !shelter.road_waymark);
    await load("home", 6, 4, 3, "briarling", shelter, 1200);
    await button("Speak with Aunt Lise").waitFor();
    await captured("mending");
    await tap("Speak with Aunt Lise");
    await page.getByText(/mend the lining/).waitFor();

    await load("briar_road", 5, 12, 3, "emberkit", {}, 840);
    await button("Observe Mothwisp in the rain").waitFor();
    await captured("shower");
    await tap("Observe Mothwisp in the rain");
    await tap("Sketch the wings");
    const sketch = await saved();
    assert.ok(sketch.seen.mothwisp && !sketch.caught.mothwisp);
    assert.deepEqual(sketch.habitats.mothwisp, ["Briar Road"]);

    await load("briar_road", 5, 9, 3, "emberkit", sketch.flags);
    await tap("Inspect the carved stone");
    await tap("Next");
    await tap("Follow the drain");
    await page.waitForFunction(key => {
      const data = JSON.parse(localStorage.getItem(key));
      return data.x === 13 && data.y === 6 && data.flags.road_drain;
    }, SAVE_KEY);
    assert.deepEqual(errors, []);
    console.log("Letter, rope, lamp, shelter, evening Lise, rain and drain passed");
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
} finally {
  server.close();
}
