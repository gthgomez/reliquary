/** Measure the same-origin update from the preceding public release. */
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const previous = process.env.RELIQUARY_PREVIOUS_STATIC_ROOT;
assert.ok(previous, "Set RELIQUARY_PREVIOUS_STATIC_ROOT to the preceding public artifact");
const candidate = resolve(process.env.RELIQUARY_STATIC_ROOT ?? ".vercel/output/static");
const output = resolve(process.env.RELIQUARY_UPDATE_EVIDENCE ?? "qa-evidence/startup-release-update.json");
const expectedEntry = readFileSync(join(candidate, "index.html"), "utf8").match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
assert.ok(expectedEntry);
const saveKey = "reliquary.save.v3";
const readSave = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
let active = resolve(previous);
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => active });
try {
  await withBrowser(async (page, context) => {
    const requests = [];
    context.on("response", (response) => {
      const worker = response.request().serviceWorker();
      requests.push({ url: response.url(), status: response.status(), worker: Boolean(worker), at: performance.now() });
    });
    await page.goto(baseUrl);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    for (let i = 0; i < 3; i++) await page.locator(".dialog-next").click();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const prior = await readSave(page);
    assert.equal(prior.worldRevision, 5);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");

    active = candidate;
    const updateAt = performance.now();
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForFunction((entry) => document.querySelector('script[type="module"][src]')?.getAttribute("src") === entry,
      expectedEntry, { timeout: 45_000 });
    const reloadAt = performance.now();
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=home] .hud-place").waitFor();
    const resumedAt = performance.now();
    const resumed = await readSave(page);
    const progress = ({ mapId, x, y, flags, inventory, gold, worldRevision }) => ({ mapId, x, y, flags, inventory, gold, worldRevision });
    assert.deepEqual(progress(resumed), progress(prior));
    assert.equal(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), true);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify({
      candidateEntry: expectedEntry,
      updateToReloadMs: reloadAt - updateAt,
      offlineReloadToContinuedMs: resumedAt - reloadAt,
      resumed: progress(resumed),
      updateRequests: requests.filter(({ at }) => at >= updateAt).map(({ at, ...request }) => ({ ...request, ms: at - updateAt })),
    }, null, 2) + "\n");
  }, { context: { serviceWorkers: "allow", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
} finally {
  server.close();
}
console.log(`[startup-release-update] preceding production rollout and offline resume passed · ${output}`);
