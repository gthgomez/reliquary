// Exercise real controls in the probe-free build. Measure the terrain crop as
// well as the CSS and canvas dimensions: any one can move independently.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.FIELD_EVIDENCE ?? "qa-evidence/field-notes";
await mkdir(output, { recursive: true });
const seed = JSON.parse(await readFile(new URL("./fixtures/e17-briar.json", import.meta.url)));
const { server, baseUrl } = await startStaticServer();
const rows = [];

function frame() {
  const c = document.querySelector(".game-canvas");
  const { left, top, width, height } = c.getBoundingClientRect();
  return [c.width, c.height, left, top, width, height, window.terrainCrop];
}
try {
  for (const [width, height, scale, classic, mapId = "wildwood"] of [
    [384, 740, 1, false],
    [320, 568, 1.5, false],
    [844, 390, 1, false],
    [390, 844, 1, true],
    [1280, 800, 1, false],
    [320, 480, 2, false, "reedcrypt_intake"],
    [1280, 720, 2, false, "reedcrypt_intake"],
  ]) {
    await withBrowser(
      async (page) => {
        page.setDefaultTimeout(7000);
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.addInitScript(() => {
          const proto = CanvasRenderingContext2D.prototype;
          const draw = proto.drawImage;
          proto.drawImage = function (image, ...args) {
            if (
              this.canvas.classList.contains("game-canvas") &&
              image instanceof HTMLCanvasElement &&
              ((image.width === 704 && image.height === 704) ||
                (image.width === 480 && image.height === 448)) &&
              args.length === 8 &&
              args[3] > 32
            ) {
              window.terrainCrop = args;
            }
            return draw.call(this, image, ...args);
          };
        });
        await page.goto(baseUrl);
        for (const [kind, x, y, dir] of mapId === "reedcrypt_intake"
          ? [["sign", 3, 5, 2]]
          : [
              ["sign", 11, 18, 2],
              ["chest", 18, 6, 3],
            ]) {
          await page.evaluate(
            ({ save, classic }) => {
              localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
              if (classic) localStorage.setItem("reliquary-classic-touch", "1");
            },
            { save: { ...seed, mapId, x, y, dir }, classic },
          );
          await page.reload();
          await page.getByRole("button", { name: "Continue", exact: true }).click();
          await worldMap(page, mapId).waitFor();
          await page.waitForFunction(() => window.terrainCrop);
          await page.waitForTimeout(500);
          const before = await page.evaluate(frame);
          await page.keyboard.press("Enter");
          const panel = page.locator('[data-field-note="' + kind + '"] .dialog');
          await panel.waitFor();
          await page.waitForTimeout(300);
          const during = await page.evaluate(frame);
          if (kind === "chest") {
            const icon = panel.locator('[data-reward="greater_tonic"] canvas');
            assert.ok(await icon.isVisible());
            assert.ok(await icon.evaluate((canvas) => {
              const ctx = canvas.getContext("2d");
              return ctx.getImageData(0, 0, 16, 16).data.some((v, i) => i % 4 === 3 && v > 0);
            }));
            assert.match(await panel.innerText(), /Greater Tonic ×2/);
          }
          const layout = await panel.evaluate((el) => {
            const button = el.querySelector(".dialog-next").getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const copy = el.querySelector(".dialog-content");
            copy.scrollTop = copy.scrollHeight;
            return {
              safe: r.left >= 0 && r.bottom <= innerHeight && r.top >= 0 && r.right <= innerWidth,
              hit:
                button.bottom <= r.bottom &&
                button.top >= r.top &&
                button.width >= 44 &&
                button.height >= 44 &&
                document.elementFromPoint(button.x + 10, button.y + 10)?.closest("button") ===
                  el.querySelector(".dialog-next"),
              readable:
                copy.scrollWidth <= copy.clientWidth + 1 &&
                el.querySelector(".dialog-text").getBoundingClientRect().bottom <=
                  copy.getBoundingClientRect().bottom + 1,
            };
          });
          const name = mapId + "-" + kind + "-" + width;
          await page.screenshot({ path: join(output, name + ".png") });
          await panel.locator(".dialog-next").click();
          await panel.waitFor({ state: "detached" });
          await page.waitForTimeout(350);
          const after = await page.evaluate(frame);
          rows.push({ name, before, during, after, layout });
          console.log(name, layout);
          assert.deepEqual(before, during);
          assert.deepEqual(after, before);
          assert.ok(Object.values(layout).every(Boolean));
        }
        assert.deepEqual(errors, []);
      },
      {
        textScale: scale,
        context: {
          viewport: { width, height },
          isMobile: width < 1000,
          hasTouch: width < 1000,
          reducedMotion: "reduce",
        },
      },
    );
  }
} finally {
  server.close();
  await writeFile(join(output, "notes.json"), JSON.stringify(rows, null, 2));
}
