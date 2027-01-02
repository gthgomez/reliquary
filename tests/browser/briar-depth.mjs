import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { chromium } from "playwright";

const origin = "http://briar-depth.test";
const root = new URL("../../", import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.RELIQUARY_QA_CHROMIUM,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

try {
  const page = await browser.newPage();
  await page.route(origin + "/**", async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") {
      await route.fulfill({ contentType: "text/html", body: '<canvas width="480" height="360"></canvas>' });
    } else if (/^\/src\/game\/render\/[\w.-]+\.ts$/.test(pathname)) {
      const source = await readFile(new URL(pathname.slice(1), root), "utf8");
      await route.fulfill({ contentType: "text/javascript", body: stripTypeScriptTypes(source) });
    } else if (/^\/game\/cinema\/(emberkit\.rig|gutterrat\.rig|rowan_(commands|pact)\.webp)$/.test(pathname)) {
      await route.fulfill({ path: new URL("public" + pathname, root).pathname });
    } else {
      await route.fulfill({ status: 404 });
    }
  });
  await page.goto(origin);
  const report = await page.evaluate(async () => {
    const { createCast33 } = await import("/src/game/render/cast33.ts");
    const { battleRig, warmBattleRigs } = await import("/src/game/render/duel-rig.ts");
    const { directBattle } = await import("/src/game/render/battle-director.ts");
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("This depth check requires WebGL2");
    const cast = createCast33(gl);
    if (!cast) throw new Error("The cast shaders could not initialize");
    async function loadImage(key) {
      const image = new Image();
      image.src = "/game/cinema/rowan_" + key + ".webp";
      await image.decode();
      return image;
    }
    warmBattleRigs(["emberkit", "gutterrat"]);
    const [c, p] = await Promise.all([loadImage("commands"), loadImage("pact")]);
    const deadline = performance.now() + 8000;
    while (!battleRig("emberkit") || !battleRig("gutterrat")) {
      if (performance.now() > deadline) throw new Error("The two actual rig files did not decode");
      await new Promise(resolve => setTimeout(resolve, 25));
    }

    const gate = {
      w: canvas.width, h: canvas.height, status: 40, dock: 270,
      dockLeft: .55, portrait: false, trial: false, reduce: false, fast: false,
    };
    const plan = directBattle(gate);
    const fox = cast.prepareCreature({ id: "emberkit", side: "player", plan, gate, ms: 250 });
    const rat = cast.prepareCreature({ id: "gutterrat", side: "foe", plan, gate, ms: 250 });
    if (!fox || !rat) throw new Error("The rigs did not prepare");

    // X is screen right. Y recedes in depth and Z is up.
    const viewProjection = new Float32Array([.63, 0, 0, 0, 0, .19, .23, 0, 0, .80, -.07, 0, 0, -.68, 0, 1]);
    const placement = { viewProjection, foot: [0, 0, 0], height: 1.3 };
    const cases = {
      Emberkit: () => cast.creature(fox, { ...placement, yaw: .37 }),
      Gutterrat: () => cast.creature(rat, { ...placement, yaw: Math.PI - .30 }),
      Rowan: () => cast.rowan({
        ...placement, yaw: -.28, height: 1.65, clip: "pact", frame: 25.5, images: { c, p },
      }),
    };

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 1);
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    function read(draw, foreground) {
      gl.clearDepth(foreground === "full" ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (foreground === "left") {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, 0, canvas.width / 2, canvas.height);
        gl.clearDepth(0);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.SCISSOR_TEST);
      }
      if (!draw()) throw new Error("A cast draw did not return its sockets");
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let left = 0, right = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i] && !pixels[i + 1] && !pixels[i + 2]) continue;
        if (i / 4 % canvas.width < canvas.width / 2) left++;
        else right++;
      }
      return { left, right };
    }
    const counts = Object.fromEntries(Object.entries(cases).map(([name, draw]) => [name, {
      open: read(draw, "none"), half: read(draw, "left"), hidden: read(draw, "full"),
    }]));
    return { counts, error: gl.getError(), depth: gl.getParameter(gl.DEPTH_FUNC), blend: gl.isEnabled(gl.BLEND) };
  });

  for (const [name, { open, half, hidden }] of Object.entries(report.counts)) {
    assert.ok(open.left > 200 && open.right > 200, name + " must cover both halves without occlusion");
    assert.deepEqual(half, { left: 0, right: open.right }, name + " must respect the foreground on the left");
    assert.deepEqual(hidden, { left: 0, right: 0 }, name + " must respect the foreground across the stage");
  }
  assert.equal(report.error, 0);
  assert.equal(report.depth, 0x0203);
  assert.equal(report.blend, false);
  console.log(JSON.stringify(report.counts));
} finally {
  await browser.close();
}
