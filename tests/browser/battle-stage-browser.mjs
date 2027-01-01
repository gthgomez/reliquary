/**
 * Battle stage contract in a real browser: the canvas fills its stage without
 * letterboxing, the near and far marks have depth in the painted world,
 * and neither creature crosses the status cards or command targets. The
 * classic layout retains its shared ground line.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isElderhallCandidateBuild } from "../../src/game/build-flags.ts";
import { studies } from "../../src/game/render/pose-art.generated.ts";
import { rectsOverlap } from "../../src/game/render/battle-layout-dom.ts";
import { observeDuelSurfaces, startStaticServer, waitForGameBoot, withBrowser } from "./helpers.mjs";

const artifactDir = process.env.RELIQUARY_BROWSER_ARTIFACTS
  ?? fileURLToPath(new URL("../../artifacts/browser/", import.meta.url));
const candidate = isElderhallCandidateBuild();
const cinemaSpecies = ["emberkit", "mirewhelp", "briarling", "gutterrat"];
const rigSpecies = ["emberkit", "gutterrat"];

const SAVE = {
  version: 3,
  worldRevision: 1,
  playerName: "Rowan",
  mapId: "elderhall",
  x: 12,
  y: 14,
  dir: 0,
  gold: 120,
  playTime: 0,
  party: [
    {
      uid: "stage-lead",
      speciesId: "briarling",
      nickname: "Briarling",
      level: 5,
      exp: 0,
      hp: 23,
      mp: 17,
      ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 },
      temperament: "fierce",
      skills: ["nip", "rootgrasp"],
      status: null,
      statusTurns: 0,
    },
  ],
  box: [],
  inventory: { tonic: 2, common_sigil: 2 },
  flags: { starter: true },
  seen: { briarling: true, galeskip: true },
  caught: { briarling: true },
};

const VIEWPORTS = [
  { name: "1536x864", width: 1536, height: 864, family: "desktop" },
  { name: "1440x900", width: 1440, height: 900, family: "desktop" },
  { name: "1280x800", width: 1280, height: 800, family: "desktop" },
  { name: "844x390", width: 844, height: 390, family: "compact-landscape" },
  { name: "640x320", width: 640, height: 320, family: "compact-landscape" },
  { name: "568x320", width: 568, height: 320, family: "compact-landscape" },
  { name: "390x844", width: 390, height: 844, family: "portrait" },
  { name: "390x667", width: 390, height: 667, family: "portrait" },
  { name: "320x568", width: 320, height: 568, family: "portrait" },
  { name: "768x1024", width: 768, height: 1024, family: "portrait" },
  { name: "834x1112", width: 834, height: 1112, family: "portrait" },
];

const { server, baseUrl } = await startStaticServer(0);
mkdirSync(artifactDir, { recursive: true });

async function dismissIntro(page) {
  for (let i = 0; i < 24; i += 1) {
    if ((await page.locator(".dialog").count()) === 0) break;
    await page.keyboard.press("Enter");
    await page.waitForTimeout(80);
  }
}

async function enterReferenceBattle(page) {
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto(baseUrl, { waitUntil: "load" });
  await page.evaluate((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), SAVE);
  await page.reload({ waitUntil: "load" });
  await waitForGameBoot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForSelector(".hud-menu", { timeout: 20_000 });
  await dismissIntro(page);
  await page.waitForFunction(() => typeof window.__reliquary?.startBattleWith === "function");
  await page.evaluate(() => window.__reliquary.startBattleWith("briarling", "galeskip", [5, 4]));
  await page.waitForSelector(".battle-ui", { timeout: 20_000 });
  await page.mouse.move(2, 2);
  await page.waitForTimeout(250);
  await page.locator('[data-command="Strike"]').focus();
  await page.waitForTimeout(120);
}

async function checkEnlargedSkillMenu(page, viewport) {
  const skill = page.getByRole("button", { name: "Skills", exact: true });
  const back = page.getByRole("button", { name: "Back", exact: true });
  const controls = page.locator(".battle-controls");
  const assertRow = async (name, cost) => {
    const row = page.getByRole("button", { name: new RegExp(`^${name} ${cost} MP$`) });
    await page.waitForFunction((label) =>
      document.activeElement?.querySelector(".cmd-skill-name")?.textContent === label, name);
    const geometry = await row.evaluate((button) => {
      const row = button.getBoundingClientRect();
      const body = button.closest(".battle-controls-body").getBoundingClientRect();
      const label = button.querySelector(".cmd-skill-name");
      const cost = button.querySelector("em").getBoundingClientRect();
      const hit = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2);
      return { row: row.toJSON(), body: body.toJSON(), cost: cost.toJSON(),
        labelFits: label.scrollWidth <= label.clientWidth + 1,
        hit: button.contains(hit) };
    });
    assert.ok(geometry.row.top >= geometry.body.top - 1 &&
      geometry.row.bottom <= geometry.body.bottom + 1 && geometry.row.height >= 44 &&
      geometry.cost.right <= geometry.row.right && geometry.labelFits && geometry.hit,
    `${viewport}: ${name} and mana cost fully fit the skill list: ${JSON.stringify(geometry)}`);
  };
  await skill.tap();
  await page.screenshot({ path: join(artifactDir, `battle-wide-${viewport}-skill-menu.png`) });
  await assertRow("Nip", 0);
  const backBox = await back.boundingBox();
  const dock = await controls.boundingBox();
  assert.ok(backBox.height >= 44 && backBox.y >= dock.y &&
    backBox.y + backBox.height <= dock.y + dock.height, `${viewport}: Back has a reachable touch target`);
  await back.tap();
  assert.equal(await controls.getAttribute("data-battle-phase"), "command");
  // Let the command dock settle after the submenu unmounts. A synthetic Enter
  // dispatched mid-re-render can lose its native button activation on busy CI
  // workers even though ordinary keyboard play is unaffected.
  await page.waitForTimeout(150);
  await skill.press("Enter");
  await assertRow("Nip", 0);
  await page.keyboard.press("ArrowDown");
  await assertRow("Cinder", 6);
  await page.screenshot({ path: join(artifactDir, `battle-wide-${viewport}-cinder-reachable.png`) });
  await page.getByRole("button", { name: "Details for Cinder" }).press("Enter");
  const details = page.getByRole("dialog", { name: "Details for Cinder" });
  const body = details.locator(".battle-reading-body");
  await body.waitFor({ state: "visible" });
  const headingStack = await details.evaluate((panel) => {
    const zone = document.querySelector(".battle-status-zone");
    const notice = zone.querySelector(".battle-toast");
    if (!notice) return null;
    const heading = panel.querySelector("h2").getBoundingClientRect();
    const toast = notice.getBoundingClientRect();
    const left = Math.max(heading.left, toast.left);
    const top = Math.max(heading.top, toast.top);
    const right = Math.min(heading.right, toast.right);
    const bottom = Math.min(heading.bottom, toast.bottom);
    if (left >= right || top >= bottom) return true;
    // The notice is normally pointer-transparent. Include it temporarily so
    // hit-testing also detects a notice painted over the heading.
    notice.style.pointerEvents = "auto";
    const front = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    notice.style.removeProperty("pointer-events");
    return panel.contains(front);
  });
  assert.notEqual(headingStack, false, "a save notice cannot paint above the reading heading");
  assert.equal(await body.evaluate((panel) => panel === document.activeElement), true,
    `${viewport}: action details receive keyboard focus`);
  await page.keyboard.press("End");
  await page.waitForFunction(() => {
    const panel = document.querySelector(".battle-reading-body");
    return panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1;
  });
  assert.equal(await controls.getAttribute("data-battle-phase"), "skills");
  const detailsCost = details.getByText("6 MP", { exact: true });
  await detailsCost.scrollIntoViewIfNeeded();
  assert.equal(await detailsCost.evaluate((cost) => {
    const box = cost.getBoundingClientRect();
    const panel = cost.closest(".battle-reading-body").getBoundingClientRect();
    return box.top >= panel.top && box.bottom <= panel.bottom;
  }), true, `${viewport}: the skill cost is visible and reachable`);
  await page.screenshot({ path: join(artifactDir, `battle-wide-${viewport}-details-cost.png`) });
  await page.keyboard.press("Home");
  await page.waitForFunction(() => document.querySelector(".battle-reading-body").scrollTop <= 1);
  assert.match(await details.locator(".battle-details-title").innerText(), /^Cinder$/,
    `${viewport}: scrolling details leaves the active skill unchanged`);
  assert.equal(await body.evaluate((panel) => getComputedStyle(panel).touchAction), "pan-y");
  assert.match(await details.locator(".battle-details-copy").innerText(), /./);
  await page.keyboard.press("Escape");
  assert.equal(await controls.getAttribute("data-battle-phase"), "skills");
  await page.keyboard.press("Escape");
  assert.equal(await controls.getAttribute("data-battle-phase"), "command");
  await page.locator(".battle-toast").waitFor({ state: "detached" });
  assert.equal(await page.locator(".app-status").count(), 0,
    "ordinary offline information stays inside Settings and never overlays battle cards");
  await page.screenshot({ path: join(artifactDir, `battle-wide-${viewport}-status-after-toast.png`) });
}

async function checkWideSilhouettes() {
  const sizes = [[390, 844, 1], [568, 320, 1], [568, 320, 2], [320, 568, 2]];
  // Follow the actual crop into its offscreen canvas. Once it replaces the
  // initial still, a measurement of the last PNG draw can be out of date.
  const frames = {};
  for (const [sheet, atlas] of Object.entries(studies)) {
    if (!sheet.startsWith("battle_")) continue;
    for (const id of [...cinemaSpecies, "pebblet", "crownwyrm", "vesperion"]) {
      for (const [x, y] of atlas.clips[id] ?? []) frames[[sheet, x, y, ...atlas.cell]] = id;
    }
  }
  // Keep the early encounter and also exercise three-digit HP and MP,
  // with the EXP row still present. The tight portrait includes a write error.
  const levels = [...sizes.map(size => [...size, 5]), [390, 844, 1, 39], [568, 320, 2, 39], [320, 568, 2, 39]];
  // Keep the painted silhouette checks as well as exercising the real
  // mesh-backed lead, the mixed pairs and a fight with both meshes.
  const road = [
    [1536, 864, 1, 5, null, "emberkit"],
    [390, 844, 1, 5, null, "mirewhelp"],
    [390, 844, 1, 5, null, "briarling"],
  ];
  const cases = candidate ? [
    ...levels, ...road,
    ...[...levels.filter(row => row[3] === 5), ...road].map(([w, h, scale, lv, , id]) =>
      [w, h, scale, lv, "cinema", id]),
    ...levels.map(size => [...size, "still"]),
    [1280, 800, 1, 5, "atlas", "emberkit"],
    [1536, 864, 1, 5, "still", "emberkit"],
  ] : levels;
  for (const [width, height, textScale, level, fallback, starter] of cases) {
    await withBrowser(async (page) => {
      const viewport = [`${width}x${height}`, textScale === 2 && "200pct", level > 5 && "late",
        starter, fallback].filter(Boolean).join("-");
      const pair = starter ? [starter, "gutterrat"] : level > 5 ? ["crownwyrm", "vesperion"] : ["emberkit", "pebblet"];
      const writeFailure = width === 320 && level > 5;
      if (fallback) {
        await page.route("**/game/cinema/*.rig*", route => route.fulfill({ status: 404 }));
      }
      if (fallback === "still") {
        await page.route("**/game/poses/battle_*.webp*", route => route.fulfill({ status: 404 }));
      }
      if (fallback === "still" || fallback === "atlas") {
        await page.route("**/game/cinema/*.webp*", route => route.fulfill({ status: 404 }));
      }
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      // Observe actual game-canvas draw calls. Include the player mirror and
      // position transform, and use source alpha rather than padded sheets.
      await observeDuelSurfaces(page);
      await page.addInitScript(({ frames, pair }) => {
        const crops = new WeakMap();
        const drawImage = CanvasRenderingContext2D.prototype.drawImage;
        const sourceByBlob = new WeakMap();
        const sourceByUrl = new Map();
        const readBlob = Response.prototype.blob;
        const objectUrl = URL.createObjectURL;
        Response.prototype.blob = async function () {
          const blob = await readBlob.call(this);
          sourceByBlob.set(blob, this.url);
          return blob;
        };
        URL.createObjectURL = function (blob) {
          const url = objectUrl.call(this, blob);
          sourceByUrl.set(url, sourceByBlob.get(blob));
          return url;
        };
        const sprites = new Map();
        const alphaBounds = new WeakMap();
        window.wideBattleSprites = sprites;
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          const url = sourceByUrl.get(image?.src) ?? image?.src ?? "";
          if (/\/game\/cinema\/briar-road\.webp(?:\?|$)/.test(url) && this.canvas.classList.contains("game-canvas")) {
            sprites.set("briar-road", { kind: "plate" });
          }
          const sheet = /\/poses\/(battle_\w+)\.webp(?:\?|$)/.exec(url)?.[1];
          if (sheet && args.length === 8) {
            const id = frames[[sheet, ...args.slice(0, 4)]];
            if (id) crops.set(this.canvas, id);
          }
          const cinema = /\/game\/cinema\/(\w+)\.webp(?:\?|$)/.exec(url)?.[1];
          // Both models face +X. Only the opponent is mirrored.
          const mesh = args.length === 8 && window.duelSurfaces.has(image);
          const species = mesh ? pair[this.getTransform().a < 0 ? 1 : 0]
            : cinema ?? crops.get(image) ?? /\/sprites\/(\w+)\.png(?:\?|$)/.exec(url)?.[1];
          if (pair.includes(species) && (args.length === 4 || args.length === 8) &&
              this.canvas.classList.contains("game-canvas") && this.globalAlpha > 0) {
            // A nine-argument draw selects one pose from the sheet. Compute
            // its visible pixels independently from the runtime's crop data.
            const source = args.length === 8 ? args.slice(0, 4) :
              [0, 0, image.naturalWidth ?? image.width, image.naturalHeight ?? image.height];
            const key = source.join(",");
            if (!alphaBounds.has(image)) alphaBounds.set(image, new Map());
            const cells = alphaBounds.get(image);
            if (!cells.has(key)) {
              const canvas = document.createElement("canvas");
              const [sx, sy, sw, sh] = source;
              // Scan the complete waiting cell to catch crops that discard
              // body pixels, even when the smaller result still fits the HUD.
              canvas.width = cinema ? 512 : sw;
              canvas.height = cinema ? 512 : sh;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (cinema) drawImage.call(ctx, image, 0, 0);
              else drawImage.call(ctx, image, ...source, 0, 0, sw, sh);
              const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
              let clipped = 0;
              let left = canvas.width;
              let top = canvas.height;
              let right = 0;
              let bottom = 0;
              for (let y = 0; y < canvas.height; y++) {
                for (let x = 0; x < canvas.width; x++) {
                  const alpha = data[(y * canvas.width + x) * 4 + 3];
                  if (alpha <= 12) continue;
                  if (cinema && (x < sx || y < sy || x >= sx + sw || y >= sy + sh)) {
                    if (alpha > 200) clipped++;
                    continue;
                  }
                  left = Math.min(left, x);
                  top = Math.min(top, y);
                  right = Math.max(right, x + 1);
                  bottom = Math.max(bottom, y + 1);
                }
              }
              // The transform below also handles mirrored poses. Never let
              // it turn reversed extrema from a blank crop into a full box.
              const ox = cinema ? sx : 0;
              const oy = cinema ? sy : 0;
              const bounds = right <= left || bottom <= top
                ? [0, 0, 0, 0]
                : [(left - ox) / sw, (top - oy) / sh, (right - ox) / sw, (bottom - oy) / sh];
              cells.set(key, { bounds, clipped });
            }
            const { bounds, clipped } = cells.get(key);
            const [x, y, w, h] = args.slice(-4);
            const [left, top, right, bottom] = bounds;
            const transform = this.getTransform();
            const a = transform.transformPoint({ x: x + left * w, y: y + top * h });
            const b = transform.transformPoint({ x: x + right * w, y: y + bottom * h });
            const box = this.canvas.getBoundingClientRect();
            sprites.set(species, {
              kind: mesh ? "mesh" : cinema ? "cinema" : crops.has(image) ? "atlas" : "still",
              source, clipped,
              left: box.left + Math.min(a.x, b.x) * box.width / this.canvas.width,
              right: box.left + Math.max(a.x, b.x) * box.width / this.canvas.width,
              top: box.top + Math.min(a.y, b.y) * box.height / this.canvas.height,
              bottom: box.top + Math.max(a.y, b.y) * box.height / this.canvas.height,
            });
          }
          return drawImage.call(this, image, ...args);
        };
      }, { frames, pair });
      // Hold the save confirmation while the actual encounter sprites
      // decode. On an uncached disk this can exceed the toast's lifetime.
      const timedNotice = width > 320;
      if (timedNotice) await page.clock.install();
      await page.goto(baseUrl);
      await waitForGameBoot(page);
      const fixture = starter ? { ...SAVE, version: 4, worldRevision: 5, mapId: "briar_road", x: 4, y: 22, dir: 2 } : SAVE;
      await page.evaluate((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), fixture);
      await page.reload();
      if (textScale === 2) {
        await page.getByRole("button", { name: "Download for offline play", exact: true }).click();
      }
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await dismissIntro(page);
      if (timedNotice) {
        await page.getByRole("button", { name: "Menu", exact: true }).click();
        await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500));
        await page.getByRole("button", { name: "Save", exact: true }).click();
      }
      if (textScale === 2) {
        await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
      }
      await page.evaluate(({ pair, level, writeFailure, starter }) => {
        if (starter) Math.random = () => 0.5;
        if (level > 5) Math.random = () => 0.99;
        if (writeFailure) {
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key.startsWith("reliquary.save")) throw new DOMException("Full", "QuotaExceededError");
            return write.call(this, key, value);
          };
        }
        window.__reliquary.startBattleWith(pair[0], pair[1], [level, level], level > 5 ? 9000 : 0);
      }, { pair, level, writeFailure, starter });
      const painted = expected => expected.every(([id, kind]) => window.wideBattleSprites.get(id)?.kind === kind);
      async function waitForPair() {
        const expected = pair.map(id => {
          if (!candidate || fallback === "still") return [id, "still"];
          if (fallback === "atlas") return [id, "atlas"];
          if (!fallback && rigSpecies.includes(id)) return [id, "mesh"];
          return [id, cinemaSpecies.includes(id) ? "cinema" : "atlas"];
        });
        if (starter && (!fallback || fallback === "cinema")) expected.push(["briar-road", "plate"]);
        if (!timedNotice) return page.waitForFunction(painted, expected);
        // Requests, decoding and real elapsed time continue. Advance one
        // game frame at a time while waiting for both verified draws.
        const limit = performance.now() + 30_000;
        do {
          await page.clock.runFor(16);
          if (await page.evaluate(painted, expected)) return;
          await page.waitForTimeout(250);
        } while (performance.now() < limit);
        const observed = await page.evaluate(() => [...window.wideBattleSprites]);
        assert.fail(`${viewport}: expected ${JSON.stringify(expected)}, drew ${JSON.stringify(observed)}`);
      }
      await waitForPair();
      // Fonts and the ResizeObserver can both move the cards. Require a
      // fresh pair of actual battle draws after those changes settle.
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      if (timedNotice) await page.clock.runFor(48);
      else await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.evaluate(() => window.wideBattleSprites.clear());
      await waitForPair();
      const geometry = await page.evaluate(([lead, opponent]) => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
        return {
          player: window.wideBattleSprites.get(lead),
          foe: window.wideBattleSprites.get(opponent),
          report: window.__battleStageReport,
          canvas: rect(".game-canvas"),
          cards: rect(".battle-status-zone"),
          playerCard: rect(".battler.me"),
          foeCard: rect(".battler.foe"),
          controls: rect(".battle-controls"),
          toast: document.querySelector(".toast")?.getBoundingClientRect().toJSON(),
          toastRole: document.querySelector(".toast")?.getAttribute("role"),
          clippedStats: [...document.querySelectorAll(".battle-stat-numbers")].flatMap((value) => {
            const range = document.createRange();
            range.selectNodeContents(value);
            const text = range.getBoundingClientRect();
            const card = value.closest(".battle-status-card").getBoundingClientRect();
            return text.left < card.left || text.right > card.right || text.bottom > card.bottom
              ? [value.textContent] : [];
          }),
          clippedCommands: [...document.querySelectorAll(".battle-action-label")].flatMap((label) =>
            label.scrollWidth > label.clientWidth + 1 ? [label.textContent] : []),
          affinities: [...document.querySelectorAll(".battle-affinity")].filter((tag) => {
            const range = document.createRange();
            range.selectNodeContents(tag);
            const text = range.getBoundingClientRect();
            const box = tag.parentElement;
            const outer = getComputedStyle(box).display === "contents" ? tag.closest(".battler") : box;
            const edge = outer.getBoundingClientRect();
            return text.width > 0 && text.left >= edge.left - 1 && text.right <= edge.right + 1;
          }).map(tag => tag.textContent.trim()),
        };
      }, pair);
      await page.screenshot({ path: join(artifactDir, `battle-wide-${viewport}.png`) });
      const { player, foe, canvas, cards, controls, playerCard, foeCard, toast, toastRole } = geometry;
      for (const sprite of [player, foe]) {
        if (sprite.kind === "cinema") {
          const [x, y, w, h] = sprite.source;
          assert.ok(x >= 0 && y >= 0 && x + w <= 512 && y + h <= 512,
            `${viewport}: waiting pose comes from the first cell, got ${sprite.source}`);
          assert.equal(sprite.clipped, 0, `${viewport}: cinema crop keeps all opaque body pixels`);
        }
        assert.ok(sprite.bottom - sprite.top >= 32, `${viewport}: legible silhouettes ${JSON.stringify(geometry)}`);
        assert.ok(sprite.bottom <= canvas.bottom, `${viewport}: feet fit canvas`);
        assert.ok(sprite.right + 2 <= controls.left || sprite.bottom + 2 <= controls.top,
          `${viewport}: sprites clear commands ${JSON.stringify({ sprite, controls })}`);
      }
      assert.ok(player.right + 2 <= foe.left, `${viewport}: silhouettes should separate ${JSON.stringify(geometry)}`);
      assert.ok(player.left >= canvas.left && foe.right <= canvas.right, `${viewport}: silhouettes fit canvas`);
      assert.ok(Math.min(player.top, foe.top) > cards.bottom, `${viewport}: sprites clear the status cards ${JSON.stringify({ player, foe, cards })}`);
      if (candidate) {
        const { report } = geometry;
        for (const [side, sprite] of [["player", player], ["foe", foe]]) {
          const feet = canvas.top + report.spriteAnchors[side].feetY * canvas.height / report.canvasH;
          assert.ok(Math.abs(sprite.bottom - feet) <= 2, `${viewport}: ${side} drawn at the reported feet`);
        }
        assert.ok(player.bottom - foe.bottom > 0.1 * (player.bottom - cards.bottom),
          `${viewport}: actual drawings have depth ${JSON.stringify({ player, foe, cards })}`);
        if (width === 1536 && (!fallback || fallback === "cinema")) {
          // Independent screen targets from the 16:9 composition study.
          for (const [actor, x, y, h] of [[player, .235, .945, .60], [foe, .68, .529, .24]]) {
            const cx = (actor.left + actor.right) / 2 - canvas.left;
            assert.ok(Math.abs(cx / canvas.width - x) < .025 &&
              Math.abs((actor.bottom - canvas.top) / canvas.height - y) < .03 &&
              Math.abs((actor.bottom - actor.top) / canvas.height - h) < .055,
            `${viewport}: match the wide Briar Road framing ${JSON.stringify(actor)}`);
          }
        }
      }
      if (level > 5) {
        assert.match(await page.locator(".battler.me").getAttribute("aria-label"), /EXP 9000 of 9575/);
        const experience = page.locator(".me .battle-status-exp");
        assert.equal(await experience.locator(".battle-stat-numbers").innerText(),
          textScale === 2 ? "93%" : "9000/9575", `${viewport}: show experience progress`);
        const meter = experience.getByRole("meter");
        assert.equal(await meter.getAttribute("aria-valuenow"), "9000");
        assert.equal(await meter.getAttribute("aria-valuemax"), "9575");
        assert.deepEqual(geometry.affinities, ["Fire", "Wind", "Celestial", "Void"],
          `${viewport}: both affinities fit on each card`);
        const values = await page.locator(".me .battle-stat-row .battle-stat-numbers").allTextContents();
        assert.equal(values.length, 2);
        for (const value of values) assert.match(value, /^\d{3}\/\d{3}$/, viewport);
      }
      if (timedNotice || writeFailure) {
        assert.ok(toast, `${viewport}: show the save notice`);
        assert.ok(!rectsOverlap(toast, playerCard) && !rectsOverlap(toast, foeCard),
          `${viewport}: toast does not cover status cards`);
        assert.ok(!rectsOverlap(toast, player) && !rectsOverlap(toast, foe),
          `${viewport}: toast does not cover silhouettes`);
        assert.equal(toastRole, writeFailure ? "alert" : "status", `${viewport}: announce save outcome`);
        if (writeFailure) assert.match(await page.locator(".battle-toast").innerText(), /Save failed/);
      }
      if (timedNotice) {
        const notice = page.locator(".battle-toast");
        assert.equal(await notice.innerText(), "The lantern is written.");
        await page.clock.resume();
        if (width === 568 && level > 5 && !fallback) await notice.waitFor({ state: "hidden", timeout: 8_000 });
      }
      if (textScale === 2) {
        assert.deepEqual(geometry.clippedStats, [], `${viewport}: HP, MP and EXP values fit in their cards`);
        assert.deepEqual(geometry.clippedCommands, [], `${viewport}: action labels are fully visible`);
        if (width > 320 && level === 5) await checkEnlargedSkillMenu(page, viewport);
      }
      console.log(`[battle-stage-browser] wide pairing ok ${viewport}`);
    }, { context: { hasTouch: textScale === 2 } });
  }
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await withBrowser(async (page) => {
      await enterReferenceBattle(page);
      const restoredSave = page.getByRole("status").filter({ hasText: "The lantern remembers." });
      assert.equal(await restoredSave.evaluate((notice) => getComputedStyle(notice).clipPath), "inset(50%)",
        "the save-resume announcement stays available to assistive tech without painting over the creatures");
      const escaped = await page.locator(".battle-stat-numbers").evaluateAll((stats) => stats.flatMap((stat) => {
        const range = document.createRange();
        range.selectNodeContents(stat);
        const text = range.getBoundingClientRect();
        const card = stat.closest(".battle-status-card").getBoundingClientRect();
        return text.left < card.left || text.right > card.right || text.right > innerWidth
          ? [{ text: stat.textContent, right: text.right, cardRight: card.right }]
          : [];
      }));
      assert.deepEqual(escaped, [], `${viewport.width}×${viewport.height} portrait HP and MP stay on their own cards at 200% text`);
      const preview = page.locator(".battle-selection");
      assert.match(await preview.innerText(), /Strike.*Physical/s);
      const previewFits = () => preview.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const spans = [...element.children].map((child) => {
          const range = document.createRange();
          range.selectNodeContents(child);
          return range.getBoundingClientRect();
        });
        return spans.every((text, index) =>
          text.left >= bounds.left - 1 && text.right <= bounds.right + 1 &&
          text.top >= bounds.top - 1 && text.bottom <= bounds.bottom + 1 &&
          spans.slice(index + 1).every((other) =>
            text.right <= other.left || other.right <= text.left || text.bottom <= other.top || other.bottom <= text.top));
      });
      assert.ok(await previewFits(), "the selected action facts fit without overlap at 200% text");
      if (viewport.width === 320) {
        // DejaVu Sans wraps earlier than the default font on many runners.
        const wideFont = await page.addStyleTag({
          content: '.battle-selection { font-family: "DejaVu Sans", var(--font-sans); }',
        });
        try {
          assert.ok(await previewFits(), "all selected action facts fit at 320px with a wide font and 200% text");
        } finally {
          await wideFont.evaluate(node => node.remove());
        }
      }
      const panel = page.locator("#battle-details-dialog .battle-reading-body");
      await page.screenshot({ path: join(artifactDir, `battle-readouts-${viewport.width}x${viewport.height}-200.png`) });

      await page.getByRole("button", { name: "Skills", exact: true }).tap();
      await page.locator('.battle-controls[data-battle-phase="skills"]').waitFor({ timeout: 5000 }).catch(async (error) => {
        await page.screenshot({ path: join(artifactDir, `skill-open-failed-${viewport.width}.png`) });
        throw error;
      });
      const secondSkill = page.locator('[data-battle-row="1"]');
      const fullyVisible = await secondSkill.evaluate((row) => {
        const list = row.closest(".battle-controls-body");
        const bounds = row.getBoundingClientRect();
        const visible = list.getBoundingClientRect();
        return bounds.top >= visible.top && bounds.bottom <= visible.bottom + 1;
      });
      assert.equal(fullyVisible, true, "the second technique fits above the action controls at 200% text");
      await secondSkill.tap();
      await page.getByRole("button", { name: "Details for Rootgrasp" }).tap();
      await panel.waitFor({ state: "visible" });
      assert.match(await panel.innerText(), /rootgrasp/i);
      const detailGeometry = await panel.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const title = element.querySelector(".battle-details-title").getBoundingClientRect();
        const copy = element.querySelector(".battle-details-copy").getBoundingClientRect();
        return {
          titleFits: title.top >= bounds.top && title.bottom <= bounds.bottom,
          copyStartsBelowTitle: copy.top >= title.bottom && copy.top < bounds.bottom,
          fitsWidth: element.scrollWidth <= element.clientWidth + 1,
        };
      });
      assert.deepEqual(detailGeometry, { titleFits: true, copyStartsBelowTitle: true, fitsWidth: true });
      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Back", exact: true }).tap();
      assert.equal(await page.locator(".battle-controls").getAttribute("data-battle-phase"), "command");
    }, { textScale: 2, context: { viewport, isMobile: true, hasTouch: true } });
  }
  await checkWideSilhouettes();
  for (const vp of VIEWPORTS) {
    await withBrowser(async (page) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await enterReferenceBattle(page);
      const geometry = await page.evaluate(() => {
        const rect = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom };
        };
        const canvas = document.querySelector(".game-canvas");
        const viewport = document.querySelector(".viewport");
        const cr = canvas?.getBoundingClientRect();
        const vr = viewport?.getBoundingClientRect();
        const report = window.__battleStageReport;
        return {
          report,
          canvas: rect(".game-canvas"),
          stage: rect(".game-root > .stage"),
          viewport: rect(".viewport"),
          controls: rect(".battle-controls"),
          playerCard: rect(".battler.me"),
          foeCard: rect(".battler.foe"),
          canvasInternal: canvas ? { w: canvas.width, h: canvas.height } : null,
          canvasCss: cr && vr ? { w: cr.width, h: cr.height, vw: vr.width, vh: vr.height } : null,
          playerName: document.querySelector(".battler.me .battle-status-name")?.textContent,
          foeName: document.querySelector(".battler.foe .battle-status-name")?.textContent,
          playerHp: document.querySelector(".battler.me .battle-stat-numbers")?.textContent,
          actions: [...document.querySelectorAll(".battle-action")].map((el) => {
            const b = el.getBoundingClientRect();
            return { text: el.getAttribute("data-command"), w: b.width, h: b.height, disabled: el.getAttribute("aria-disabled") };
          }),
        };
      });
      assert.ok(geometry.report, `${vp.name}: stage report missing`);
      assert.equal(geometry.report.presentation, vp.family, `${vp.name}: presentation`);
      assert.ok(geometry.stage, `${vp.name}: stage metrics missing`);
      assert.ok(geometry.canvasCss, `${vp.name}: canvas metrics missing`);
      // Compare to the stage, not .viewport: the viewport is sized *from* the
      // canvas, so comparing them would be tautological.
      assert.ok(
        Math.abs(geometry.canvas.w - geometry.stage.w) <= 12 &&
          Math.abs(geometry.canvas.h - geometry.stage.h) <= 12,
        `${vp.name}: canvas must fill its stage, got canvas ${JSON.stringify(geometry.canvas)} stage ${JSON.stringify(geometry.stage)}`,
      );
      assert.ok(
        Math.abs(geometry.canvasInternal.w / geometry.canvasInternal.h - geometry.canvasCss.w / geometry.canvasCss.h) < 0.01,
        `${vp.name}: canvas backing aspect must match its CSS box`,
      );
      // Ground contact and silhouette clearance, mapped to CSS pixels.
      const { spriteAnchors, groundY, canvasH, canvasW } = geometry.report;
      const scaleY = geometry.canvasCss.h / canvasH;
      const near = geometry.canvas.y + spriteAnchors.player.feetY * scaleY;
      const far = geometry.canvas.y + spriteAnchors.foe.feetY * scaleY;
      assert.ok(Math.abs(spriteAnchors.player.feetY - groundY) < 0.01,
        `${vp.name}: player feet establish the near plane`);
      if (candidate) {
        const status = Math.max(geometry.playerCard.bottom, geometry.foeCard.bottom);
        assert.ok(near - far > 0.1 * (near - status), `${vp.name}: opponent stands farther up the field`);
        if (vp.family === "desktop") {
          assert.ok(near - far > .35 * geometry.canvasCss.h, `${vp.name}: wide shot keeps foreground depth`);
          assert.ok(geometry.controls.x > geometry.canvas.x + geometry.canvasCss.w / 2,
            `${vp.name}: commands sit in the right half of the stage`);
        }
      } else {
        assert.ok(Math.abs(spriteAnchors.foe.feetY - groundY) < 0.01,
          `${vp.name}: classic battle retains a shared ground line`);
      }
      const mid = geometry.canvas.x + (spriteAnchors.player.cx + spriteAnchors.foe.cx) / 2 *
        geometry.canvasCss.w / canvasW;
      assert.ok(far < geometry.controls.y - 2 && (near < geometry.controls.y - 2 ||
        (candidate && mid < geometry.controls.x - 2)),
      `${vp.name}: feet must clear the dock above or beside it`);
      // Status cards: player upper-left, foe upper-right, same top band.
      assert.ok(geometry.playerCard && geometry.foeCard, `${vp.name}: both status cards render`);
      assert.ok(geometry.playerCard.x < geometry.foeCard.x, `${vp.name}: player card left of foe card`);
      assert.ok(
        Math.abs(geometry.playerCard.y - geometry.foeCard.y) < 1.5,
        `${vp.name}: status cards share a top edge`,
      );
      assert.ok(geometry.playerCard.bottom < geometry.controls.y, `${vp.name}: status cards clear the dock`);
      assert.equal(geometry.playerName, "Briarling", `${vp.name}: live player name`);
      assert.equal(geometry.foeName, "Galeskip", `${vp.name}: live foe name`);
      assert.match(geometry.playerHp ?? "", /^\d+\s*\/\s*\d+$/, `${vp.name}: live HP readout`);
      assert.equal(geometry.actions.length, 6, `${vp.name}: six command slots`);
      if (vp.name === "390x844") {
        assert.ok(geometry.controls.h <= geometry.canvas.h * 0.41,
          `${vp.name}: the dock must leave room for the arena (${geometry.controls.h}px of ${geometry.canvas.h}px)`);
        assert.ok(geometry.playerCard.y >= geometry.canvas.y + 35,
          `${vp.name}: the status cards should sit closer to the tall arena's creatures`);
      }
      for (const action of geometry.actions) {
        assert.ok(action.h >= 44, `${vp.name}: ${action.text} height ${action.h}`);
        assert.ok(action.w >= 44, `${vp.name}: ${action.text} width ${action.w}`);
      }
      await page.screenshot({ path: join(artifactDir, `battle-stage-${vp.name}.png`) });
    });
    console.log(`[battle-stage-browser] ok ${vp.name}`);
  }
  console.log("[battle-stage-browser] every family fills its stage and clears the dock");
} finally {
  server.close();
}
