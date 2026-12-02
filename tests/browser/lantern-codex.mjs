/** Real-engine acceptance coverage for the Reliquary field guide. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { makeBeast, SPECIES } from "../../src/game/content.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const output = resolve(process.env.RELIQUARY_CODEX_EVIDENCE ?? "qa-evidence/lantern-codex");
const sizes = [
  { label: "320x568", viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true },
  { label: "360x640", viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
  { label: "390x667", viewport: { width: 390, height: 667 }, isMobile: true, hasTouch: true },
  { label: "390x844", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { label: "412x915", viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true },
  { label: "640x320", viewport: { width: 640, height: 320 }, isMobile: true, hasTouch: true },
  { label: "844x390", viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  { label: "1280x800", viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
  { label: "1440x900", viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { label: "1920x1080", viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false },
];
const report = {
  browser: null,
  deviceQualification: "Chromium viewport emulation only; no physical device run",
  captures: [],
  performance: [],
  interactions: [],
  errors: [],
};

function fieldSave() {
  const emberkit = makeBeast("emberkit", 12, { random: () => 0.5 });
  emberkit.uid = "codex-fixture-emberkit";
  emberkit.nickname = "Cinder";
  const reserve = makeBeast("emberkit", 7, { random: () => 0.5 });
  reserve.uid = "codex-fixture-reserve";
  reserve.nickname = "Ash";
  return {
    version: SAVE_VERSION,
    worldRevision: 5,
    playerName: "Rowan",
    mapId: "home",
    x: 5,
    y: 6,
    dir: 2,
    gold: 321,
    playTime: 20,
    party: [emberkit],
    box: [reserve],
    inventory: { tonic: 3 },
    flags: { starter: true, observed_briar_seep: true },
    seen: { emberkit: true, dewslime: true },
    caught: { emberkit: true },
    habitats: { emberkit: ["Rowan’s Cottage"], dewslime: ["Briar Road"] },
    records: {
      emberkit: {
        smallestCm: 42.5,
        largestCm: 46.2,
        lightestKg: 5.1,
        heaviestKg: 6.8,
        boundCount: 1,
        defeatedCount: 2,
      },
    },
  };
}

function fullRosterSave() {
  const save = fieldSave();
  save.seen = Object.fromEntries(Object.keys(SPECIES).map((id) => [id, true]));
  save.caught = Object.fromEntries(Object.keys(SPECIES).map((id) => [id, true]));
  return save;
}

function noKnowledgeSave() {
  const save = fieldSave();
  return { ...save, party: [], box: [], seen: {}, caught: {}, habitats: {}, records: {}, flags: { starter: true } };
}

await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  for (const size of sizes) {
    await withBrowser(async (page, context) => {
      report.browser ??= context.browser()?.version();
      page.on("pageerror", (error) => report.errors.push(`${size.label}: ${error.message}`));
      await page.addInitScript((save) => {
        localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
      }, fieldSave());
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator('[data-world-map="home"]').waitFor();
      const extraScreens = ["320x568", "390x844", "1280x800"].includes(size.label);
      if (extraScreens) await page.screenshot({ path: join(output, `${size.label}-100-exploration.png`), animations: "disabled" });
      report.performance.push({
        viewport: size.label,
        ...(await page.evaluate(() => {
          const navigation = performance.getEntriesByType("navigation")[0];
          const paints = Object.fromEntries(performance.getEntriesByType("paint").map((entry) => [entry.name, entry.startTime]));
          return { domContentLoadedMs: navigation?.domContentLoadedEventEnd ?? null, paints };
        })),
      });

      const before = await page.evaluate(() => localStorage.getItem("reliquary.save.v3"));
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      const lantern = page.getByRole("dialog", { name: "Lantern", exact: true });
      await lantern.waitFor();
      if (extraScreens) await page.screenshot({ path: join(output, `${size.label}-100-lantern.png`), animations: "disabled" });
      const openCodex = lantern.getByRole("button", { name: "Reliquary", exact: true });
      await openCodex.click();
      const codex = page.getByRole("dialog", { name: "Reliquary", exact: true });
      await codex.waitFor();
      if (extraScreens) await page.screenshot({ path: join(output, `${size.label}-100-browse-default.png`), animations: "disabled" });

      const search = codex.getByRole("searchbox", { name: "Search known entries" });
      await search.fill("Dewslime");
      await codex.getByRole("button", { name: "Open Dewslime field entry", exact: true }).waitFor();
      assert.equal(await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).count(), 0,
        "search filters known entries without changing their record");
      await search.fill("");

      await codex.getByRole("button", { name: "Sighted", exact: true }).click();
      assert.equal(await codex.getByRole("button", { name: "Open Dewslime field entry", exact: true }).count(), 1);
      await codex.getByRole("button", { name: "Bound", exact: true }).click();
      assert.equal(await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).count(), 1);
      await codex.getByRole("button", { name: "Sealed", exact: true }).click();
      assert.equal(await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).count(), 0);
      await codex.getByRole("button", { name: "All", exact: true }).click();
      await codex.getByText("Filters & sort", { exact: true }).click();
      const sort = codex.getByRole("combobox", { name: "Sort Reliquary entries" });
      await sort.selectOption({ label: "Name" });
      const sealed = codex.getByRole("listitem", { name: /Uncatalogued entry #/ }).first();
      await sealed.waitFor();
      assert.equal(await sealed.getByRole("button").count(), 0, "sealed records cannot be opened");

      const collection = await page.screenshot({
        path: join(output, `${size.label}-100-filters-expanded.png`), animations: "disabled",
      });
      report.captures.push({ file: `${size.label}-100-filters-expanded.png`, bytes: collection.length });

      // The prepared save includes a bound specimen and a wild sighting. The
      // entry route is exercised through the accessible collection control.
      await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).click();
      const heading = codex.locator("[data-reliquary-entry-title]");
      await heading.waitFor();
      assert.equal((await heading.textContent()).trim(), "Emberkit");
      await codex.getByText("Bound Record", { exact: true }).waitFor();
      assert.equal(await codex.locator(".rq-stat-row").count(), 8, "bound record exposes all numeric base attributes");
      assert.deepEqual(await codex.locator(".rq-stat-key").allTextContents(),
        ["HP", "MP", "Attack", "Defense", "Magic", "Resistance", "Speed", "Luck"]);
      const stats = await codex.locator(".rq-stat-val").allTextContents();
      assert.equal(stats.length, 8);
      assert.deepEqual(stats, ["hp", "mp", "atk", "def", "mag", "res", "spd", "lck"]
        .map((key) => String(SPECIES.emberkit.base[key])), "codex values match the content source");
      const fieldProfile = codex.getByRole("heading", { name: "Habitats & Elemental Profile" }).locator("..");
      await fieldProfile.getByText("Recorded habitats: Rowan’s Cottage", { exact: true }).waitFor();
      assert.equal(await fieldProfile.getByText(/Weak to:/).count(), 0, "derived weaknesses removed in Art of the Pact");
      await codex.getByRole("tab", { name: "Combat Research", exact: true }).click();
      await codex.getByText(/Field notes are empty/i).waitFor();
      await codex.getByRole("tab", { name: "Overview", exact: true }).click();
      const personalRecords = codex.getByRole("heading", { name: "Physical Profile & Field Records" }).locator("..");
      await personalRecords.getByText(/Bound range:/).waitFor();
      await personalRecords.getByText(/Bound: 1 · Wild victories: 2/).waitFor();
      await codex.getByRole("button", { name: "Back to collection", exact: true }).waitFor();
      const detail = await page.screenshot({
        path: join(output, `${size.label}-100-entry.png`), animations: "disabled",
      });
      report.captures.push({ file: `${size.label}-100-entry.png`, bytes: detail.length });
      report.interactions.push({ viewport: size.label, knownSearch: true, sealedEntry: true, detail: true });

      await codex.getByRole("button", { name: "Back to collection", exact: true }).click();
      await codex.getByRole("button", { name: "Open Dewslime field entry", exact: true }).click();
      await codex.getByText("Field Sighting", { exact: true }).waitFor();
      await codex.getByText("Observed habitats: Briar Road", { exact: true }).waitFor();
      await codex.getByText("Briar Road · Stone Seep · Daylight", { exact: true }).waitFor();
      assert.equal(await codex.locator(".rq-stat-row").count(), 0, "a sighting cannot reveal bound-only statistics");
      if (extraScreens) await page.screenshot({ path: join(output, `${size.label}-100-sighting.png`), animations: "disabled" });
      await page.keyboard.press("Escape");
      await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await lantern.waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Menu", exact: true }).waitFor();
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      const lanternAgain = page.getByRole("dialog", { name: "Lantern", exact: true });
      await lanternAgain.getByRole("button", { name: "Party", exact: true }).click();
      const party = page.getByRole("dialog", { name: "Party", exact: true });
      await party.waitFor();
      const inspectCinder = page.getByRole("button", { name: /^Inspect Cinder,/ });
      await inspectCinder.waitFor();
      assert.match(await inspectCinder.getAttribute("aria-label"), /HP \d+ of \d+/,
        "party compact keeps readable numerical health");
      await inspectCinder.click();
      await page.getByRole("dialog", { name: "Cinder", exact: true }).getByRole("button", { name: "View in Reliquary", exact: true }).click();
      const deepLinked = page.getByRole("dialog", { name: "Reliquary", exact: true });
      await deepLinked.locator("[data-reliquary-entry-title]").getByText("Emberkit", { exact: true }).waitFor();
      if (size.label === "390x844") await page.screenshot({ path: join(output, "390x844-100-party-deep-link.png"), animations: "disabled" });
      await deepLinked.getByRole("button", { name: "Back to Cinder", exact: true }).click();
      await page.getByRole("dialog", { name: "Cinder", exact: true }).waitFor();

      await page.keyboard.press("Escape");
      await party.waitFor();
      assert.equal(await inspectCinder.evaluate((node) => node === document.activeElement), true,
        "Back restores the inspected active companion");
      assert.equal(await lanternAgain.getByRole("button", { name: "Storage", exact: true }).count(), 0);
      await party.getByRole("button", { name: "Storage", exact: true }).click();
      const storage = page.getByRole("dialog", { name: "Creature storage", exact: true });
      await storage.waitFor();
      const inspectAsh = page.getByRole("button", { name: "Inspect details for Ash", exact: true });
      await inspectAsh.waitFor();
      const storageSort = storage.getByRole("combobox", { name: "Sort stored creatures" });
      await storageSort.selectOption("name");
      await inspectAsh.focus();
      await page.keyboard.press("z");
      await page.getByRole("dialog", { name: "Ash", exact: true }).getByRole("button", { name: "View in Reliquary", exact: true }).click();
      const storageLink = page.getByRole("dialog", { name: "Reliquary", exact: true });
      await storageLink.getByRole("button", { name: "Back to Ash", exact: true }).click();
      await page.getByRole("dialog", { name: "Ash", exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await storage.waitFor();
      assert.equal(await storageSort.inputValue(), "name", "Storage keeps its sort on return from detail and Codex");
      assert.equal(await inspectAsh.evaluate((node) => node === document.activeElement), true,
        "Back restores the inspected stored companion");
      await page.keyboard.press("Escape");
      await party.waitFor();
      await page.keyboard.press("Escape");
      await lanternAgain.waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Menu", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("reliquary.save.v3")), before,
        "searching, sorting, and inspecting entries do not write to the save");

      if (size.label === "390x844") {
        await page.getByRole("button", { name: "Menu", exact: true }).tap();
        await lanternAgain.getByRole("button", { name: "Party", exact: true }).tap();
        await party.getByRole("button", { name: "Storage", exact: true }).tap();
        await page.screenshot({ path: join(output, "390x844-100-populated-storage.png"), animations: "disabled" });
        const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
        await storage.getByRole("button", { name: "Add Ash to party", exact: true }).press("Enter");
        assert.equal(await inspectAsh.evaluate((node) => node === document.activeElement), true, "Add follows the transferred UID");
        assert.equal((await saved()).party.at(-1).uid, "codex-fixture-reserve");
        await storage.getByRole("button", { name: "Store Ash", exact: true }).press("Enter");
        assert.equal(await inspectAsh.evaluate((node) => node === document.activeElement), true, "Store follows the transferred UID");
        assert.equal((await saved()).box.at(-1).uid, "codex-fixture-reserve");
        report.interactions.push({ viewport: size.label, transferFocus: true, transferSave: true });
      }
    }, { context: { ...size, reducedMotion: "reduce", serviceWorkers: "block" } });
  }
  // Deep list behavior, empty state and the complete roster get focused
  // coverage at the primary phone viewport.
  const phone = sizes.find(({ label }) => label === "390x844");
  if (phone) {
    await withBrowser(async (page, context) => {
      report.browser ??= context.browser()?.version();
      page.on("pageerror", (error) => report.errors.push("390x844 full roster: " + error.message));
      await page.addInitScript((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), fullRosterSave());
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator('[data-world-map="home"]').waitFor();
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("dialog", { name: "Lantern", exact: true }).getByRole("button", { name: "Reliquary", exact: true }).click();
      const codex = page.getByRole("dialog", { name: "Reliquary", exact: true });
      const roster = Object.values(SPECIES).sort((a, b) => a.collectionNumber - b.collectionNumber);
      assert.equal(await codex.locator(".reliq-grid [data-reliquary-species]").count(), roster.length,
        "the seeded complete roster is browseable");
      await page.screenshot({ path: join(output, "390x844-100-full-roster.png"), animations: "disabled" });

      await codex.locator(`[data-reliquary-species="${roster[0].id}"]`).click();
      await codex.locator("[data-reliquary-entry-title]").getByText(roster[0].name, { exact: true }).waitFor();
      await codex.getByRole("button", { name: `Next entry: ${roster[1].name}`, exact: true }).click();
      await codex.locator("[data-reliquary-entry-title]").getByText(roster[1].name, { exact: true }).waitFor();
      await codex.getByRole("button", { name: `Previous entry: ${roster[0].name}`, exact: true }).click();
      await codex.locator("[data-reliquary-entry-title]").getByText(roster[0].name, { exact: true }).waitFor();
      await codex.getByRole("button", { name: "Back to collection", exact: true }).click();

      const body = codex.locator(".overlay-panel-body");
      await body.evaluate((element) => { element.scrollTop = element.scrollHeight; });
      const last = roster.at(-1);
      const lastEntry = codex.locator(`[data-reliquary-species="${last.id}"]`);
      await lastEntry.scrollIntoViewIfNeeded();
      const scrollBeforeDetail = await body.evaluate((element) => element.scrollTop);
      await lastEntry.click();
      await codex.locator("[data-reliquary-entry-title]").getByText(last.name, { exact: true }).waitFor();
      await codex.getByRole("button", { name: "Back to collection", exact: true }).click();
      await page.waitForFunction((id) => document.activeElement?.getAttribute("data-reliquary-species") === id, last.id);
      const restoredScroll = await body.evaluate((element) => element.scrollTop);
      assert.ok(scrollBeforeDetail > 0 && restoredScroll >= scrollBeforeDetail - 2,
        `back to collection restores list position (${scrollBeforeDetail} → ${restoredScroll})`);
      await page.screenshot({ path: join(output, "390x844-100-restored-scroll-focus.png"), animations: "disabled" });
      report.interactions.push({ viewport: "390x844", fullRoster: roster.length, nextPrevious: true, restoredScroll, focusRestored: true });
    }, { context: { ...phone, reducedMotion: "reduce", serviceWorkers: "block" } });

    await withBrowser(async (page, context) => {
      report.browser ??= context.browser()?.version();
      page.on("pageerror", (error) => report.errors.push("390x844 no-known: " + error.message));
      await page.addInitScript((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), noKnowledgeSave());
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator('[data-world-map="home"]').waitFor();
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("dialog", { name: "Lantern", exact: true }).getByRole("button", { name: "Reliquary", exact: true }).click();
      const codex = page.getByRole("dialog", { name: "Reliquary", exact: true });
      await codex.getByText(/Discovered 0\//).waitFor();
      assert.equal(await codex.locator(".reliq-grid [data-reliquary-species]").count(), 0,
        "a clean record has no openable field entries");
      assert.ok(await codex.getByRole("listitem", { name: /Uncatalogued entry #/ }).count() > 0,
        "unseen collection slots remain anonymous");
      await codex.getByRole("button", { name: "All", exact: true }).click();
      await codex.getByRole("searchbox", { name: "Search known entries" }).fill("no matching creature name");
      await codex.getByText("No known entries match these filters.", { exact: true }).waitFor();
      await page.screenshot({ path: join(output, "390x844-100-no-known-empty.png"), animations: "disabled" });
      report.interactions.push({ viewport: "390x844", noKnown: true, noMatchState: true });
    }, { context: { ...phone, reducedMotion: "reduce", serviceWorkers: "block" } });
  }
  // Every requested layout gets a 200% root text check. Chromium emulation
  // only: this does not qualify physical device behavior.
  for (const size of sizes) {
    await withBrowser(async (page, context) => {
      report.browser ??= context.browser()?.version();
      page.on("pageerror", (error) => report.errors.push(`${size.label}@200: ${error.message}`));
      await page.addInitScript((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), fieldSave());
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator('[data-world-map="home"]').waitFor();
      const rootFontSize = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
      assert.ok(rootFontSize >= 32, `200% text scale should compute to at least 32px, saw ${rootFontSize}px`);
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("dialog", { name: "Lantern", exact: true }).getByRole("button", { name: "Reliquary", exact: true }).click();
      const codex = page.getByRole("dialog", { name: "Reliquary", exact: true });
      await codex.getByRole("button", { name: "Open Emberkit field entry", exact: true }).click();
      await codex.locator("[data-reliquary-entry-title]").waitFor();
      await page.screenshot({ path: join(output, `${size.label}-200-entry.png`), animations: "disabled" });
      const back = codex.getByRole("button", { name: "Back to collection", exact: true });
      await back.waitFor();
      const target = await measureTargetVisibility(back);
      assert.ok(target.fullyVisible && target.hitOk,
        `200% Back to collection target should be visible and hit-testable at ${size.label}: ${JSON.stringify(target)}`);
      report.interactions.push({ viewport: size.label, textScale: "200%", detail: true, backTarget: target });
    }, { context: { ...size, reducedMotion: "reduce", serviceWorkers: "block" }, textScale: 2 });
  }
} catch (error) {
  report.errors.push(String(error?.stack ?? error));
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}

assert.deepEqual(report.errors, [], `Reliquary Codex acceptance failed; evidence: ${output}`);
console.log(`[lantern-codex] ${report.interactions.length} viewport and text scale scenarios passed (emulated Chromium)`);
