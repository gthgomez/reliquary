/** A prepared post-boss journey, played through the probe-free game controls. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { openOfflineSettings, startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_REEDCRYPT_EVIDENCE ?? "qa-evidence/reedcrypt";
const saveKey = "reliquary.save.v3";
const viewport = { width: 390, height: 844 };
const fixture = {
  version: 7,
  worldRevision: 5,
  playerName: "Rowan",
  mapId: "crownpool",
  x: 4, y: 16, dir: 3,
  gold: 100,
  playTime: 0,
  inventory: {},
  party: [makeBeast("elderbramble", 40, { random: () => 0.5 })],
  box: [],
  flags: { starter: true, defeated_slime_king: true },
  seen: { elderbramble: true },
  caught: { elderbramble: true },
};
const { server, baseUrl } = await startStaticServer();
const report = { fixture: "Prepared v7 post-Slime King save with a level-40 Elderbramble.", checkpoints: [] };
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
const shot = (page, name) => page.screenshot({ path: join(output, `${name}.png`), animations: "disabled" });

async function installFixture(page, record = fixture) {
  await page.addInitScript(({ key, record }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(record));
    localStorage.setItem("reliquary.battle-speed", "instant");
    Math.random = () => 0.05;
  }, { key: saveKey, record });
}

async function persistPosition(page) {
  await button(page, "Menu").tap();
  await button(page, "Save").tap();
  await button(page, "Menu").waitFor();
  return saved(page);
}

async function walk(page, mapId, x, y, exit) {
  let position = await persistPosition(page);
  assert.equal(position.mapId, mapId);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const route = pathFor(MAPS[mapId], position, { x, y }, position.flags);
    const warp = route.at(-1)?.warp ? route.pop() : undefined;
    const target = route.at(-1) ?? position;
    for (const step of route) {
      await page.keyboard.press(step.key, { delay: 85 });
      await page.waitForTimeout(220);
    }
    position = await persistPosition(page);
    if (position.x !== target.x || position.y !== target.y) continue;
    if (!warp) return;
    assert.ok(exit);
    await page.keyboard.down(warp.key);
    try {
      await worldMap(page, exit).waitFor({ timeout: 4_000 });
    } finally {
      await page.keyboard.up(warp.key);
    }
    return;
  }
  throw new Error(`Could not reach ${mapId} ${x},${y}. Actual ${position.x},${position.y}.`);
}

async function faceNorth(page) {
  // Indoor landmarks have solid footprints. A blocked tap changes facing.
  await page.keyboard.press("KeyW", { delay: 85 });
}

async function read(page, text) {
  const panel = page.locator(".dialog");
  await panel.waitFor();
  assert.match(await panel.innerText(), text);
  await panel.locator(".dialog-next").tap();
}

async function startWatch(page) {
  await button(page, "Inspect Reedcrypt Watch").tap();
  await read(page, /left supplies/);
  await button(page, "Call the waterkeepers").tap();
  const controls = page.locator(".battle-controls");
  await controls.waitFor();
  await page.locator(".battler.foe").getByText("Bogslime", { exact: true }).waitFor();
  return controls;
}

async function callWatch(page, checkSiphon = false) {
  const controls = await startWatch(page);
  if (checkSiphon) {
    assert.equal(await page.locator(".battler.foe .battle-intent").textContent(), "Preparing Soak");
  }
  for (let turn = 0; turn < 12; turn += 1) {
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.dataset.battlePhase));
    const phase = await controls.getAttribute("data-battle-phase");
    if (phase === "win") {
      assert.equal(checkSiphon, false, "the Watch exercised the Fenwitch's signature");
      return saved(page);
    }
    assert.equal(phase, "command");
    const fenwitch = page.locator(".battler.foe").getByText("Fenwitch", { exact: true });
    if (checkSiphon && await fenwitch.isVisible()) {
      const intent = page.locator(".battler.foe .battle-intent");
      assert.equal(await intent.textContent(), "Preparing Rune Siphon");
      await shot(page, "fenwitch-siphon-intent");
      const mana = page.locator(".battler.me .battle-bar-mp");
      const before = Number(await mana.getAttribute("aria-valuenow"));
      await page.locator('[data-command="Skill"]').tap();
      await page.locator("[data-battle-row]").filter({ hasText: /^Brace/ }).tap();
      await page.locator(".battle-submenu-apply").tap();
      await page.locator('.battle-controls[data-battle-phase="command"]').waitFor();
      assert.equal(Number(await mana.getAttribute("aria-valuenow")), before - 8, "the announced technique drains actual Mana");
      assert.equal(await intent.count(), 0);
      checkSiphon = false;
      continue;
    }
    await button(page, "Strike").tap();
  }
  throw new Error("The waterkeeper challenge did not finish.");
}

const browserOptions = { context: { viewport, reducedMotion: "reduce", isMobile: true, hasTouch: true, serviceWorkers: "allow" } };
await mkdir(output, { recursive: true });
try {
  const baselineRoot = process.env.RELIQUARY_REEDCRYPT_BASELINE;
  if (baselineRoot) {
    const baseline = await startStaticServer(0, { getRoot: () => baselineRoot });
    try {
      await withBrowser(async (page) => {
        await installFixture(page);
        await page.goto(baseline.baseUrl);
        await button(page, "Continue").tap();
        await worldMap(page, "crownpool").waitFor();
        await shot(page, "crownpool-before");
      }, browserOptions);
    } finally {
      baseline.server.close();
    }
  }

  await withBrowser(async (page) => {
    await installFixture(page, {
      ...fixture, mapId: "reedcrypt_intake", x: 10, y: 6, flags: { starter: true },
    });
    await page.goto(baseUrl);
    await button(page, "Continue").tap();
    await button(page, "Inspect Bypass Wheel").tap();
    await read(page, /Slime King's basin/);
    assert.equal((await saved(page)).flags.reedcrypt_sluice_open, undefined);
    assert.equal(await button(page, "Open the bypass").count(), 0);
  }, browserOptions);

  await withBrowser(async (page) => {
    const weak = makeBeast("emberkit", 5, { random: () => 0.5 });
    weak.hp = 1;
    await installFixture(page, {
      ...fixture,
      mapId: "reedcrypt_reservoir", x: 7, y: 4,
      party: [weak], seen: { emberkit: true }, caught: { emberkit: true },
      flags: { ...fixture.flags, reedcrypt_sluice_open: true },
    });
    await page.goto(baseUrl);
    await button(page, "Continue").tap();
    const controls = await startWatch(page);
    for (let turn = 0; turn < 8; turn += 1) {
      await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.dataset.battlePhase));
      if (await controls.getAttribute("data-battle-phase") !== "command") break;
      await button(page, "Strike").tap();
    }
    assert.equal(await controls.getAttribute("data-battle-phase"), "lose");
    assert.match(await controls.locator(".battle-outcome").innerText(), /Return to Elderhall.*full HP and MP.*You lose 15 crowns/s);
    await button(page, "Battle log").tap();
    const history = page.getByRole("dialog", { name: "Battle log" });
    await history.waitFor();
    assert.match(await history.locator("li").last().innerText(), /lantern goes out/i);
    await page.mouse.click(8, 8);
    await page.keyboard.press("z");
    assert.equal(await controls.getAttribute("data-battle-phase"), "lose");
    await button(history, "Close").tap();
    await button(page, "Wake in Elderhall").tap();
    await worldMap(page, "elderhall").waitFor();
    await read(page, /You wake in Elderhall/);
    const recovered = await saved(page);
    assert.equal(recovered.party[0].uid, weak.uid);
    assert.ok(recovered.party[0].hp > 0);
    assert.equal(recovered.gold, 85);
    assert.equal(recovered.flags.reedcrypt_sluice_open, true);
    assert.equal(recovered.flags.reedcrypt_watch_first_win, undefined);
    assert.equal(recovered.inventory.relic_sigil, undefined);
    assert.equal(recovered.chronicle.counters.battleLost, 1);
    report.checkpoints.push({ fixture: "Prepared level-5 Emberkit at 1 Health", lossReturnedToElderhall: true, watchRewardUnclaimed: true });
  }, browserOptions);

  await withBrowser(async (page, context) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installFixture(page);
    await page.goto(baseUrl);
    await button(page, "Continue").tap();
    await worldMap(page, "crownpool").waitFor();
    await button(page, "Enter Reedcrypt Intake").waitFor();
    await shot(page, "crownpool-after");
    assert.equal(await page.evaluate(() => Boolean(window.__controlsTest)), false);
    await button(page, "Enter Reedcrypt Intake").tap();
    await worldMap(page, "reedcrypt_intake").waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
    await shot(page, "reedcrypt-intake");

    await walk(page, "reedcrypt_intake", 7, 3);
    await faceNorth(page);
    await button(page, "Inspect Reservoir Gate").tap();
    await read(page, /Water presses against the gate/);
    assert.equal((await saved(page)).flags.reedcrypt_sluice_open, undefined);

    await walk(page, "reedcrypt_intake", 4, 6);
    await faceNorth(page);
    await button(page, "Read sign").tap();
    await read(page, /dry channel east/);
    await walk(page, "reedcrypt_intake", 10, 6);
    await faceNorth(page);
    await button(page, "Inspect Bypass Wheel").tap();
    await button(page, "Open the bypass").tap();
    await read(page, /Water streams away/);
    const drained = await saved(page);
    const discoveryKey = "discovery:reedcrypt_intake:reedcrypt_sluice_open";
    assert.equal(drained.flags.reedcrypt_sluice_open, true);
    assert.equal(drained.chronicle.counters[discoveryKey], 1);
    await button(page, "Inspect Bypass Wheel").tap();
    await read(page, /Water streams away/);
    assert.equal((await saved(page)).chronicle.counters[discoveryKey], 1);
    await button(page, "Menu").tap();
    await button(page, "Chronicle").tap();
    await page.locator(".rq-chronicle-achievements").getByText("Keeper of the Deep Channel", { exact: true }).waitFor();
    await button(page, "Back").tap();
    await button(page, "Close").tap();
    report.checkpoints.push({ sluiceOpened: true, discoveryCount: 1 });

    await walk(page, "reedcrypt_intake", 7, 3);
    await faceNorth(page);
    await button(page, "Enter Reedcrypt Reservoir").tap();
    await worldMap(page, "reedcrypt_reservoir").waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
    await shot(page, "reedcrypt-reservoir");
    await walk(page, "reedcrypt_reservoir", 7, 4);
    await faceNorth(page);
    const first = await callWatch(page, true);
    assert.equal(first.gold, 142);
    assert.equal(first.inventory.greater_tonic, 1);
    assert.equal(first.inventory.relic_sigil, 1);
    assert.equal(first.flags.reedcrypt_watch_first_win, true);
    assert.equal(first.party[0].uid, fixture.party[0].uid);
    await shot(page, "reedcrypt-first-victory");

    await page.reload();
    await button(page, "Continue").tap();
    const recovered = page.getByRole("dialog", { name: "Progression rewards" });
    await recovered.getByRole("button", { name: /^(Continue|Evolve later)$/ }).tap();
    assert.equal((await saved(page)).gold, first.gold);
    const repeat = await callWatch(page);
    assert.equal(repeat.gold, 184);
    assert.equal(repeat.inventory.greater_tonic, 2);
    assert.equal(repeat.inventory.relic_sigil, 1);
    assert.equal(repeat.chronicle.counters.questComplete, 1);
    await page.locator(".rq-progression-panel").getByRole("button", { name: /^(Continue|Evolve later)$/ }).tap();
    report.checkpoints.push({ firstGold: first.gold, repeatGold: repeat.gold, relicSigils: repeat.inventory.relic_sigil, receiptReloaded: true });

    await walk(page, "reedcrypt_reservoir", 9, 7);
    await page.keyboard.press("KeyD", { delay: 85 });
    await page.locator(".battler.foe").getByText("Bogslime", { exact: true }).waitFor();
    assert.ok((await saved(page)).habitats.bogslime.includes("Reedcrypt Reservoir"));
    await button(page, "Flee").tap();
    await button(page, "Leave battle").tap();
    await button(page, "Leave").tap();
    await worldMap(page, "reedcrypt_reservoir").waitFor();
    await walk(page, "reedcrypt_reservoir", 9, 7);
    report.checkpoints.push({ reservoirHabitat: true, escapedWildEncounter: true });

    const settings = await openOfflineSettings(page);
    await settings.getByText("Available offline", { exact: true }).waitFor({ timeout: 45_000 });
    await button(page, "Back").tap();
    await button(page, "Close").tap();
    await context.setOffline(true);
    await page.reload();
    await button(page, "Continue").tap();
    await worldMap(page, "reedcrypt_reservoir").waitFor();
    const assets = await page.evaluate(async () => {
      const names = ["grate", "wheel", "watch-basin", "inscription"];
      return Promise.all(names.map(async (name) => {
        const response = await fetch(`/game/props/reedcrypt-${name}.png`);
        if (!response.ok) return false;
        const image = await createImageBitmap(await response.blob());
        const valid = image.width === 48 && image.height === 48;
        image.close();
        return valid;
      }));
    });
    assert.deepEqual(assets, [true, true, true, true]);
    await walk(page, "reedcrypt_reservoir", 7, 11, "reedcrypt_intake");
    await walk(page, "reedcrypt_intake", 7, 12, "crownpool");
    const returned = await persistPosition(page);
    assert.equal(returned.mapId, "crownpool");
    assert.equal(returned.flags.reedcrypt_sluice_open, true);
    assert.equal(returned.chronicle.counters[discoveryKey], 1);
    assert.equal(returned.party[0].uid, fixture.party[0].uid);
    assert.deepEqual(errors, []);
    report.checkpoints.push({ reopenedOffline: true, backAtCrownpool: true, preservedCompanionUid: true });
  }, browserOptions);
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log("[reedcrypt] Clue, sluice, two-settlement receipts, reload, and offline retreat passed.");
