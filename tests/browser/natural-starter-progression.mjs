/**
 * Ordinary-input starter smoke: each starter gets a pact, reaches a real
 * Briar Road encounter, wins, and survives a save/reload. This intentionally
 * uses visible controls, keyboard movement and save-file reads. A pinned
 * encounter draw makes the first encounter repeatable across the three runs.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkUnbound, finishGrove, observeGrove } from "./grove-regression.mjs";
import { packagedMaps } from "./packaged-maps.mjs";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_NATURAL_STARTER_EVIDENCE ?? "qa-evidence/natural-starters";
await mkdir(output, { recursive: true });
const starters = ["emberkit", "mirewhelp", "briarling"];
const selectedStarter = process.env.RELIQUARY_NATURAL_STARTER_ONLY;
const runStarters = selectedStarter ? starters.filter((id) => id === selectedStarter) : starters;
if (selectedStarter && runStarters.length === 0) throw new Error(`Unknown starter: ${selectedStarter}`);
const viewport = { width: 390, height: 844 };

const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
async function saveLocation(page) {
  await page.locator(".hud-menu").tap();
  await page.getByRole("button", { name: "Save", exact: true }).tap();
  await page.waitForTimeout(120);
  const record = await save(page);
  assert.ok(record?.mapId, "normal Save should produce a location record");
  return record;
}
const screenshot = async (page, id, name, shots) => {
  const file = join(output, `${id}-${name}.png`);
  const bytes = await page.screenshot({ path: file, animations: "disabled" });
  shots.push({ file, sha256: createHash("sha256").update(bytes).digest("hex") });
};

async function settle(page, ms = 130) {
  await page.waitForTimeout(ms);
}

async function walkKnown(page, mapId, start, target, starterChosen, expectedMap) {
  let point = { ...start };
  let path;
  try { path = pathFor(MAPS[mapId], point, target, starterChosen); }
  catch (error) {
    console.error(`[natural-starters] no path ${mapId} ${JSON.stringify(point)} -> ${JSON.stringify(target)}`);
    throw error;
  }
  for (const step of path) {
    await page.keyboard.press(step.key, { delay: 85 });
    // A normal keyboard press still traverses the game's eased tile motion;
    // leave enough wall-clock time for it to settle before the next key.
    await settle(page, step.warp ? 800 : 220);
    if (await page.locator(".battle-controls").isVisible().catch(() => false)) return { battle: true, point };
    if (step.warp && expectedMap) {
      // A boundary warp can consume the first key during the final eased
      // movement frame on slower CI hosts; one ordinary retry is still user
      // input, not a state/probe shortcut.
      if (!(await worldMap(page, expectedMap).isVisible().catch(() => false))) {
        await page.keyboard.press(step.key, { delay: 85 });
        await settle(page, 800);
      }
      try { await worldMap(page, expectedMap).waitFor(); }
      catch (error) {
        await page.screenshot({ path: join(output, "route-failure.png"), animations: "disabled" });
        throw error;
      }
    }
    point = { x: step.x, y: step.y };
  }
  if (expectedMap) {
    try {
      await worldMap(page, expectedMap).waitFor();
    } catch (error) {
      console.error(`[natural-starters] route ${mapId} ended at save`, await save(page));
      throw error;
    }
  }
  return { battle: false, point };
}

async function reachGrove(page) {
  // Known spawn/warp coordinates from the authored maps; pathFor handles
  // collision and candidate Elderhall footprints without reading game state.
  const home = await saveLocation(page);
  assert.equal(home.mapId, "home");
  await walkKnown(page, "home", { x: home.x, y: home.y }, { x: 5, y: 8 }, false, "elderhall");
  const elderhall = await saveLocation(page);
  assert.equal(elderhall.mapId, "elderhall");
  await observeGrove(page);
  await walkKnown(page, "elderhall", { x: elderhall.x, y: elderhall.y }, { x: 0, y: 10 }, false, "grove");
}

async function reachRoadFromGrove(page, from) {
  await walkKnown(page, "grove", from, { x: 15, y: 7 }, true, "elderhall");
  const elderhall = await saveLocation(page);
  assert.equal(elderhall.mapId, "elderhall");
  await walkKnown(page, "elderhall", { x: elderhall.x, y: elderhall.y }, { x: 10, y: 0 }, true, "briar_road");
}

async function bindStarter(page, id, start, shots) {
  const station = MAPS.grove.objects.find((object) => object.sprite === id);
  assert.ok(station, `missing station for ${id}`);
  await walkKnown(page, "grove", start, { x: station.x, y: station.y + 1 }, false, "grove");
  // Face the station without trying to walk through its solid footprint.
  await page.keyboard.down("KeyW");
  await settle(page, 220);
  await page.keyboard.up("KeyW");
  const next = page.locator(".dialog-next");
  const openConfirmation = async () => {
    await page.keyboard.press("KeyZ");
    for (let i = 0; i < 3; i += 1) await next.tap();
  };
  await openConfirmation();
  const confirmation = page.getByRole("dialog", { name: /^Make your first pact with/ });
  const no = confirmation.getByRole("button", { name: "No", exact: true });
  const yes = confirmation.getByRole("button", { name: "Yes", exact: true });
  await no.waitFor({ timeout: 7_000 });
  assert.ok(await no.evaluate((button) => button === document.activeElement), "No is selected when the pact opens");
  await screenshot(page, id, "confirmation", shots);
  if (id === "emberkit") {
    const selectedColor = await no.evaluate((button) => getComputedStyle(button).backgroundColor);
    const unselectedColor = await yes.evaluate((button) => getComputedStyle(button).backgroundColor);
    assert.notEqual(selectedColor, unselectedColor, "only the selected answer is highlighted");
    const before = await save(page);
    await page.keyboard.press("Enter");
    await confirmation.waitFor({ state: "detached" });
    assert.ok(await page.locator(".game-canvas").evaluate((canvas) => canvas === document.activeElement),
      "declining returns keyboard focus to exploration");
    assert.deepEqual(await save(page), before, "routine confirm takes No without changing the save");
    await openConfirmation();
    await no.waitFor();
    await page.keyboard.press("ArrowLeft");
    assert.deepEqual(await yes.evaluate((button) => ({
      focused: button === document.activeElement,
      color: getComputedStyle(button).backgroundColor,
    })), { focused: true, color: selectedColor }, "the selection highlight moves to Yes");
    assert.equal(await no.evaluate((button) => getComputedStyle(button).backgroundColor), unselectedColor);
    await screenshot(page, id, "confirmation-yes", shots);
  }
  await yes.tap();
  const prompt = page.getByRole("dialog", { name: "Name your creature" });
  await prompt.waitFor();
  await prompt.getByRole("button", { name: /^Keep / }).tap();
  // Rowan's two post-pact pages must be advanced through ordinary input
  // before the world becomes active again.
  for (let i = 0; i < 2; i += 1) { await next.waitFor(); await next.tap(); }
  await worldMap(page, "grove").waitFor();
  return { x: station.x, y: station.y + 1 };
}

async function findEncounter(page, starter) {
  const current = await saveLocation(page);
  assert.equal(current.mapId, "briar_road");
  const approach = await walkKnown(page, "briar_road", current, { x: 10, y: 22 }, true, "briar_road");
  if (approach.battle) return;
  const settled = await saveLocation(page);
  assert.deepEqual([settled.x, settled.y], [10, 22], "the visible Save action confirms the trail position");
  // Briarling starts against Tide instead of an opponent whose Umbra magic
  // is strong against Verdant. Combat draws stay fixed across the three runs.
  await page.evaluate((encounterChoice) => {
    const encounter = [0.01, encounterChoice, 0.01];
    Math.random = () => encounter.shift() ?? 0.01;
  }, starter === "briarling" ? 0.98 : 0.01);
  await walkKnown(page, "briar_road", settled, { x: 4, y: 22 }, true, "briar_road");
  await page.locator(".battle-controls").waitFor();
}

async function winEncounter(page, starter) {
  const controls = page.locator(".battle-controls");
  let tonics = 0;
  await controls.waitFor();
  await page.locator(".battler.foe").waitFor();
  for (let turn = 0; turn < 20; turn += 1) {
    const phase = await controls.getAttribute("data-battle-phase");
    if (phase === "win") return tonics;
    if (phase === "lose") throw new Error("starter lost the first wild encounter");
    if (phase !== "command") {
      await settle(page, 250);
      continue;
    }
    // Explore the starter's usable techniques through the same touch menus
    // as a player. Mirewhelp is stronger casting Torrent than using Strike.
    // Gutterrat can Daze for three turns. Starter stats vary with the pact
    // and a critical Strike can finish a weakened companion before it acts.
    const card = page.locator(".battler.me");
    const compact = await card.evaluate(element => element.classList.contains("battle-compact-status"));
    const currentValue = (text) => Number(text.split("/")[0].replace(/[^0-9]/g, ""));
    const hp = compact
      ? currentValue(await card.locator(".battle-compact-status-head > span").innerText())
      : Number(await card.getByRole("meter", { name: /^Health / }).getAttribute("aria-valuenow"));
    const mana = compact
      ? currentValue(await card.getByText(/^MP /).innerText())
      : Number(await card.getByRole("meter", { name: /^Mana / }).getAttribute("aria-valuenow"));
    assert.ok(hp > 0, "the active starter has visible health");
    if (hp <= 8) {
      if (compact) await controls.getByRole("button", { name: "More", exact: true }).tap();
      await page.getByRole("button", { name: "Pack", exact: true }).tap();
      await page.locator("[data-battle-row]").filter({ hasText: /Field Tonic/ }).tap();
      await page.getByRole("button", { name: "Use Field Tonic", exact: true }).tap();
      tonics += 1;
    } else if (starter === "mirewhelp" && mana >= 6) {
      await page.getByRole("button", { name: "Skills", exact: true }).tap();
      await page.locator("[data-battle-row]").filter({ hasText: /Torrent/ }).tap();
      await page.locator(".battle-submenu-apply").tap();
    } else {
      await page.getByRole("button", { name: "Strike", exact: true }).tap();
    }
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.getAttribute("data-battle-phase")));
  }
  throw new Error("wild encounter did not resolve");
}

const { server, baseUrl } = await startStaticServer();
const records = [];
let MAPS;
try {
  MAPS = await packagedMaps(baseUrl);
  for (const id of runStarters) {
    await withBrowser(async (page, context) => {
      const shots = [];
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(baseUrl);
      await page.getByRole("button", { name: "Start", exact: true }).tap();
      const next = page.locator(".dialog-next");
      for (let i = 0; i < 3; i += 1) { await next.waitFor(); await next.tap(); }
      await reachGrove(page);
      const grove = await saveLocation(page);
      assert.equal(grove.mapId, "grove");
      await walkKnown(page, "grove", grove, { x: 4, y: 7 }, false, "grove");
      const pan = await finishGrove(page);
      const unbound = await saveLocation(page);
      checkUnbound(grove, unbound);
      await bindStarter(page, id, unbound, shots);
      const afterPact = await save(page);
      assert.equal(afterPact.party.length, 1);
      assert.equal(afterPact.party[0].speciesId, id);
      assert.ok(afterPact.flags.starter);
      assert.equal(afterPact.gold, unbound.gold + 40);
      assert.equal(afterPact.inventory.common_sigil, unbound.inventory.common_sigil + 3);
      await screenshot(page, id, "after-pact", shots);
      await page.evaluate(() => { Math.random = () => 0.99; });
      await reachRoadFromGrove(page, await saveLocation(page));
      const discoveryKey = "discovery:briar_road:first-visit";
      const beforeBattle = (await save(page)).chronicle.counters[discoveryKey];
      assert.equal(beforeBattle, 1);
      await findEncounter(page, id);
      const foe = await page.locator(".battler.foe").innerText();
      await screenshot(page, id, "encounter", shots);
      const tonics = await winEncounter(page, id);
      const reward = page.locator(".rq-progression-panel");
      await reward.waitFor();
      const visibleReward = await reward.innerText();
      const expLine = visibleReward.split("\n").find((line) => line.includes("EXP")) ?? "";
      assert.match(visibleReward, /EXP/);
      await screenshot(page, id, "reward", shots);
      await reward.getByRole("button", { name: "Continue", exact: true }).tap();
      await worldMap(page, "briar_road").waitFor();
      const routineArrival = page.locator('.location-arrival-banner[data-location="briar_road"]')
        .filter({ hasNotText: "Route found" });
      assert.equal(await routineArrival.count(), 0,
        "returning to the same map after battle does not announce a new arrival");
      const beforeReload = await save(page);
      assert.equal(beforeReload.chronicle.counters[discoveryKey], beforeBattle,
        "an interrupted discovery notice can resume without recording another discovery");
      assert.equal(beforeReload.party[0].speciesId, id);
      assert.ok(beforeReload.party[0].exp > 0);
      const earned = beforeReload.party[0].exp - afterPact.party[0].exp;
      assert.equal(expLine.trim(), `+${earned} EXP`, "the first reward matches the saved experience gain");
      assert.equal(beforeReload.inventory.tonic ?? 0, afterPact.inventory.tonic - tonics,
        "only the Field Tonics used in battle leave the pack");
      await page.reload();
      await page.getByRole("button", { name: "Continue", exact: true }).tap();
      await worldMap(page, "briar_road").waitFor();
      // Re-save the loaded world rather than re-reading the untouched storage record.
      const afterReload = await saveLocation(page);
      assert.ok(afterReload.playTime > beforeReload.playTime, "fresh save after Continue");
      assert.equal(afterReload.party.length, 1);
      assert.equal(afterReload.party[0].uid, afterPact.party[0].uid);
      assert.deepEqual(afterReload.inventory, beforeReload.inventory);
      assert.equal(afterReload.gold, beforeReload.gold);
      assert.equal(afterReload.chronicle.counters[discoveryKey], 1);
      assert.equal(afterReload.party[0].uid, beforeReload.party[0].uid);
      assert.equal(afterReload.party[0].speciesId, id);
      assert.equal(afterReload.party[0].exp, beforeReload.party[0].exp);
      assert.deepEqual(afterReload.inventory, beforeReload.inventory, "the whole pack survives reload");
      await screenshot(page, id, "after-reload", shots);
      assert.deepEqual(errors, []);
      records.push({ id, pan, foe, tonics, visibleExp: expLine, beforeReload: beforeReload.party[0], afterReload: afterReload.party[0], shots, browser: context.browser().version() });
      console.log(`[natural-starters] ${id} passed (${foe})`);
    }, { context: { viewport, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
  }
} finally {
  server.close();
  await writeFile(join(output, "manifest.json"), JSON.stringify({ staticRoot: process.env.RELIQUARY_STATIC_ROOT ?? null, records }, null, 2) + "\n");
}
