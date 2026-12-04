/** Player-controlled encounter and evolution from labeled prepared saves. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expToNext, makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { observeBattleImages, startStaticServer, waitForBattleImage, withBrowser, worldMap } from "./helpers.mjs";

const evidence = process.env.RELIQUARY_ASHVALE_MOTH_EVIDENCE ?? "qa-evidence/ashvale-moths";
await mkdir(evidence, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const mobile = { context: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" } };
const beast = (id, level) => makeBeast(id, level, { random: () => 0.5 });
const founder = beast("pyrefox", 22);
const guide = beast("hollowowl", 22);
const fixture = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, mapId: "ashvale_manor", x: 6, y: 9, dir: 1,
  playerName: "Rowan", gold: 135, playTime: 0, party: [founder, guide], box: [],
  flags: { starter: true, westroad_watch_first_win: true, sela_pledged: true },
  inventory: { relic_sigil: 2 }, seen: {}, caught: {},
};
const button = (page, title) => page.getByRole("button", { name: title, exact: true });
const phase = (page, name) => page.locator(`.battle-controls[data-battle-phase="${name}"]`);
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const report = [];
async function start(page, save) {
  await page.addInitScript(({ key, record }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(record));
    localStorage.setItem("reliquary.battle-speed", "instant");
    Math.random = () => .01;
  }, { key: SAVE_KEY, record: save });
  await page.goto(baseUrl);
  await button(page, "Continue").tap();
  await worldMap(page, "ashvale_manor").waitFor();
  await button(page, "Inspect Rafter Niche").tap();
}
async function lure(page) {
  await page.locator(".dialog .dialog-next").tap();
  await button(page, "Stir the rafters").tap();
  await phase(page, "command").waitFor();
  await page.locator(".battler.foe").getByText("Sootmantle", { exact: true }).waitFor();
}

try {
  await withBrowser(async (page) => {
    await start(page, { ...fixture, party: [founder], box: [guide] });
    await page.getByText(/any party can look for them in the west alcove/i).waitFor();
    assert.equal(await button(page, "Stir the rafters").count(), 0);
  }, mobile);
  report.push("A stored guide does not start the optional fight, and the dialog points to the walkable alternative habitat.");

  let uid;
  await withBrowser(async (page) => {
    await observeBattleImages(page);
    await start(page, fixture);
    await lure(page);
    await waitForBattleImage(page, "game/sprites/sootmantle.png");
    await page.screenshot({ path: join(evidence, "sootmantle-encounter.png") });
    await button(page, "Bind").tap();
    await page.locator("[data-battle-row]").filter({ hasText: /Relic Sigil/ }).tap();
    await page.locator(".battle-submenu-apply").tap();
    await phase(page, "win").waitFor();
    const save = await stored(page);
    uid = save.party.find(({ speciesId }) => speciesId === "sootmantle")?.uid;
    assert.ok(uid);
    assert.equal(save.inventory.relic_sigil, 1);
    assert.equal(save.chronicle.lineages.sootmantle.captures, 1);
    assert.deepEqual(save.habitats.sootmantle, ["Ashvale Manor"]);
  }, mobile);
  report.push("A healthy reserve guides the fight. Binding records one capture, one sigil, the habitat and the companion UID.");

  await withBrowser(async (page) => {
    const moth = { ...beast("sootmantle", 23), uid, exp: expToNext(23) - 1, training: { atk: 480 } };
    await start(page, { ...fixture, party: [moth, guide], seen: { sootmantle: true }, caught: { sootmantle: true } });
    await lure(page);
    for (let turn = 0; turn < 6 && !(await phase(page, "win").isVisible()); turn += 1) {
      await phase(page, "command").waitFor();
      await button(page, "Strike").tap();
    }
    await phase(page, "win").waitFor();
    const trained = (await stored(page)).party[0].training;
    assert.ok(trained.atk > moth.training.atk, "the ordinary strike also trains Attack");
    await button(page, "Evolve now").tap();
    await page.getByRole("heading", { name: "Sootmantle evolved into Bellmantle!" }).waitFor();
    await page.screenshot({ path: join(evidence, "bellmantle-evolution.png") });
    await button(page, "Continue").tap();
    await page.reload();
    await button(page, "Continue").tap();
    await worldMap(page, "ashvale_manor").waitFor();
    const evolved = (await stored(page)).party[0];
    assert.equal(evolved.uid, uid);
    assert.equal(evolved.speciesId, "bellmantle");
    assert.deepEqual(evolved.training, trained);
    assert.ok(evolved.knownSkills.includes("bellflight"));
  }, mobile);
  report.push("Earned EXP crosses level 24. The evolution and new technique survive reload with the same UID and training.");
} finally {
  server.close();
  await writeFile(join(evidence, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
console.log("[ashvale-moths] guide, capture, recorded habitat, evolution and reload passed");
