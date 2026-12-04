import assert from "node:assert/strict";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { finishStarterPact } from "../../scripts/finish-starter-pact.mjs";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/save.ts";
import { BRAMBLE_APPEARANCES, BRAMBLE_LANTERN_VISIT, BRAMBLE_MEMORIES } from "../../src/game/world/bramble.ts";
import { BRAMBLE_ANIMATION } from "../../src/game/world/bramble-art.ts";
import { launchQaChrome, measureTargetVisibility, startStaticServer, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_BRAMBLE_EVIDENCE;
const videoOutput = process.env.RELIQUARY_BRAMBLE_VIDEO;
const lateSavePath = process.env.RELIQUARY_BRAMBLE_CHAPTER_SAVE;
const viewport = { width: 1100, height: 720 };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const appearance = (id) => BRAMBLE_APPEARANCES.find((entry) => entry.id === id);
const talk = (page) => page.getByRole("dialog", { name: "Bramble", exact: true });
const primary = (page) => page.locator(".dialog-next");
const menu = (page) => page.getByRole("button", { name: "Menu", exact: true });
const readSave = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const blockWild = () => { Math.random = () => 0.99; };

if (output) await mkdir(output, { recursive: true });
if (videoOutput) await mkdir(videoOutput, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
const report = { browser: browser.version(), cases: [], motion: {} };

async function shot(page, name) {
  if (!output) return;
  await page.evaluate(async () => {
    await Promise.all([...document.querySelectorAll(".dialog-portrait img")].map((image) => image.decode()));
    await Promise.all(document.getAnimations()
      .filter((animation) => animation.playState === "running" && animation.effect?.getTiming().iterations !== Infinity)
      .map((animation) => animation.finished.catch(() => {})));
  });
  await page.screenshot({ path: join(output, `${name}.png`) });
}

async function withCase(options, run) {
  const context = await browser.newContext({ serviceWorkers: "block", ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.addInitScript(blockWild);
    await page.addInitScript(({ width, height, columns }) => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      window.brambleCanvasSamples = [];
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
        if (this.canvas.classList.contains("game-canvas") && source instanceof HTMLImageElement) {
          const atlas = args.length === 8 && source.naturalWidth === width * columns && args[2] === width && args[3] === height;
          const still = args.length === 4 && source.naturalWidth === width && source.naturalHeight === height;
          if (atlas || still) {
            const [x, y] = atlas ? args.slice(4) : args;
            window.brambleCanvasSamples.push({ x, y, cell: atlas ? (args[0] / width) + columns * (args[1] / height) : -1, time: performance.now() });
            if (window.brambleCanvasSamples.length > 1200) window.brambleCanvasSamples.shift();
          }
        }
        return draw.call(this, source, ...args);
      };
    }, BRAMBLE_ANIMATION);
    await run(page);
    assert.deepEqual(errors, [], "no uncaught browser errors");
  } catch (error) {
    await shot(page, "failure");
    throw error;
  } finally {
    await context.close();
  }
  return page.video();
}

async function step(page, key) {
  await page.keyboard.press(key, { delay: 88 });
  await page.waitForTimeout(165);
}

async function walk(page, mapId, start, target, flags) {
  for (const point of pathFor(MAPS[mapId], start, target, flags)) await step(page, point.key);
}

async function saveLocation(page) {
  await menu(page).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await menu(page).waitFor();
  return readSave(page);
}

async function gotoNpc(page, npc, direction = "KeyW") {
  const from = await saveLocation(page);
  assert.equal(from.mapId, npc.mapId);
  const adjacent = {
    KeyW: { x: npc.x, y: npc.y + 1 },
    KeyA: { x: npc.x + 1, y: npc.y },
    KeyD: { x: npc.x - 1, y: npc.y },
  };
  await walk(page, npc.mapId, from, adjacent[direction], from.flags);
  await step(page, direction);
  const settled = await saveLocation(page);
  assert.deepEqual([settled.x, settled.y], [adjacent[direction].x, adjacent[direction].y], "NPC collision remains on the authored tile");
}

async function readAll(page, tap = false, checkLayout = false) {
  const lines = [];
  for (let n = 0; n < 10 && await primary(page).count(); n += 1) {
    if (checkLayout) await assertReadablePage(page);
    lines.push(await page.locator(".dialog-text").innerText());
    if (tap) await primary(page).tap();
    else await primary(page).click();
  }
  await page.locator(".dialog").waitFor({ state: "detached" });
  return lines;
}

async function portrait(page, key) {
  await talk(page).waitFor();
  assert.equal(await talk(page).locator(".dialog").getAttribute("data-portrait"), `bramble-${key}`);
  const size = await talk(page).locator("img").evaluate(async (image) => {
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  });
  assert.deepEqual(size, [240, 312], "dialogue decodes its full-resolution portrait");
}

async function assertReadablePage(page) {
  const layout = await talk(page).evaluate((dialog) => {
    const body = dialog.querySelector(".dialog-content");
    const paragraph = dialog.querySelector(".dialog-text");
    const region = body.getBoundingClientRect();
    const lineHeight = Number.parseFloat(getComputedStyle(paragraph).lineHeight);
    const first = paragraph.getBoundingClientRect();
    const lineVisible = Math.min(region.bottom, first.bottom) - Math.max(region.top, first.top) >= lineHeight - 1;
    body.scrollTop = body.scrollHeight;
    const endReachable = paragraph.getBoundingClientRect().bottom <= region.bottom + 1;
    body.scrollTop = 0;
    return { lineVisible, endReachable };
  });
  assert.deepEqual(layout, { lineVisible: true, endReachable: true }, "the speaker's text starts in view and can be read to the end");
}

async function clearSamples(page) {
  await page.evaluate(() => { window.brambleCanvasSamples.length = 0; });
}

async function sampleMotion(page, clipName) {
  const frames = [...new Set(BRAMBLE_ANIMATION.clips[clipName].frames.map(({ frame }) => frame))];
  await page.waitForFunction((cells) => new Set(window.brambleCanvasSamples.filter(({ cell }) => cells.includes(cell)).map(({ cell }) => cell)).size >= 3, frames);
  const samples = await page.evaluate((cells) => window.brambleCanvasSamples.filter(({ cell }) => cells.includes(cell)), frames);
  assert.equal(new Set(samples.map(({ x, y }) => `${x},${y}`)).size, 1, "Bramble's canvas pivot is stable while the camera is stationary");
  const intervals = samples.slice(1).map(({ time }, i) => time - samples[i].time).sort((a, b) => a - b);
  return { pivot: [samples[0].x, samples[0].y], distinctFrames: new Set(samples.map(({ cell }) => cell)).size,
    medianMs: intervals[Math.floor(intervals.length / 2)], p95Ms: intervals[Math.floor(intervals.length * .95)] };
}

async function loadExisting(page, save) {
  await page.goto(new URL("/game/manifest.json", baseUrl).href);
  await page.evaluate(([key, record]) => localStorage.setItem(key, JSON.stringify(record)), [SAVE_KEY, save]);
  await page.goto(baseUrl);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await worldMap(page, save.mapId).waitFor();
}

function existingSave(mapId, x, y, flags) {
  const companion = makeBeast("emberkit", 14, { random: () => 0.5 });
  return {
    version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan", mapId, x, y, dir: 3, gold: 221, playTime: 5,
    party: [companion], box: [], inventory: { tonic: 3 }, flags, seen: { emberkit: true }, caught: { emberkit: true },
    worldMinutes: 8 * 60,
  };
}

async function cross(page, target, destination) {
  const from = await saveLocation(page);
  await walk(page, from.mapId, from, target, from.flags);
  await worldMap(page, destination).waitFor();
}

async function crossInnDoor(page, objectId, destination) {
  const from = await saveLocation(page);
  const door = MAPS[from.mapId].objects.find(({ id }) => id === objectId);
  const x = door.x + door.interactZone.x;
  const y = door.y + door.interactZone.y;
  await walk(page, from.mapId, from, { x, y: y + 1 }, from.flags);
  await step(page, "KeyW");
  await worldMap(page, destination).waitFor();
}

try {
  const video = await withCase({ viewport, ...(videoOutput ? { recordVideo: { dir: videoOutput, size: viewport } } : {}) }, async (page) => {
    await page.goto(baseUrl);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await primary(page).waitFor();
    await readAll(page);
    await cross(page, { x: 5, y: 8 }, "elderhall");

    const npc = appearance("bramble_intro");
    const firstStop = await saveLocation(page);
    await walk(page, "elderhall", firstStop, { x: npc.x - 2, y: npc.y + 2 }, firstStop.flags);
    await clearSamples(page);
    const firstPivot = await sampleMotion(page, "dance");
    await shot(page, "01-quiet-lantern-dance");
    await gotoNpc(page, npc);
    await clearSamples(page);
    const secondPivot = await sampleMotion(page, "dance");
    assert.notDeepEqual(firstPivot.pivot, secondPivot.pivot, "the dance follows two distinct camera positions");

    await page.keyboard.press("KeyZ");
    await portrait(page, "cheerful");
    await shot(page, "02-desktop-meeting");
    await page.keyboard.press("Escape");
    assert.equal((await readSave(page)).flags.bramble_met, undefined, "interrupting the first page leaves meeting progress alone");
    await clearSamples(page);
    await sampleMotion(page, "dance");
    await page.keyboard.press("KeyZ");
    await readAll(page);
    assert.equal((await readSave(page)).flags.bramble_met, true);
    await clearSamples(page);
    await sampleMotion(page, "danceAlt");
    await clearSamples(page);
    await sampleMotion(page, "dance");
    report.motion.firstPivot = firstPivot;
    report.motion.secondPivot = secondPivot;
    report.cases.push("New game, keyboard encounter, cancellation, collision and resumed dancing at two camera positions");

    await crossInnDoor(page, "h_inn", "inn_in");
    await cross(page, MAPS.inn_in.warps[0], "elderhall");
    await gotoNpc(page, npc);
    await page.reload();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await worldMap(page, "elderhall").waitFor();
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    assert.ok((await readSave(page)).flags.bramble_met);
    await readAll(page);

    await cross(page, { x: 0, y: 10 }, "grove");
    const grove = await saveLocation(page);
    const station = MAPS.grove.objects.find(({ sprite }) => sprite === "emberkit");
    await walk(page, "grove", grove, { x: station.x, y: station.y + 1 }, grove.flags);
    await step(page, "KeyW");
    await page.keyboard.press("KeyZ");
    await finishStarterPact(page);
    await cross(page, { x: 15, y: 7 }, "elderhall");
    await cross(page, { x: 10, y: 0 }, "briar_road");
    await gotoNpc(page, appearance("bramble_act2"));
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    await shot(page, "03-briar-road-recognition");
    const recognized = (await readAll(page)).join(" ");
    assert.match(recognized, /Quiet Lantern/i, "Bramble refers to the shared Elderhall meeting");
    assert.doesNotMatch(recognized, /I(?:'|’)m Bramble/i, "a familiar face does not need his first introduction");
    assert.ok((await readSave(page)).flags.bramble_act2);
    report.cases.push("Quiet Lantern round trip and reload, natural Binding Grove pact, Briar Road recognition");
  });
  if (video && videoOutput) await rename(await video.path(), join(videoOutput, "bramble-natural-journey.webm"));

  await withCase({ ...phone, reducedMotion: "reduce" }, async (page) => {
    const npc = appearance("bramble_act2");
    await loadExisting(page, existingSave("briar_road", npc.x, npc.y + 1, { starter: true }));
    await page.getByRole("button", { name: "North", exact: true }).tap();
    const speak = page.getByRole("button", { name: "Speak with Bramble", exact: true });
    await speak.tap();
    await talk(page).waitFor();
    const lines = [];
    for (let n = 0; n < 8 && await primary(page).count(); n += 1) {
      assert.ok((await measureTargetVisibility(primary(page))).hitOk, "dialogue action is tappable");
      lines.push(await talk(page).locator(".dialog-text").innerText());
      if (n === 0) await shot(page, "04-phone-skipped-introduction");
      await primary(page).tap();
    }
    assert.match(lines.join(" "), /I(?:'|’)m Bramble/i, "the road dialogue introduces him if Elderhall was skipped");
    assert.equal((await readSave(page)).flags.bramble_met, true);
    await clearSamples(page);
    await page.waitForFunction(() => window.brambleCanvasSamples.length >= 12);
    assert.deepEqual(await page.evaluate(() => [...new Set(window.brambleCanvasSamples.map(({ cell }) => cell))]), [-1], "reduced motion draws only the static art");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await clearSamples(page);
    await sampleMotion(page, "danceAlt");
    await page.setViewportSize({ width: 568, height: 320 });
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    await speak.tap();
    await talk(page).waitFor();
    assert.ok((await measureTargetVisibility(primary(page))).hitOk, "landscape enlarged-text action remains tappable");
    await assertReadablePage(page);
    await shot(page, "05-landscape-200-percent");
    await readAll(page, true, true);
    await page.setViewportSize({ width: 320, height: 568 });
    await speak.tap();
    await talk(page).waitFor();
    await assertReadablePage(page);
    assert.ok((await measureTargetVisibility(primary(page))).hitOk, "narrow portrait enlarged-text action remains tappable");
    await shot(page, "05b-narrow-portrait-200-percent");
    await readAll(page, true, true);
    report.cases.push("Pre-Bramble save, skipped introduction, touch input, live motion preference and enlarged landscape dialogue");
  });

  await withCase({ viewport }, async (page) => {
    await page.route("**/bramble-atlas.png*", (route) => route.abort());
    const npc = appearance("bramble_intro");
    const missingAtlas = page.waitForEvent("requestfailed", { predicate: (request) => request.url().includes("bramble-atlas.png") });
    await loadExisting(page, existingSave("elderhall", npc.x, npc.y + 1, {}));
    await missingAtlas;
    await page.waitForFunction(() => window.brambleCanvasSamples.some(({ cell }) => cell === -1));
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    await readAll(page);
    assert.equal((await readSave(page)).flags.bramble_met, true);
    report.cases.push("An unavailable atlas leaves the static sprite and conversation available");
  });

  await withCase({ viewport }, async (page) => {
    const npc = appearance("bramble_act3");
    const chapterSave = lateSavePath
      ? JSON.parse(await readFile(lateSavePath, "utf8"))
      : existingSave("thornkeep", npc.x, npc.y + 1, { starter: true, trial: true, ending: true, ending_seen: true });
    await loadExisting(page, chapterSave);
    await gotoNpc(page, npc);
    await page.keyboard.press("KeyZ");
    await portrait(page, "surprised");
    assert.match((await readAll(page)).join(" "), /Thorn Mark/i);
    await clearSamples(page);
    await sampleMotion(page, "celebrate");
    await shot(page, "06-thorn-mark-celebration");
    assert.equal((await readSave(page)).flags.bramble_act3, true);

    await crossInnDoor(page, "k_inn", "keep_inn");
    assert.ok((await readSave(page)).flags.bramble_left_keep);
    await gotoNpc(page, appearance("bramble_act4"));
    await page.keyboard.press("KeyZ");
    await portrait(page, "concerned");
    await shot(page, "07-thornkeep-inn");
    await readAll(page);
    await cross(page, MAPS.keep_inn.warps[0], "thornkeep");
    assert.ok((await readSave(page)).flags.bramble_left_inn);

    for (const [from, to] of [["thornkeep", "wildwood"], ["wildwood", "briar_road"], ["briar_road", "elderhall"]]) {
      await cross(page, MAPS[from].warps.find((warp) => warp.to === to), to);
    }
    await gotoNpc(page, appearance("bramble_act5"));
    const before = await readSave(page);
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    const choice = talk(page).getByRole("button", { name: "Keep page", exact: true });
    for (let n = 0; n < 8 && !await choice.count(); n += 1) await primary(page).click();
    await choice.waitFor();
    await page.keyboard.press("Escape");
    await talk(page).waitFor({ state: "detached" });
    const { id, mapId, title } = BRAMBLE_MEMORIES[0];
    const key = `discovery:${mapId}:${id}`;
    assert.equal((await readSave(page)).chronicle.counters[key], undefined, "declining does not settle a memory");

    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    for (let n = 0; n < 8 && !await choice.count(); n += 1) await primary(page).click();
    await choice.click();
    await talk(page).getByRole("button", { name: "Remember", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await talk(page).waitFor({ state: "detached" });
    assert.equal((await readSave(page)).chronicle.counters[key], undefined, "interrupting the final confirmation leaves the memory unclaimed");

    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    await readAll(page);
    const after = await readSave(page);
    assert.equal(after.chronicle.counters[key], 1);
    assert.equal(after.gold, before.gold);
    assert.deepEqual(after.inventory, before.inventory);
    assert.deepEqual(after.party, before.party);
    await page.reload();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await worldMap(page, "elderhall").waitFor();
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    assert.match(await talk(page).innerText(), /Chronicle/i);
    await readAll(page);
    assert.equal((await readSave(page)).chronicle.counters[key], 1, "repeat and reload cannot award the memory twice");

    await menu(page).click();
    await page.getByRole("button", { name: "Chronicle", exact: true }).click();
    await page.getByText(title, { exact: true }).waitFor();
    await shot(page, "08-shared-memory");
    report.cases.push(`Thorn Mark celebration, ordinary inn and road travel, optional memory decline/retry, reload and Chronicle (${lateSavePath ? "played Chapter One save" : "legacy-shaped chapter-clear save"})`);
  });

  await withCase({ ...phone, reducedMotion: "reduce" }, async (page) => {
    const outdoor = appearance("bramble_act5");
    const indoor = BRAMBLE_LANTERN_VISIT;
    await loadExisting(page, existingSave(outdoor.mapId, outdoor.x, outdoor.y + 1, {
      starter: true, trial: true, ending: true, ending_seen: true,
      bramble_left_keep: true, bramble_left_inn: true, bramble_complete: true,
    }));
    await page.keyboard.press("KeyZ");
    await talk(page).waitFor();
    const pageOffer = talk(page).getByRole("button", { name: "Keep page", exact: true });
    const lines = [];
    for (let n = 0; n < 8 && !await pageOffer.count(); n += 1) {
      lines.push(await talk(page).locator(".dialog-text").innerText());
      await primary(page).click();
    }
    lines.push(await talk(page).locator(".dialog-text").innerText());
    assert.match(lines.join(" "), /After dusk I sit by Cald's hearth/i);
    await page.keyboard.press("Escape");
    await crossInnDoor(page, "h_inn", "inn_in");
    const speak = page.getByRole("button", { name: "Speak with Bramble", exact: true });
    const entrance = await saveLocation(page);
    await walk(page, indoor.mapId, entrance, { x: indoor.x, y: indoor.y + 1 }, entrance.flags);
    await clearSamples(page);
    await page.waitForTimeout(300);
    assert.equal(await speak.count(), 0, "Bramble remains outside during the day");
    assert.equal(await page.evaluate(() => window.brambleCanvasSamples.length), 0);

    const from = await saveLocation(page);
    await walk(page, indoor.mapId, from, { x: 4, y: 5 }, from.flags);
    await step(page, "KeyW");
    await page.keyboard.press("KeyZ");
    await page.getByRole("dialog", { name: "Innmother Cald", exact: true }).getByText(/Bramble sits by the hearth after dusk/).waitFor();
    await page.getByRole("button", { name: "Rest for 15 crowns", exact: true }).tap();
    await primary(page).tap();
    await step(page, "KeyS");
    await gotoNpc(page, indoor);
    await speak.tap();
    await portrait(page, "heartfelt");
    assert.match(await talk(page).locator(".dialog-text").innerText(), /Cald/);
    const verseOffer = talk(page).getByRole("button", { name: "Keep verse", exact: true });
    for (let n = 0; n < 8 && !await verseOffer.count(); n += 1) await primary(page).tap();
    await verseOffer.tap();
    await talk(page).getByRole("button", { name: "Remember", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await talk(page).waitFor({ state: "detached" });
    const { id, mapId, title } = BRAMBLE_MEMORIES[1];
    const memoryKey = `discovery:${mapId}:${id}`;
    assert.equal((await readSave(page)).chronicle.counters[memoryKey], undefined);

    await page.setViewportSize({ width: 568, height: 320 });
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    await speak.tap();
    await talk(page).waitFor();
    assert.ok((await measureTargetVisibility(primary(page))).hitOk);
    await assertReadablePage(page);
    await shot(page, "09-cald-and-bramble-200-percent");
    await readAll(page, true, true);
    const remembered = await readSave(page);
    assert.equal(remembered.chronicle.counters[memoryKey], 1);
    assert.equal(remembered.chronicle.counters["discovery:elderhall:bramble_songbook"], undefined,
      "the second verse does not require claiming the original page");
    assert.equal(remembered.gold, from.gold - 15, "only the existing inn rest costs crowns");
    await page.reload();
    await page.getByRole("button", { name: "Continue", exact: true }).tap();
    await worldMap(page, indoor.mapId).waitFor();
    await speak.tap();
    assert.match((await readAll(page, true)).join(" "), /Chronicle/);
    assert.equal((await readSave(page)).chronicle.counters[memoryKey], 1);
    await menu(page).tap();
    await page.getByRole("button", { name: "Chronicle", exact: true }).tap();
    await page.getByText(title, { exact: true }).waitFor();
    await shot(page, "10-quiet-lantern-verse");
    report.cases.push("Renewed quiet-inn visit after Bramble's fifth encounter: ordinary dusk rest, cancel, independent verse, 200% text, reload, and unique Chronicle memory");
  });

  if (output) await writeFile(join(output, "bramble-browser.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
