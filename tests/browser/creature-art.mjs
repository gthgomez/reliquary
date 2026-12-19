/** Capture a real battle reached through a walk or a landmark. No QA controls.
 * node --experimental-strip-types tests/browser/creature-art.mjs <static> <digest> <output> [map...]
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast, SPECIES } from "../../src/game/content.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { MAPS } from "../../src/game/maps.ts";
import { encounterAt, rollEncounter } from "../../src/game/world/encounters.ts";
import { journeyEncounterRandom } from "../../src/game/world/journey-seed.ts";
import { isOccupied } from "../../src/game/world/movement.ts";
import { elderhallNightEncounterAt } from "../../src/game/world/elderhall-revisited.ts";
import { landscapeKeys } from "../../src/game/render/landscape.ts";
import { familyKeys } from "../../src/game/render/pose-art.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const [root, digest, output, ...selected] = process.argv.slice(2);
assert.ok(root && output && /^[a-f0-9]{64}$/.test(digest));
const staticRoot = resolve(root);
assert.equal(elderhallArtifactDigest(staticRoot), digest);
const cases = {
  briar_road: ["emberkit", "gutterrat"],
  wildwood: ["mirewhelp", "sunhart"],
  elderhall: ["briarling", "mothwisp"],
  elderhall_cellar: ["briarling", "gravepup"],
  mirefen: ["thornback", "bogwallow"],
  crownpool: ["riverguard", "bogslime"],
  ashenbarrow: ["pyrefox", "ashforged_ironnewt"],
  autumn_sanctuary: ["hollowowl", "mothwisp"],
  ashvale_manor: ["bellmantle", "sootmantle"],
  reedcrypt_reservoir: ["lockwarden", "fenwitch"],
  cairn_vault: ["tidemark", "cairnmaw", 7, 4, "Call the keeper"],
  meridian_well: ["crownwyrm", "vesperion", 7, 4, "Answer the star"],
  westroad_heart: ["elderbramble", "fenwitch", 6, 4, "Call the guardian"],
  briar_camp: ["galeskip", "gutterrat", 6, 8, "Duel"],
  warden_hall: ["mirewhelp", "ironnewt", 7, 5, "Begin the trial"],
  thornkeep: ["emberkit", "ironnewt", 11, 7, "Begin the trial"],
};
const sizes = { desktop: [1280, 800], portrait: [390, 844], landscape: [844, 390] };
const view = process.env.SCENE_ART_VIEW ?? "desktop";
const [width, height] = sizes[view];
const reduced = process.env.SCENE_ART_REDUCED === "1";
const fallback = process.env.SCENE_ART_MODE === "fallback";
const baseline = process.env.SCENE_ART_MODE === "baseline";
const clips = process.env.SCENE_ART_VIDEO === "1";
const immediate = process.env.SCENE_ART_IMMEDIATE === "1";
const capture = process.env.SCENE_ART_SAMPLES === "1";
const touch = view !== "desktop";
const args = { digest, view, reduced, fallback, baseline, clips, immediate, width, height, samples: [] };
const flags = {
  starter: true, trial: true, boss_slime: true, westroad_bell_answered: true, westroad_watch_first_win: true, sela_pledged: true,
  cairn_inscription_read: true, meridian_inscription_read: true, reedcrypt_sluice_open: true,
};
function approach(map, species) {
  const open = (x,y) => !isOccupied(map, flags, x,y) && !map.warps.some(w => w.x === x && w.y === y);
  for (let y = 1; y < map.ground.length - 1; y++) {
    for (let x = 1; x < map.ground[y].length - 1; x++) {
      const def = elderhallNightEncounterAt(map.id, x, y, 1320) ?? encounterAt(map, x,y);
      if (!def?.rate || !def.encounters.some(e => e.species === species) || !open(x,y)) continue;
      for (const [dx,dy,dir,key,button] of [[0,1,3,"KeyW","North"], [1,0,1,"KeyA","West"], [-1,0,2,"KeyD","East"], [0,-1,0,"KeyS","South"]]) {
        if (!open(x+dx,y+dy)) continue;
        for (let runSeed = 1; runSeed < 20000; runSeed++) {
          const pick = rollEncounter(def, journeyEncounterRandom({ mode: "seeded", runSeed, eligibleStep: 0 }));
          if (pick?.species === species) return { x: x+dx, y: y+dy, dir, runSeed, key, button, level: pick.level };
        }
      }
    }
  }
  throw new Error("No route to " + species + " in " + map.id);
}

function fixture(mapId, lead, start) {
  const companion = makeBeast(lead, start.level ? Math.max(5, start.level) : 28, { random: () => .48 });
  companion.uid = "illustrated-lead";
  const reserve = makeBeast("pebblet", 12, { random: () => .5 });
  reserve.uid = "illustrated-reserve";
  return {
    version: 12, worldRevision: 5, playerName: "Rowan", mapId, x: start.x, y: start.y, dir: start.dir,
    worldMinutes: ["meridian_well","elderhall"].includes(mapId) ? 1320 : 540, gold: 200, playTime: 0,
    inventory: { tonic: 3, greater_tonic: 2, etherdrop: 1, salve: 1, panacea: 1, common_sigil: 4, thorn_sigil: 3, relic_sigil: 1 },
    party: [companion, reserve], box: [], flags: { ...flags, trial: !["warden_hall","thornkeep"].includes(mapId), ...(mapId === "meridian_well" ? { cairnmaw_trial_complete: true } : {}) },
    seen: { [lead]: true, pebblet: true }, caught: { [lead]: true, pebblet: true }, journeySeed: start.runSeed,
  };
}

async function visit(browser, url, mapId) {
  const [lead, foe, x, y, challenge] = cases[mapId];
  const start = challenge ? { x, y, dir: 3, runSeed: 9 } : approach(MAPS[mapId], foe);
  const save = fixture(mapId, lead, start);
  const errors = [];
  const sample = { mapId, lead, foe, start, errors };
  args.samples.push(sample);
  const viewport = { width, height };
  const context = await browser.newContext({
    viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, serviceWorkers: "block",
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(clips ? { recordVideo: { dir: output, size: viewport } } : {}),
  });
  const page = await context.newPage();
  const video = page.video();
  page.setDefaultTimeout(11500);
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + new URL(r.url()).pathname); });
  const button = name => page.getByRole("button", { name, exact: true });
  const act = target => touch ? target.tap() : target.click();
  const shot = what => page.screenshot({ path: join(output, mapId + "-" + what + ".png") });
  try {
    if (fallback) {
      sample.aborts = 0;
      await page.route("**/game/landscapes/*", r => { sample.aborts++; return r.abort(); });
      await page.route("**/game/poses/battle_*", r => { sample.aborts++; return r.abort(); });
    }
    await page.addInitScript(({ key, save }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save });
    await page.goto(url);
    await act(button("Continue"));
    await worldMap(page, mapId).waitFor();
    await button("Menu").waitFor();
    assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)), false);
    const keys = [...familyKeys("battle", [lead,foe]), ...landscapeKeys(mapId, mapId === "thornkeep" ? "keep" : MAPS[mapId].battleBg)];
    if (!baseline && !fallback && !immediate) await page.waitForFunction(list =>
      list.every(k => performance.getEntriesByName("reliquary:image-decode:" + k).length), keys);
    if (challenge) {
      await page.keyboard.press("KeyZ");
      const next = page.locator(".dialog-scene .dialog-next");
      for (let i=0; i<7; i++) {
        await next.waitFor();
        const name = await next.innerText();
        await act(next);
        if (name === challenge) break;
      }
    } else if (touch) await act(button(start.button));
    else await page.keyboard.press(start.key, { delay: 95 });
    const command = page.locator('[data-battle-phase="command"]');
    await command.waitFor();
    await page.locator(".battler.foe").getByText(SPECIES[foe].name, { exact: true }).waitFor();
    if (fallback) assert.ok(sample.aborts > 0);
    sample.stage = await page.locator(".game-canvas").evaluate(c => [c.width, c.height]);
    sample.hud = await page.locator(".battle-controls").innerText();
    const missing = () => page.evaluate(list => list.filter(k =>
      !performance.getEntriesByName("reliquary:image-decode:" + k).length), keys);
    sample.pendingAtCommand = await missing();
    await shot("command");
    await page.waitForTimeout(375);
    await shot("ready");

    if (capture) {
      await page.evaluate(() => {
        const source = document.querySelector(".game-canvas");
        const frame = document.createElement("canvas");
        frame.width = 5 * source.width;
        frame.height = 4 * source.height;
        const pen = frame.getContext("2d");
        let next=0, n=0;
        window.artProof = new Promise(resolve => {
          const snap = now => {
            if (now >= next) {
              pen.drawImage(source, n%5 * source.width, Math.floor(n/5)*source.height);
              n++;
              next = now + 70;
            }
            if (n === 20) resolve(frame.toDataURL().split(",")[1]);
            else requestAnimationFrame(snap);
          };
          requestAnimationFrame(snap);
        });
      });
    }
    const previous = await page.locator(".battler.foe [role=meter]").first().getAttribute("aria-valuenow");
    await act(button("Strike"));
    await page.waitForFunction(() => document.querySelector(".battle-controls")?.getAttribute("data-battle-phase") !== "command");
    await shot("strike");
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.getAttribute("data-battle-phase")));
    sample.after = await page.locator(".battle-controls").getAttribute("data-battle-phase");
    sample.hp = [previous, await page.locator(".battler.foe [role=meter]").first().getAttribute("aria-valuenow",{ timeout:800 }).catch(() => null)];
    await shot("turn");
    sample.pendingAfterTurn = await missing();
    if (!baseline && !fallback) assert.deepEqual(sample.pendingAfterTurn, [], "missing encounter art after a turn");
    if (capture) {
      const encoded = await page.evaluate(() => window.artProof);
      await writeFile(join(output, mapId + "-poses.png"), Buffer.from(encoded,"base64"));
    }
    assert.notEqual(sample.after, "lose");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  } catch (error) {
    errors.push(String(error.stack || error));
    await shot("error").catch(() => {});
  } finally {
    await context.close();
    if (video) {
      await video.saveAs(join(output, mapId + ".webm"));
      await video.delete();
    }
  }
  console.log(mapId, errors.length ? errors[0] : "PASS", sample.hp);
  await writeFile(join(output, "results.json"), JSON.stringify(args, null, 2));
}
await mkdir(output);
const { server, baseUrl } = await startStaticServer(0, { getRoot: () => staticRoot });
let browser;
try {
  browser = await launchQaChrome();
  args.browser = browser.version();
  for (const mapId of selected.length ? selected : Object.keys(cases)) await visit(browser, baseUrl, mapId);
  assert.ok(args.samples.length && args.samples.every(s => !s.errors.length), "Check results.json");
  assert.equal(elderhallArtifactDigest(staticRoot), digest);
} finally {
  await browser?.close();
  server.close();
}
