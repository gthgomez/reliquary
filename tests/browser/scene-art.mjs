/** Render matched, real-input journeys against an immutable static game build.
 * node --experimental-strip-types tests/browser/scene-art.mjs <static> <sha256> <evidence> [presets...]
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { isNight, nightWashAlpha } from "../../src/game/world/world-time.ts";
import { sceneNight, surroundFor } from "../../src/game/render/scene-art.ts";
import { studies } from "../../src/game/render/pose-art.generated.ts";
import { drawings } from "../../src/game/render/scene-art.generated.ts";
import { imageMatchesPose, launchQaChrome, startStaticServer, waitForPoseSheet, worldMap } from "./helpers.mjs";

const [root, digest, output, ...presets] = process.argv.slice(2);
assert.ok(root && /^[a-f0-9]{64}$/.test(digest) && output);
const hash = (data) => createHash("sha256").update(data).digest("hex");
const staticRoot = resolve(root);
assert.equal(elderhallArtifactDigest(staticRoot), digest);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const directions = {
  North: ["KeyW", 0, -1, "South"], East: ["KeyD", 1, 0, "West"],
  South: ["KeyS", 0, 1, "North"], West: ["KeyA", -1, 0, "East"],
};
// The game decodes object URLs. Recognize the actual crop, follow it to
// the player-facing canvas and subtract the terrain draw's camera offset.
function observeCells({ sheet, floor, actor, current }) {
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  const crops = new WeakMap(), traveler = new WeakSet();
  window.paintedCells = [];
  window.airWalk = [];
  const inspected = new Set(), frames = new Map();
  for (const [name, clip] of Object.entries(sheet.clips)) {
    clip.forEach(([x, y], index) => frames.set(y * sheet.size[0] + x, { name, index }));
  }
  // Sample each watched cel once at rest, before, immediately after
  // and at the end of the frame. A foreground prop can also change the
  // background. Count only colors that survive in the final image.
  function sampleInk(ctx, image, args, x, y, mark) {
    const key = [mark.name, mark.index, ...mark.at].join("/");
    if (inspected.has(key)) return;
    inspected.add(key);
    const [width, height] = sheet.cell;
    const cell = document.createElement("canvas");
    cell.width = width;
    cell.height = height;
    const sample = cell.getContext("2d");
    draw.call(sample, image, args[0], args[1], width, height, 0, 0, width, height);
    const ink = sample.getImageData(0, 0, width, height).data;
    const before = ctx.getImageData(x, y, width, height).data;
    return () => {
      const stamped = ctx.getImageData(x, y, width, height).data;
      queueMicrotask(() => {
        const final = ctx.getImageData(x, y, width, height).data;
        let visible = 0;
        for (let i = 0; i < ink.length; i += 4) {
          if (ink[i+3] < 155) continue;
          const delta = (a, b) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i+1] - b[i+1]), Math.abs(a[i+2] - b[i+2]));
          if (delta(stamped, before) >= 54 && delta(final, before) >= 54 && delta(final, stamped) <= 3) visible++;
        }
        mark.visible = visible;
      });
    };
  }
  let offset, start = 0;
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    const out = this.canvas;
    let measure;
    const fromSheet = args.length === 8 && image.naturalWidth === sheet.size[0] && image.naturalHeight === sheet.size[1]
      && args[2] === sheet.cell[0] && args[3] === sheet.cell[1] && args[6] === args[2] && args[7] === args[3];
    const frame = fromSheet && frames.get(args[1] * sheet.size[0] + args[0]);
    if (frame && out.width === sheet.cell[0] && out.height === sheet.cell[1]) crops.set(out, frame);
    if (args.length === 8 && image.naturalWidth === actor.size[0] && image.naturalHeight === actor.size[1]
        && out.width === actor.cell[0] && out.height === actor.cell[1]) traveler.add(out);
    if (out.classList.contains("game-canvas")) {
      if (args.length === 8 && image instanceof HTMLCanvasElement && image.width === floor[0]
          && image.height === floor[1]) {
        offset = [args[4] - args[0], args[5] - args[1]];
        start = window.paintedCells.length;
      }
      if (frame || crops.has(image)) {
        const x = args[frame ? 4 : 0], y = args[frame ? 5 : 1];
        const at = offset ? [x - offset[0], y - offset[1]] : [];
        const mark = { ...(frame || crops.get(image)), at, ms: Math.round(performance.now()), under: false };
        window.paintedCells.push(mark);
        if (window.samplingInk && frame && (current || ["coppice", "saffron"].includes(mark.name))) {
          measure = sampleInk(this, image, args, x, y, mark);
        }
      }
      if (traveler.has(image)) {
        if (window.followingStep && offset) {
          window.airWalk.push({ x: args[0]-offset[0], y: args[1]-offset[1], offset, begin: start, end: window.paintedCells.length });
        }
        for (; start < window.paintedCells.length; start++) window.paintedCells[start].under = true;
      }
    }
    draw.call(this, image, ...args);
    measure?.();
  };
}

const rippleCases = {
  "crownpool-spring": ["spring", 8, 6], "crownpool-stones": ["stones", 6, 6],
  "mirefen-reed": ["reed", 9, 6], "mirefen-pier": ["pier", 10, 8],
  "westroad-brook": ["brook", 12, 4], "reedcrypt_reservoir-canal": ["canal", 5, 7],
  "briar_road-seep": ["seep", 8, 19], "briar_road-sleep": null,
};

const currents = {
  "crownpool-flow": [["cataract", 205, 157]],
  "crownpool-fork": [["beech", 69, 43], ["sill", 183, 20]],
  "crownpool-falls": [["chutes", 448, 39]],
  "mirefen-flow": [["lotus", 284, 36]],
  "mirefen-bracken": [["bracken", 282, 360]],
  "westroad-flow": [["millrace", 370, 67]],
  "hollowmere_underway-flow": [["lock", 286, 94]],
  "meridian_well-flow": [["sapphire", 62, 38]],
  "meridian_well-blue": [["indigo", 354, 81]],
  "reedcrypt_intake-flow": [["sluice", 92, 110]],
  "reedcrypt_intake-spill": [["screen", 318, 101]],
  "reedcrypt_intake-basin": [["sump", 277, 232]],
  "reedcrypt_reservoir-flow": [["pipe", 85, 35]],
  "reedcrypt_reservoir-sluice": [["sluiceway", 285, 6], ["inlet", 357, 84]],
};
const passages = {
  ...currents,
  "crownpool-brim": [["brim", 448, 59]],
  "crownpool-rain": [["spring", 248, 152], ["shale", 158, 257]],
  "crownpool-fair": [],
  "mirefen-rain": [["reeds", 276, 146]],
  "briar_road-rain": [["shale", 293, 295], ["rut", 269, 365]],
  "wildwood-rain": [["mist", 331, 235], ["bark", 296, 148]],
  "grove-leaves": [["coppice", 142, 73], ["coppice", 322, 256]],
  "autumn_sanctuary-leaves": [["saffron", 191, 358]],
  "autumn_sanctuary-bough": [["saffron", 170, 84]],
  "briar_camp-fire": [["kindle", 240, 159]],
  "ashenbarrow-coals": [["kiln", 368, 342], ["seam", 299, 338]],
};

const scenes = {
  "crownpool-flow": [9, 7, "West"],
  "crownpool-fork": [5, 3, "East"],
  "crownpool-brim": [13, 3, "West", 840],
  "crownpool-falls": [13, 3, "West"],
  "mirefen-flow": [7, 4, "South"],
  "mirefen-bracken": [12, 11, "South"],
  "westroad-flow": [11, 3, "West"],
  "hollowmere_underway-flow": [8, 3, "South"],
  "meridian_well-flow": [4, 3, "West"],
  "meridian_well-blue": [10, 3, "West"],
  "reedcrypt_intake-flow": [6, 4, "South"],
  "reedcrypt_intake-spill": [9, 4, "South"],
  "reedcrypt_intake-basin": [8, 7, "West"],
  "reedcrypt_reservoir-flow": [6, 3, "West"],
  "reedcrypt_reservoir-sluice": [9, 3, "East"],
  "crownpool-rain": [9, 7, "West", 840], "crownpool-fair": [9, 7, "West", 720],
  "mirefen-rain": [10, 7, "East", 840], "wildwood-rain": [10, 9, "North", 840],
  "briar_road-rain": [12, 10, "East", 840], "grove-leaves": [8, 8, "North"],
  "autumn_sanctuary-bough": [7, 5, "West"],
  "autumn_sanctuary-leaves": [9, 9, "North"], "briar_camp-fire": [5, 8, "East"],
  "ashenbarrow-coals": [9, 14, "North"],
  "elderhall-tallow": [18, 13, "West", 1280],
  "crownpool-spring": [9, 7, "West"], "crownpool-stones": [7, 7, "West"],
  "mirefen-reed": [8, 7, "East"], "mirefen-pier": [11, 7, "West"],
  "westroad-brook": [11, 5, "East"], "reedcrypt_reservoir-canal": [6, 8, "North"],
  "briar_road-seep": [10, 19, "West"], "briar_road-sleep": [10, 19, "West", 1310],
  grove: [8, 8, "North"], elderhall: [10, 9, "North"], crownpool: [12, 8, "West"],
  briar_road: [12, 10, "East"], wildwood: [10, 9, "North"], mirefen: [10, 7, "East", 1150],
  autumn_sanctuary: [9, 9, "North"], ashvale_manor: [7, 7, "North"], reedcrypt_intake: [7, 6, "North"],
  home: [5, 7, "West"], inn_in: [6, 8, "West"], shop_in: [5, 7, "West"], guild_in: [6, 9, "West"],
  elderhall_cellar: [7, 9, "West"], ashenbarrow: [9, 14, "North"], cairn_vault: [7, 9, "North"],
  hollowmere_underway: [6, 9, "North"], keep_inn: [6, 8, "West"], keep_shop: [5, 7, "West"],
  meridian_well: [7, 9, "North"], reedcrypt_reservoir: [7, 10, "North"], thornkeep: [10, 14, "North"],
  warden_hall: [7, 10, "North"], westroad: [3, 7, "North"], westroad_heart: [6, 8, "North"],
  briar_camp: [5, 8, "East"], "briar_camp-west": [1, 8, "East"],
  "warden_hall-carpet": [7, 9, "North"],
  "ashvale_manor-chest-left": [1, 9, "North"], "ashvale_manor-chest-right": [3, 9, "North"],
  "warden_hall-side": [7, 10, "West"], "ashvale_manor-side": [7, 7, "East"],
  "grove-oak": [11, 3, "East"], "grove-sign": [7, 9, "East"],
  "grove-north": [13, 0, "West", 1210],
  "elderhall-night": [10, 9, "North", 1310], "crownpool-grate": [5, 15, "North"],
  "elderhall-market": [17, 6, "East"], "elderhall-lamps": [17, 6, "East", 1310],
  "elderhall-first-light": [17, 6, "East", 419], "elderhall-evening": [17, 6, "East", 1019],
  "elderhall-post": [10, 6, "East"], "crownpool-echo": [13, 7, "East"],
  "home-north": [5, 1, "West"], "guild_in-north": [6, 1, "East"],
  "inn_in-north": [6, 1, "West"], "keep_inn-north": [6, 1, "West"],
  "shop_in-north": [5, 1, "South"], "keep_shop-north": [5, 1, "South"],
  "wildwood-north": [7, 1, "East"], "elderhall-north": [11, 1, "South"],
  "elderhall-watch-north": [11, 1, "South", 1210],
  "briar_road-north": [10, 1, "South"], "ashenbarrow-north": [9, 2, "West"],
  "grove-dusk": [8, 8, "North", 1079], "grove-dawn": [8, 8, "North", 359],
};
// Keep the route unchanged for the night comparisons.
for (const map of Object.keys(drawings)) {
  if (surroundFor(map) !== "canopy") continue;
  scenes[map + "-midnight"] = [...scenes[map].slice(0, 3), 1350];
}
const large = process.env.SCENE_ART_LARGE === "1";
// A short phone leaves a band above and below the field. Enlarge
// the text on a full-height painting too, where that space is gone.
const frame = process.env.SCENE_ART_LANDSCAPE;
if (frame) assert.match(frame, /^\d{3,4}x\d{3,4}$/);
const views = frame ? [
  ["landscape", ...frame.split("x").map(Number), true],
] : large && process.env.SCENE_ART_VIEW !== "desktop" ? [
  ["portrait", 320, 568, true], ["landscape", 568, 320, true],
] : [
  ["portrait", 390, 844, true], ["landscape", 844, 390, true], ["desktop", 1280, 800, false],
];
const mode = process.env.SCENE_ART_MODE ?? "candidate";
const clip = process.env.SCENE_ART_VIDEO === "1";
const reduced = process.env.SCENE_ART_REDUCED === "1";
const tracked = process.env.SCENE_ART_TRACKED;
if (tracked) assert.ok(mode === "candidate" && ["classic", "compact", "immersive"].includes(tracked));
const report = { digest, mode, reduced, large, tracked, clip, samples: [], input: "keyboard or touch, prepared v12 save, fixed encounter roll" };
function fixture(id, x, y, worldMinutes, walk, veteran) {
  const wild = id === "grove";
  const lead = makeBeast("emberkit", veteran ? 39 : 14, { nickname: "Kindling", random: () => .5 });
  lead.uid = "art-qualification-kindling";
  return {
    version: 12, worldRevision: 5, playerName: "Rowan", mapId: id, x, y,
    dir: walk === "East" ? 2 : walk === "West" ? 1 : 3, worldMinutes,
    gold: veteran ? 16139 : 217, playTime: 0, inventory: { tonic: 3, common_sigil: 4 },
    party: wild ? [] : [lead], box: [],
    flags: wild ? {} : { starter: true, boss_slime: true, westroad_watch_first_win: true, sela_pledged: true },
    seen: wild ? {} : { emberkit: true }, caught: wild ? {} : { emberkit: true }, journeySeed: 1,
  };
}

async function inspectNotice(kind, currentFrame = false) {
  if (kind === "walk") {
    // Keep the frame loop in the page. A round trip per sample loses the
    // short transitions between the fixed stops on the carpet.
    const frames = [];
    let id;
    const record = at => {
      if (!document.querySelector(".location-arrival-name")) return;
      frames.push(inspectNotice("arrival", true).then(layout => ({ at, ...layout })));
      id = requestAnimationFrame(record);
    };
    id = requestAnimationFrame(record);
    return () => {
      cancelAnimationFrame(id);
      return Promise.all(frames);
    };
  }
  const saving = kind === "saving";
  if (!currentFrame) await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  const controls = [...document.querySelectorAll("button, .hud-chip")].map(b => b.getBoundingClientRect())
    .filter(b => b.width && b.height);
  const canvas = document.querySelector(".game-canvas");
  const world = canvas.getBoundingClientRect();
  const [x, y, w, h] = window.lastPlayer;
  const play = canvas.closest(".viewport").getBoundingClientRect();
  const stage = saving ? canvas.closest(".stage").getBoundingClientRect() : play;
  const scale = getComputedStyle(canvas).objectFit === "contain"
    ? Math.min(world.width / canvas.width, world.height / canvas.height) : world.height / canvas.height;
  const origin = world.top + (world.height - scale * canvas.height) / 2;
  const head = origin + y * scale;
  const feet = origin + (y + h) * scale;
  const sx = getComputedStyle(canvas).objectFit === "contain" ? scale : world.width / canvas.width;
  const left = world.left + (world.width - sx * canvas.width) / 2 + x * sx;
  const occluded = controls.some(c => c.left < left + w * sx && c.right > left && c.top < feet && c.bottom > head);
  const selectors = saving ? ['[data-notice-kind="activity"]'] : [".location-arrival-name", ".location-arrival-description"];
  const rows = selectors.map(selector => {
    const node = document.querySelector(selector);
    const b = node.getBoundingClientRect();
    const ink = document.createRange();
    ink.selectNodeContents(node);
    // The story can span up to 76px of each short landscape rail
    // only below all controls. Enforce the actual safe stage there.
    const lower = node.hasAttribute("data-below-controls") && node.classList.contains("location-arrival-description")
      && b.top >= play.top + play.height / 2 + 66 && controls.every(c => b.top > c.bottom + 3);
    const limits = canvas.closest(".stage").getBoundingClientRect();
    const side = (saving || lower && node.closest('[data-location="elderhall"]'))
      && b.top >= play.top + play.height / 2 + 66 && controls.every(c => b.top > c.bottom + 3)
      && (Math.abs(b.left - limits.left - 12) <= 2 || Math.abs(limits.right - b.right - 12) <= 2);
    const sides = lower || side ? limits : play;
    const extra = side ? sides.width : lower ? 76 : 0;
    // The village moves its story under a thumb rail when the centered
    // line would cover someone. Read this frame's people from the canvas.
    const meetsResident = (start) => window.villagers?.some(([cx, cy, cw, ch]) => {
      const x = world.left + (world.width - sx * canvas.width) / 2 + cx * sx;
      const y = origin + cy * scale;
      return start + b.width + 3 > x && start < x + cw * sx + 3 && b.bottom + 3 > y && b.top < y + ch * scale + 3;
    });
    const guard = window.lastGuard;
    const coversGuard = guard && (() => {
      const x = world.left + (world.width - sx * canvas.width) / 2 + guard[0] * sx;
      const y = origin + guard[1] * scale;
      return b.right > x && b.left < x + guard[2] * sx && b.bottom > y && b.top < y + guard[3] * scale;
    })();
    return {
      coversGuard, side: !!side,
      residents: window.villagers?.length, coversResident: meetsResident(b.left),
      centerOccupied: meetsResident(world.left + (world.width - b.width) / 2),
      lines: new Set([...ink.getClientRects()].map(rect => rect.top)).size,
      text: node.innerText, size: parseFloat(getComputedStyle(node).fontSize),
      visible: getComputedStyle(node).opacity !== "0" && getComputedStyle(node).visibility === "visible",
      covered: Object.keys(window.lastCompanions).filter(key => {
        const [top, height] = window.lastCompanions[key];
        return b.bottom > origin + top * scale && b.top < origin + (top + height) * scale;
      }),
      top: b.top, bottom: b.bottom,
      centered: Math.abs(b.left + b.width / 2 - world.left - world.width / 2) <= 1,
      hit: controls.some(c => b.right > c.left && b.bottom > c.top && b.left < c.right && b.top < c.bottom),
      // The six framed rooms also paint the roof and steps in
      // the viewport above and below the inset floor canvas.
      fits: b.top >= Math.max(0, stage.top) && b.bottom <= Math.min(innerHeight, stage.bottom)
        && b.left >= Math.max(0, sides.left, play.left - extra) && b.right <= Math.min(innerWidth, sides.right, play.right + extra)
        && (!saving || (play.top - stage.top >= node.offsetHeight + 12
          ? b.bottom <= play.top - 4 : b.top >= play.top && b.bottom <= play.bottom)),
    };
  });
  const place = document.querySelector(".hud-place");
  const track = document.querySelector(".hud-objective-btn");
  const b = track?.getBoundingClientRect();
  const label = track?.querySelector(".hud-objective-label");
  const preview = track?.querySelector(".hud-objective-preview");
  const directions = b && b.width >= 44 && b.height >= 44 && track.scrollWidth <= b.width + 1
    && track.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))
    && (label.offsetWidth > 1 || preview.offsetWidth > 1);
  const oneWord = place && !place.innerText.includes(" ");
  const named = place?.innerText === rows[0].text && place.offsetWidth > 1
    && (!oneWord || place.offsetHeight <= parseFloat(getComputedStyle(place).lineHeight) + 1)
    && place.scrollWidth <= place.clientWidth + 1;
  const gate = window.lastGate && {
    top: origin + window.lastGate[0] * scale,
    bottom: origin + (window.lastGate[0] + window.lastGate[1]) * scale,
  };
  return { head, feet, rows, named, directions, gate, occluded };
}

async function run(browser, url, preset, [view, width, height, touch]) {
  const id = preset.split("-")[0];
  const [x, y, walk, startingMinute = 540] = scenes[preset];
  const veteran = preset === "elderhall-watch-north";
  const atGate = preset === "elderhall-north" || veteran;
  const save = fixture(id, x, y, startingMinute, walk, veteran);
  if (preset === "crownpool-echo") save.flags.defeated_slime_king = true;
  const name = preset + "-" + view;
  const errors = [];
  const sample = { name, width, height, id, errors, fixture: hash(JSON.stringify(save)) };
  report.samples.push(sample);
  const viewport = { width, height };
  const context = await browser.newContext({
    viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, serviceWorkers: "block",
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(clip && (!touch || view === process.env.SCENE_ART_VIEW) ? { recordVideo: { dir: output, size: viewport } } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const video = page.video();
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + new URL(r.url()).pathname); });
  const activate = (target) => touch ? target.tap() : target.click();
  async function commit() {
    await activate(button(page, "Menu"));
    if (large && sample.title && !sample.start) {
      const line = page.locator(".lantern-place-note");
      await line.scrollIntoViewIfNeeded();
      assert.equal(await line.innerText(), sample.title.rows[1].text);
      assert.ok(await line.evaluate(n => n.scrollWidth <= n.clientWidth));
    }
    await activate(button(page, "Save"));
    await page.getByRole("dialog", { name: "Lantern", exact: true }).waitFor({ state: "hidden" });
    const { mapId, x, y, worldMinutes } = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    return [mapId, x, y, worldMinutes];
  }
  async function quiet() {
    await page.waitForFunction(() => ![...document.querySelectorAll(".location-arrival-banner, .toast, .app-status")]
      .some(node => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden"));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  const move = dir => touch ? button(page, dir).tap() : page.keyboard.press(directions[dir][0], { delay: 70 });
  async function step(dir) {
    const cadence = page.evaluate(() => new Promise(resolve => {
      const times = [];
      const tick = now => {
        times.push(now);
        if (times.length === 37) resolve(times.slice(1).map((v, i) => +(v - times[i]).toFixed(2)));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    await move(dir);
    return cadence;
  }
  const delayedFace = mode === "candidate" && preset === "elderhall-tallow" ? Promise.withResolvers() : null;
  try {
    if (delayedFace) await page.route("**/game/poses/cameos.webp*", async route => {
      await delayedFace.promise;
      await route.continue();
    });
    if (mode === "fallback") {
      sample.aborts = 0;
      await page.route("**/game/art/" + id + "-layers.webp*", r => { sample.aborts++; return r.abort(); });
    }
    const ripple = mode === "candidate" && Object.hasOwn(rippleCases, preset);
    const air = (mode === "candidate" || mode === "fallback") && Object.hasOwn(passages, preset);
    const current = air && Object.hasOwn(currents, preset);
    const motion = ripple ? "ripples" : current ? "currents" : air ? "seasons" : null;
    const miss = !reduced && mode === "candidate" && motion && process.env.SCENE_ART_DRY === "1";
    if (motion) {
      await page.addInitScript(observeCells, { sheet: studies[motion], floor: drawings[id].size, actor: studies.rowanJ, current });
      if (reduced) {
        sample.animatedRequests = [];
        page.on("request", r => {
          if (/\/game\/poses\/(?:seasons|currents|ripples)\.webp/.test(r.url())) sample.animatedRequests.push(r.url());
        });
      }
      if (miss) {
        sample.aborts = 0;
        await page.route("**/game/poses/" + motion + ".webp*", r => { sample.aborts++; return r.abort(); });
      }
    }
    const checkLight = mode === "candidate" && ["grove-midnight", "wildwood-midnight"].includes(preset);
    const pactView = mode === "candidate" && (preset === "grove" || preset === "grove-north");
    const lampChange = mode === "candidate" && (preset === "elderhall-first-light" || preset === "elderhall-evening");
    const audience = mode === "candidate" && id === "warden_hall";
    const checkTitle = mode === "candidate" && (large || pactView || preset.endsWith("-north") || lampChange || audience);
    if (checkTitle) {
      // Read the actual destination on the final canvas, independent of
      // camera rounding, aspect ratio, and any HUD corrections.
      await page.addInitScript(({ size, clips, cell, kin, gate, sheet, residents, newcomers, lamp, hall }) => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        const frames = Object.values(clips).flat();
        const rowan = new WeakSet(), companions = new WeakMap(), guard = new WeakSet();
        const lit = new WeakSet(), town = new WeakSet();
        window.lastCompanions = {};
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          const out = this.canvas;
          if (args.length === 8 && image.naturalWidth === size[0] && image.naturalHeight === size[1]
              && out.width === cell[0] && out.height === cell[1]
              && frames.some(([x, y]) => args[0] >= x && args[1] >= y && args[0] + args[2] <= x + cell[0] && args[1] + args[3] <= y + cell[1])) rowan.add(out);
          if ((gate || hall) && args.length === 8 && image.naturalWidth === residents.size[0] && image.naturalHeight === residents.size[1]
              && out.width === residents.cell[0] && out.height === residents.cell[1]) {
            town.add(out);
            if (residents.clips.guard.some(([x, y]) => x === args[0] && y === args[1])) guard.add(out);
          }
          if (hall && args.length === 8 && newcomers.some(a => image.naturalWidth === a.size[0]
              && image.naturalHeight === a.size[1] && out.width === a.cell[0] && out.height === a.cell[1])) town.add(out);
          if (kin && args.length === 8 && image.naturalWidth === kin.size[0] && image.naturalHeight === kin.size[1]
              && out.width === kin.cell[0] && out.height === kin.cell[1]) {
            for (const species of ["emberkit", "briarling", "mirewhelp"]) {
              if (kin.clips[species].some(([x, y]) => x === args[0] && y === args[1])) companions.set(out, species);
            }
          }
          // The floor has the same dimensions, but is baked without a
          // source crop. Only the hearthlight takes this full sheet crop.
          if (lamp && args.length === 8 && image.naturalWidth === lamp[0] && image.naturalHeight === lamp[1]
              && args[0] === 0 && args[1] === 0 && args[2] === lamp[0] && args[3] === lamp[1]) lit.add(out);
          if (out.classList.contains("game-canvas")) {
            if (hall && image instanceof HTMLCanvasElement && image.width === hall[0] && image.height === hall[1]
                && args.length === 8 && args[2] === out.width && args[3] > 1) window.villagers = [];
            if (hall && town.has(image)) window.villagers?.push(args.slice(-4));
            if (rowan.has(image)) {
              window.lastPlayer = args.slice(-4);
              if (window.sampleHearth) window.hearthPixels = 0;
            }
            // The grade and local light share a buffer. Count only the
            // fresh light-sheet composite, after it reaches the game canvas.
            if (lamp && lit.delete(image) && window.sampleHearth) {
              const read = () => this.getImageData(0, 0, out.width, out.height).data;
              const before = read();
              draw.call(this, image, ...args);
              const after = read();
              for (let i = 0; i < after.length; i += 4) {
                if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1])
                  + Math.abs(before[i + 2] - after[i + 2]) >= 12) window.hearthPixels++;
              }
              return;
            }
            if (guard.has(image)) window.lastGuard = args.slice(-4);
            // The gate is drawn in three parts. Read the left post,
            // which retains the full crop height and source origin.
            if (gate && image.naturalWidth === sheet[0] && image.naturalHeight === sheet[1]
                && args.length === 8 && gate.source[0] === args[0] && gate.source[1] === args[1] && gate.source[3] === args[3]) {
              window.lastGate = [args[5], args[7]];
            }
            if (companions.has(image)) window.lastCompanions[companions.get(image)] = [args.at(-3), args.at(-1)];
          }
          return draw.call(this, image, ...args);
        };
      }, {
        ...studies.rowanJ, kin: pactView ? studies.grovekin : null, residents: studies.township, newcomers: [studies.elderMaren, studies.wardenCael],
        gate: atGate && drawings[id].layers.find(layer => layer.object === "north_gate_candidate"),
        sheet: drawings[id].sheet, lamp: lampChange && drawings[id].lightSheet,
        hall: (lampChange || audience) && drawings[id].size,
      });
    }
    if (checkLight) {
      const { sheet, layers } = drawings[id];
      const source = layers.find(layer => layer.effect === "vesper").source;
      const { size, cell } = studies.rowanJ;
      // A non-idle crop can only be shown during movement. Check the
      // scenery layer, the exact Rowan crop and the final visible draw in
      // that order, excluding the grade and stationary companion masks.
      // Full cells are cached for both walk and idle. Identify the specific walk rectangles.
      const moving = Object.entries(studies.rowanJ.clips).filter(([k]) => k.startsWith("walk_") || k.startsWith("run_")).flatMap(([, clip]) => clip);
      const { size: groveSheet, cell: groveCell, clips: { briarling } } = studies.grovekin;
      await page.addInitScript(({ sheet, source, size, cell, moving, groveSheet, groveCell, briarling }) => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        const walker = new WeakMap(), passes = new WeakMap();
        const kin = new WeakSet(), grade = new WeakMap();
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          const out = this.canvas;
          if (args.length === 8 && image.naturalWidth === size[0] && image.naturalHeight === size[1]
              && out.width === cell[0] && out.height === cell[1]
              && args[2] === cell[0] && args[3] === cell[1]
              && moving.some(([x, y]) => args[0] === x && args[1] === y)) {
            walker.set(out, args.slice(0, 2));
          }
          // The scheduler decodes object URLs. Identify the sheet and the
          // precise registered crop, just as for the moving player above.
          if (args.length === 8 && image.naturalWidth === groveSheet[0] && image.naturalHeight === groveSheet[1]
              && out.width === groveCell[0] && out.height === groveCell[1]
              && args[2] === groveCell[0] && args[3] === groveCell[1]
              && briarling.some(([x, y]) => x === args[0] && y === args[1])) kin.add(out);
          if (!window.checkingStride) return draw.call(this, image, ...args);
          // Check the separate multiply layer. The russet starter keeps some
          // of the blue wash but its face must separate from the dark bank.
          if (this.globalCompositeOperation === "destination-out" && kin.has(image)
              && !window.gradedKin && this.globalAlpha < 1) {
            const [x, y, w, h] = args.slice(-4);
            const before = this.getImageData(x, y, w, h).data;
            draw.call(this, image, ...args);
            const after = this.getImageData(x, y, w, h).data;
            let pixels = 0;
            for (let i = 3; i < before.length; i += 4) {
              if (before[i] === 255 && after[i] >= 32 && after[i] <= 64) pixels++;
            }
            grade.set(out, pixels);
            return;
          }
          if (out.classList.contains("game-canvas") && this.globalCompositeOperation === "multiply" && grade.has(image)) {
            window.gradedKin = grade.get(image);
            grade.delete(image);
          }
          if (image.naturalWidth === sheet[0] && image.naturalHeight === sheet[1]
              && source.every((value, index) => value === args[index])) {
            passes.set(out, { pixels: 0 });
          }
          if (out.classList.contains("game-canvas") && passes.has(image)) {
            const pass = passes.get(image);
            if (pass.pixels > (window.maskedLight?.pixels ?? 0)) window.maskedLight = pass;
            passes.delete(image);
          }
          if (this.globalCompositeOperation !== "destination-out" || !passes.has(out) || !walker.has(image)) {
            return draw.call(this, image, ...args);
          }
          const [x, y, w, h] = args.slice(-4);
          const before = this.getImageData(x, y, w, h).data;
          draw.call(this, image, ...args);
          const after = this.getImageData(x, y, w, h).data;
          let pixels = 0;
          for (let i = 3; i < before.length; i += 4) {
            if (before[i] > 24 && after[i] === 0) pixels++;
          }
          passes.set(out, { pixels, stride: walker.get(image) });
        };
      }, { sheet, source, size, cell, moving, groveSheet, groveCell, briarling });
    }
    async function checkHearth(minute) {
      // Wait for the optional file on both sides of the boundary so a
      // delayed decode cannot masquerade as lights going out at sunrise.
      await page.waitForFunction(() => performance.getEntriesByName("reliquary:image-decode:art_elderhall-lights").length);
      const pixels = await page.evaluate(() => new Promise(resolve => {
        window.hearthPixels = null;
        window.sampleHearth = true;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          window.sampleHearth = false;
          resolve(window.hearthPixels);
        }));
      }));
      (sample.hearth ??= []).push({ minute, pixels });
      if (minute < 420 || minute >= 1020) assert.ok(pixels >= 64, "Expected the hearthlight on the village canvas at " + minute);
      else assert.equal(pixels, 0, "Sunlit road at " + minute);
    }
    if (tracked) await page.addInitScript(mode => {
      localStorage.setItem("reliquary-exploration-hud", JSON.stringify({ mode, trackObjective: true }));
    }, tracked);
    await page.addInitScript(({ key, save }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
      Math.random = () => .99;
      // Record entry before the save menu or quiet-screen wait can conceal a
      // flash of the old floor. This code lives only in the browser harness.
      const observer = new MutationObserver(() => {
        if (!document.querySelector("[data-world-map]")) return;
        observer.disconnect();
        requestAnimationFrame(() => { performance.mark("test:first-world-frame"); });
      });
      observer.observe(document, { childList: true, subtree: true, attributeFilter: ["data-world-map"] });
    }, { key: SAVE_KEY, save });
    const start = performance.now();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    if (large) await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    await activate(button(page, "Continue"));
    await worldMap(page, id).waitFor();
    await button(page, "Menu").waitFor();
    sample.toWorld = Math.round(performance.now() - start);
    assert.equal(await page.evaluate(() => !!(window.__controlsTest || window.__reliquary?.startBattleWith)), false);
    if (checkTitle) {
      await page.waitForFunction(() => !!window.lastPlayer && !!document.querySelector(".location-arrival-banner"));
      if (preset === "grove") await page.waitForFunction(() => Object.keys(window.lastCompanions).length === 3);
      // Emberkit may be off the western edge as the player reaches the Lantern.
      if (preset === "grove-north") await page.waitForFunction(() => !!window.lastCompanions.briarling);
      const measure = () => page.evaluate(inspectNotice, "arrival");
      const check = ({ head, feet, rows, named, directions, gate, occluded }) => {
        assert.equal(occluded, false, "Player under a control on arrival or while walking");
        if (tracked) assert.ok(directions, "The tracked Objective control must remain legible");
        if (tracked && tracked !== "immersive") {
          assert.ok(named, "The location must remain legible in the HUD");
          assert.ok(!rows[0].visible, "A HUD with the full name needs no second heading");
        } else {
          assert.ok(rows.every(row => row.visible));
        }
        if (pactView) assert.ok(rows[1].visible, "Read the story on arrival at the three stones");
        if (rows.every(row => row.visible)) assert.ok(rows[1].top >= rows[0].bottom);
        for (const row of rows) {
          if (!row.visible) continue;
          if (row === rows[0] && !row.text.includes(" ")) assert.equal(row.lines, 1, row.text);
          if (atGate) {
            assert.equal(row.coversGuard, false, "Arrival covers Gateward " + JSON.stringify(row));
            assert.ok(gate && (row.top >= gate.bottom || row.bottom <= gate.top),
              "Village gate during arrival " + JSON.stringify({ gate, row }));
          }
          assert.deepEqual(row.covered, [], "Arrival covers the pact " + JSON.stringify(row));
          if (audience) {
            assert.ok(row.residents > 0, "Find Cael on the game canvas");
            assert.equal(row.coversResident, false, "Keep Cael visible during the arrival " + JSON.stringify(row));
          }
          if (lampChange && row === rows[1]) {
            assert.equal(row.coversResident, false, "Story must clear villagers " + JSON.stringify(row));
          }
          const beside = row === rows[1] && row.side && (atGate || lampChange && row.centerOccupied);
          assert.ok((row.centered || beside) && row.fits && !row.hit
            && (row.top >= feet + 4 || row.bottom <= head - 4), JSON.stringify({ head, feet, row }));
          if (large) assert.ok(row.size >= 28);
        }
      };
      if (lampChange) await checkHearth(startingMinute);
      sample.title = await measure();
      sample.arrival = hash(await page.screenshot({ path: join(output, name + "-arrival.png") }));
      check(sample.title);
      if (tracked === "classic" && veteran) {
        await page.locator(".hud-watch").waitFor();
        const hp = await page.locator(".hud-companion-hp").innerText();
        assert.match(hp, /^\d{3}\/\d{3} HP$/);
        assert.equal(await page.locator(".hud-gold").count(), 1);
        assert.ok(await page.locator(".hud-chip").evaluate(c =>
          c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1));
        if (view === "landscape") {
          const story = sample.title.rows[1];
          assert.equal(story.text, "A village where the old roads meet.");
          assert.ok(story.visible, "Read the village story beside Gateward");
          // The same sentence fits in one line at the ordinary touch size.
          // Check placement and contact on every viewport, even between samples.
          if (large && width >= 568 && width <= 844 && height <= 390) {
            assert.ok(story.side, "Give Gateward a clear space beside the enlarged story");
            assert.equal(story.lines, 2);
          } else if (!large && width === 844 && height === 390) {
            assert.equal(story.lines, 1);
          }
        }
      }
      if (tracked) {
        const preview = await page.locator(".hud-objective-preview").textContent();
        assert.ok(preview?.trim(), "The tracked objective must include the directions");
        const accessibleName = "Objective: " + preview + ". Open full directions in Lantern";
        assert.equal(await button(page, accessibleName).count(), 1);
        sample.objectiveName = accessibleName;
        // The narrowest layout uses a labeled button. When directions
        // are shown, keep the destination on screen in Immersive.
        if (tracked === "immersive" && atGate && view === "landscape") {
          assert.ok(await page.locator(".hud-objective-preview").evaluate(el =>
            el.offsetWidth <= 1 || el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1),
            "The pinned directions must include the village destination");
        }
      }
      const carpet = preset === "warden_hall-carpet";
      if (tracked || carpet) {
        // Return to this cell before a manual save interrupts the title.
        // Approach Cael far enough for Rowan to reach the center caption.
        const back = directions[walk][3];
        const recording = carpet ? await page.evaluateHandle(inspectNotice, "walk") : null;
        sample.movingTitle = [];
        for (const direction of carpet ? [walk, walk, back, back] : [walk, back]) {
          await move(direction);
          await page.waitForTimeout(48);
          const stride = await measure();
          sample.movingTitle.push(stride);
          check(stride);
          await page.waitForTimeout(185);
          if (carpet && sample.movingTitle.length === 2) {
            sample.carpet = await measure();
            check(sample.carpet);
            sample.carpetImage = hash(await page.screenshot({ path: join(output, name + "-closer.png") }));
          }
        }
        if (recording) {
          const frames = await recording.evaluate(stop => stop());
          await recording.dispose();
          sample.carpetFrames = frames.map(({ at, head, feet, rows }) =>
            [at, head, feet, ...rows.map(row => row.visible ? row.top : null)]);
          assert.ok(frames.length > 4, "Record the approach and return");
          assert.ok(Math.min(...frames.map(f => f.head)) < sample.title.head - 8, "See Rowan approach Cael");
          assert.ok(Math.abs(frames.at(-1).head - sample.title.head) < 2, "Record through the return step");
          for (const frame of frames) check(frame);
        }
        if (carpet && !tracked && large && view === "portrait") {
          assert.ok(sample.carpet.rows[1].top > sample.carpet.feet, "Leave the middle clear for Rowan");
          assert.ok(sample.title.rows[1].bottom < sample.title.head, "Start the story above Rowan");
        }
      }
    }
    const minute = startingMinute + (sample.movingTitle?.length ?? 0);
    sample.start = await commit();
    assert.deepEqual(sample.start, [id, x, y, minute]);
    const layers = ["art_" + id];
    if (drawings[id]?.sheet) layers.push("art_" + id + "-layers");
    // Only the separate Elderhall sheet illuminates after dark. Its
    // background decode in daylight does not delay the first painted view.
    const lightKey = drawings[id]?.lightSheet ? "art_" + id + "-lights" : null;
    // A tracked objective adds two steps before this observation.
    // The arrival clock can be on the other side of a light change.
    const lightVisible = !!lightKey && sceneNight(id, nightWashAlpha(startingMinute), true) > 0;
    if (lightVisible) layers.push(lightKey);
    if (mode === "candidate") {
      await page.waitForFunction(keys => keys.every(key =>
        performance.getEntriesByName("reliquary:image-decode:" + key).length), layers);
      sample.entry = await page.evaluate(({ keys, lightKey, lightVisible }) => {
        const first = performance.getEntriesByName("test:first-world-frame")[0].startTime;
        const at = key => {
          const e = performance.getEntriesByName("reliquary:image-decode:" + key)[0];
          return e ? Math.round(e.startTime + e.duration - first) : null;
        };
        return {
          firstFrameMs: Math.round(first), paintingMs: Math.max(...keys.map(at)), playerMs: at("pose_rowanJ"),
          lightVisible, lightMs: lightKey ? at(lightKey) : null
        };
      }, { keys: layers, lightKey, lightVisible });
      sample.entry.minute = startingMinute;
      if (preset === "elderhall-first-light") assert.equal(sample.entry.lightVisible, true);
      if (preset === "elderhall-evening") assert.equal(sample.entry.lightVisible, false);
    }
    if (motion && !miss && !reduced) await page.waitForFunction(key =>
      performance.getEntriesByName("reliquary:image-decode:pose_" + key).length, motion);
    await quiet();
    if (motion && reduced) assert.deepEqual(sample.animatedRequests, [], "Static play must skip these effects");
    if (ripple) assert.deepEqual(await page.evaluate(() => window.paintedCells), [], "Arriving must not trigger water");
    if (air) {
      // Wait for the full player pose and record longer than a leaf cycle
      // before the first movement. Missing and static sheets draw nothing.
      if (!reduced && !miss && mode === "candidate") {
        await page.waitForFunction(() => performance.getEntriesByName("reliquary:image-decode:pose_rowanJ").length);
        await page.evaluate(() => {
          window.paintedCells.length = 0;
          window.samplingInk = true;
        });
      }
      const cycle = current ? Math.max(...currents[preset].map(([key]) =>
        studies.currents.clips[key].reduce((ms, frame) => ms + frame[2], 0))) : 0;
      await page.waitForTimeout(Math.max(2600, cycle * 2 + 100));
      await page.evaluate(() => {
        window.samplingInk = false;
        window.followingStep = true;
      });
    }
    if (mode === "fallback") assert.ok(sample.aborts > 0);
    sample.frame = await page.locator(".game-canvas").evaluate(canvas =>
      [canvas.width, canvas.height, document.documentElement.scrollWidth - innerWidth]);
    assert.ok(sample.frame[2] <= 0);
    sample.border = await page.locator(".game-canvas").evaluate(c => {
      const ctx = c.getContext("2d");
      const bottom = [...ctx.getImageData(1, c.height-1, 1, 1).data];
      const rect = c.getBoundingClientRect();
      return { bottom, css: getComputedStyle(c).backgroundColor, viewport: getComputedStyle(c.parentElement).backgroundColor,
        stack: document.elementsFromPoint(22, rect.bottom - 10).map(e => [e.className, getComputedStyle(e).backgroundColor]),
        position: [rect.top, rect.bottom] };
    });
    if (mode === "candidate" && view === "portrait") {
      assert.ok(sample.frame[1] <= drawings[id].size[1], "portrait extends beyond painted map");
      assert.ok(sample.border.bottom[3] > 0, "empty band below painted map");
    }
    async function verifyNight(at) {
      if (mode !== "candidate") return;
      const expected = surroundFor(id) === "canopy" && isNight(at);
      assert.equal(await worldMap(page, id).getAttribute("data-night"), expected ? "true" : null, name);
    }
    async function verifyExterior(tile) {
      if (mode !== "candidate" || view !== "portrait"
          || !["elderhall_cellar", "warden_hall", "ashvale_manor"].includes(id)) return;
      // Check the two painted bands against the actual canvas, after CSS
      // layout. The double door is centered between the two exit cells.
      const opening = id === "warden_hall" ? 7 : 7.5;
      const positions = await page.locator(".game-canvas").evaluate((c, [col,exit,width]) => {
        const rect = c.getBoundingClientRect(), parent = c.parentElement;
        const pan = Math.max(0, Math.min(width - c.width, (col + .5) * 32 - c.width / 2));
        const threshold = rect.x + (exit * 32 - pan) * rect.width / c.width;
        return ["::before", "::after"].map(side => {
          const css = getComputedStyle(parent, side);
          const left = parent.getBoundingClientRect().x + parent.clientLeft + parseFloat(css.left);
          const center = left + parseFloat(css.width) / 2 + new DOMMatrix(css.transform).m41;
          return { threshold, center };
        });
      }, [tile,opening,drawings[id].size[0]]);
      (sample.exterior ??= []).push(positions);
      for (const { threshold, center } of positions) {
        assert.ok(Math.abs(center - threshold) < 1, name + " exterior off by " + (center - threshold));
      }
    }
    await verifyExterior(x);
    await verifyNight(minute);
    sample.still = hash(await page.screenshot({ path: join(output, name + ".png") }));
    if (mode === "candidate" && view === "landscape") {
      // The rail must hold the real, focusable control, including its
      // four edges. Canvas bounds alone miss an obscured roof or actor.
      const menu = button(page, "Menu");
      sample.rail = await menu.evaluate(el => {
        const root = el.closest(".game-root[data-surround].has-explore-touch:not(.is-interior,.classic-touch)");
        if (!root) return null;
        const field = root.querySelector(".game-canvas").getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const x = box.left + box.width / 2, y = box.top + box.height / 2;
        const hit = [[x,y], [x-21,y], [x+21,y], [x,y-21], [x,y+21]]
          .every(([a,b]) => el.contains(document.elementFromPoint(a,b)));
        const free = [...root.querySelectorAll(".a-btn-context, .dpad")].every(b => {
          const rect = b.getBoundingClientRect();
          return !rect.width || box.left >= rect.right || box.bottom + 4 <= rect.top;
        });
        return { hit, free, width: box.width, height: box.height, gap: box.left - field.right,
          end: innerWidth - box.right, top: box.top };
      });
      if (preset === "briar_camp-west") assert.ok(sample.rail, "No right rail on the west approach");
      if (sample.rail) {
        const { hit, free, width, height, gap, end, top } = sample.rail;
        assert.ok(hit && free && width >= 44 && height >= 44 && gap >= 4 && end >= 4 && top >= 4,
          JSON.stringify(sample.rail));
        if (preset === "briar_camp-west") {
          await menu.focus();
          await page.keyboard.press("Enter");
          const panel = page.getByRole("dialog", { name: "Lantern", exact: true });
          await panel.waitFor();
          await activate(button(page, "Close"));
          await panel.waitFor({ state: "hidden" });
          await page.waitForFunction(() => document.activeElement?.classList.contains("hud-menu"));
        }
      }
    }
    if (tracked && pactView) {
      const gaps = await page.evaluate(() => {
        const canvas = document.querySelector(".game-canvas");
        const field = canvas.getBoundingClientRect();
        const chip = document.querySelector(".hud-chip").getBoundingClientRect();
        return Object.fromEntries(Object.entries(window.lastCompanions).map(([key, [top]]) =>
          [key, field.top + top * field.height / canvas.height - chip.bottom]));
      });
      sample.companionClearance = gaps;
      assert.ok(Object.values(gaps).every(gap => gap >= 0), "The HUD hides a companion " + JSON.stringify(gaps));
      const objective = page.locator(".hud-objective-btn");
      await activate(objective);
      const panel = page.getByRole("dialog", { name: "Lantern", exact: true });
      await panel.waitFor();
      await activate(button(page, "Close"));
      await panel.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.activeElement?.classList.contains("hud-objective-btn"));
    }
    if (delayedFace) {
      // The lamplighter has no older portrait. Start reading without him.
      const content = page.locator('.dialog-scene[data-npc-id="tallow"] .dialog-content');
      const face = page.locator(".dialog-portrait img");
      const advance = page.locator(".dialog-next");
      const position = () => content.evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height, el.scrollTop];
      });
      await page.keyboard.press("KeyW", { delay: 75 });
      await page.keyboard.press("KeyZ");
      await content.waitFor();
      await content.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await page.waitForTimeout(350);
      sample.reading = await position();
      if (large && view === "landscape") assert.ok(sample.reading[4] > 0);
      assert.equal(await face.count(), 0);
      delayedFace.resolve();
      await waitForPoseSheet(page);
      await page.waitForTimeout(350);
      assert.deepEqual(await position(), sample.reading, "Late face moved the reader");
      await activate(advance);
      assert.equal(await face.count(), 0);
      await activate(advance);
      await content.waitFor({ state: "detached" });
      await page.keyboard.press("KeyZ");
      await face.waitFor();
      assert.ok(await imageMatchesPose(face, "tallow", staticRoot), "show Tallow on the next visit");
      await page.waitForTimeout(350);
      sample.talkImage = hash(await page.screenshot({ path: join(output, name + "-talk.png") }));
      await activate(advance);
      await activate(advance);
      await content.waitFor({ state: "detached" });
    }
    const [, dx, dy, back] = directions[walk];
    if (checkLight) await page.evaluate(() => { window.checkingStride = true; });
    sample.forward = await step(walk);
    if (air) {
      const sites = !miss && !reduced && mode === "candidate" ? passages[preset] : [];
      const { seen, travel } = await page.evaluate(() => ({
        seen: window.paintedCells, travel: window.airWalk,
      }));
      // Offsets are in world pixels. The camera can stop at a map limit,
      // so measure the actual stride, even when the terrain does not pan.
      if (sites.length) {
        const origin = travel[0];
        assert.ok(origin, "No traveler in the motion study");
        const steps = travel.filter(p => {
          const progress = dx * (p.x - origin.x) + dy * (p.y - origin.y);
          // The foot is drawn at a fractional offset. A complete
          // 32-pixel step can subtract to 31.999999999999986.
          return Math.round(progress) > 0 && Math.round(progress) < 32;
        });
        assert.ok(steps.length, "No moving frame between tiles " + JSON.stringify([origin, travel.at(-1)]));
        for (const p of steps) {
          for (const [name, x, y] of sites) {
            const [left, top] = p.offset;
            if (x+left+64 <= 0 || y+top+64 <= 0 || x+left >= sample.frame[0] || y+top >= sample.frame[1]) continue;
            const marks = seen.slice(p.begin, p.end);
            assert.ok(marks.some(f => f.name === name && f.at[0] === x && f.at[1] === y && f.under),
              "Lost or displaced " + [name, x, y] + " during travel");
          }
        }
        sample.movingFrames = steps.length;
        sample.cameraPositions = new Set(steps.map(p => p.offset.join())).size;
      }
      if (miss) assert.ok(sample.aborts > 0, "No attempt to fetch the optional sheet");
      if (!sites.length) assert.deepEqual(seen, [], "Keep the scene still");
      sample.motion = sites.map(([label, x, y]) => {
        const frames = seen.filter(f => f.name === label && f.at[0] === x && f.at[1] === y);
        const indices = [...new Set(frames.map(f => f.index))];
        const looped = frames.some((f, i) => i && f.index < frames[i-1].index);
        assert.ok(indices.length >= 8 && looped, "Missing loop at " + [label, x, y]);
        assert.ok(frames.every(f => f.under), "The registered passage must pass behind Rowan");
        const study = { label, x, y, indices, looped, draws: frames.length };
        if (current || label === "coppice" || label === "saffron") {
          const samples = frames.filter(f => f.visible !== undefined);
          study.visible = samples.map(f => f.visible);
          assert.ok(samples.length >= 8 && study.visible.filter(n => n >= 14).length >= 6,
            "Motion lost in the painting " + [label, x, y] + " " + study.visible);
        }
        return study;
      });
    }
    if (ripple) {
      const landing = !reduced && !miss && rippleCases[preset];
      if (landing) {
        await page.waitForFunction(() => window.paintedCells.length > 0);
        await page.waitForFunction(() => performance.now() - window.paintedCells[0].ms > 1200);
      } else await page.waitForTimeout(650);
      const taken = await page.evaluate(() => window.paintedCells);
      sample.waves = taken;
      if (miss) assert.ok(sample.aborts > 0, "Optional sheet request was never intercepted");
      if (landing) {
        const [label, wx, wy] = landing;
        const frames = studies.ripples.clips[label];
        const duration = frames.reduce((sum, [, , ms]) => sum + ms, 0);
        assert.ok(taken.every(f => f.name === label && f.under && f.at[0] === wx * 32 && f.at[1] === wy * 32),
          "Wave must follow the painted bank and pass under Rowan");
        assert.ok(new Set(taken.map(f => f.index)).size >= 4 && taken[0].index === 0, "Missing ripple motion");
        assert.ok(taken.every((f, i) => !i || f.index >= taken[i-1].index), "A ring repeated");
        assert.ok(taken.at(-1).ms - taken[0].ms < duration + 100, "Wave outlived its authored clip");
      } else assert.deepEqual(taken, [], "Keep still water");
    }
    if (checkLight) {
      const mask = await page.evaluate(() => {
        window.checkingStride = false;
        return window.maskedLight;
      });
      sample.shielded = mask?.pixels ?? 0;
      sample.stride = mask?.stride;
      if (preset === "grove-midnight") {
        sample.gradedBriarling = await page.evaluate(() => window.gradedKin ?? 0);
        assert.ok(sample.gradedBriarling >= 48, "Briarling needs a readable silhouette in the night shade");
      }
      assert.ok(sample.shielded >= 32, name + ": scenery light must clear Rowan mid-stride, got " + sample.shielded);
    }
    sample.at = await commit();
    assert.deepEqual(sample.at, [id, x+dx, y+dy, minute+1]);
    await quiet();
    await verifyNight(minute+1);
    if (lampChange) await checkHearth(minute + 1);
    await verifyExterior(x + dx);
    sample.stepImage = hash(await page.screenshot({ path: join(output, name + "-step.png") }));
    sample.reverse = await step(back);
    sample.end = await commit();
    assert.deepEqual(sample.end, [id, x, y, minute+2]);
    if (preset.startsWith("ashvale_manor-chest")) {
      // Open from either side. The first step turns Rowan toward the coffer
      // but should leave both the square and the clock unchanged.
      const receipt = () => page.evaluate(key => {
        const s = JSON.parse(localStorage.getItem(key));
        return [s.version, s.worldRevision, s.mapId, s.x, s.y, s.worldMinutes, !!s.flags.chest_manor, s.inventory.relic_sigil ?? 0];
      }, SAVE_KEY);
      const picture = async key => hash(await page.screenshot({ path: join(output, name + "-" + key + ".png") }));
      const before = [12, 5, ...sample.end];
      const across = x === 1 ? "East" : "West";
      const reverse = directions[across][3];
      await quiet();
      assert.deepEqual(await receipt(), [...before, false, 0]);
      await step(across);
      sample.treasureApproach = await picture("treasure-view");
      if (touch) await page.locator(".a-btn").filter({ hasText: "Open" }).tap();
      else await page.keyboard.press("KeyZ");
      const text = page.locator(".dialog-content");
      await text.waitFor();
      sample.treasureText = await text.innerText();
      assert.ok(sample.treasureText.includes("Relic Sigil ×1"), sample.treasureText);
      sample.treasureImage = await picture("treasure");
      await activate(page.locator(".dialog-next"));
      await text.waitFor({ state: "detached" });
      // Before turning or leaving, try the same square a second time.
      await quiet();
      await page.keyboard.press("KeyZ");
      await page.waitForTimeout(400);
      assert.equal(await page.locator(".dialog-content").count(), 0);
      assert.deepEqual(await commit(), sample.end);
      sample.treasureSaved = await receipt();
      assert.deepEqual(sample.treasureSaved, [...before, true, 1]);
      await page.reload({ waitUntil: "load" });
      await activate(button(page, "Continue"));
      await worldMap(page, id).waitFor();
      await button(page, "Menu").waitFor();
      await quiet();
      // Completed objects leave the collision grid as well as the picture.
      assert.deepEqual(await receipt(), [...before, true, 1]);
      sample.crossing = [];
      for (const [i, dir] of [across, across, reverse, reverse].entries()) {
        await step(dir);
        const image = await picture("crossing-" + i);
        const where = await commit();
        assert.deepEqual(where, [id, [2, 4 - x, 2, x][i], y, minute + 3 + i]);
        assert.deepEqual(await receipt(), [12, 5, ...where, true, 1]);
        sample.crossing.push({ image, where });
      }
      await quiet();
      sample.cleared = await picture("cleared");
      sample.confirmed = await receipt();
      assert.deepEqual(sample.confirmed, [12, 5, id, x, y, minute + 6, true, 1]);
    }
    if (checkTitle && preset.endsWith("-north")) {
      await page.locator('[data-notice-kind="activity"]').getByRole("status")
        .filter({ hasText: "The lantern is written." }).waitFor();
      sample.confirmation = await page.evaluate(inspectNotice, "saving");
      sample.saveImage = hash(await page.screenshot({ path: join(output, name + "-save.png") }));
      const { head, feet, rows: [note], gate } = sample.confirmation;
      assert.equal(sample.confirmation.occluded, false, "Player under a control after saving");
      if (pactView) assert.deepEqual(note.covered, [], "Save receipt covers the pact");
      if (atGate) {
        if (veteran) assert.equal(note.coversGuard, false, "Save receipt covers Gateward");
        assert.ok(gate && (note.top >= gate.bottom || note.bottom <= gate.top),
          "Village gate " + JSON.stringify({ gate, note }));
      }
      assert.ok(note.visible && note.fits && !note.hit && (note.top >= feet + 4 || note.bottom <= head - 4),
        "Save confirmation " + JSON.stringify({ head, feet, note }));
    }
  } catch (e) {
    errors.push(String(e.stack || e));
    await page.screenshot({ path: join(output, name + "-error.png") }).catch(() => {});
  } finally {
    delayedFace?.resolve();
    await context.close();
    if (video) {
      await video.saveAs(join(output, name + ".webm"));
      await video.delete();
    }
  }
  console.log(name, errors.length ? errors[0] : "PASS");
  await writeFile(join(output, "results.json"), JSON.stringify(report, null, 2));
}

await mkdir(output);
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => staticRoot });
let browser;
try {
  browser = await launchQaChrome();
  report.browser = browser.version();
  for (const v of views) {
    if (process.env.SCENE_ART_VIEW && v[0] !== process.env.SCENE_ART_VIEW) continue;
    for (const preset of presets.length ? presets : Object.keys(drawings)) await run(browser, baseUrl, preset, v);
  }
  assert.ok(report.samples.length && report.samples.every(sample => !sample.errors.length), "Check results.json");
  assert.equal(elderhallArtifactDigest(staticRoot), digest);
} finally {
  await browser?.close();
  server.close();
}
