// S01: real same-origin two-page writer authorization. One browser context
// shares the Web Locks manager and localStorage across both pages: page A
// takes the real save-writer lock, page B must be visibly denied and must not
// change any slot — through its own real UI — while A keeps working.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchQaChrome, openOfflineSettings, startStaticServer, waitForGameBoot } from "./helpers.mjs";

const SAVE_KEY = "reliquary.save.v3";
const SLOT_KEYS = [
  SAVE_KEY,
  "reliquary.save.v3.bak",
  "reliquary.save.forward",
  "reliquary.save.v2",
  "reliquary.save.v2.bak",
  "reliquary.save.v1",
  "reliquary.save.v1.bak",
];

const validSave = (gold) => ({
  version: 3,
  worldRevision: 1,
  playerName: "Rowan",
  mapId: "elderhall",
  x: 12,
  y: 14,
  dir: 0,
  gold,
  playTime: 0,
  party: [
    {
      uid: "btest1",
      speciesId: "emberkit",
      nickname: "Ember",
      level: 5,
      exp: 0,
      hp: 24,
      mp: 17,
      ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 },
      temperament: "fierce",
      skills: ["nip", "cinder"],
      status: null,
      statusTurns: 0,
    },
  ],
  box: [],
  inventory: { tonic: 1 },
  flags: { starter: true },
  seen: { emberkit: true },
  caught: { emberkit: true },
});

const slotsOf = (page) =>
  page.evaluate((keys) => {
    const out = {};
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
    return out;
  }, SLOT_KEYS);

async function bootToWorld(page, url) {
  await page.goto(url, { waitUntil: "load" });
  await waitForGameBoot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForSelector(".hud-menu", { timeout: 20_000 });
}

async function menuSave(page) {
  await page.click(".hud-menu");
  await page.waitForSelector(".overlay-panel");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForSelector(".hud-menu");
}

async function chooseBackup(page, settings, file, inputMode) {
  const button = settings.getByRole("button", { name: "Import backup", exact: true });
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    inputMode === "keyboard" ? button.press("Enter") : button.tap(),
  ]);
  await chooser.setFiles(file);
}

const { server, baseUrl } = await startStaticServer(0);
const work = mkdtempSync(join(tmpdir(), "reliquary-save-permission-"));
const importFile = join(work, "import-save.json");
writeFileSync(importFile, JSON.stringify(validSave(777)));

try {
  const browser = await launchQaChrome();
  try {
    const context = await browser.newContext({ serviceWorkers: "block", hasTouch: true, acceptDownloads: true });
    const pageA = await context.newPage();
    await pageA.setViewportSize({ width: 390, height: 844 });
    await pageA.goto(baseUrl, { waitUntil: "load" });
    await pageA.evaluate((value) => localStorage.setItem("reliquary.save.v3", JSON.stringify(value)), validSave(111));
    await bootToWorld(pageA, baseUrl);
    await menuSave(pageA);
    const baseline = await slotsOf(pageA);
    assert.ok(baseline[SAVE_KEY], "baseline primary exists");

    // Page B joins the same origin while A holds the real Web Lock.
    const pageB = await context.newPage();
    await pageB.setViewportSize({ width: 390, height: 844 });
    await bootToWorld(pageB, baseUrl);

    // B attempts an ordinary Save through its real UI: visibly denied, slots byte-identical.
    await pageB.click(".hud-menu");
    await pageB.waitForSelector(".overlay-panel");
    await pageB.getByRole("button", { name: "Save", exact: true }).click();
    const denied = pageB.locator('.app-status[data-notice-kind="save"]').getByRole("alert");
    await denied.waitFor();
    assert.match(await denied.innerText(), /This tab is read-only/, "B must be visibly denied after Save");
    await pageB.waitForSelector(".hud-menu");
    assert.deepEqual(await slotsOf(pageB), baseline, "denied Save changed no slot");

    // Settings makes the restriction visible; read-only export is still available.
    const readOnlySettings = await openOfflineSettings(pageB);
    const readOnlyBackups = readOnlySettings.getByRole("region", { name: "Save & backup" });
    assert.equal(await readOnlyBackups.getByRole("button", { name: "Import backup" }).isDisabled(), true);
    assert.match(await readOnlyBackups.getByRole("alert").innerText(), /This tab is read-only/);
    const [backup] = await Promise.all([
      pageB.waitForEvent("download"),
      readOnlyBackups.getByRole("button", { name: "Export backup" }).click(),
    ]);
    assert.equal(JSON.parse(readFileSync(await backup.path(), "utf8")).gold, 111);
    assert.deepEqual(await slotsOf(pageB), baseline, "read-only backup changed no slot");
    await readOnlySettings.getByRole("button", { name: "Back", exact: true }).click();
    assert.deepEqual(
      await pageB.evaluate(() => localStorage.getItem("reliquary.save.v3") && JSON.parse(localStorage.getItem("reliquary.save.v3")).gold),
      111,
      "B's durable gold is unchanged",
    );
    const lantern = pageB.getByRole("dialog", { name: "Lantern", exact: true });
    assert.equal(await lantern.locator(".rq-lantern-purse").innerText(), "111 crowns", "B's live purse is unchanged (imported state not applied)");
    await lantern.getByRole("button", { name: "Close", exact: true }).click();

    // A remains fully authorized: an ordinary save and a valid import work.
    await menuSave(pageA);
    const afterASave = await slotsOf(pageA);
    assert.notEqual(afterASave[SAVE_KEY], baseline[SAVE_KEY], "A's save still writes (playtime advances)");
    const settings = await openOfflineSettings(pageA);
    const sound = settings.getByRole("button", { name: /Game sound/ });
    await sound.press("Enter");
    assert.equal(await sound.getAttribute("aria-pressed"), "false");
    assert.equal(await pageA.evaluate(() => localStorage.getItem("reliquary-muted")), "1");
    const speed = settings.getByRole("combobox", { name: "Battle animation speed" });
    await speed.selectOption("fast");
    assert.equal(await pageA.evaluate(() => localStorage.getItem("reliquary.battle-speed")), "fast");

    let chooserCount = 0;
    pageA.on("filechooser", () => { chooserCount += 1; });
    await chooseBackup(pageA, settings, [], "keyboard");
    assert.deepEqual(await slotsOf(pageA), afterASave, "closing the picker changes no slot");

    await chooseBackup(pageA, settings, {
      name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("invalid"),
    }, "keyboard");
    await settings.getByText(/not a readable Reliquary record/).waitFor();
    assert.deepEqual(await slotsOf(pageA), afterASave, "invalid data changes no slot");

    const confirmation = pageA.getByRole("dialog", { name: "Import backup", exact: true });
    await chooseBackup(pageA, settings, importFile, "touch");
    await confirmation.waitFor();
    assert.match(await confirmation.innerText(), /Replace the current journey in this slot/);
    assert.deepEqual(await slotsOf(pageA), afterASave, "a readable file waits for confirmation before writing");
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).tap();
    await settings.waitFor();
    await pageA.waitForFunction(() => document.activeElement?.textContent === "Import backup");
    assert.deepEqual(await slotsOf(pageA), afterASave, "cancelled replacement changes no slot");

    await chooseBackup(pageA, settings, importFile, "keyboard");
    await confirmation.getByRole("button", { name: "Replace journey", exact: true }).click();
    // Deterministic barrier: the import can wait for required artwork.
    await pageA.waitForFunction(
      () => {
        const raw = localStorage.getItem("reliquary.save.v3");
        return raw ? JSON.parse(raw).gold === 777 : false;
      },
      null,
      { timeout: 10_000 },
    );
    const afterAImport = await slotsOf(pageA);
    assert.equal(JSON.parse(afterAImport[SAVE_KEY]).gold, 777, "A's import applies");
    assert.equal(JSON.parse(afterAImport["reliquary.save.v3.bak"]).gold, 111, "A's import rotates the prior run to backup exactly once");
    assert.equal(chooserCount, 4, "each keyboard or touch activation opens exactly one picker");
    const updatedSettings = await openOfflineSettings(pageA);
    assert.equal(await updatedSettings.getByRole("button", { name: /Game sound/ }).getAttribute("aria-pressed"), "false");
    assert.equal(await updatedSettings.getByRole("combobox", { name: "Battle animation speed" }).inputValue(), "fast");

    // Release/reload/reacquisition: A closes; B reloads and now holds the lock.
    await pageA.close();
    await pageB.reload({ waitUntil: "load" });
    await waitForGameBoot(pageB);
    await pageB.getByRole("button", { name: "Continue", exact: true }).click();
    await pageB.waitForSelector(".hud-menu", { timeout: 20_000 });
    await menuSave(pageB);
    const afterBSave = await slotsOf(pageB);
    assert.notEqual(afterBSave[SAVE_KEY], afterAImport[SAVE_KEY], "B saves after reacquiring the released lock");
    await context.close();

    // A browser can expose Web Locks and still reject acquisition. The game
    // must reach a visible read-only state without changing the durable save.
    for (const failure of ["rejection", "throw"]) {
      const blockedContext = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true });
      try {
        await blockedContext.addInitScript((mode) => {
          Object.defineProperty(navigator.locks, "request", {
            value: () => {
              const error = new DOMException("Test: save lock unavailable", "SecurityError");
              if (mode === "throw") throw error;
              return Promise.reject(error);
            },
          });
        }, failure);
        const page = await blockedContext.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(new URL("/game/manifest.json", baseUrl).href);
        await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [SAVE_KEY, afterBSave[SAVE_KEY]]);
        const before = await slotsOf(page);
        await bootToWorld(page, baseUrl);
        assert.deepEqual(errors, [], `lock ${failure} must not escape the app`);
        const notice = page.locator('.app-status[data-notice-kind="save"]').getByRole("alert");
        await notice.waitFor({ timeout: 5000 });
        assert.match(await notice.innerText(), /This tab is read-only/);
        await menuSave(page);
        const settings = await openOfflineSettings(page);
        assert.equal(await settings.getByRole("button", { name: "Import backup", exact: true }).isDisabled(), true);
        const [exported] = await Promise.all([
          page.waitForEvent("download"),
          settings.getByRole("button", { name: "Export backup", exact: true }).click(),
        ]);
        assert.equal(JSON.parse(readFileSync(await exported.path(), "utf8")).gold, 777);
        assert.deepEqual(await slotsOf(page), before, "rejected lock acquisition authorizes no save writes");
      } finally {
        await blockedContext.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log("[save-permission] writer contention and refused lock recovery passed");
} finally {
  server.close();
}
