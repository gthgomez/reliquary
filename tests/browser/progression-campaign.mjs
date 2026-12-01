/** Revision-5 release build playthrough. Only the starting save and RNG are pinned. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast, expToNext } from "../../src/game/content.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const output = process.env.RELIQUARY_PROGRESSION_EVIDENCE ?? "qa-evidence/progression-campaign";
await mkdir(output, { recursive: true });
const baseline = process.env.RELIQUARY_PROGRESSION_BASELINE;
const offline = process.env.RELIQUARY_PROGRESSION_OFFLINE === "1";
const deployment = process.env.RELIQUARY_PROGRESSION_URL;
const staticServer = baseline || deployment ? null : await startStaticServer();
const baseUrl = baseline || deployment || staticServer.baseUrl;
const sizes = [[390, 844], [320, 568], [360, 740], [412, 915], [844, 390], [568, 320], [768, 1024], [1440, 900]];
const makeCompanion = (id, level) => {
  const { knownSkills: _known, nicknameCustomized: _name, ...beast } = makeBeast(id, level, { random: () => 0.5 });
  return beast;
};
const rat = { ...makeCompanion("gutterrat", 11), exp: 360, uid: "campaign-gutterrat" };
const save = {
  version: 4, worldRevision: 5, playerName: "Rowan", mapId: "briar_road", x: 4, y: 22, dir: 2,
  gold: 230, playTime: 0, party: [rat, makeCompanion("briarling", 8), makeCompanion("emberkit", 7)],
  box: [], inventory: { common_sigil: 8, tonic: 3 }, flags: { starter: true },
  seen: { gutterrat: true, briarling: true, emberkit: true },
  caught: { gutterrat: true, briarling: true, emberkit: true },
};

const currentSave = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
const next = (page) => page.getByRole("button", { name: "Continue", exact: true }).last();
const phase = (page) => page.locator(".battle-controls");
async function boot(page, context) {
  await page.goto(baseUrl);
  if (offline) {
    await page.getByRole("button", { name: "Download for offline play" }).tap();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { timeout: 30_000 });
    await context.setOffline(true);
  }
  await next(page).tap();
  await page.locator(".hud-menu").waitFor();
}
async function encounter(page, direction) {
  await page.keyboard.press(direction, { delay: 85 });
  await phase(page).waitFor();
  assert.match(await page.locator(".battler.foe").innerText(), /Gutterrat/);
}
async function win(page) {
  for (let action = 0; action < 8; action += 1) {
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.dataset.battlePhase));
    const current = await phase(page).getAttribute("data-battle-phase");
    if (current === "win") return;
    assert.equal(current, "command");
    await page.getByRole("button", { name: "Strike", exact: true }).tap();
  }
  throw new Error("Battle did not finish");
}
async function openParty(page) {
  await page.locator(".hud-menu").tap();
  await page.getByRole("button", { name: "Party", exact: true }).tap();
  await page.locator(".rq-party-row, .party-grid .beast-card").first().waitFor();
}
const evidence = { url: baseUrl, baseline: Boolean(baseline), offline, captures: [], viewports: [], saveObservations: [] };

try {
  await withBrowser(async (page, context) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const capture = async (name) => {
      evidence.captures.push(name + ".png");
      await page.screenshot({ path: join(output, name + ".png") });
    };
    await page.addInitScript(({ fixture, muted }) => {
      if (!localStorage.getItem("reliquary.save.v3")) localStorage.setItem("reliquary.save.v3", JSON.stringify(fixture));
      if (muted) localStorage.setItem("reliquary-muted", "1");
      Math.random = () => 0.01;
    }, { fixture: save, muted: offline });
    await boot(page, context);
    await openParty(page);
    await capture(baseline ? "before-party-390x844" : "after-party-390x844");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await encounter(page, "KeyD");
    await capture(baseline ? "before-battle-390x844" : "after-battle-390x844");
    await win(page);
    await capture(baseline ? "before-victory-390x844" : "after-victory-390x844");
    if (baseline) return;
    assert.equal((await currentSave(page)).party[0].exp, 393);
    await next(page).tap();
    await encounter(page, "KeyA");
    await win(page);
    const settled = await currentSave(page);
    assert.equal(settled.party[0].level, 12);
    assert.equal(settled.party[0].speciesId, "gutterrat");
    assert.equal(settled.party[0].exp, 30);
    assert.equal(settled.progressionReward.experience[0].amount, 33);
    assert.equal(settled.progressionReward.experience[0].levels[0].consumedExp, expToNext(11));
    evidence.saveObservations.push({ beforeReveal: settled.party[0], reward: settled.progressionReward });
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const button = phase(page).getByRole("button", { name: "Evolve later" });
      const bounds = await measureTargetVisibility(button);
      assert.ok(bounds.fullyVisible && bounds.hitOk, `Evolve later at ${width}×${height}: ${JSON.stringify(bounds)}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false);
      evidence.viewports.push({ width, height, action: bounds.box });
      if ([320, 568, 390, 1440].includes(width)) await capture(`level-up-${width}x${height}`);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    const enlarged = await measureTargetVisibility(phase(page).getByRole("button", { name: "Evolve later" }));
    assert.ok(enlarged.hitOk && enlarged.fullyVisible, `200% text keeps Continue visible: ${JSON.stringify(enlarged)}`);
    evidence.enlargedText = enlarged.box;
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    await page.setViewportSize({ width: 390, height: 844 });
    // Reload without touching the reward, then accept from the recovered receipt.
    await page.reload();
    await next(page).first().tap();
    const recovered = page.getByRole("dialog", { name: "Progression rewards" });
    await recovered.getByText("Evolution Ready", { exact: true }).waitFor();
    assert.equal((await currentSave(page)).gold, settled.gold);
    await recovered.getByRole("button", { name: "Evolve later" }).tap();
    await page.reload();
    await next(page).tap();
    await openParty(page);
    await page.getByText(/Evolution ready/i).first().waitFor();
    await page.getByRole("button", { name: /Inspect details for Gutterrat|Inspect Gutterrat/ }).first().tap();
    await page.getByRole("button", { name: /Evolve/i }).last().tap();
    await page.getByRole("dialog", { name: "The Pact Deepens" }).waitFor();
    assert.equal((await currentSave(page)).evolutionPresentation.phase, "accepted");
    if (!offline) await capture("evolution-awakening");
    const reveal = page.getByRole("heading", { name: "Gutterrat evolved into Gravegnaw!" });
    await reveal.waitFor({ timeout: 15_000 });
    await capture("evolution-reveal");
    const evolved = await currentSave(page);
    assert.equal(evolved.party[0].uid, rat.uid);
    assert.equal(evolved.party[0].speciesId, "gravegnaw");
    assert.equal(evolved.party[0].level, 12);
    assert.equal(evolved.party[0].exp, 30);
    assert.equal(evolved.evolutionPresentation.phase, "applied");
    assert.equal(evolved.caught.gravegnaw, true);
    evidence.saveObservations.push({ afterReveal: evolved.party[0], evolution: evolved.evolutionPresentation.notice });
    await next(page).tap();
    await page.getByRole("button", { name: "View in Reliquary" }).tap();
    const fieldRecord = page.getByRole("dialog", { name: "Reliquary" });
    assert.equal(await fieldRecord.locator("[data-reliquary-entry-title]").textContent(), "Gravegnaw");
    await fieldRecord.getByText("Bound Record", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Gravegnaw", exact: true }).waitFor();
    await capture("evolved-reliquary");
    await page.getByRole("button", { name: "Gutterrat", exact: true }).tap();
    await page.getByRole("button", { name: "Gravegnaw", exact: true }).tap();
    await page.reload();
    await next(page).tap();
    await encounter(page, "KeyD");
    assert.match(await page.locator(".battler.me").innerText(), /Gravegnaw|Gutterrat/);
    await capture("after-reload-battle");
    await page.getByRole("button", { name: "Skills", exact: true }).tap();
    await page.locator("[data-battle-row]").filter({ hasText: "Shadowclaw" }).tap();
    await page.getByRole("button", { name: "Use Shadowclaw", exact: true }).tap();
    await win(page);
    assert.equal((await currentSave(page)).party[0].speciesId, "gravegnaw");
    assert.deepEqual(errors, []);
    const video = page.video();
    if (video) {
      await page.close();
      await video.saveAs(join(output, "gutterrat-to-gravegnaw.webm"));
    }
  }, {
    context: {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      ...(offline ? { serviceWorkers: "allow", reducedMotion: "reduce" } : {}),
      ...(baseline || offline ? {} : { recordVideo: { dir: output, size: { width: 390, height: 844 } } }),
    },
  });
} finally {
  staticServer?.server.close();
  await writeFile(join(output, baseline ? "before.json" : "candidate.json"), JSON.stringify(evidence, null, 2) + "\n");
}
