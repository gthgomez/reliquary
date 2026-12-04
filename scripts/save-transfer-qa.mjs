/**
 * Save transfer journey: export a real run to a file, edit that file the way a
 * player moving between machines would, import it back through the game's own
 * Settings file picker and replacement confirmation, and check the run
 * survives a reload. Then check the refusals: an unreadable file, and a well-formed but impossible
 * record, must both leave the current run untouched.
 *
 * Usage: node scripts/save-transfer-qa.mjs <local-url> <evidence-directory>
 */
import { launchQaChrome, openLantern, openOfflineSettings } from "../tests/browser/helpers.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const url = process.argv[2] ?? "http://127.0.0.1:8083";
const output = process.argv[3];
if (!output || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("usage: node scripts/save-transfer-qa.mjs <local-url> <evidence-directory>");
mkdirSync(output, { recursive: true });

const report = { steps: [], failures: [] };
const check = (condition, message) => {
  report.steps.push(`${condition ? "ok" : "FAIL"} — ${message}`);
  if (!condition) report.failures.push(message);
};

const browser = await launchQaChrome("msedge");
report.browser = browser.version();
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => report.failures.push(`pageerror: ${String(error?.stack ?? error)}`));
  page.on("console", (message) => {
    if (message.type() === "error") report.failures.push(`console: ${message.text()}`);
  });
  const readSaveBytes = () => page.evaluate(() => localStorage.getItem("reliquary.save.v3"));
  const readSave = async () => JSON.parse(await readSaveBytes());
  const openSettings = () => openOfflineSettings(page);
  const backupSection = (settings) => settings.getByRole("region", { name: "Save & backup", exact: true });
  const selectBackup = async (settings, filename) => {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      backupSection(settings).getByRole("button", { name: "Import backup", exact: true }).click(),
    ]);
    await chooser.setFiles(filename);
  };
  const backToLantern = async (settings) => {
    await settings.getByRole("button", { name: "Back", exact: true }).click();
    return page.getByRole("dialog", { name: "Lantern", exact: true });
  };
  const lanternGold = async (openPanel) => {
    const lantern = openPanel ?? await openLantern(page);
    const text = await lantern.locator(".rq-lantern-purse").innerText();
    await lantern.getByRole("button", { name: "Close", exact: true }).click();
    return Number(text.replace(/\s+crowns$/i, ""));
  };
  const dismissDialogs = async (limit = 12) => {
    for (let i = 0; i < limit; i++) {
      if ((await page.locator(".dialog").count()) === 0) return;
      await page.locator(".dialog-next").click();
      await page.waitForTimeout(140);
    }
  };

  await page.goto(url, { waitUntil: "load" });
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator(".dialog-next").first().click();
  await dismissDialogs();
  // The browser-test shell exposes the asynchronous Web Locks result. Wait
  // for its single fresh tab to hold the writer before exercising Save.
  await page.waitForFunction(() =>
    !window.__reliquary?.canWriteSave || window.__reliquary.canWriteSave());

  // A run worth losing: save it, then hand it out as a file.
  await page.keyboard.press("KeyM");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const status = page.locator('[data-notice-kind="activity"]').getByRole("status");
  await status.waitFor();
  const visibleStatus = await status.innerText();
  const originalBytes = await readSaveBytes();
  const before = JSON.parse(originalBytes);
  report.firstSave = { visibleStatus, stored: !!before };
  if (!before) {
    await page.screenshot({ path: join(output, "0-save-failed.png") });
    throw new Error(`The first Save left no durable run. Visible status: ${visibleStatus}`);
  }
  check(true, "a run is stored before exporting");

  const settings = await openSettings();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    backupSection(settings).getByRole("button", { name: "Export backup", exact: true }).click(),
  ]);
  const exportedPath = resolve(join(output, download.suggestedFilename()));
  await download.saveAs(exportedPath);
  const exported = JSON.parse(readFileSync(exportedPath, "utf8"));
  check(
    /^reliquary-[a-z0-9-]+\.json$/.test(download.suggestedFilename()),
    `the exported file is named for the player (${download.suggestedFilename()})`,
  );
  check(
    exported.gold === before.gold && exported.party.length === before.party.length && exported.mapId === before.mapId,
    "the exported file matches the live run",
  );
  await page.screenshot({ path: join(output, "1-exported.png") });

  // Now the use case itself: a file a player brings from another machine. It
  // carries the run plus a companion the game has never seen under that name.
  const { makeBeast } = await import("../src/game/content.ts");
  const companion = makeBeast("emberkit", 6);
  companion.nickname = "Pactling";
  exported.gold = 777;
  exported.playerName = "Imported";
  exported.party = [companion];
  exported.flags = { ...(exported.flags ?? {}), imported_mark: true };
  const editedPath = resolve(join(output, "edited-transfer.json"));
  writeFileSync(editedPath, JSON.stringify(exported), "utf8");

  await selectBackup(settings, editedPath);
  const replacement = page.getByRole("dialog", { name: "Import backup", exact: true });
  await replacement.getByText(/Replace the current journey in this slot/).waitFor();
  check((await readSaveBytes()) === originalBytes, "opening the confirmation leaves the original save bytes intact");
  await page.screenshot({ path: join(output, "1a-import-confirmation.png") });
  await replacement.getByRole("button", { name: "Replace journey", exact: true }).click();
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("reliquary.save.v3"))?.playerName === "Imported");
  const imported = await readSave();
  check(imported?.playerName === "Imported", "the imported file replaced the run's name");
  check(imported?.gold === 777, "the imported file replaced the run's gold");
  check(imported?.flags?.imported_mark === true, "the imported file carried nested flag data");
  check(imported?.party?.[0]?.nickname === "Pactling", "the imported companion arrived with its name");
  const previousBackup = await page.evaluate(() => localStorage.getItem("reliquary.save.v3.bak"));
  check(previousBackup === originalBytes, "replacement preserves the exact previous save as the local backup");
  check((await lanternGold()) === 777, "Lantern shows the imported crowns");

  await page.keyboard.press("KeyM");
  await page.getByRole("button", { name: "Party", exact: true }).click();
  const partyText = await page.locator(".sheet").innerText();
  check(/Pactling/.test(partyText), "the imported companion is usable in the Party screen");
  await page.screenshot({ path: join(output, "2-imported.png") });
  await page.keyboard.press("Escape");

  // The reload must keep the imported run, not the old one.
  await page.reload({ waitUntil: "load" });
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: "Menu", exact: true }).waitFor();
  const reloadedBytes = await readSaveBytes();
  const afterReload = JSON.parse(reloadedBytes);
  check(
    afterReload?.playerName === "Imported" && afterReload?.gold === 777 && afterReload?.party?.[0]?.nickname === "Pactling",
    "the imported run survives a reload",
  );
  await page.screenshot({ path: join(output, "3-reloaded.png") });

  // Refusal one: not a save at all.
  const garbagePath = resolve(join(output, "not-a-save.json"));
  writeFileSync(garbagePath, "this is not a reliquary save", "utf8");
  const refusalSettings = await openSettings();
  await selectBackup(refusalSettings, garbagePath);
  await backupSection(refusalSettings).getByRole("status").filter({ hasText: /not a readable Reliquary record/ }).waitFor();
  check(true, "an unreadable file is refused with an explanation");
  check((await readSaveBytes()) === reloadedBytes, "unreadable data leaves the save bytes intact");
  await page.screenshot({ path: join(output, "4-refused.png") });
  check((await lanternGold(await backToLantern(refusalSettings))) === 777, "a refused import leaves the current crowns alone");

  // Refusal two: well-formed JSON that cannot be a real position.
  const offMapPath = resolve(join(output, "impossible.json"));
  writeFileSync(offMapPath, JSON.stringify({ ...exported, x: 9999, gold: 1234 }), "utf8");
  const offMapSettings = await openSettings();
  await selectBackup(offMapSettings, offMapPath);
  await backupSection(offMapSettings).getByRole("status").filter({ hasText: /not a readable Reliquary record/ }).waitFor();
  check((await readSaveBytes()) === reloadedBytes, "an impossible position leaves the save bytes intact");
  check((await lanternGold(await backToLantern(offMapSettings))) === 777, "an impossible-but-well-formed record is refused too");
  await page.screenshot({ path: join(output, "5-final.png") });
} catch (error) {
  report.failures.push(String(error?.stack ?? error));
} finally {
  await browser.close();
  writeFileSync(join(output, "save-transfer.json"), JSON.stringify(report, null, 2), "utf8");
}

console.log(JSON.stringify(report, null, 2));
process.exitCode = report.failures.length ? 1 : 0;
