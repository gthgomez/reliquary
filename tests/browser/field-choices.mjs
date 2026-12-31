// Real touch controls and normal save loading, with a prepared party at the
// road fork. The full journeys cover the natural route separately.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { startStaticServer, withBrowser, openOfflineSettings } from "./helpers.mjs";
import { ReliquaryGame } from "../../src/game/engine.ts";
import { makeBeast, SPECIES } from "../../src/game/content.ts";
import { serializeSave, SAVE_KEY, WORLD_REVISION } from "../../src/game/save.ts";
import { objectiveHint } from "../../src/game/systems/objective.ts";

const output = process.env.RELIQUARY_BROWSER_ARTIFACTS;
if (output) await mkdir(output, { recursive: true });
const snapshot = (page, name) => output && page.screenshot({ path: join(output, name + ".png") });
const phone = { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } };
const launch = (page, name) => page.getByRole("button", { name, exact: true });
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const { server, baseUrl } = await startStaticServer();

async function visit(page, x, speciesId = "briarling") {
  const game = new ReliquaryGame({ random: () => .5 });
  game.mapId = "briar_road";
  game.tx = x;
  game.ty = 16;
  game.dir = 1;
  const beast = makeBeast(speciesId, 5, { random: () => .5 });
  game.party = [beast];
  game.flags = { starter: true, ["starter_pact_" + speciesId]: true, ["first_pact_uid:" + beast.uid]: true };
  game.caught[speciesId] = true;
  game.seen[speciesId] = true;
  page.setDefaultTimeout(12_000);
  await page.goto(baseUrl + "game/manifest.json");
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, serializeSave(game.currentSave())]);
  await page.goto(baseUrl);
  if (WORLD_REVISION === 5) await page.locator('.road-pair[data-pact="' + speciesId + '"]').waitFor();
  await launch(page, "Continue").tap();
  await launch(page, "Menu").waitFor();
  await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
}

try {
  await withBrowser(async page => {
    await visit(page, 9);
    const sighting = launch(page, "Approach the young Gutterrat");
    await sighting.waitFor();
    assert.equal(await launch(page, "Pet Briarling").count(), 0, "facing a creature takes priority");
    await snapshot(page, "field-observation");
    const approach = async () => {
      await sighting.tap();
      await launch(page, "Next").tap();
      await launch(page, "Engage").waitFor();
    };
    await approach();
    await snapshot(page, "field-choice");
    await launch(page, "Leave").tap();
    await sighting.waitFor();
    assert.equal((await saved(page)).flags.briar_sighting_met, undefined);
    await approach();
    await launch(page, "Engage").tap();
    await launch(page, "Strike").waitFor();
    await snapshot(page, "field-battle");
    const { flags } = await saved(page);
    assert.equal(flags.briar_sighting_met, true);
    assert.doesNotMatch(objectiveHint(flags, "Briar Road"), /Gutterrat/);
    await page.reload();
    await launch(page, "Continue").tap();
    await launch(page, "Menu").waitFor();
    assert.equal(await sighting.count(), 0, "battle checkpoint must not resurrect the encounter");
  }, phone);

  for (const [species, reaction] of [
    ["emberkit", /warms your fingers/], ["mirewhelp", /cool bead of water/], ["briarling", /uncurls a new leaf/],
  ]) {
    await withBrowser(async page => {
      await visit(page, 10, species);
      const pet = launch(page, "Pet " + SPECIES[species].name);
      await pet.waitFor();
      const canvas = page.locator(".game-canvas");
      const cell = await canvas.evaluate(el => {
        const r = el.getBoundingClientRect();
        // Rowan is centered at (10,16) facing west. The companion is one tile east.
        return { x: r.left + r.width * (.5 + 32 / el.width), y: r.top + r.height / 2 };
      });
      await page.mouse.move(cell.x, cell.y);
      await page.mouse.down();
      await page.mouse.move(cell.x + 25, cell.y);
      await page.mouse.move(cell.x, cell.y);
      await page.mouse.up();
      assert.ok(await pet.isVisible(), "a drag returning to the original point cancels");
      await page.touchscreen.tap(cell.x, cell.y);
      await page.getByText(reaction).waitFor();
      await snapshot(page, "field-pet-" + species);
      await page.locator(".dialog-next").tap();
      const first = await saved(page);
      const lead = first.party[0];
      assert.equal(first.flags["pact:pet:" + lead.uid], true);
      await pet.tap();
      await page.getByText(reaction).waitFor();
      await page.locator(".dialog-next").tap();
      await launch(page, "Menu").tap();
      await launch(page, "Save").tap();
      await pet.waitFor();
      assert.equal((await saved(page)).party[0].bond, lead.bond, "care cannot farm extra bond");
      await launch(page, "Menu").tap();
      await launch(page, "Party").tap();
      await page.locator("[data-companion-inspect]").first().tap();
      const memory = launch(page, "Memories");
      await memory.waitFor();
      assert.equal(await page.locator(".overlay-panel-body").evaluate(el => el.scrollTop), 0);
      await memory.tap();
      await page.getByText(/first promise spoken/).waitFor();
      await launch(page, "Next memory").tap();
      await page.getByText(/first touch/).waitFor();
      await snapshot(page, "shared-memory-" + species);
      if (WORLD_REVISION !== 5 || species !== "emberkit") return;
      await launch(page, "Back").tap();
      await launch(page, "Back").tap();
      await launch(page, "Close").tap();
      const original = await canvas.evaluate(el => el.width);
      await openOfflineSettings(page);
      await page.getByRole("checkbox", { name: "Close camera", exact: true }).tap();
      await launch(page, "Back").tap();
      await launch(page, "Close").tap();
      await page.waitForFunction(w => document.querySelector(".game-canvas").width < w, original);
      await page.reload();
      await launch(page, "Continue").tap();
      await pet.waitFor();
      assert.equal(await canvas.evaluate(el => el.width), 8 * 32);
      assert.equal((await saved(page)).x, 10);
    }, phone);
  }
} finally {
  server.close();
}
console.log("Sighting persistence, direct pet, drag cancellation, memories and framing passed.");
