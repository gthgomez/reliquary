import { stripTypeScriptTypes } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { drawings } from "../../src/game/render/scene-art.generated.ts";
import { registerDrawing } from "../../src/game/render/scene-art.ts";
import assert from "node:assert/strict";
const code = stripTypeScriptTypes(readFileSync("src/game/render/world-actors.ts", "utf8"));
const browser = await chromium.launch({ executablePath: process.env.RELIQUARY_QA_CHROMIUM });
const results = [];
const dir = process.argv[2];
if (!dir) throw Error("Provide an existing evidence directory");
try {
  const p = await browser.newPage();
  const webp = (name) =>
    "data:image/webp;base64," + readFileSync("public/game/" + name + ".webp").toString("base64");
  for (const [id, object, x, y] of [
    ["elderhall", "h_home", 4, 11],
    ["wildwood", "w20", 12, 13],
    ["elderhall", "t9", 2, 2],
  ]) {
    const obj = registerDrawing(id, drawings[id]).objects.get(object);
    const { stats, image } = await p.evaluate(
      async ({ code, obj, x, y, layer, ground, rowan }) => {
        const { paintOccludedTraveler, paintPropWithLocalFade, resolvePlayerDrawFootprint } =
          await import(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
        let cv = (w, h) =>
          Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d");
        const decode = async (src) => {
          let i = new Image();
          i.src = src;
          await i.decode();
          return i;
        };
        const [scene, sheet, actor] = await Promise.all([ground, layer, rowan].map(decode)),
          frame = cv(27, 40),
          position = resolvePlayerDrawFootprint(x * 32, y * 32, 32),
          { visual: v, source: s, roof } = obj;
        frame.drawImage(actor, 0, 0, 27, 40, 0, 0, 27, 40);
        const a = cv(200, 200),
          b = cv(200, 200),
          c = cv(200, 200),
          d = cv(200, 200),
          out = cv(600, 200);
        const ox = x * 32 - 82,
          oy = y * 32 - 90,
          player = { ...position, x: position.x - ox, y: position.y - oy },
          prop = { ...v, x: v.x - ox, y: v.y - oy };
        const limit = Math.min(
          prop.y + prop.height,
          Math.round(player.y + 40 * (roof ? 0.69 : 0.73)),
        );
        for (const ctx of [a, b, c, d]) {
          ctx.imageSmoothingEnabled = false;
          if (ctx !== d) ctx.drawImage(scene, -ox, -oy);
          ctx.drawImage(frame.canvas, player.x, player.y, player.width, player.height);
        }
        for (const ctx of [a, c])
          ctx.drawImage(
            sheet,
            s.x,
            s.y,
            s.width,
            s.height,
            prop.x,
            prop.y,
            prop.width,
            prop.height,
          );
        paintPropWithLocalFade(
          b,
          sheet,
          prop,
          player,
          1 -
            0.99 *
              Math.min(
                1,
                Math.min(player.x + player.width - prop.x, prop.x + prop.width - player.x) /
                  (player.width * 0.5),
              ),
          limit,
          s,
          "painting",
        );
        paintOccludedTraveler(c, frame.canvas, sheet, prop, player, limit, s, !roof);
        const [before, old, now, actorData] = [a, b, c, d].map(
          (ctx) => ctx.getImageData(0, 0, 200, 200).data,
        );
        const stats = { changed: 0, oldChanged: 0, beyond: 0, oldBeyond: 0, below: 0 };
        for (let i = 0; i < before.length; i += 4) {
          const adjacency = [0, 4, -4, 800, -800].some((j) => actorData[i + j + 3]);
          let diff = (a, b) => a[i] != b[i] || a[i + 1] != b[i + 1] || a[i + 2] != b[i + 2];
          if (diff(before, old)) {
            stats.oldChanged++;
            if (!adjacency) stats.oldBeyond++;
          }
          if (diff(before, now)) {
            stats.changed++;
            if (!adjacency) stats.beyond++;
            if (Math.floor(i / 800) >= limit) stats.below++;
          }
        }
        for (const [i, ctx] of [a, b, c].entries()) out.drawImage(ctx.canvas, 200 * i, 0);
        return { stats, image: out.canvas.toDataURL() };
      },
      {
        code,
        obj,
        x,
        y,
        ground: webp("art/" + id),
        layer: webp("art/" + id + "-layers"),
        rowan: webp("poses/rowan"),
      },
    );
    console.log(id, object, stats);
    results.push({
      id: id + "/" + object,
      spill: stats.beyond,
      visible: stats.changed,
      previousSpill: stats.oldBeyond,
    });
    writeFileSync(
      dir + "/occlusion-" + object + ".png",
      Buffer.from(image.split(",")[1], "base64"),
    );
    assert.equal(stats.beyond, 0);
    assert.equal(stats.below, 0);
    assert.ok(stats.changed > 0);
  }
  writeFileSync(dir + "/occlusions.json", JSON.stringify(results));
} finally {
  await browser.close();
}
