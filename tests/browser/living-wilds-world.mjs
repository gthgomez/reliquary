/**
 * Matched production-mode captures with real keyboard movement from prepared
 * scene saves. Random encounters are disabled for the traversal assertions.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import {
  launchQaChrome, openLantern, startStaticServer, worldMap,
} from "./helpers.mjs";

const baseline = process.argv.includes("--baseline");
const output = process.env.RELIQUARY_WORLD_EVIDENCE ?? "qa-evidence/living-wilds-world";
const scenes = [
  { mapId: "crownpool", x: 6, y: 7, short: "shoreline" },
  { mapId: "crownpool", x: 14, y: 8, short: "shrine" },
  { mapId: "crownpool", x: 4, y: 16, short: "dry-bank" },
  { mapId: "briar_road", x: 11, y: 10, short: "cart-track" },
  { mapId: "briar_road", x: 11, y: 21, short: "cedar-seep" },
];
const sizes = [
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
];
const report = { revision: process.env.RELIQUARY_WORLD_REVISION, baseline, samples: [], traversals: [], requests: {}, errors: [] };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const sha256 = (content) => createHash("sha256").update(content).digest("hex");

async function position(page) {
  const lantern = await openLantern(page);
  await lantern.getByRole("button", { name: "Save", exact: true }).click();
  await lantern.waitFor({ state: "hidden" });
  return page.evaluate(() => {
    const { mapId, x, y } = JSON.parse(localStorage.getItem("reliquary.save.v3"));
    return { mapId, x, y };
  });
}

async function step(page, key) {
  await page.keyboard.press(key, { delay: 70 });
  // Let the committed grid step settle before opening the pause menu.
  await page.waitForTimeout(230);
}

await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
try {
  const worker = await (await fetch(new URL("/sw.js", baseUrl))).text();
  for (const path of ["living-wilds-crownpool.png", "living-wilds-briar-road.png"]) {
    assert.equal(worker.includes(`game/props/${path}`), !baseline, `${path} offline precache membership`);
  }
  report.browser = browser.version();
  for (const { width, height, touch } of sizes) {
    for (const { mapId, x, y, short } of scenes) {
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch,
        reducedMotion: "reduce", serviceWorkers: "block",
      });
      try {
        const page = await context.newPage();
        page.on("pageerror", (error) => report.errors.push(error.message));
        page.on("response", (response) => {
          const { pathname } = new URL(response.url());
          if (pathname.startsWith("/game/props/living-wilds-")) report.requests[pathname] = response.status();
        });
        const companion = makeBeast("mirewhelp", 14, { random: () => 0.5 });
        companion.uid = "world-evidence-mirewhelp";
        await page.addInitScript((initial) => {
          localStorage.setItem("reliquary.save.v3", JSON.stringify(initial));
          Math.random = () => 0.99;
        }, {
          version: 6, worldRevision: 5, playerName: "Rowan", mapId, x, y, dir: 0,
          gold: 120, playTime: 0, inventory: { tonic: 2 }, party: [companion], box: [],
          flags: { starter: true, trial: true, ending: true, ending_seen: true },
          seen: { mirewhelp: true }, caught: { mirewhelp: true }, worldMinutes: 540,
        });
        await page.goto(baseUrl);
        await button(page, "Continue").click();
        await worldMap(page, mapId).waitFor();
        await button(page, "Menu").waitFor();
        await page.locator(".location-arrival-banner").waitFor({ state: "hidden", timeout: 6_000 });
        assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)), false,
          "world art evidence requires a build without browser-test controls");
        const file = `${short}-${width}x${height}.png`;
        const png = await page.screenshot({ path: join(output, file), animations: "disabled" });
        const canvas = await page.locator(".game-root canvas").boundingBox();
        report.samples.push({ file, mapId, x, y, width, height, canvas, sha256: sha256(png) });

        if (width !== 1280) continue;
        if (short === "shoreline") {
          await step(page, "ArrowUp");
          const blocked = await position(page);
          assert.deepEqual(blocked, { mapId, x, y }, "deep water blocks the shore approach");
          await step(page, "ArrowRight");
          const bank = await position(page);
          assert.deepEqual(bank, { mapId, x: x + 1, y }, "the adjacent wet bank remains walkable");
          report.traversals.push({ blocked, bank });
        } else if (short === "shrine") {
          await step(page, "ArrowUp");
          const approach = await position(page);
          assert.deepEqual(approach, { mapId, x, y: y - 1 }, "the shrine approach remains walkable");
          await step(page, "ArrowUp");
          const blocked = await position(page);
          assert.deepEqual(blocked, approach, "the shrine footprint remains solid");
          report.traversals.push({ approach, blocked });
        } else if (short === "cedar-seep") {
          await step(page, "ArrowUp");
          const trail = await position(page);
          assert.deepEqual(trail, { mapId, x, y: y - 1 }, "the Briar trail remains walkable");
          await step(page, "ArrowLeft");
          const verge = await position(page);
          assert.deepEqual(verge, { mapId, x: x - 1, y: y - 1 }, "the trail's edge remains walkable");
          report.traversals.push({ trail, verge });
        }
      } finally {
        await context.close();
      }
    }
  }
  const expected = baseline ? {} : {
    "/game/props/living-wilds-crownpool.png": 200,
    "/game/props/living-wilds-briar-road.png": 200,
  };
  assert.deepEqual(report.requests, expected, "both regional paintings must load through the scene inventory");
  assert.deepEqual(report.errors, []);
  console.log(`Living Wilds world art passed ${report.samples.length} viewport captures and ${report.traversals.length} traversal checks.`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2));
}
