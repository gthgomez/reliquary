/** Same-origin save upgrade and exact export on rollback, including a new map. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";

const previous = process.env.RELIQUARY_PREVIOUS_STATIC_ROOT ?? process.env.RELIQUARY_V5_STATIC_ROOT;
const previousVersion = Number(process.env.RELIQUARY_PREVIOUS_SAVE_VERSION ?? 5);
assert.ok(previous, "Set RELIQUARY_PREVIOUS_STATIC_ROOT to the previous probe-free artifact");
assert.ok([5, 6, 7].includes(previousVersion) && previousVersion < SAVE_VERSION, "Select an older supported save version");
const reedcrypt = previousVersion === 7;
const candidate = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const evidencePath = resolve(process.env.RELIQUARY_V6_EVIDENCE ?? `qa-evidence/save-v${previousVersion}-to-v${SAVE_VERSION}`);
await mkdir(evidencePath, { recursive: true });
let active = previous;
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => active });
const report = {};
try {
  await withBrowser(async (page) => {
    const action = (name) => page.getByRole("button", { name, exact: true });
    const saveBytes = () => page.evaluate(() => localStorage.getItem("reliquary.save.v3"));
    const checkpoint = async () => {
      await action("Menu").click();
      await action("Save").click();
      return JSON.parse(await saveBytes());
    };
    if (reedcrypt) {
      // The v7 fixture is an existing post-boss journey, saved afresh via v7's UI.
      const companion = makeBeast("elderbramble", 40, { nickname: "Willow", random: () => 0.5 });
      companion.training = { def: 28 };
      companion.ascension = "bulwark";
      await page.addInitScript((record) => {
        if (!localStorage.getItem("reliquary.save.v3")) localStorage.setItem("reliquary.save.v3", JSON.stringify(record));
      }, {
        version: 7, worldRevision: 5, playerName: "Rowan", mapId: "crownpool", x: 4, y: 16, dir: 3,
        gold: 183, playTime: 120, inventory: { relic_sigil: 1 }, party: [companion], box: [],
        flags: { starter: true, defeated_slime_king: true }, seen: { elderbramble: true }, caught: { elderbramble: true },
      });
      await page.goto(baseUrl);
      await action("Continue").click();
    } else {
      await page.goto(baseUrl);
      await action("Start").click();
      for (let i = 0; i < 3; i += 1) await page.locator(".dialog-next").click();
    }
    const legacy = await checkpoint();
    assert.equal(legacy.version, previousVersion);
    active = candidate;
    await page.reload();
    await action("Continue").click();
    const upgraded = await checkpoint();
    assert.equal(upgraded.version, SAVE_VERSION);
    assert.deepEqual([upgraded.worldRevision, upgraded.mapId, upgraded.x, upgraded.y, upgraded.gold],
      [legacy.worldRevision, legacy.mapId, legacy.x, legacy.y, legacy.gold]);
    assert.equal(upgraded.chronicle.version, 1);
    if (reedcrypt) {
      assert.deepEqual(upgraded.party, legacy.party);
      await action("Enter Reedcrypt Intake").click();
      await worldMap(page, "reedcrypt_intake").waitFor();
    } else {
      await page.keyboard.press("KeyA", { delay: 85 });
      await page.waitForTimeout(240);
    }
    const advanced = await checkpoint();
    if (reedcrypt) assert.equal(advanced.mapId, "reedcrypt_intake");
    else assert.ok(advanced.chronicle.counters.movement > 0);

    active = previous;
    await page.reload();
    const latest = await saveBytes();
    assert.equal(JSON.parse(latest).version, SAVE_VERSION);
    const [download] = await Promise.all([page.waitForEvent("download"), action("Export newer save").click()]);
    const exported = await readFile(await download.path(), "utf8");
    assert.equal(exported, latest);

    active = candidate;
    await page.reload();
    await action("Continue").click();
    const recovered = await checkpoint();
    assert.deepEqual([recovered.mapId, recovered.x, recovered.y, recovered.chronicle, recovered.party],
      [advanced.mapId, advanced.x, advanced.y, advanced.chronicle, advanced.party]);
    Object.assign(report, { previousVersion: legacy.version, upgraded: upgraded.version, recoveredMap: recovered.mapId,
      movement: recovered.chronicle.counters.movement,
      exactRollbackExportSha256: createHash("sha256").update(exported).digest("hex") });
  }, { context: { viewport: { width: 390, height: 844 }, acceptDownloads: true } });
} finally {
  server.close();
  await writeFile(join(evidencePath, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(`[save-migration] v${previousVersion} to v${SAVE_VERSION}, exact rollback export and roll-forward passed`);
