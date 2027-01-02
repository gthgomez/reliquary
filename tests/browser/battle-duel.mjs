/** A normal entry from a local Briar Road save, with no engine hooks.
 * Run on the candidate build. RELIQUARY_DUEL_PATH can be gpu, cpu or painted. */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { enterBriarRoadBattle, observeDuelSurfaces, startStaticServer, withBrowser } from "./helpers.mjs";

// Read the independently exported mesh headers. New sculpts legitimately
// change the index count, while a skipped actor must still fail the test.
const indices = ["emberkit","gutterrat"].map(id => {
  const rig = readFileSync(new URL("../../public/game/cinema/"+id+".rig",import.meta.url));
  assert.equal(rig.toString("ascii",0,4),"RD02");
  return 3*rig.readUInt32LE(8);
});
assert.equal(new Set([...indices,40*40*6]).size,3);
const expected = process.env.RELIQUARY_DUEL_PATH;
const dir = join(process.env.RELIQUARY_BROWSER_ARTIFACTS ?? "artifacts/browser", "duel-" + (expected ?? "default"));
mkdirSync(dir, {recursive: true});
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async page => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const lead = makeBeast("emberkit", 5, {random: () => .5});
    const save = { version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
      mapId: "briar_road", x: 4, y: 22, dir: 2, party: [lead], box: [], gold: 230, playTime: 0,
      inventory: {tonic: 3, common_sigil: 3, thorn_sigil: 2, relic_sigil: 2}, flags: {starter: true}, seen: {emberkit: true}, caught: {emberkit: true} };
    if (expected === "painted") await page.route("**/*.rig", route => route.fulfill({status: 200, body: "truncated"}));
    await observeDuelSurfaces(page);
    await page.addInitScript(({key, save, software, indices}) => {
      localStorage.setItem(key, JSON.stringify(save));
      window.roll = .01;
      Math.random = () => window.roll;
      window.__reliquaryJourneyRandom = () => window.roll;
      // Count the draws which actually reach the game canvas. A successful
      // model request alone is insufficient to prove the renderer was used.
      const sides = window.duelSides = new Set();
      // AssetScheduler verifies the response and decodes an object URL.
      // Follow the very same blob so fetching the sheet as a backup doesn't
      // get counted as a draw.
      const sheets = new WeakSet();
      const rowan = window.rowanFrames = { command: 0, pact: 0, skinned: 0 };
      const cast = new WeakMap(), castUrls = new Map();
      const urls = new Set();
      const blob = Response.prototype.blob;
      Response.prototype.blob = async function() {
        const data = await blob.call(this);
        if (/cinema\/(emberkit|gutterrat)\.webp$/.test(this.url)) sheets.add(data);
        if (this.url.endsWith("/rowan_commands.webp")) cast.set(data, "command");
        if (this.url.endsWith("/rowan_pact.webp")) cast.set(data, "pact");
        return data;
      };
      const create = URL.createObjectURL;
      URL.createObjectURL = function(data) {
        const url = create.call(this, data);
        if (sheets.has(data)) urls.add(url);
        if (cast.has(data)) castUrls.set(url, cast.get(data));
        return url;
      };
      const stats = window.duelDraws = { cpu: 0, gpu: 0, painted: 0 };
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (software && kind === "webgl2") return null;
        return get.call(this, kind, ...args);
      };
      const batches = new WeakMap();
      const webgl = WebGL2RenderingContext.prototype;
      const elements = webgl.drawElements;
      webgl.drawElements = function (...args) {
        const result = elements.apply(this, args);
        if (this.canvas.dataset.briarStage === "3.5" && args[0] === this.TRIANGLES && args[2] === this.UNSIGNED_SHORT) {
          const counts = batches.get(this.canvas) ?? new Set();
          counts.add(args[1]);
          batches.set(this.canvas, counts);
        }
        return result;
      };
      const ctx = CanvasRenderingContext2D.prototype;
      const draw = ctx.drawImage;
      ctx.drawImage = function(source, ...args) {
        if (this.canvas.classList.contains("game-canvas") && this.globalAlpha > 0) {
          const counts = batches.get(source);
          if (counts) {
            // Require the two exported rig index counts in the visible pass.
            if (counts.has(indices[0])) { stats.gpu++; sides.add("player"); }
            if (counts.has(indices[1])) { stats.gpu++; sides.add("foe"); }
            if (counts.has(40 * 40 * 6)) {
              rowan.skinned++;
              rowan[source.dataset.briarShot === "pact" ? "pact" : "command"]++;
            }
            batches.delete(source);
          }
          const mode = window.duelSurfaces.get(source);
          if (mode && args.length === 8) {
            stats[mode]++;
            sides.add(this.getTransform().a < 0 ? "foe" : "player");
          }
          if (castUrls.has(source.src)) rowan[castUrls.get(source.src)]++;
          const rowanClip = source.dataset?.rowanMotion;
          if (rowanClip) {
            rowan.skinned++;
            rowan[rowanClip === "pact" ? "pact" : "command"]++;
          }
          if (urls.has(source.src)) stats.painted++;
        }
        return draw.call(this, source, ...args);
      };
    }, { key: SAVE_KEY, save, indices, software: expected === "cpu" });
    await page.goto(baseUrl, {waitUntil: "networkidle"});
    const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
    await button("Continue").click();
    await enterBriarRoadBattle(page);
    const command = page.locator('.battle-controls[data-battle-phase="command"]');
    await command.waitFor();
    await page.waitForFunction(mode => mode === "painted" ? window.duelDraws.painted >= 2
      : window.duelSides.size === 2 && (!mode || window.duelDraws[mode] >= 2), expected);
    await page.waitForFunction(() => window.rowanFrames.command > 0);
    if (expected === "cpu") assert.equal(await page.evaluate(() => window.rowanFrames.skinned), 0);
    if (process.env.RELIQUARY_ROWAN_WEBGL === "1") await page.waitForFunction(() => window.rowanFrames.skinned > 0);
    await page.screenshot({path: join(dir, "command.png")});
    if (process.env.RELIQUARY_PACT === "1") {
      for (const [sigil, roll] of [["Common", .99], ["Thorn", .01]]) {
        const poses = await page.evaluate(r => { window.roll = r; return window.rowanFrames.pact; }, roll);
        await button("Bind").click();
        await page.locator(".battle-controls-body ul.cmd button", { hasText: sigil + " Sigil" }).first().click();
        const confirm = page.locator(".battle-submenu-apply");
        if (await confirm.isVisible()) await confirm.click();
        await page.waitForFunction(n => window.rowanFrames.pact > n, poses);
        await page.screenshot({path: join(dir, sigil + "-draw.png")});
        if (sigil === "Common") {
          await command.waitFor();
          assert.match(await page.locator(".battle-ui").innerText(), /23\s*\/\s*26/);
        }
      }
      await page.locator('.battle-controls[data-outcome="bound"]').waitFor();
      assert.match(await page.locator(".battle-ui").innerText(), /Gutterrat joined you/);
      await page.screenshot({path: join(dir, "joined.png")});
      assert.deepEqual(errors, []);
      console.log("[duel] Two casts, one counter, one new companion", await page.evaluate(() => window.rowanFrames));
      return;
    }
    await button("Skills").click();
    await page.evaluate(() => {
      window.roll = .5;
      for (const key in window.duelDraws) window.duelDraws[key] = 0;
    });
    await button(/^Cinder /).click();
    await command.waitFor({state: "hidden"});
    await command.waitFor();
    const ui = await page.locator(".battle-ui").innerText();
    assert.match(ui, /23\s*\/\s*26/);
    assert.match(ui, /11\s*\/\s*17/);
    assert.match(ui, /\b4\s*\/\s*14/);
    await button("Strike").click();
    await page.locator('.battle-controls[data-battle-phase="win"]').waitFor({timeout: 12000});
    const counts = await page.evaluate(() => window.duelDraws);
    assert.ok((expected ? counts[expected] : counts.gpu + counts.cpu) > 6, JSON.stringify(counts));
    if (expected === "painted") assert.equal(counts.cpu + counts.gpu, 0);
    else assert.equal(counts.painted, 0);
    assert.deepEqual(errors, []);
    await page.screenshot({path: join(dir, "win.png")});
    writeFileSync(join(dir, "result.json"), JSON.stringify({ui, counts, errors}, null, 2));
    console.log("[duel] Cinder, Nip, Strike and win", counts);
  }, { context: {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1} });
} finally {
  server.close();
}
