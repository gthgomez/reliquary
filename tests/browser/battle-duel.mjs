/** A normal entry from a local Briar Road save, with no engine hooks.
 * Run on the candidate build. RELIQUARY_DUEL_PATH can be gpu, cpu or painted. */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { enterBriarRoadBattle, startStaticServer, withBrowser } from "./helpers.mjs";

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
      inventory: {tonic: 3, common_sigil: 3}, flags: {starter: true}, seen: {emberkit: true}, caught: {emberkit: true} };
    if (expected === "painted") await page.route("**/*.rig", route => route.fulfill({status: 200, body: "truncated"}));
    await page.addInitScript(({key, save, software}) => {
      localStorage.setItem(key, JSON.stringify(save));
      window.roll = .01;
      Math.random = () => window.roll;
      window.__reliquaryJourneyRandom = () => window.roll;
      // Count the draws which actually reach the game canvas. A successful
      // model request alone is insufficient to prove the renderer was used.
      const modes = new WeakMap();
      // AssetScheduler verifies the response and decodes an object URL.
      // Follow the very same blob so fetching the sheet as a backup doesn't
      // get counted as a draw.
      const sheets = new WeakSet();
      const urls = new Set();
      const blob = Response.prototype.blob;
      Response.prototype.blob = async function() {
        const data = await blob.call(this);
        if (/cinema\/(emberkit|gutterrat)\.webp$/.test(this.url)) sheets.add(data);
        return data;
      };
      const create = URL.createObjectURL;
      URL.createObjectURL = function(data) {
        const url = create.call(this, data);
        if (sheets.has(data)) urls.add(url);
        return url;
      };
      const stats = window.duelDraws = { cpu: 0, gpu: 0, painted: 0 };
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (software && kind === "webgl2") return null;
        const result = get.call(this, kind, ...args);
        if (result && kind === "webgl2") modes.set(this, "gpu");
        return result;
      };
      const ctx = CanvasRenderingContext2D.prototype;
      const put = ctx.putImageData, draw = ctx.drawImage;
      ctx.putImageData = function(...args) {
        if (args.length === 7) modes.set(this.canvas, "cpu");
        return put.apply(this, args);
      };
      ctx.drawImage = function(source, ...args) {
        const mode = modes.get(source);
        if (mode) stats[mode]++;
        if (urls.has(source.src)) stats.painted++;
        return draw.call(this, source, ...args);
      };
    }, { key: SAVE_KEY, save, software: expected === "cpu" });
    await page.goto(baseUrl, {waitUntil: "networkidle"});
    const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
    await button("Continue").click();
    await enterBriarRoadBattle(page);
    const command = page.locator('.battle-controls[data-battle-phase="command"]');
    await command.waitFor();
    await page.waitForFunction(mode => mode ? window.duelDraws[mode] >= 2
      : window.duelDraws.gpu + window.duelDraws.cpu >= 2, expected);
    await page.screenshot({path: join(dir, "command.png")});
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
