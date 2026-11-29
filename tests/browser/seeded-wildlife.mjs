/** Controlled save setup with an ordinary tile step and binding interaction. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { paletteForEncounter } from "../../src/game/systems/companion-development.ts";
import { encounterAt, rollEncounter } from "../../src/game/world/encounters.ts";
import { journeyEncounterRandom } from "../../src/game/world/journey-seed.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const output = process.env.RELIQUARY_SEED_EVIDENCE ?? "qa-evidence/seeded-wildlife";
await mkdir(output, { recursive: true });
const table = encounterAt(MAPS.briar_road, 5, 22);
assert.ok(table);
let seed = 0;
let encounter;
for (; seed < 100_000; seed += 1) {
  const candidate = rollEncounter(table, journeyEncounterRandom({ mode: "seeded", runSeed: seed, eligibleStep: 0 }));
  if (candidate && paletteForEncounter(`${seed}:1`, candidate.species) === "moonlit") {
    encounter = candidate;
    break;
  }
}
assert.ok(encounter, "find a reproducible rare fixture");
const fixture = {
  version: 6, worldRevision: 5, playerName: "Rowan", mapId: "briar_road", x: 4, y: 22, dir: 2,
  gold: 160, playTime: 0, inventory: { common_sigil: 4 },
  party: [makeBeast("emberkit", 5, { random: () => 0.5 })], box: [],
  flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
  worldMinutes: 480, journeySeed: seed, encounterSteps: 0,
};

const { server, baseUrl } = await startStaticServer();
const observations = [];
try {
  for (const exerciseMenus of [false, true]) {
    await withBrowser(async (page) => {
      const button = (name) => page.getByRole("button", { name, exact: true });
      const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
      const battle = page.locator(".battle-controls");
      await page.addInitScript((record) => {
        if (!localStorage.getItem("reliquary.save.v3")) {
          localStorage.setItem("reliquary.save.v3", JSON.stringify(record));
        }
        localStorage.setItem("reliquary.battle-speed", "instant");
        Math.random = () => 0.01;
      }, fixture);
      await page.goto(baseUrl);
      await button("Continue").click();
      await button("Menu").waitFor();
      if (exerciseMenus) {
        await button("Menu").click();
        await button("Chronicle").click();
        await button("Back").click();
        await button("Close").click();
      }
      await page.keyboard.press("KeyD", { delay: 85 });
      await battle.waitFor();
      const foe = await page.locator(".battler.foe").innerText();
      assert.match(foe, new RegExp(`Lv ${encounter.level}\\b`));
      const checkpoint = await save();
      assert.equal(checkpoint.encounterSteps, 1);
      await button("Bind").click();
      await page.locator('[data-battle-row="0"]').click();
      await page.locator(".rq-progression-panel").waitFor();
      const captured = await save();
      assert.equal(captured.party.length, 2);
      assert.equal(captured.party[1].speciesId, encounter.species);
      assert.equal(captured.party[1].palette, "moonlit");
      assert.equal(captured.inventory.common_sigil, 3);
      if (!exerciseMenus) {
        await page.screenshot({ path: join(output, "bound-moonlit.png") });
        await page.reload();
        await button("Continue").click();
        await page.getByRole("dialog", { name: "Progression rewards" }).waitFor();
        const recovered = await save();
        assert.equal(recovered.party[1].uid, captured.party[1].uid);
        assert.equal(recovered.inventory.common_sigil, 3);
      }
      observations.push({ foe, palette: captured.party[1].palette,
        stats: captured.party[1].ivs, morphology: captured.party[1].morphology, temperament: captured.party[1].temperament });
    }, { context: { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" } });
  }
  assert.deepEqual(observations[0], observations[1]);
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify({ seed, encounter, observations }, null, 2) + "\n");
}
console.log("[seeded-wildlife] identical encounter and Moonlit appearance across menu use, binding and reload passed");
