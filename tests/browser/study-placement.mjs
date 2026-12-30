// Local only. Run from the repo root with node tests/browser/study-placement.mjs /path/to/marks.json
// Neither the verified input nor any screenshots are written into the checkout.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

assert.ok(process.argv[2], "Pass the path to a private Five Marks JSON file");
const pack = resolve(process.argv[2]);
const bundle = await build({
  configFile: false, publicDir: false, logLevel: "error",
  define: {
    __RELIQUARY_BROWSER_TEST__: "true", __PUBLIC_ELDERHALL_WORLD_REVISION__: "5",
    "import.meta.env.VITE_ELDERHALL_CANDIDATE": '"1"', "import.meta.env.VITE_RELIQUARY_BROWSER_TEST": '"1"',
  },
  build: { write: false, minify: false, lib: { entry: resolve("src/game/engine.ts"), formats: ["iife"], name: "Game" } },
});
const webp = path => "data:image/webp;base64," + readFileSync("public/game/" + path + ".webp").toString("base64");
const browser = await chromium.launch({ headless: true, executablePath: process.env.RELIQUARY_QA_CHROMIUM || undefined,
  ...(process.env.RELIQUARY_QA_CHANNEL ? { channel: process.env.RELIQUARY_QA_CHANNEL } : {}) });
try {
  const page = await browser.newPage();
  const url = "https://game.test/?rowan=compare";
  await page.route("**/*", route => route.request().url() === url
    ? route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" }) : route.abort());
  await page.goto(url);
  await page.addScriptTag({ content: (Array.isArray(bundle) ? bundle[0] : bundle).output[0].code });
  await page.evaluate(async images => {
    const game = window.game = new window.Game.ReliquaryGame({ readOnlySaveSource: { getItem: () => null } });
    const canvas = document.querySelector("canvas");
    Object.assign(game, { canvas, mode: "world", mapId: "elderhall", dir: 3 });
    for (const [key, url] of Object.entries(images)) {
      const image = new Image();
      image.src = url;
      await image.decode();
      game.images[key] = image;
    }
    game.layout(1280, 800, false, false, true);
    window.draw = (x, y, offset = 0) => {
      Object.assign(game, { tx: x, ty: y, px: x * 32, py: y * 32 + offset });
      game.resetWorldCameraRelief();
      game.draw(0);
    };
    window.framesAtLandmarks = () => [[5, 15], [10, 6]].map(([x, y]) => {
      window.draw(x, y);
      return canvas.toDataURL();
    });
    window.before = window.framesAtLandmarks();
  }, { art_elderhall: webp("art/elderhall"), "art_elderhall-layers": webp("art/elderhall-layers"),
    pose_rowanJ: webp("poses/rowanJ") });

  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Load Marks").click();
  await (await chooser).setFiles(pack);
  await page.getByText("Marks ✓").waitFor({ timeout: 10000 });
  const samples = await page.evaluate(() => {
    const { game, draw } = window;
    const ctx = game.canvas.getContext("2d");
    const pixels = (x, y, w, h) => ctx.getImageData(x - game.worldCameraSnap.x.camera,
      y - game.worldCameraSnap.y.camera, w, h).data;
    const exit = game.map("home").warps.find(w => w.to === "elderhall");
    draw(exit.tx, exit.ty);
    // Locate the actual oak door planks, including the old displaced position.
    const wood = pixels(135, 449, 64, 15);
    const planks = [];
    for (let i = 0; i < wood.length; i += 4) {
      if (wood[i] === 165 && wood[i + 1] === 109 && wood[i + 2] === 67) planks.push(135 + (i / 4) % 64);
    }
    draw(10, 7);
    const floor = game.terrain.canvas.getContext("2d");
    const differs = (x, w) => {
      const background = floor.getImageData(x, 165, w, 16).data;
      return pixels(x, 165, w, 16).some((value, i) => value !== background[i]);
    };
    const posts = [differs(305, 15), differs(320, 64), differs(384, 15)];

    // Compare the player's pixels immediately after painting to their final
    // appearance after foreground compositing, just before crossing y=200.
    const drawImage = ctx.drawImage;
    let actor;
    ctx.drawImage = function (...args) {
      drawImage.apply(this, args);
      const [, x, y, , height] = args;
      if (args.length === 5 && height === 40) actor = ctx.getImageData(x + 3, y + 2, 20, 38);
    };
    const occluded = (x, y, offset) => {
      actor = undefined;
      draw(x, y, offset);
      if (!actor) throw new Error("Missing standing Rowan pose");
      const final = pixels(x * 32 + 5, y * 32 + offset - 6, 20, 38);
      return final.some((value, i) => actor.data[i] !== value);
    };
    const overlap = [occluded(10, 5, 7), occluded(11, 5, 7), occluded(9, 5, 0), occluded(12, 5, 0), occluded(10, 4, 0)];
    ctx.drawImage = drawImage;
    return { door: [exit.tx, exit.ty, game.doorAhead(5, 14, 3), game.doorAhead(4, 14, 3)],
      center: (Math.min(...planks) + Math.max(...planks) + 1) / 2, count: planks.length,
      collision: [9, 10, 11, 12].map(x => game.occupied(x, 6)), posts, overlap };
  });
  assert.deepEqual(samples.door, [5, 15, "enter_home", null]);
  assert.ok(samples.count > 100 && Math.abs(samples.center - 176) <= 1, "Door must center on tile 5");
  assert.deepEqual(samples.collision, [true, false, false, true]);
  assert.deepEqual(samples.posts, [true, false, true]);
  assert.deepEqual(samples.overlap, [false, false, true, true, true]);
  await page.getByText("Marks ✓").click();
  assert.ok(await page.evaluate(() => window.framesAtLandmarks().every((frame, i) => frame === window.before[i])),
    "Disabling the study must restore both original frames");
  console.log("Five Marks placement and foreground checks passed", samples);
} finally {
  await browser.close();
}
