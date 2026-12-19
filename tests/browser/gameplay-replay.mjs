// Replay two disposable E17 checkpoints against a production web build.
// This runner does not depend on browser-test hooks or modify real profiles.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAPS } from "../../src/game/maps.ts";
import { inspectEmberkitDecision } from "../../scripts/gameplay-communication.mjs";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_REPLAY_OUTPUT ?? "qa-evidence/gameplay-replay";
await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const viewport = { width: 390, height: 844 };
const report = { viewport, villageSave: process.env.RELIQUARY_SKIP_VILLAGE_SAVE !== "1", fixtures: {}, observations: [], inputs: [], errors: [] };
const started = Date.now();
const check = (event) => report.observations.push({ ...event, failures: inspectEmberkitDecision(event) });
const screenshot = (page, label) => page.screenshot({ path: join(output, label + ".png") });
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));

async function tap(page, name) {
  report.inputs.push(name);
  await page.getByRole("button", { name, exact: true }).tap();
}
async function walk(page, map, from, target, bound) {
  for (const step of pathFor(MAPS[map], from, target, bound)) {
    report.inputs.push(step.key);
    await page.keyboard.press(step.key, { delay: 85 });
    await page.waitForTimeout(step.warp ? 800 : 220);
    if (await page.locator(".battle-controls").isVisible()) break;
  }
}

async function replay(label, run) {
  const raw = await readFile(new URL("./fixtures/e17-" + label + ".json", import.meta.url));
  const record = JSON.parse(raw);
  report.fixtures[label] = createHash("sha256").update(raw).digest("hex");
  await withBrowser(async (page, context) => {
    page.setDefaultTimeout(8000);
    report.chromium = context.browser().version();
    page.on("pageerror", (err) => report.errors.push(err.message));
    await page.goto(baseUrl);
    report.bundle = (await page.content()).match(/index-[\w-]+\.js/)?.[0];
    await page.evaluate((data) => localStorage.setItem("reliquary.save.v3", JSON.stringify(data)), record);
    await page.reload();
    await tap(page, "Continue");
    await worldMap(page, record.mapId).waitFor();
    await page.waitForTimeout(500);
    try {
      await run(page, record);
    } catch (err) {
      await screenshot(page, label + "-failed");
      throw err;
    }
  }, { context: { viewport, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
}

async function pact(page, record) {
  const station = MAPS.grove.objects.find((object) => object.sprite === "emberkit");
  const point = { x: station.x, y: station.y + 1 };
  await walk(page, "grove", record, point, false);
  await page.keyboard.press("KeyW", { delay: 220 });
  await page.keyboard.press("KeyZ");
  const next = page.locator(".dialog-next");
  await next.tap();
  await next.tap();
  await next.filter({ hasText: "Bind Emberkit" }).waitFor();
  await screenshot(page, "inspection");
  const buttons = await page.locator(".dialog-actions button:visible").allInnerTexts();
  check({ kind: "inspection", buttons });
  if (buttons.includes("Back")) {
    await tap(page, "Back");
    await page.getByText(/Cinder/).first().waitFor();
    await next.tap();
    assert.equal((await save(page)).party.length, 0);
  }
  await next.tap();
  await tap(page, "Yes");
  await page.getByRole("button", { name: /^Keep / }).tap();
  await next.tap();
  await next.filter({ hasText: "Close" }).waitFor();
  await page.waitForTimeout(400);
  const lesson = await page.locator(".dialog-content").evaluate((el) => ({
    clientHeight: el.clientHeight, scrollHeight: el.scrollHeight, message: el.innerText,
  }));
  assert.match(lesson.message, /weaken/i);
  check({ kind: "tutorial", ...lesson });
  await screenshot(page, "lesson");
  await next.tap();
  await worldMap(page, "grove").waitFor();
  const bound = await save(page);
  assert.equal(bound.party.length, 1);
  assert.equal(bound.gold, record.gold + 40);
  assert.equal(bound.inventory.common_sigil, record.inventory.common_sigil + 3);
  await page.locator(".hud-menu").tap();
  await tap(page, "Save");
  await page.waitForTimeout(120);
  await walk(page, "grove", point, { x: 15, y: 7 }, true);
  await worldMap(page, "elderhall").waitFor();
  if (report.villageSave) {
    await page.locator(".hud-menu").tap();
    await tap(page, "Save");
  }
  const notice = page.locator('[data-notice-kind="objective"]');
  await notice.waitFor({ timeout: 11000 });
  assert.ok(await worldMap(page, "elderhall").isVisible());
  check({ kind: "navigation", map: "elderhall", message: await notice.innerText() });
  await screenshot(page, "direction");
}

async function combat(page, record) {
  // Control the encounter and combat draws only after restoring the exact IVs.
  // Walk beyond the level-two verge for the established level-three Shade challenge.
  await page.evaluate(() => { Math.random = () => 0.99; });
  await walk(page, "briar_road", record, { x: 10, y: 18 }, true);
  await page.evaluate(() => { Math.random = () => 0.01; });
  await walk(page, "briar_road", { x: 10, y: 18 }, { x: 7, y: 18 }, true);
  const command = page.locator('[data-battle-phase="command"].battle-controls');
  for (const [turn, hp] of [25, 20, 14, 8].entries()) {
    await command.waitFor();
    const mine = await page.locator(".battler.me").innerText();
    const foe = await page.locator(".battler.foe").innerText();
    assert.ok(mine.split("\n").includes(hp + "/25") && foe.split("\n").includes(turn ? "2/17" : "17/17"));
    const remaining = Number(/DAZE\s*·\s*(\d+)/i.exec(mine)?.[1] ?? 0);
    assert.equal(remaining, [0, 2, 1, 0][turn]);
    // The original save and controlled draws define the expected interruptions.
    check({ kind: "combat", turn, hp, remaining, faltered: turn >= 2,
      message: await page.locator(".battle-log-text").innerText() });
    await screenshot(page, "turn-" + turn);
    await tap(page, "Strike");
  }
  const reward = page.locator(".rq-progression-panel");
  await reward.waitFor();
  assert.match(await reward.innerText(), /\b17 Crowns\b/);
  assert.match(await reward.innerText(), /\+49 EXP\b/);
  await reward.getByRole("button", { name: "Continue", exact: true }).tap();
  await worldMap(page, "briar_road").waitFor();
  const before = await save(page);
  await page.reload();
  await tap(page, "Continue");
  await worldMap(page, "briar_road").waitFor();
  await page.locator(".hud-menu").tap();
  await tap(page, "Save");
  await page.waitForTimeout(150);
  const after = await save(page);
  assert.ok(after.playTime > before.playTime);
  assert.deepEqual(after.party, before.party);
  assert.deepEqual(after.inventory, before.inventory);
  assert.equal(after.gold, record.gold + 17);
  assert.equal(after.party[0].uid, record.party[0].uid);
  // Level five earns floor(33 × 1.5) and recovers 5 HP after the last strike.
  assert.equal(after.party[0].exp, 49);
  assert.equal(after.party[0].hp, 13);
  report.result = { hp: after.party[0].hp, gold: after.gold, exp: after.party[0].exp };
}

try {
  await replay("briar", combat);
  await replay("grove", pact);
  assert.deepEqual(report.errors, []);
  report.routeComplete = true;
  const failures = report.observations.flatMap((event) => event.failures);
  report.passed = failures.length === 0;
  console.log({ output, failures });
  assert.deepEqual(failures, []);
} finally {
  server.close();
  report.elapsedMs = Date.now() - started;
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
