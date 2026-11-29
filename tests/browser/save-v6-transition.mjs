/** Natural same-origin legacy save creation, current save upgrade and exact export on rollback. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { startStaticServer, withBrowser } from "./helpers.mjs";
import { SAVE_VERSION } from "../../src/game/save.ts";

const previous = process.env.RELIQUARY_PREVIOUS_STATIC_ROOT ?? process.env.RELIQUARY_V5_STATIC_ROOT;
const previousVersion = Number(process.env.RELIQUARY_PREVIOUS_SAVE_VERSION ?? 5);
assert.ok(previous, "Set RELIQUARY_PREVIOUS_STATIC_ROOT to the previous probe-free artifact");
assert.ok([5, 6].includes(previousVersion) && previousVersion < SAVE_VERSION, "Select an older supported save version");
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
    await page.goto(baseUrl);
    await action("Start").click();
    for (let i = 0; i < 3; i += 1) await page.locator(".dialog-next").click();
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
    await page.keyboard.press("KeyA", { delay: 85 });
    await page.waitForTimeout(240);
    const advanced = await checkpoint();
    assert.ok(advanced.chronicle.counters.movement > 0);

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
    assert.deepEqual([recovered.x, recovered.y, recovered.chronicle.counters.movement], [advanced.x, advanced.y, advanced.chronicle.counters.movement]);
    Object.assign(report, { previousVersion: legacy.version, upgraded: upgraded.version, movement: recovered.chronicle.counters.movement,
      exactRollbackExportSha256: createHash("sha256").update(exported).digest("hex") });
  }, { context: { viewport: { width: 390, height: 844 }, acceptDownloads: true } });
} finally {
  server.close();
  await writeFile(join(evidencePath, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(`[save-migration] v${previousVersion} to v${SAVE_VERSION}, exact rollback export and roll-forward passed`);
