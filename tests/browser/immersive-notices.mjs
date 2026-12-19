import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { createChronicleState } from "../../src/game/systems/chronicle.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const saveKey = "reliquary.save.v3";
const persistent = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
const menu = (page) => page.getByRole("button", { name: "Menu", exact: true });
const notice = (page, kind) => page.locator(`.app-status[data-notice-kind="${kind}"]`);
const timeout = { timeout: 8_000 };
const phone = { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } };

async function continueAt(page, url, fixture) {
  const save = {
    version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId: "home", x: 5, y: 6, dir: 2,
    gold: 321, playTime: 20, party: [makeBeast("emberkit", 12, { random: () => 0.5 })],
    box: [], inventory: { tonic: 3 }, flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
    ...fixture,
  };
  await page.goto(new URL("/game/manifest.json", url).href);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [saveKey, save]);
  await page.goto(url);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator(`[data-world-map="${save.mapId}"]`).waitFor();
}

test("the first trial presents both its Chronicle achievement and changed objective", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      // Prepared high-training companion and a Chronicle one quest short of its milestone.
      // The story battle, rewards, epilogue and notice presentation use ordinary controls.
      const lead = makeBeast("emberkit", 12, { random: () => 0.5 });
      lead.training = { atk: 2_000, def: 2_000, spd: 2_000 };
      const chronicle = createChronicleState();
      chronicle.counters.questComplete = 19;
      await page.addInitScript(() => { Math.random = () => 0.05; });
      await continueAt(page, baseUrl, { mapId: "warden_hall", x: 7, y: 5, dir: 3, party: [lead], chronicle });
      await page.getByRole("button", { name: "Speak with Warden Cael", exact: true }).tap();
      const begin = page.getByRole("button", { name: "Begin the trial", exact: true });
      for (let i = 0; i < 4 && !(await begin.isVisible()); i++) await page.locator(".dialog-next").tap();
      await begin.tap();
      const command = page.locator('.battle-controls[data-battle-phase="command"]');
      const foe = page.locator(".battle-status-card.foe .battle-status-name");
      for (let i = 0; i < 3; i++) {
        await command.waitFor();
        const previousFoe = await foe.textContent();
        await command.getByRole("button", { name: "Strike", exact: true }).tap();
        await page.waitForFunction((previous) => {
          const phase = document.querySelector(".battle-controls")?.getAttribute("data-battle-phase");
          return phase === "win" || (phase === "command" && document.querySelector(".battle-status-card.foe .battle-status-name")?.textContent !== previous);
        }, previousFoe, timeout);
      }
      await page.locator(".battle-controls").getByRole("button", { name: /^Continue$|Evolve later/ }).tap();
      for (let i = 0; i < 3; i++) await page.locator(".dialog-next").tap();
      await page.getByRole("button", { name: "Walk on", exact: true }).tap();
      const achievement = notice(page, "achievement").getByText("Chronicle unlocked A Person of Your Word.");
      await achievement.waitFor(timeout);
      await menu(page).tap();
      await page.getByRole("dialog", { name: "Lantern" }).waitFor();
      assert.equal(await achievement.count(), 0, "the Lantern owns presentation while open");
      await page.keyboard.press("Escape");
      await achievement.waitFor(timeout);
      await notice(page, "objective").getByText(/Objective updated.*Rest or travel beyond the ash/).waitFor(timeout);
      const saved = await persistent(page);
      assert.equal(saved.chronicle.counters.questComplete, 20);
      assert.equal(saved.inventory.thorn_sigil, 3);
      assert.equal(saved.inventory.greater_tonic, 2);
      await page.reload();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator(".location-arrival-banner").waitFor();
      await page.locator(".location-arrival-banner").waitFor({ state: "detached" });
      assert.equal(await achievement.count(), 0, "loading earned achievements does not replay them");
      assert.deepEqual((await persistent(page)).inventory, saved.inventory, "presentation leaves settlement unchanged");
    }, phone);
  } finally {
    server.close();
  }
});

test("a critical health notice remains eligible after a menu or background interruption", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      const lead = makeBeast("emberkit", 12, { random: () => 0.5 });
      lead.hp = 1;
      await continueAt(page, baseUrl, { party: [lead] });
      const health = notice(page, "health").getByText("Emberkit is low on HP.");
      await health.waitFor(timeout);
      await menu(page).tap();
      await page.getByRole("dialog", { name: "Lantern" }).waitFor();
      assert.equal(await health.count(), 0);
      await page.keyboard.press("Escape");
      await health.waitFor(timeout);
      await setBackgrounded(page, true);
      await health.waitFor({ state: "detached", ...timeout });
      await setBackgrounded(page, false);
      await health.waitFor(timeout);
      await health.waitFor({ state: "detached", ...timeout });
      await menu(page).tap();
      await page.keyboard.press("Escape");
      assert.equal(await health.count(), 0, "a fully presented episode stays acknowledged");
    }, phone);
  } finally {
    server.close();
  }
});

test("Lantern and Party expose reserve health without replaying when the lead changes", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      const party = [makeBeast("emberkit", 12), makeBeast("briarling", 12), makeBeast("dewslime", 12)];
      party[1].hp = 1;
      party[2].hp = 0;
      await continueAt(page, baseUrl, { party });
      const health = notice(page, "health");
      await health.getByText("1 companion has fainted. 1 companion is low on HP.").waitFor(timeout);
      await health.waitFor({ state: "detached", ...timeout });
      await menu(page).tap();
      const partyButton = page.getByRole("button", { name: "Party", exact: true });
      assert.equal(await partyButton.getAttribute("aria-description"), "3/4 active · 1 fainted · 1 low HP");
      await partyButton.tap();
      await page.getByRole("button", { name: /Inspect Dewslime.*Fainted/ }).waitFor();
      await page.getByRole("button", { name: /Inspect Briarling.*Low HP/ }).tap();
      await page.getByRole("button", { name: "Make Briarling lead" }).tap();
      await page.getByRole("button", { name: /Inspect Briarling.*Party lead.*Low HP/ }).waitFor();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await menu(page).waitFor();
      assert.equal(await health.count(), 0, "reordering the same injured companions is not a fresh episode");
    }, phone);
  } finally {
    server.close();
  }
});

async function blockDiscoverySave(page) {
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    window.rejectDiscoverySave = true;
    Storage.prototype.setItem = function (target, value) {
      if (window.rejectDiscoverySave && target === key) throw new DOMException("Fixture quota exhausted", "QuotaExceededError");
      write.call(this, target, value);
    };
  }, saveKey);
}

async function recoverInAshenbarrow(page, baseUrl) {
  await continueAt(page, baseUrl, { mapId: "ashenbarrow", x: 12, y: 13, dir: 3 });
  await blockDiscoverySave(page);
  await page.getByRole("button", { name: "Enter Cairn Vault", exact: true }).tap();
  await page.locator('[data-world-map="cairn_vault"]').waitFor();
  const warning = notice(page, "save");
  await warning.waitFor();
  await page.getByRole("button", { name: "South", exact: true }).tap();
  await page.locator('[data-world-map="ashenbarrow"]').waitFor(timeout);
  await page.evaluate(() => { window.rejectDiscoverySave = false; });
  await warning.getByRole("button", { name: "Retry save", exact: true }).tap();
  await warning.waitFor({ state: "detached", ...timeout });
  await page.locator('.location-arrival-banner, [data-notice-kind="discovery"]').waitFor(timeout);
  assert.equal(await page.locator('.location-arrival-banner[data-location="cairn_vault"]').count(), 0);
  const receipt = notice(page, "discovery").getByRole("status");
  await receipt.waitFor(timeout);
  assert.match(await receipt.textContent(), /Chronicle.*Location discovered.*Cairn Vault/);
  const saved = await persistent(page);
  assert.equal(saved.mapId, "ashenbarrow");
  assert.equal(saved.chronicle.counters["discovery:cairn_vault:location"], 1);
  return receipt;
}

test("a recovered discovery from a previous map keeps its receipt without replacing the current title", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      const receipt = await recoverInAshenbarrow(page, baseUrl);
      await receipt.waitFor({ state: "detached", ...timeout });
      await menu(page).tap();
      await page.keyboard.press("Escape");
      assert.equal(await receipt.count(), 0);
    }, phone);
  } finally {
    server.close();
  }
});

test("returning during a recovered discovery announces the vault only once", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      const receipt = await recoverInAshenbarrow(page, baseUrl);
      await page.getByRole("button", { name: "North", exact: true }).tap();
      await page.getByRole("button", { name: "Enter Cairn Vault", exact: true }).tap();
      await page.locator('[data-world-map="cairn_vault"]').waitFor(timeout);
      await receipt.waitFor({ state: "detached", ...timeout });
      const title = page.locator('.location-arrival-banner[data-location="cairn_vault"]');
      const discovery = title.filter({ hasText: "Location discovered" });
      await discovery.waitFor(timeout);
      const duration = await discovery.evaluate((element) => parseFloat(element.style.animationDuration)
        * (element.style.animationDuration.endsWith("ms") ? 1 : 1000));
      assert.ok(duration >= 3_000, "a delayed receipt must still give the arrival enough reading time");
      await discovery.waitFor({ state: "detached", ...timeout });
      assert.equal(await title.count(), 0, "the discovery already announced the current arrival");
      assert.equal((await persistent(page)).chronicle.counters["discovery:cairn_vault:location"], 1);
    }, phone);
  } finally {
    server.close();
  }
});

test("a sanctuary ceremony waits for save recovery and survives a Lantern interruption", async () => {
  const { server, baseUrl } = await startStaticServer();
  try {
    await withBrowser(async (page) => {
      await continueAt(page, baseUrl, { mapId: "ashenbarrow", x: 12, y: 13, dir: 3 });
      await blockDiscoverySave(page);
      await page.getByRole("button", { name: "Enter Cairn Vault", exact: true }).tap();
      await page.locator('[data-world-map="cairn_vault"]').waitFor();
      const warning = notice(page, "save");
      await warning.waitFor();
      const discovery = page.locator('.location-arrival-banner[data-location="cairn_vault"]').filter({ hasText: "Location discovered" });
      assert.equal(await discovery.count(), 0);
      assert.equal((await persistent(page)).mapId, "ashenbarrow");
      await page.evaluate(() => { window.rejectDiscoverySave = false; });
      await warning.getByRole("button", { name: "Retry save", exact: true }).tap();
      await discovery.waitFor(timeout);
      await menu(page).tap();
      await page.getByRole("dialog", { name: "Lantern" }).waitFor();
      assert.equal(await discovery.count(), 0);
      await page.keyboard.press("Escape");
      await discovery.waitFor(timeout);
      assert.equal((await persistent(page)).chronicle.counters["discovery:cairn_vault:location"], 1);
      await page.reload();
      await page.getByRole("button", { name: "Continue", exact: true }).tap();
      await page.locator('.location-arrival-banner[data-location="cairn_vault"]').waitFor();
      assert.equal(await discovery.count(), 0, "reload delivers an ordinary arrival without replaying discovery");
    }, phone);
  } finally {
    server.close();
  }
});

async function setBackgrounded(page, hidden) {
  await page.evaluate((next) => {
    Object.defineProperty(document, "visibilityState", { value: next ? "hidden" : "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
