/** Same-origin save upgrade and byte-exact recovery using two probe-free revision-5 builds. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const legacyRoot = process.env.RELIQUARY_V4_STATIC_ROOT;
assert.ok(legacyRoot, "Set RELIQUARY_V4_STATIC_ROOT to the preceding revision-5 production artifact.");
const currentRoot = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const output = resolve(process.env.RELIQUARY_TRANSITION_EVIDENCE ?? "qa-evidence/save-v5-transition");
await mkdir(output, { recursive: true });
const key = "reliquary.save.v3";
const archive = "reliquary.save.forward";
let activeRoot = resolve(legacyRoot);
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => activeRoot });
const report = { steps: [] };

const raw = (page, slot = key) => page.evaluate((id) => localStorage.getItem(id), slot);
const menu = (page) => page.getByRole("button", { name: "Menu", exact: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const resume = (page) => button(page, "Continue").click();
async function start(page) {
  await button(page, "Start").click();
  for (let i = 0; i < 3; i += 1) await page.locator(".dialog-next").click();
  await menu(page).waitFor();
}
async function save(page) {
  await menu(page).click();
  await button(page, "Save").click();
  const bytes = await raw(page);
  assert.ok(bytes);
  return JSON.parse(bytes);
}
async function download(page, label, bytes) {
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, label).click()]);
  const content = await readFile(await file.path());
  assert.deepEqual(content, Buffer.from(bytes));
  return createHash("sha256").update(content).digest("hex");
}

try {
  await withBrowser(async (page, context) => {
    report.browser = context.browser().version();
    await page.goto(baseUrl);
    await start(page);
    const legacy = await save(page);
    assert.deepEqual([legacy.version, legacy.worldRevision], [4, 5]);
    report.steps.push({ version: legacy.version, worldRevision: legacy.worldRevision, position: [legacy.mapId, legacy.x, legacy.y] });

    activeRoot = currentRoot;
    await page.reload();
    await resume(page);
    const first = await save(page);
    assert.deepEqual([first.version, first.worldRevision], [5, 5]);
    assert.deepEqual([first.mapId, first.x, first.y, first.gold], [legacy.mapId, legacy.x, legacy.y, legacy.gold]);
    await page.keyboard.press("ArrowLeft", { delay: 85 });
    await page.waitForTimeout(210);
    const advanced = await save(page);
    assert.notDeepEqual([advanced.x, advanced.y], [first.x, first.y]);
    report.steps.push({ version: advanced.version, worldRevision: advanced.worldRevision, position: [advanced.mapId, advanced.x, advanced.y] });

    activeRoot = resolve(legacyRoot);
    await page.reload();
    // The outgoing build may save play time on visibilitychange during reload.
    // Compare the exact durable bytes present when the older title offers export.
    const v5 = await raw(page);
    assert.ok(v5);
    const newest = JSON.parse(v5);
    assert.deepEqual([newest.version, newest.x, newest.y, newest.gold], [5, advanced.x, advanced.y, advanced.gold]);
    const exported = await download(page, "Export newer save", v5);
    assert.equal(await button(page, "Continue").count(), 0);
    await start(page);
    assert.equal((await save(page)).version, 4);
    assert.equal(await raw(page, archive), v5);
    report.steps.push({ rollbackVersion: 4, exported });

    activeRoot = currentRoot;
    await page.reload();
    assert.equal(await download(page, "Export archived save", v5), exported);
    await resume(page);
    await menu(page).click();
    await button(page, "Settings").click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Import backup").click()]);
    await chooser.setFiles({ name: "forward-save.json", mimeType: "application/json", buffer: Buffer.from(v5) });
    await button(page, "Replace journey").click();
    await page.waitForFunction(([slot, x, y]) => {
      const record = JSON.parse(localStorage.getItem(slot) ?? "null");
      return record?.version === 5 && record.x === x && record.y === y;
    }, [key, advanced.x, advanced.y]);
    const recovered = await save(page);
    assert.deepEqual([recovered.worldRevision, recovered.mapId, recovered.x, recovered.y, recovered.gold],
      [5, advanced.mapId, advanced.x, advanced.y, advanced.gold]);
    report.steps.push({ recoveredVersion: recovered.version, position: [recovered.mapId, recovered.x, recovered.y], archived: exported });
    await page.screenshot({ path: join(output, "recovered.png") });
  }, { context: { acceptDownloads: true, viewport: { width: 390, height: 844 }, hasTouch: true } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log("[save-v5-transition] v4 upgrade and byte-exact rollback recovery passed");
