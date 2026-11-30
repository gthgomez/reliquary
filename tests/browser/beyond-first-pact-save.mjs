/** Same-origin qualification against both immutable standalone v9 builds. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const candidate = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const output = resolve(process.env.RELIQUARY_INTEGRATION_SAVE_EVIDENCE ?? "qa-evidence/beyond-first-pact-save");
const previews = {
  mirefen: process.env.RELIQUARY_V9_MIREFEN_ROOT,
  westroad: process.env.RELIQUARY_V9_WESTROAD_ROOT,
};
const combinedPreview = process.env.RELIQUARY_V10_STATIC_ROOT;
assert.ok(previews.mirefen && previews.westroad, "Set both v9 standalone static roots");
assert.ok(SAVE_VERSION > 9);

const founder = makeBeast("elderbramble", 27, { random: () => 0.5, nickname: "Willow" });
founder.training = { def: 28, res: 8 };
const lockwarden = makeBeast("lockwarden", 19, { random: () => 0.5, nickname: "Wick" });
lockwarden.evolutionHistory = ["lantern_skater"];
const base = {
  version: 9, worldRevision: WORLD_REVISION, playerName: "Rowan", dir: 1,
  gold: 167, playTime: 64, worldMinutes: 21 * 60, party: [founder], box: [],
  flags: { starter: true, ending_seen: true }, inventory: { tonic: 1 },
  seen: { elderbramble: true }, caught: { elderbramble: true },
};
const mirefen = {
  ...base, mapId: "mirefen", x: 13, y: 10, party: [founder, lockwarden],
  seen: { ...base.seen, lantern_skater: true, lockwarden: true },
  caught: { ...base.caught, lantern_skater: true, lockwarden: true },
  records: { lantern_skater: { boundCount: 1 } }, habitats: { lantern_skater: ["Mirefen"] },
};
const westroad = {
  ...base, mapId: "westroad_heart", x: 6, y: 8, inventory: { relic_sigil: 1, greater_tonic: 1 },
  flags: { ...base.flags, westroad_keeper_answered: true, westroad_traveler_answered: true,
    westroad_bell_answered: true, westroad_watch_first_win: true },
};
const button = (page, name) => page.getByRole("button", { name, exact: true });
const savedBytes = (page) => page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
const progress = ({ mapId, x, y, gold, party, box, inventory, flags, seen, caught, records, habitats, chronicle }) =>
  ({ mapId, x, y, gold, party, box, inventory, flags, seen, caught, records, habitats, chronicle });
async function seed(page, record) {
  await page.addInitScript(({ key, record }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(record));
  }, { key: SAVE_KEY, record });
}
async function resumeAndSave(page, mapId) {
  await button(page, "Continue").click();
  await worldMap(page, mapId).waitFor();
  await button(page, "Menu").click();
  await button(page, "Save").click();
  return JSON.parse(await savedBytes(page));
}

await mkdir(output, { recursive: true });
let active = candidate;
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => active });
const results = [];
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" };
try {
  for (const [origin, record] of Object.entries({ mirefen, westroad })) {
    active = resolve(previews[origin]);
    await withBrowser(async (page) => {
      await seed(page, record);
      await page.goto(baseUrl);
      const original = await resumeAndSave(page, record.mapId);
      assert.equal(original.version, 9);
      active = candidate;
      await page.reload();
      const upgraded = await resumeAndSave(page, record.mapId);
      assert.equal(upgraded.version, SAVE_VERSION);
      assert.deepEqual(progress(upgraded), progress(original));

      for (const [rollback, root] of Object.entries(previews)) {
        active = resolve(root);
        await page.reload();
        const received = await savedBytes(page);
        assert.equal(JSON.parse(received).version, SAVE_VERSION);
        const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Export newer save").click()]);
        const exported = await readFile(await download.path(), "utf8");
        assert.equal(exported, received);
        await page.screenshot({ path: join(output, `${origin}-rollback-to-${rollback}.png`) });
        active = candidate;
        await page.reload();
        assert.deepEqual(progress(await resumeAndSave(page, record.mapId)), progress(upgraded));
        results.push({ origin, rollback, mapId: record.mapId, exactExportSha256: createHash("sha256").update(exported).digest("hex") });
      }
    }, { context: { ...mobile, acceptDownloads: true } });
  }

  if (combinedPreview) {
    await withBrowser(async (page) => {
      const moth = makeBeast("bellmantle", 24, { random: () => 0.5 });
      await seed(page, { ...westroad, version: SAVE_VERSION, mapId: "ashvale_manor", x: 7, y: 9,
        party: [founder, lockwarden, moth], flags: { ...westroad.flags, sela_pledged: true, manor_truth_revealed: true } });
      await page.goto(baseUrl);
      const ashvale = await resumeAndSave(page, "ashvale_manor");
      active = resolve(combinedPreview);
      await page.reload();
      const received = await savedBytes(page);
      const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Export newer save").click()]);
      assert.equal(await readFile(await download.path(), "utf8"), received);
      active = candidate;
      await page.reload();
      assert.deepEqual(progress(await resumeAndSave(page, "ashvale_manor")), progress(ashvale));
      results.push({ origin: "ashvale", rollback: "v10", mapId: ashvale.mapId,
        exactExportSha256: createHash("sha256").update(received).digest("hex") });
    }, { context: { ...mobile, acceptDownloads: true } });
  }

  await withBrowser(async (page, context) => {
    await seed(page, { ...mirefen, ...westroad, version: SAVE_VERSION, party: mirefen.party,
      seen: mirefen.seen, caught: mirefen.caught, habitats: mirefen.habitats, records: mirefen.records });
    await page.goto(baseUrl);
    const saved = await resumeAndSave(page, westroad.mapId);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 30_000 });
    await page.close();
    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto(baseUrl);
    assert.deepEqual(progress(await resumeAndSave(offline, westroad.mapId)), progress(saved));
    await offline.screenshot({ path: join(output, "combined-offline-reopen.png") });
    results.push({ offline: true, mapId: saved.mapId, species: saved.party.map(({ speciesId }) => speciesId) });
  }, { context: { ...mobile, serviceWorkers: "allow" } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), `${JSON.stringify(results, null, 2)}\n`);
}
console.log(`[beyond-first-pact-save] v9 migration, ${results.length - 1} exact rollback exports, and cold offline reopen passed`);
