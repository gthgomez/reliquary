/** A released v8 browser exports the current Westroad save byte-for-byte and rolls forward. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const previous = process.env.RELIQUARY_V8_STATIC_ROOT;
assert.ok(previous, "Set RELIQUARY_V8_STATIC_ROOT to the preceding v8 review artifact.");
assert.ok(SAVE_VERSION > 8, "this test checks the rollback boundary from Westroad to v8");
const candidate = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const output = resolve(process.env.RELIQUARY_WESTROAD_ROLLBACK_EVIDENCE ?? "qa-evidence/westroad-save-rollback");
await mkdir(output, { recursive: true });
const key = "reliquary.save.v3";
let active = candidate;
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => active });
const report = {};
const save = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId: "westroad", x: 2, y: 7, dir: 0,
  gold: 156, playTime: 342, inventory: { relic_sigil: 1 },
  party: [makeBeast("elderbramble", 40, { nickname: "Willow", random: () => .5 })], box: [],
  flags: { starter: true, trial: true, ending_seen: true, westroad_keeper_answered: true,
    westroad_traveler_answered: true, westroad_bell_answered: true, westroad_watch_first_win: true },
  seen: { elderbramble: true }, caught: { elderbramble: true },
};
const button = (page, name) => page.getByRole("button", { name, exact: true });
const bytes = (page) => page.evaluate((slot) => localStorage.getItem(slot), key);
async function exportExact(page, label, expected) {
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, label).click()]);
  const contents = await readFile(await download.path());
  assert.deepEqual(contents, Buffer.from(expected));
  return createHash("sha256").update(contents).digest("hex");
}

try {
  await withBrowser(async (page) => {
    await page.addInitScript(({ key, save }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
    }, { key, save });
    await page.goto(baseUrl);
    await button(page, "Continue").click();
    await worldMap(page, "westroad").waitFor();
    active = resolve(previous);
    await page.reload();
    const older = button(page, "Export newer save");
    await older.waitFor();
    // The outgoing candidate can checkpoint play time on visibilitychange.
    // Preserve the exact durable bytes the older build actually encounters.
    const futureBytes = await bytes(page);
    assert.equal(JSON.parse(futureBytes).version, SAVE_VERSION);
    const digest = await exportExact(page, "Export newer save", futureBytes);
    assert.equal(await button(page, "Continue").count(), 0, "v8 cannot resume the new map");
    await page.screenshot({ path: join(output, "v8-forward-save.png"), animations: "disabled" });

    active = candidate;
    await page.reload();
    await button(page, "Continue").click();
    await worldMap(page, "westroad").waitFor();
    const resumed = JSON.parse((await bytes(page)) ?? "null");
    assert.equal(resumed.mapId, "westroad");
    assert.equal(resumed.version, SAVE_VERSION);
    assert.equal(resumed.flags.westroad_watch_first_win, true);
    assert.equal(resumed.inventory.relic_sigil, 1);
    report.v8RollbackExportSha256 = digest;
    report.rolledForwardMap = resumed.mapId;
    report.rewardPreserved = resumed.inventory.relic_sigil;
    await page.screenshot({ path: join(output, "westroad-resumed.png"), animations: "disabled" });
  }, { context: { viewport: { width: 390, height: 844 }, acceptDownloads: true } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(`[westroad-save-rollback] v${SAVE_VERSION} exact export from v8 and roll-forward passed`);
