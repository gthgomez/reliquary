/** Exercise the shipped controls and downloaded files against an interrupted local save. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { journeyStorageKey } from "../../src/game/systems/journeys.ts";
import { enterBriarRoadBattle, launchQaChrome, startStaticServer } from "./helpers.mjs";

const output = process.env.RELIQUARY_SETTLEMENT_EVIDENCE ?? "qa-evidence/battle-settlement-recovery";
const control = (page, name) => page.getByRole("button", { name, exact: true });
const primary = (page) => page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

function startingSave(outcome) {
  const companion = makeBeast("emberkit", outcome === "defeat" ? 1 : 40, { random: () => .5 });
  if (outcome === "defeat") companion.hp = 1;
  return {
    version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
    mapId: "briar_road", x: 4, y: 22, dir: 2, gold: 200, playTime: 0,
    party: [companion], box: [], inventory: { relic_sigil: 2 },
    flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
    ...(outcome === "victory" ? { combatResearch: {
      schema: 1, reactions: [],
      matchups: Array.from({ length: 4000 }, (_, i) => ({
        defender: `historical_${String(i).padStart(4, "0")}`, technique: "strike", affinity: "ember",
        revision: "1:1111111111111111:1111111111111111:1111111111111111", n: 1, d: 1,
      })),
    } } : {}),
  };
}

async function exportRecovery(page) {
  const downloadEvent = page.waitForEvent("download");
  await control(page, "Export recovery").click();
  const file = await downloadEvent;
  assert.match(file.suggestedFilename(), /-unsaved-session\.json$/);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function importRecovery(browser, url, frozen) {
  const recipient = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await recipient.newPage();
    await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
      { key: SAVE_KEY, save: { ...startingSave("victory"), playerName: "Wren" } });
    await page.goto(url);
    await control(page, "Continue").last().click();
    await page.locator(".hud-menu").click();
    await control(page, "Settings").click();
    const chooserEvent = page.waitForEvent("filechooser");
    await control(page, "Import backup").click();
    const chooser = await chooserEvent;
    await chooser.setFiles({ name: "recovery.json", mimeType: "application/json", buffer: Buffer.from(frozen) });
    await control(page, "Replace journey").click();
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).playerName === "Rowan", SAVE_KEY);
    assert.deepEqual(JSON.parse(await primary(page)), JSON.parse(frozen));
  } finally {
    await recipient.close();
  }
}

async function play(browser, url, outcome) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
      localStorage.setItem("reliquary.battle-speed", "instant");
      Math.random = () => .01;
      const originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key && sessionStorage.getItem("qa-quota")) {
          throw new DOMException("Quota reached", "QuotaExceededError");
        }
        return originalSet.call(this, name, value);
      };
    }, { key: SAVE_KEY, save: startingSave(outcome) });
    await page.goto(url);
    await control(page, "Continue").last().click();
    await enterBriarRoadBattle(page);
    const before = await primary(page);
    await page.evaluate(() => sessionStorage.setItem("qa-quota", "1"));
    if (outcome === "fled") {
      await control(page, "Flee").click();
      await control(page, "Leave battle").click();
    } else if (outcome === "bound") {
      await control(page, "Bind").click();
      await page.getByRole("list", { name: "Binding sigils" }).getByRole("button").first().click();
    } else {
      await control(page, "Strike").click();
      if (outcome === "defeat") await page.getByRole("button", { name: /^Wake in / }).click();
    }
    const retry = control(page, "Retry save");
    await retry.waitFor();
    assert.equal(await primary(page), before);
    assert.equal(await page.locator(".battle-continue").isDisabled(), true);
    const frozen = await exportRecovery(page);
    if (outcome === "victory") assert.ok(Buffer.byteLength(frozen) > 512 * 1024, "the actual download crosses the former Settings limit");
    await writeFile(join(output, outcome + "-recovery.json"), frozen);
    const result = JSON.parse(frozen);
    if (outcome === "victory" || outcome === "bound") assert.equal(result.progressionReward?.outcome, outcome);
    if (outcome === "defeat") {
      assert.equal(result.mapId, "elderhall");
      assert.equal(result.gold, 170);
      assert.ok(result.party[0].hp > 1);
    }
    await page.screenshot({ path: join(output, outcome + "-recovery.png") });
    await retry.click();
    assert.equal(await exportRecovery(page), frozen);
    await page.evaluate(() => sessionStorage.removeItem("qa-quota"));
    if (outcome === "fled") {
      await control(page, "Continue for this session").click();
      await control(page, "Leave").click();
      await page.locator(".hud-menu").waitFor();
      assert.equal(await primary(page), before);
      await page.reload();
      await control(page, "Continue").last().click();
      await page.locator(".hud-menu").waitFor();
      assert.equal(await primary(page), before, "refresh resumes the last durable journey");
    } else {
      await retry.click();
      await retry.waitFor({ state: "hidden" });
      assert.equal(await primary(page), frozen);
      await page.reload();
      await control(page, "Continue").last().click();
      if (outcome === "defeat") await page.locator(".hud-menu").waitFor();
      else await page.locator(".rq-progression-panel").waitFor();
      assert.equal(await primary(page), frozen, "refresh replays the receipt without awarding it again");
    }
    assert.deepEqual(errors, []);
    await importRecovery(browser, url, frozen);
    return { outcome, bytes: Buffer.byteLength(frozen), predecessorSha256: digest(before), recoverySha256: digest(frozen) };
  } finally {
    await context.close();
  }
}

async function inactiveJourney(browser, url) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    const save = startingSave("fled");
    const newer = JSON.stringify({ ...save, version: SAVE_VERSION + 1 });
    const main = JSON.stringify({ ...save, playerName: "Main" });
    await page.goto(new URL("/game/manifest.json", url).href);
    await page.evaluate((rows) => rows.forEach(([key, raw]) => localStorage.setItem(key, raw)), [
      [SAVE_KEY, main], [journeyStorageKey("journey-2", SAVE_KEY), JSON.stringify(save)],
      [journeyStorageKey("journey-2", "reliquary.save.forward"), newer],
    ]);
    await page.goto(url);
    await control(page, "Journeys").click();
    await page.getByRole("radio", { name: /^Journey 2/ }).click();
    const download = page.waitForEvent("download");
    await control(page, "Export newer save").click();
    const chunks = [];
    for await (const chunk of await (await download).createReadStream()) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString("utf8"), newer);
    await control(page, "Continue Journey 2").click();
    await page.locator(".hud-menu").waitFor();
    assert.equal(await primary(page), main);
  } finally {
    await context.close();
  }
}

await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  const browser = await launchQaChrome();
  try {
    const receipts = [];
    for (const outcome of ["victory", "bound", "fled", "defeat"]) {
      receipts.push(await play(browser, baseUrl, outcome));
    }
    await inactiveJourney(browser, baseUrl);
    await writeFile(join(output, "journeys.json"), JSON.stringify(receipts, null, 2));
    console.log(JSON.stringify(receipts));
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
