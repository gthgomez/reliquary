/** Normal controls from a prepared Quiet Heart clear. No runtime test probes. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAPS } from "../../src/game/maps.ts";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { imageMatchesPose, startStaticServer, waitForPoseSheet, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_HOLLOW_CROWN_EVIDENCE ?? "qa-evidence/hollow-crown";
await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const fixture = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, mapId: "westroad", x: 9, y: 5, dir: 2,
  playerName: "Rowan", gold: 211, playTime: 720, worldMinutes: 10 * 60,
  party: [makeBeast("pyrefox", 23, { random: () => .5 })], box: [],
  flags: { starter: true, trial: true, ending_seen: true, westroad_watch_first_win: true },
  inventory: { relic_sigil: 1 }, seen: { pyrefox: true }, caught: { pyrefox: true },
};
const action = (page, name) => page.getByRole("button", { name, exact: true });
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);

async function advanceDialog(page) {
  const panel = page.locator(".dialog");
  for (let i = 0; i < 6 && await panel.isVisible(); i += 1) await panel.locator(".dialog-next").tap();
  await panel.waitFor({ state: "hidden" });
}

async function step(page, key) {
  await page.locator(".game-canvas").focus();
  await page.keyboard.press(key, { delay: 85 });
  await page.waitForTimeout(180);
}

async function walk(page, mapId, from, x, y) {
  for (const point of pathFor(MAPS[mapId], from, { x, y }, fixture.flags)) await step(page, point.key);
}

const report = [];
try {
  await withBrowser(async (page, context) => {
    await context.addInitScript(({ key, record }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(record));
      Math.random = () => .99;
    }, { key: SAVE_KEY, record: fixture });
    await page.goto(baseUrl);
    await action(page, "Continue").tap();
    await worldMap(page, "westroad").waitFor();
    await waitForPoseSheet(page);
    await action(page, "Speak with Sela, bridgekeeper").tap();
    await page.locator('.dialog[data-portrait="sela"]').waitFor();
    const portrait = page.locator('.dialog-scene[data-npc-id="sela"] .dialog-portrait img');
    assert.ok(await imageMatchesPose(portrait, "sela"));
    await page.screenshot({ path: join(output, "sela-on-westroad.png") });
    await advanceDialog(page);

    await walk(page, "westroad", fixture, 16, 4);
    await step(page, "KeyD");
    await action(page, "Enter Autumn Sanctuary").tap();
    await worldMap(page, "autumn_sanctuary").waitFor();
    await page.screenshot({ path: join(output, "autumn-sanctuary.png") });
    await walk(page, "autumn_sanctuary", MAPS.autumn_sanctuary.spawn, 15, 9);
    await step(page, "KeyW");
    await action(page, "Inspect Sela").tap();
    await page.keyboard.press("Escape");
    assert.equal((await saved(page)).flags.sela_pledged, undefined);
    await action(page, "Inspect Sela").tap();
    await action(page, "Enter with Sela").tap();
    await advanceDialog(page);
    assert.equal((await saved(page)).flags.sela_pledged, true);

    await walk(page, "autumn_sanctuary", { x: 15, y: 9 }, 9, 4);
    await step(page, "KeyW");
    await action(page, "Enter Ashvale Manor").tap();
    await worldMap(page, "ashvale_manor").waitFor();
    await walk(page, "ashvale_manor", MAPS.ashvale_manor.spawn, 3, 4);
    await step(page, "KeyW");
    await page.screenshot({ path: join(output, "ashvale-west-room.png") });
    await action(page, "Inspect The west mirror").tap();
    await action(page, "Ask the mirror").tap();
    await page.locator(".dialog").getByText(/promise/i, { exact: false }).waitFor();
    await page.screenshot({ path: join(output, "ashvale-revelation.png") });
    await advanceDialog(page);
    const revealed = await saved(page);
    assert.equal(revealed.flags.manor_truth_revealed, true);
    assert.equal(revealed.chronicle.counters["discovery:ashvale_manor:manor_truth_revealed"], 1);

    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.close();
    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto(baseUrl);
    await action(offline, "Continue").tap();
    await worldMap(offline, "ashvale_manor").waitFor();
    const reopened = await saved(offline);
    assert.equal(reopened.flags.manor_truth_revealed, true);
    assert.equal(reopened.party[0].uid, fixture.party[0].uid);
    await action(offline, "Inspect The west mirror").tap();
    assert.equal(await action(offline, "Ask the mirror").count(), 0);
    await advanceDialog(offline);
    await walk(offline, "ashvale_manor", reopened, 7, 9);
    await step(offline, "KeyS");
    await action(offline, "Enter Autumn Sanctuary").tap();
    await worldMap(offline, "autumn_sanctuary").waitFor();
    const settled = await saved(offline);
    assert.equal(settled.chronicle.counters["discovery:ashvale_manor:manor_truth_revealed"], 1);
    await offline.screenshot({ path: join(output, "offline-retreat.png") });
    report.push({ browser: context.browser().version(), preparedQuietHeartClear: true,
      portraitLoaded: true, optionalPledge: true, mirrorRevelation: true, offlineResumeAndRetreat: true });
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    reducedMotion: "reduce", serviceWorkers: "allow" } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
console.log("[hollow-crown] Sela, optional pledge, Ashvale revelation, and offline retreat passed");
