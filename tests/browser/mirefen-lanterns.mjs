/** Ordinary-input coverage from a prepared v8 save through the Lantern Skater family. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expToNext, makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/save.ts";
import { measureTargetVisibility, observeBattleImages, startStaticServer, waitForBattleImage, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_MIREFEN_EVIDENCE ?? "qa-evidence/mirefen-lanterns";
const candidate = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const prior = process.env.RELIQUARY_MIREFEN_V8_ROOT;
const report = { checks: [], sharedExperience: [] };
let root = candidate;
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => root });
const mobile = { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const phase = (page, value) => page.locator(`.battle-controls[data-battle-phase="${value}"]`);
const save = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const companion = (id, level = 10) => makeBeast(id, level, { random: () => .5 });
const fixture = {
  version: 8, worldRevision: 5, playerName: "Rowan", mapId: "mirefen",
  x: 13, y: 10, dir: 3, gold: 100, playTime: 0, worldMinutes: 21 * 60,
  party: [companion("emberkit"), companion("mirewhelp")], box: [],
  inventory: { relic_sigil: 2 }, flags: { starter: true }, seen: {}, caught: {},
};

async function open(page, record) {
  await observeBattleImages(page);
  await page.addInitScript(({ key, record }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(record));
    localStorage.setItem("reliquary.battle-speed", "instant");
    Math.random = () => .01;
  }, { key: SAVE_KEY, record });
  await page.goto(baseUrl);
  await button(page, "Continue").tap();
  await worldMap(page, "mirefen").waitFor();
}

async function inspect(page) {
  await button(page, "Inspect Lantern Pool").tap();
  return page.locator(".dialog");
}

async function engage(page) {
  const dialogue = await inspect(page);
  assert.match(await dialogue.innerText(), /feeds on gnats/);
  await dialogue.locator(".dialog-next").tap();
  await button(page, "Send a ripple").tap();
  await phase(page, "command").waitFor();
  const foe = page.locator(".battler.foe");
  await foe.getByText("Lantern Skater", { exact: true }).waitFor();
  await waitForBattleImage(page, "game/sprites/lantern_skater.png");
}

await mkdir(output, { recursive: true });
try {
  for (const [record, expected] of [
    [{ ...fixture, worldMinutes: 12 * 60 }, /closed lanterns by day/],
    [{ ...fixture, party: [fixture.party[0]], box: [fixture.party[1]] }, /healthy Water or Light companion/],
    [{ ...fixture, party: [fixture.party[0], { ...fixture.party[1], hp: 0 }] }, /healthy Water or Light companion/],
  ]) {
    await withBrowser(async (page) => {
      await open(page, record);
      const dialogue = await inspect(page);
      assert.match(await dialogue.innerText(), expected);
      assert.equal(await button(page, "Send a ripple").count(), 0);
      assert.equal((await save(page)).seen?.lantern_skater, undefined);
    }, mobile);
  }
  report.checks.push("Daylight and a stored or fainted guide cannot start the authored encounter");

  let bound;
  await withBrowser(async (page) => {
    await open(page, fixture);
    assert.equal((await save(page)).caught?.lantern_skater, undefined);
    await engage(page);
    await button(page, "Bind").tap();
    await page.locator("[data-battle-row]").filter({ hasText: /Relic Sigil/ }).tap();
    await page.locator(".battle-submenu-apply").tap();
    await phase(page, "win").waitFor();
    const reward = phase(page, "win").getByRole("region", { name: "Pact kept" });
    await reward.waitFor();
    const coversArena = await reward.evaluate((panel) =>
      panel.getBoundingClientRect().height > panel.closest(".battle-hud").clientHeight / 2);
    assert.equal(coversArena, false, "an ordinary pact summary leaves room for the arena");
    await page.screenshot({ path: join(output, "lantern-skater-pact-summary.png") });
    const settled = await save(page);
    assert.equal(settled.version, SAVE_VERSION);
    assert.equal(settled.inventory.relic_sigil, 1);
    assert.equal(settled.caught.lantern_skater, true);
    assert.equal(settled.chronicle.lineages.lantern_skater.captures, 1);
    await phase(page, "win").getByRole("button", { name: "Continue", exact: true }).tap();
    await button(page, "Give a name").tap();
    await button(page, "Keep Lantern Skater").tap();
    await button(page, "Menu").waitFor();
    await page.reload();
    await button(page, "Continue").tap();
    await worldMap(page, "mirefen").waitFor();
    const reopened = await save(page);
    bound = reopened.party.find(({ speciesId }) => speciesId === "lantern_skater");
    assert.ok(bound?.uid);
    assert.equal(reopened.chronicle.lineages.lantern_skater.captures, 1);
    await button(page, "Menu").tap();
    await button(page, "Reliquary").tap();
    await button(page, "Open Lantern Skater field entry").tap();
    await page.getByText("Bound Record", { exact: true }).waitFor();
    await page.getByText(/Recorded habitats: Mirefen/).waitFor();
    await page.screenshot({ path: join(output, "lantern-skater-field-record.png") });
  }, mobile);
  report.checks.push("A healthy reserve companion guides the optional encounter, binding settles once, reload preserves the UID and habitat field record");

  for (const [viewport, textScale] of [[mobile.context.viewport, 1], [{ width: 568, height: 320 }, 2]]) {
    await withBrowser(async (page) => {
      await open(page, fixture);
      await engage(page);
      await button(page, "Party").tap();
      await page.locator("[data-battle-row]").filter({ hasText: /Mirewhelp/ }).tap();
      await page.locator(".battle-submenu-apply").tap();
      await phase(page, "command").waitFor();
      await button(page, "Bind").tap();
      await page.locator("[data-battle-row]").filter({ hasText: /Relic Sigil/ }).tap();
      await page.locator(".battle-submenu-apply").tap();
      const reward = phase(page, "win").getByRole("region", { name: "Pact kept" });
      await reward.waitFor();
      assert.equal(await reward.getByRole("progressbar", { name: /EXP/ }).count(), 2);
      const panelShare = await reward.evaluate((panel) =>
        panel.getBoundingClientRect().height / panel.closest(".battle-hud").clientHeight);
      report.sharedExperience.push({ viewport, textScale, panelShare });
      await page.screenshot({ path: join(output, `shared-exp-${viewport.width}x${viewport.height}.png`) });
      assert.ok(panelShare <= 0.5, `routine shared EXP should leave the arena visible (panel share ${panelShare})`);
      const proceed = reward.getByRole("button", { name: "Continue", exact: true });
      const history = reward.getByRole("button", { name: "Battle log", exact: true });
      for (const control of [proceed, history]) {
        const { fullyVisible, hitOk } = await measureTargetVisibility(control);
        assert.ok(fullyVisible && hitOk, "receipt actions remain outside the scrolling rewards");
      }
      if (textScale === 2) {
        await proceed.press("Tab");
        const rewards = reward.getByRole("group", { name: "Rewards", exact: true });
        assert.equal(await rewards.evaluate((region) => region === document.activeElement), true);
        await page.keyboard.press("PageDown");
        await page.waitForFunction(() => document.activeElement?.scrollTop > 0);
        assert.equal(await reward.isVisible(), true, "reading rewards must not acknowledge the receipt");
      }
      await history.tap();
      await page.getByRole("dialog", { name: "Battle log", exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Battle log");
      await proceed.tap();
      await reward.waitFor({ state: "detached" });
    }, { context: { ...mobile.context, viewport }, textScale });
  }
  report.checks.push("Shared EXP leaves the arena visible, with reachable receipt actions and enlarged keyboard scrolling");

  await withBrowser(async (page) => {
    const nearThreshold = { ...companion("lantern_skater", 17), uid: bound.uid, exp: expToNext(17) - 1 };
    await open(page, {
      ...fixture, version: SAVE_VERSION, party: [nearThreshold, fixture.party[1]],
      seen: { lantern_skater: true }, caught: { lantern_skater: true },
    });
    await engage(page);
    for (let turn = 0; turn < 8 && !(await phase(page, "win").isVisible()); turn += 1) {
      await phase(page, "command").waitFor();
      await button(page, "Strike").tap();
    }
    await phase(page, "win").waitFor();
    assert.equal((await save(page)).party[0].level, 18);
    await button(page, "Evolve now").tap();
    await page.getByRole("heading", { name: "Lantern Skater evolved into Lockwarden!" }).waitFor({ timeout: 15_000 });
    await page.screenshot({ path: join(output, "lockwarden-ceremony.png") });
    const evolved = await save(page);
    assert.equal(evolved.party[0].uid, nearThreshold.uid);
    assert.equal(evolved.party[0].speciesId, "lockwarden");
    assert.ok(evolved.party[0].knownSkills.includes("lockwake"));
    await button(page, "Continue").tap();
    if (prior) {
      root = prior;
      await page.reload();
      // The outgoing page writes elapsed play time during pagehide.
      // Compare the export with the actual durable record found by v8.
      const bytes = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
      const received = JSON.parse(bytes);
      assert.equal(received.version, SAVE_VERSION);
      assert.deepEqual(received.party[0], evolved.party[0]);
      const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Export newer save").tap()]);
      assert.equal(await readFile(await download.path(), "utf8"), bytes);
      root = candidate;
      await page.reload();
      await button(page, "Continue").tap();
      await worldMap(page, "mirefen").waitFor();
      assert.equal((await save(page)).party[0].uid, nearThreshold.uid);
      assert.equal((await save(page)).party[0].speciesId, "lockwarden");
      report.checks.push(`The returning v8 build exports identical v${SAVE_VERSION} bytes and the new build reopens the evolved companion`);
    }
  }, mobile);
  report.checks.push("Battle XP crosses level 18, and Lockwarden evolves with the original companion UID and learned Lockwake");
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log("[mirefen-lanterns]", report.checks.join("; "));
