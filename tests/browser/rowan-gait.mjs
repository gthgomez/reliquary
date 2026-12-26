// Probe-free regression for the standing flash recorded on the S25 Ultra.
// Compare actual drawn cells against both the fallback and Study 13. The walk must
// progress through different poses even when the camera follows the actor.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

import { studies } from "../../src/game/render/pose-art.generated.ts";
const current = "data:image/webp;base64," + readFileSync("public/game/poses/rowanJ.webp").toString("base64");
const source = stripTypeScriptTypes(readFileSync("src/game/render/rowan-stride.ts", "utf8"));
const image =
  "data:image/webp;base64," + readFileSync("public/game/poses/rowan.webp").toString("base64");
const directions = ["down", "left", "right", "up"];
const fixture = JSON.parse(readFileSync("tests/browser/fixtures/e17-briar.json"));
const { server, baseUrl } = await startStaticServer();

try {
  for (const active of [false, true]) await withBrowser(
    async (page) => {
      if (!active) await page.route("**/game/poses/rowanJ.webp*", route => route.abort());
      const atlas = await page.evaluate(
        async ({ source, image, directions }) => {
          const { drawRowanStride } = await import(
            URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
          );
          const sheet = new Image();
          sheet.src = image;
          await sheet.decode();
          const cel = document.createElement("canvas");
          cel.width = 27;
          cel.height = 40;
          const ctx = cel.getContext("2d");
          ctx.imageSmoothingEnabled = false;
          const out = document.createElement("canvas");
          out.width = 216;
          out.height = 160;
          const clips = {},
            pixels = {},
            spans = {};
          for (const [r, dir] of directions.entries()) {
            clips[dir] = [];
            pixels[dir] = [];
            spans[dir] = [];
            for (let phase = 0; phase < 8; phase++) {
              ctx.clearRect(0, 0, 27, 40);
              drawRowanStride(ctx, sheet, dir, phase);
              out.getContext("2d").drawImage(cel, 27 * phase, 40 * r);
              pixels[dir].push(cel.toDataURL());
              // Closest phase to the distance travelled. Split the resting cel across the wrap.
              clips[dir].push([27 * phase, 40 * r, phase === 0 ? 20 : 40]);
              const data = ctx.getImageData(0, 24, 27, 16).data;
              const xs = [];
              for (let i = 3; i < data.length; i += 4) if (data[i] >= 128) xs.push((i >> 2) % 27);
              spans[dir].push(Math.max(...xs) - Math.min(...xs) + 1);
            }
          }
          for (const clip of Object.values(clips)) clip.push([0, clip[0][1], 20]);
          return {
            spans,
            manifest: { cell: [27, 40], clips },
            png: out.toDataURL().split(",")[1],
            pixels,
          };
        },
        { source, image, directions },
      );
      const output = process.env.ROWAN_EXPORT;
      if (output && !active) {
        writeFileSync(output + ".png", Buffer.from(atlas.png, "base64"));
        writeFileSync(output + ".json", JSON.stringify(atlas.manifest));
      }

      for (const dir of directions) {
        const poses = atlas.pixels[dir];
        const spans = atlas.spans[dir];
        assert.ok(
          spans.every((v, i) => v > 0 && Math.abs(v - spans[(i + 7) % 8]) <= 5),
          dir + " abrupt lower silhouette change " + spans,
        );
        assert.ok(new Set(poses).size >= 6, dir + " needs passing and transition frames");
        assert.notEqual(poses[2], poses[6], dir + " must alternate feet");
        for (const i of [1, 2, 3, 5, 6, 7])
          assert.notEqual(poses[i], poses[0], dir + " flashed idle at " + i);
      }
      if (active) {
        atlas.pixels = await page.evaluate(async ({ current, layout, directions }) => {
          const sheet = new Image();
          sheet.src = current;
          await sheet.decode();
          const cel = document.createElement("canvas");
          [cel.width, cel.height] = layout.cell;
          const ctx = cel.getContext("2d");
          const result = {};
          for (const dir of directions) {
            for (const action of ["idle", "walk"]) {
              const key = action === "walk" ? dir : "idle_" + dir;
              result[key] = layout.clips[action + "_" + dir].map(([x, y]) => {
                ctx.clearRect(0, 0, 27, 40);
                ctx.drawImage(sheet, x, y, 27, 40, 0, 0, 27, 40);
                return cel.toDataURL();
              });
            }
          }
          return result;
        }, { current, layout: studies.rowanJ, directions });
        for (const dir of directions) assert.equal(new Set(atlas.pixels[dir]).size, 24);
      }
      await page.addInitScript(
        ({ save, pixels }) => {
          localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
          const proto = CanvasRenderingContext2D.prototype,
            draw = proto.drawImage;
          const lookup = new Map();
          for (const [d, poses] of Object.entries(pixels))
            poses.forEach((p, i) => lookup.set(p, d + i));
          const seen = new WeakMap();
          window.poses = [];
          proto.drawImage = function (im, ...a) {
            if (
              this.canvas.classList.contains("game-canvas") &&
              im instanceof HTMLCanvasElement &&
              im.width === 27 &&
              im.height === 40
            ) {
              if (!seen.has(im)) seen.set(im, lookup.get(im.toDataURL()));
              if (seen.get(im)) window.poses.push(seen.get(im));
            }
            return draw.call(this, im, ...a);
          };
          // Let startup run normally. Synchronize just the traversal to a known clock.
          const native = window.requestAnimationFrame.bind(window);
          let queue = [],
            paused = false,
            time = 0;
          window.requestAnimationFrame = (fn) =>
            paused
              ? queue.push(fn)
              : native((t) => {
                  if (paused) queue.push(fn);
                  else {
                    time = t;
                    fn(t);
                  }
                });
          window.freeze = () => {
            paused = true;
          };
          window.alignClock = () => window.advance(7528.3 - time);
          window.advance = (ms) => {
            time += ms;
            const batch = queue;
            queue = [];
            for (const fn of batch) fn(time);
          };
        },
        { save: { ...fixture, mapId: "elderhall", x: 9, y: 9, dir: 2 }, pixels: atlas.pixels },
      );
      await page.goto(baseUrl);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await worldMap(page, "elderhall").waitFor();
      await page.waitForFunction(() => window.poses.length > 2, null, { timeout: 7000 });
      await page.waitForTimeout(650);
      await page.evaluate(() => window.freeze());
      await page.waitForTimeout(100);
      // Cross 8192 ms mid-step. Fractional rAF timestamps can make a 20 ms
      // interval just short of the phase boundary on Windows.
      await page.evaluate(() => window.alignClock());
      for (const hz of [50, 30, 60, 90, 120])
        for (const [dir, key] of [
          ["right", "ArrowRight"],
          ["down", "ArrowDown"],
          ["left", "ArrowLeft"],
          ["up", "ArrowUp"],
        ]) {
          await page.keyboard.down(key);
          const frames = await page.evaluate((hz) => {
            window.poses = [];
            for (let step = 0; step < 2; step++) {
              for (let i = 0; i <= Math.ceil(0.16 * hz); i++) window.advance(1000 / hz);
            }
            return window.poses;
          }, hz);
          await page.keyboard.up(key);
          console.log(hz, dir, frames.join(" "));
          assert.equal(
            frames.length,
            2 * (Math.ceil(0.16 * hz) + 1),
            "one recognized player image per frame",
          );
          if (active) {
            // Movement quantizes total elapsed time to nanoseconds before
            // computing displacement. At 30 Hz the first sample is 33,333,333 ns,
            // just before the 2.5-frame boundary. Keep both feet exact.
            const stepNs = 160_000_000;
            const expected = [0, 1].flatMap(foot =>
              Array.from({ length: Math.ceil(0.16 * hz) + 1 }, (_, i) => {
                const elapsedNs = Math.min(stepNs, Math.round(i * 1_000_000_000 / hz));
                return dir + ((12 * foot + Math.round(12 * elapsedNs / stepNs)) % 24);
              }));
            assert.deepEqual(frames, expected, dir + " walk must never flash idle");
            continue;
          }
          const changes = frames.filter((pose, i) => i === 0 || pose !== frames[i - 1]);
          assert.deepEqual(
            changes,
            [0, 1, 2, 3, 4, 5, 6, 7, 0].map((p) => dir + p),
          );
          if (hz !== 50) continue;
          const sequence = [0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 7, 0, 0];
          assert.deepEqual(
            frames,
            sequence.map((phase) => dir + phase),
            dir + " full two-step sequence",
          );
        }
    },
    { context: { viewport: { width: 384, height: 740 }, isMobile: true, hasTouch: true } },
  );
} finally {
  server.close();
}
