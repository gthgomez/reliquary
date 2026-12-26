import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { launchQaChrome } from "./helpers.mjs";
import { backtrack, installImageLedger, measureDoor, saveAfterArrival } from "./transition-probes.mjs";

// Exercise the probe in a browser with the game's scheduler and two generated
// images. The door and save UI are controlled fixtures, not game evidence.
test("save delay stays outside door timing and backtracking reuses decoded images", async t => {
  const browser = await launchQaChrome();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(installImageLedger);
  const scheduler = stripTypeScriptTypes(readFileSync(new URL("../../src/game/asset-scheduler.ts", import.meta.url), "utf8"));
  await page.route("https://probe.test/**", route => {
    if (route.request().url().endsWith("scheduler.js")) {
      return route.fulfill({ contentType: "text/javascript", body: scheduler });
    }
    return route.fulfill({ contentType: "text/html", body: `
      <main data-world-map="home"><button class="hud-menu">Menu</button></main>
      <button hidden>Save</button><output></output>
    ` });
  });
  await page.goto("https://probe.test/");
  await page.evaluate(async () => {
    const { AssetPriority, AssetScheduler } = await import("/scheduler.js");
    const art = ["home", "elderhall"].map((key, i) => {
      const canvas = document.createElement("canvas");
      canvas.width = 10 + i;
      canvas.height = 10;
      return { key, url: canvas.toDataURL(), type: "image" };
    });
    const scheduler = new AssetScheduler(art, () => {});
    window.disposeProbe = () => scheduler.dispose();
    const map = document.querySelector("main");
    const [menu, save] = document.querySelectorAll("button");
    const output = document.querySelector("output");
    let y = 7;
    await scheduler.prepare(["home"], AssetPriority.Scene);
    addEventListener("keydown", async e => {
      if (e.key === "ArrowDown" && map.dataset.worldMap === "home" && ++y === 8) {
        await scheduler.prepare(["elderhall"], AssetPriority.Scene);
        map.dataset.worldMap = "elderhall";
      } else if (e.key === "ArrowUp" && map.dataset.worldMap === "elderhall") {
        await scheduler.prepare(["home"], AssetPriority.Scene);
        y = 6;
        map.dataset.worldMap = "home";
      }
    });
    menu.onclick = () => { menu.hidden = true; save.hidden = false; };
    save.onclick = () => {
      save.hidden = true;
      setTimeout(() => {
        localStorage.setItem("reliquary.save.v3", JSON.stringify({ mapId: map.dataset.worldMap, x: 5, y: 15 }));
        output.textContent = "The lantern is written.";
        menu.hidden = false;
      }, 600);
    };
  });
  const arrival = await measureDoor(page, "ArrowDown", "elderhall");
  assert.equal(await page.locator("output").textContent(), "");
  const save = await saveAfterArrival(page);
  assert.equal(save.savedPosition.mapId, "elderhall");
  assert.ok(save.saveAcknowledgedMs >= 590);
  assert.deepEqual(await page.evaluate(() => window.__doorTiming), arrival);
  const samples = await backtrack(page, 3);
  assert.deepEqual(samples.map(s => s.to), ["elderhall", "home", "elderhall", "home", "elderhall", "home", "elderhall"]);
  for (const row of samples) {
    assert.equal(row.created, 2);
    assert.equal(row.decodedUrls, 2);
    assert.equal(row.estimatedRgba8Bytes, 840);
  }
  const disposed = await page.evaluate(() => { window.disposeProbe(); return window.__imageLedger(); });
  assert.equal(disposed.revoked, 2);
  assert.equal(disposed.liveBlobUrls, 0);
  assert.equal(disposed.estimatedRgba8Bytes, 0);
  t.diagnostic(JSON.stringify({ browser: browser.version(), fixture: true, arrival, save, samples, disposed }));
});
