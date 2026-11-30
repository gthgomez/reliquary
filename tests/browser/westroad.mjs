/** Ordinary-input journey through Cael's west-road rumor and the Hushed Gallery. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_WESTROAD_EVIDENCE ?? "qa-evidence/westroad";
const key = "reliquary.save.v3";
const save = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId: "ashenbarrow", x: 9, y: 14, dir: 0,
  gold: 100, playTime: 120, inventory: {},
  party: [makeBeast("elderbramble", 40, { nickname: "Willow", random: () => .5 })], box: [],
  flags: { starter: true, trial: true, ending_seen: true },
  seen: { elderbramble: true }, caught: { elderbramble: true },
};
const { server, baseUrl } = await startStaticServer();
const report = { checkpoints: [] };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const stored = (page) => page.evaluate((slot) => JSON.parse(localStorage.getItem(slot)), key);
let position = save;
async function readPosition(page) { position = await stored(page); return position; }
async function readProgress(page) { return stored(page); }
async function walk(page, mapId, x, y, exit) {
  assert.equal(position.mapId, mapId);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const route = pathFor(MAPS[mapId], position, { x, y }, position.flags);
    const warp = route.at(-1)?.warp ? route.pop() : undefined;
    const target = route.at(-1) ?? position;
    for (const step of route) {
      await page.locator(".game-canvas").focus();
      await page.keyboard.press(step.key, { delay: 80 });
      await page.waitForTimeout(200);
      position = { ...position, mapId, x: step.x, y: step.y };
    }
    if (position.x !== target.x || position.y !== target.y) continue;
    if (!warp) return;
    assert.ok(exit, "a warp target was requested");
    const link = MAPS[mapId].warps.find((item) => item.x === warp.x && item.y === warp.y);
    assert.ok(link && link.to === exit, `expected a warp to ${exit}`);
    await page.keyboard.down(warp.key);
    try { await worldMap(page, exit).waitFor({ timeout: 5000 }); }
    finally { await page.keyboard.up(warp.key); }
    position = { ...position, mapId: link.to, x: link.tx, y: link.ty };
    return;
  }
  throw new Error(`Could not reach ${mapId} ${x},${y}; at ${position.mapId} ${position.x},${position.y}`);
}
async function face(page, keyName) { await page.locator(".game-canvas").focus(); await page.keyboard.press(keyName, { delay: 80 }); }
async function readDialog(page, pattern) {
  const panel = page.locator(".dialog");
  await panel.waitFor();
  if (pattern) assert.match(await panel.innerText(), pattern);
  for (let i = 0; i < 4 && await panel.isVisible(); i += 1) {
    const next = panel.locator(".dialog-next");
    if (await next.count()) await next.tap(); else break;
  }
}
async function enterGallery(page) {
  await walk(page, "westroad", 14, 7);
  await face(page, "KeyD");
  await button(page, "Enter The Hushed Gallery").tap();
  await worldMap(page, "hollowmere_underway").waitFor();
  await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
  position = { ...position, mapId: "hollowmere_underway", ...MAPS.hollowmere_underway.spawn };
}
async function enterHeart(page) {
  await walk(page, "hollowmere_underway", 7, 5);
  await face(page, "KeyW");
  await button(page, "Enter The Quiet Heart").tap();
  await worldMap(page, "westroad_heart").waitFor();
  await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
  position = { ...position, mapId: "westroad_heart", ...MAPS.westroad_heart.spawn };
}
async function inspect(page, label) {
  const action = button(page, `Inspect ${label}`);
  try { await action.tap({ timeout: 3000 }); }
  catch (error) {
    console.log("interaction missing", label, await page.locator(".interaction-prompt").innerText().catch(() => "none"),
      await page.locator("button").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") || el.innerText)));
    throw error;
  }
}
async function callGuardian(page) {
  await walk(page, "westroad_heart", 6, 4);
  await face(page, "KeyW");
  await inspect(page, "Quiet Heart Guardian");
  await readDialog(page, /bell's note returns/);
  const controls = page.locator(".battle-controls");
  await controls.waitFor();
  for (let turn = 0; turn < 12; turn += 1) {
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.dataset.battlePhase));
    const phase = await controls.getAttribute("data-battle-phase");
    if (phase === "win") return stored(page);
    assert.equal(phase, "command");
    await button(page, "Strike").tap();
  }
  throw new Error("The west-road guardian did not finish.");
}

await mkdir(output, { recursive: true });
try {
  await withBrowser(async (page) => {
    const early = { ...save, mapId: "westroad", ...MAPS.westroad.spawn,
      flags: { starter: true, trial: true } };
    await page.addInitScript(({ key, save }) => { localStorage.setItem(key, JSON.stringify(save)); }, { key, save: early });
    await page.goto(baseUrl);
    await button(page, "Continue").tap();
    await worldMap(page, "westroad").waitFor();
    position = early;
    await walk(page, "westroad", 10, 6);
    await face(page, "KeyW");
    await button(page, "Speak with Sela, bridgekeeper").tap();
    const sela = page.getByRole("dialog", { name: "Sela, bridgekeeper", exact: true });
    await sela.locator("img").evaluate((image) => image.decode());
    await page.screenshot({ path: join(output, "sela-bridgekeeper.png"), animations: "disabled" });
    await readDialog(page, /This is an old road/);
    await enterGallery(page);
    await walk(page, "hollowmere_underway", 7, 5);
    await face(page, "KeyW");
    await inspect(page, "The Quiet Heart");
    await readDialog(page, /inner grate is still/);
    await walk(page, "hollowmere_underway", 4, 6);
    await face(page, "KeyW");
    await inspect(page, "Keeper's mark");
    await readDialog(page, /carving waits for a story from the end/);
    assert.equal((await stored(page)).flags.westroad_keeper_answered, undefined);
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce", isMobile: true, hasTouch: true } });
  report.checkpoints.push({ earlyWestroadIsSpoilerFree: true, chapterEndgameGateRejectsPuzzle: true });

  await withBrowser(async (page) => {
    await page.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
      localStorage.setItem("reliquary.battle-speed", "instant");
      Math.random = () => .99;
    }, { key, save });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(baseUrl);
    await button(page, "Continue").tap();
    await worldMap(page, "ashenbarrow").waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
    await readPosition(page);

    await walk(page, "ashenbarrow", 3, 14);
    await face(page, "KeyS");
    await button(page, "Enter Hollowmere Westroad").tap({ timeout: 3000 });
    await worldMap(page, "westroad").waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
    position = { ...position, mapId: "westroad", ...MAPS.westroad.spawn };
    const arrival = await readPosition(page);
    assert.equal(arrival.chronicle.counters["discovery:westroad:first-visit"], 1);
    await walk(page, "westroad", 10, 6);
    await face(page, "KeyW");
    await button(page, "Speak with Sela, bridgekeeper").tap();
    await readDialog(page, /Cael said the Crown was a rumor/);
    await enterGallery(page);
    await walk(page, "hollowmere_underway", 10, 6);
    await face(page, "KeyW");
    await inspect(page, "Traveler's mark");
    await readDialog(page, /keeper's note must come first/);
    assert.equal((await readProgress(page)).flags.westroad_traveler_answered, undefined, "wrong order does not advance the puzzle");

    await walk(page, "hollowmere_underway", 4, 6);
    await face(page, "KeyW");
    await inspect(page, "Keeper's mark");
    await button(page, "Name the keeper").tap();
    await readDialog(page, /steady note/);
    assert.equal((await readProgress(page)).flags.westroad_keeper_answered, true);
    await page.reload();
    await button(page, "Continue").tap();
    await worldMap(page, "hollowmere_underway").waitFor();
    await readPosition(page);
    assert.equal(position.flags.westroad_keeper_answered, true, "puzzle progress survives reload");

    await walk(page, "hollowmere_underway", 10, 6);
    await face(page, "KeyW");
    await inspect(page, "Traveler's mark");
    await button(page, "Name the traveler").tap();
    await readDialog(page, /second note joins/);
    await walk(page, "hollowmere_underway", 7, 3);
    await face(page, "KeyW");
    await inspect(page, "The one who stayed");
    await button(page, "Name the one who stayed").tap();
    await readDialog(page, /third note settles/);
    assert.equal((await readProgress(page)).flags.westroad_bell_answered, true);
    await enterHeart(page);

    const first = await callGuardian(page);
    assert.equal(first.version, SAVE_VERSION);
    assert.equal(first.flags.westroad_watch_first_win, true);
    assert.equal(first.inventory.relic_sigil, 1);
    assert.equal(first.gold, 155);
    await page.reload();
    await button(page, "Continue").tap();
    await worldMap(page, "westroad_heart").waitFor();
    const receipt = page.locator(".rq-progression-panel");
    if (await receipt.count()) await receipt.getByRole("button", { name: /^(Continue|Evolve later)$/ }).tap();
    await readPosition(page);
    const reopened = position;
    assert.equal(reopened.flags.westroad_watch_first_win, true);
    assert.equal(reopened.inventory.relic_sigil, 1);
    await walk(page, "westroad_heart", 6, 8);
    await face(page, "KeyS");
    await button(page, "Enter The Hushed Gallery").tap();
    await worldMap(page, "hollowmere_underway").waitFor();
    await page.locator(".location-arrival-banner").waitFor({ state: "hidden" });
    position = { ...position, mapId: "hollowmere_underway", ...MAPS.hollowmere_underway.spawn };
    await enterHeart(page);
    const repeat = await callGuardian(page);
    assert.equal(repeat.gold, 210);
    assert.equal(repeat.inventory.relic_sigil, 1, "repeat victory does not award the durable relic twice");
    assert.deepEqual(errors, []);
    report.checkpoints.push({ traveledFromAshenbarrow: true, wrongSequenceRejected: true, puzzleSurvivedReload: true,
      firstReward: [first.gold, first.inventory.relic_sigil], repeatReward: [repeat.gold, repeat.inventory.relic_sigil],
      saveVersion: repeat.version, noPageErrors: true });
    await page.screenshot({ path: join(output, "hushed-gallery.png"), animations: "disabled" });
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce", isMobile: true, hasTouch: true } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log("[westroad] ordinary-input travel, ordered marks, durable guardian reward and revisit passed");
