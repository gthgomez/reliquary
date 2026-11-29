// Journey selection keeps the existing main run durable and requires an
// explicit empty slot before a fresh run can begin.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { measureTargetVisibility, startStaticServer, waitForGameBoot, withBrowser } from "./helpers.mjs";

const SAVE_KEY = "reliquary.save.v3";
const SECONDARY_KEY = "reliquary.journey.journey-2.save.v3";
const ACTIVE_JOURNEY_KEY = "reliquary.journey.active";

const chronicle = {
  version: 1,
  lineages: { emberkit: { defeats: 30, captures: 3, escapes: 2, sightings: 40, knowledge: 20 } },
  totals: { defeats: 30, captures: 3, escapes: 2, sightings: 40, knowledge: 20 },
  counters: { "skillUse:cinder": 22, movement: 87 },
  merchants: { glen: 4 },
  merchantItems: { "glen:tonic:purchase": 4 },
  displayTitle: "Wayfinder",
};
const oldRun = {
  version: 6,
  worldRevision: 1,
  playerName: "Maren",
  mapId: "elderhall",
  x: 12,
  y: 14,
  dir: 0,
  gold: 137,
  playTime: 65,
  party: [{
    uid: "btest1", speciesId: "emberkit", nickname: "Ember", level: 5, exp: 0,
    hp: 24, mp: 17,
    ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 },
    temperament: "fierce", skills: ["nip", "cinder"], status: null, statusTurns: 0,
  }],
  box: [], inventory: { tonic: 1 }, flags: { starter: true },
  seen: { emberkit: true }, caught: { emberkit: true }, chronicle,
};
const oldBytes = JSON.stringify(oldRun);

const localJourneyBytes = (page) => page.evaluate(({ primary, secondary, active }) => ({
  primary: localStorage.getItem(primary),
  backup: localStorage.getItem("reliquary.save.v3.bak"),
  secondary: localStorage.getItem(secondary),
  active: localStorage.getItem(active),
}), { primary: SAVE_KEY, secondary: SECONDARY_KEY, active: ACTIVE_JOURNEY_KEY });

const seedPrimary = async (page) => page.addInitScript(({ key, value }) => {
  if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  if (!localStorage.getItem("reliquary.journey.active")) localStorage.setItem("reliquary.journey.active", "main");
}, { key: SAVE_KEY, value: oldBytes });

const openJourneys = async (page) => {
  await page.getByRole("button", { name: "Journeys", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Journeys" });
  await dialog.waitFor({ state: "visible" });
  return dialog;
};

const saveFromMenu = async (page) => {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("dialog", { name: "Lantern" }).getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForSelector(".hud-menu", { timeout: 20_000 });
};

const { server, baseUrl } = await startStaticServer(0);
try {
  // Check the modal and action reachability at the requested 200% layouts.
  await withBrowser(async (page) => {
    await seedPrimary(page);
    await page.goto(baseUrl);
    await waitForGameBoot(page);
    assert.equal((await localJourneyBytes(page)).primary, oldBytes);
    for (const viewport of [{ width: 320, height: 568 }, { width: 640, height: 320 }]) {
      await page.setViewportSize(viewport);
      const dialog = await openJourneys(page);
      const continueButton = dialog.getByRole("button", { name: "Continue Main journey", exact: true });
      await continueButton.scrollIntoViewIfNeeded();
      assert.equal((await measureTargetVisibility(continueButton)).fullyVisible, true,
        `Continue remains visible at ${viewport.width}×${viewport.height} with 200% text`);
      if (process.env.RELIQUARY_TITLE_CAPTURE_DIR) {
        await mkdir(process.env.RELIQUARY_TITLE_CAPTURE_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.RELIQUARY_TITLE_CAPTURE_DIR, `journeys-${viewport.width}x${viewport.height}-action.png`) });
      }
      const back = dialog.getByRole("button", { name: "Back", exact: true });
      await back.scrollIntoViewIfNeeded();
      assert.equal((await measureTargetVisibility(back)).fullyVisible, true,
        `Back remains visible at ${viewport.width}×${viewport.height} with 200% text`);
      if (process.env.RELIQUARY_TITLE_CAPTURE_DIR) {
        await page.screenshot({ path: join(process.env.RELIQUARY_TITLE_CAPTURE_DIR, `journeys-${viewport.width}x${viewport.height}-initial.png`) });
      }
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".journey-dialog"));
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Journeys");
      assert.equal((await localJourneyBytes(page)).primary, oldBytes,
        "opening and cancelling the selector preserves the exact main save bytes");
    }
  }, { textScale: 2, context: { viewport: { width: 320, height: 568 } } });

  // Choose an empty slot, opt into carrying Chronicle, then verify primary
  // bytes remain identical through start, save and reload.
  await withBrowser(async (page) => {
    await seedPrimary(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl);
    await waitForGameBoot(page);
    const before = await localJourneyBytes(page);
    assert.equal(before.primary, oldBytes);
    assert.equal(before.secondary, null);

    const dialog = await openJourneys(page);
    const empty = dialog.getByRole("radio", { name: /Journey 2\. Empty slot/ });
    await empty.click();
    assert.equal(await empty.getAttribute("aria-checked"), "true", "the empty destination is explicitly selected");
    const carry = dialog.getByRole("checkbox", { name: /Carry Chronicle/ });
    await carry.check();
    const begin = dialog.getByRole("button", { name: "Begin Journey 2", exact: true });
    assert.equal((await measureTargetVisibility(begin)).fullyVisible, true, "the explicit fresh-start action is reachable");
    assert.equal((await localJourneyBytes(page)).primary, oldBytes,
      "selecting an empty slot and carrying Chronicle does not alter the source");
    await dialog.getByText("Seeded wildlife", { exact: true }).click();
    const seed = dialog.getByRole("textbox", { name: "Encounter seed" });
    await seed.fill("-1");
    assert.equal(await begin.isDisabled(), true, "invalid numeric seeds block a new seeded journey");
    await seed.fill("314159");
    await begin.click();
    await page.locator(".dialog").waitFor({ timeout: 20_000 });
    for (let i = 0; i < 8 && await page.locator(".dialog").count(); i += 1) {
      const next = page.locator(".dialog-next");
      if (!(await next.count())) break;
      await next.click();
      await page.waitForTimeout(80);
    }
    await page.waitForSelector(".hud-menu", { timeout: 20_000 });
    await saveFromMenu(page);

    const saved = await localJourneyBytes(page);
    assert.equal(saved.primary, oldBytes, "starting and saving the second journey leaves primary bytes unchanged");
    assert.equal(saved.backup, null, "the second journey does not rotate the primary backup");
    assert.equal(saved.active, "journey-2", "the selected journey becomes the remembered destination");
    assert.ok(saved.secondary, "the new journey writes only to its namespaced save key");
    const secondarySave = JSON.parse(saved.secondary);
    assert.equal(secondarySave.journeySeed, 314159, "the opt-in seed is saved to its destination");
    assert.equal(secondarySave.encounterSteps, 0, "no encounter draw occurs in the cottage");
    assert.equal(secondarySave.chronicle.displayTitle, "Wayfinder", "the selected Chronicle title carries over");
    assert.deepEqual(secondarySave.chronicle.lineages, chronicle.lineages, "earned lineage mastery carries over intact");
    assert.deepEqual(secondarySave.chronicle.counters, chronicle.counters, "Chronicle counters carry over intact");

    await page.reload({ waitUntil: "load" });
    await waitForGameBoot(page);
    assert.equal((await localJourneyBytes(page)).primary, oldBytes, "reload keeps the main save unchanged");
    const reloadedDialog = await openJourneys(page);
    const remembered = reloadedDialog.getByRole("radio", { name: /Journey 2/ });
    assert.equal(await remembered.getAttribute("aria-checked"), "true", "reload restores selected journey");
    await reloadedDialog.getByRole("button", { name: "Continue Journey 2", exact: true }).click();
    await page.waitForSelector(".hud-menu", { timeout: 20_000 });
    assert.equal((await localJourneyBytes(page)).primary, oldBytes, "continuing the second journey never changes primary bytes");
    assert.equal((await localJourneyBytes(page)).active, "journey-2");
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });

  console.log("[title-consent] journey selection, no-overwrite, Chronicle carry, and mobile layouts passed");
} finally {
  server.close();
}
