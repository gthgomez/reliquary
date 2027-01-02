import assert from "node:assert/strict";
import { startStaticServer, withBrowser } from "./helpers.mjs";

// Compare the actual pixels of the fixed walk camera. Ignore the DOM and
// force the same drawing-buffer size so resolution changes cannot pass.
const { server, baseUrl } = await startStaticServer();
try {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    await withBrowser(
      async (page) => {
        await page.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, options) {
            if (type === "webgl2" && this.dataset.briarStage === "3.5") {
              options = { ...options, preserveDrawingBuffer: true };
            }
            return original.call(this, type, options);
          };
        });
        await page.goto(baseUrl + "#briar-walk");
        await page.locator("canvas[data-distance]").waitFor();
        const report = await page.evaluate(async () => {
          const c = document.querySelector("canvas[data-distance]");
          const probe = document.createElement("canvas");
          probe.width = 915;
          probe.height = 412;
          const ctx = probe.getContext("2d", { willReadFrequently: true });
          function sample() {
            ctx.drawImage(c, 0, 0, 915, 412);
            return ctx.getImageData(0, 0, 915, 412).data;
          }
          const wait = () => new Promise((ok) => requestAnimationFrame(ok));
          await wait();
          const first = sample(),
            size = [c.width, c.height];
          for (let i = 0; i < 9; i++) await wait();
          const second = sample();
          if (size[0] !== c.width || size[1] !== c.height || c.dataset.distance !== "-5.00")
            throw Error("Camera or resolution changed during motion probe");
          const change = (l, t, w, h) => {
            let changed = 0;
            for (let y = t; y < t + h; y++)
              for (let x = l; x < l + w; x++) {
                const p = 4 * (y * 915 + x);
                if (
                  Math.abs(first[p] - second[p]) +
                    Math.abs(first[p + 1] - second[p + 1]) +
                    Math.abs(first[p + 2] - second[p + 2]) >
                  24
                )
                  changed++;
              }
            return changed / (w * h);
          };
          return {
            size,
            falls: change(612, 151, 29, 50),
            canopy: change(120, 15, 216, 72),
            bank: change(74, 209, 163, 68),
          };
        });
        console.log(reducedMotion, report);
        for (const k of ["falls", "canopy", "bank"]) {
          if (reducedMotion === "reduce") assert.equal(report[k], 0, k);
          else assert.ok(report[k] > (k === "falls" ? 0.08 : 0.002), k + " appears frozen");
        }
      },
      { context: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, reducedMotion } },
    );
  }
} finally {
  server.close();
}
