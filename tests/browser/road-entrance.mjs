import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { briarManifest } from "../../src/game/render/briar33.generated.ts";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";
const { server, baseUrl } = await startStaticServer();
const portrait = process.argv[2] === "portrait";
const out =
  (process.env.RELIQUARY_BROWSER_ARTIFACTS ?? "artifacts/browser") +
  "/entry-" +
  (portrait ? "portrait" : "landscape");
mkdirSync(out, { recursive: true });
const save = {
  version: SAVE_VERSION,
  worldRevision: WORLD_REVISION,
  playerName: "Rowan",
  mapId: "briar_road",
  x: 4,
  y: 22,
  dir: 2,
  party: [makeBeast("emberkit", 5, { random: () => 0.5 })],
  box: [],
  gold: 230,
  playTime: 0,
  inventory: { tonic: 3, common_sigil: 3, thorn_sigil: 3, relic_sigil: 3 },
  flags: { starter: true },
  seen: { emberkit: true },
  caught: { emberkit: true },
};
try {
  await withBrowser(
    async (page) => {
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const world = page.locator('[data-world-map="briar_road"]');
      const snap = (n) => page.screenshot({ path: out + "/" + n + ".jpg", quality: 88 });
      const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
      const phase = (name) => page.locator('.battle-controls[data-battle-phase="' + name + '"]');
      const skip = button("Skip introduction");
      await page.addInitScript(
        ({ key, value, stageCorners }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
          window.roll = 0.01;
          Math.random = () => window.roll;
          window.__reliquaryJourneyRandom = () => window.roll;
          window.terrainPaints = 0;
          window.choreographySounds = [];
          const connect = AudioBufferSourceNode.prototype.connect;
          AudioBufferSourceNode.prototype.connect = function (target, ...params) {
            if (target instanceof StereoPannerNode)
              window.choreographySounds.push([target.pan.value, this.buffer?.duration]);
            return connect.call(this, target, ...params);
          };

          // Match the 24-byte Blender stream by the actual VBO upload, then
          // accumulate the visible cells submitted before each composite.
          const proto = WebGL2RenderingContext.prototype;
          const buffers = new WeakSet(),
            counts = new WeakMap();
          const upload = proto.bufferData,
            draw = proto.drawArrays,
            blit = proto.blitFramebuffer;
          window.transfers = 0;
          proto.bufferData = function (...args) {
            const result = upload.apply(this, args);
            if (
              this.canvas.dataset.briarStage === "3.4" &&
              args[0] === this.ARRAY_BUFFER &&
              args[1]?.byteLength === 24 * stageCorners
            )
              buffers.add(this.getParameter(this.ARRAY_BUFFER_BINDING));
            return result;
          };
          proto.drawArrays = function (...args) {
            if (
              this.canvas.dataset.briarStage === "3.4" &&
              args[0] === this.TRIANGLES &&
              args[2] > 3 &&
              buffers.has(this.getVertexAttrib(0, this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING))
            ) {
              if (args[1] < 0 || args[1] + args[2] > stageCorners)
                throw Error("Out of bounds road batch");
              counts.set(this.canvas, (counts.get(this.canvas) || 0) + args[2]);
            }
            return draw.apply(this, args);
          };
          proto.blitFramebuffer = function (...args) {
            const result = blit.apply(this, args);
            if (
              this.canvas.dataset.briarStage === "3.4" &&
              args[8] === (this.COLOR_BUFFER_BIT | this.DEPTH_BUFFER_BIT)
            )
              window.transfers++;
            return result;
          };
          const canvas = CanvasRenderingContext2D.prototype,
            composite = canvas.drawImage;
          window.reuse = 0;
          canvas.drawImage = function (source, ...args) {
            if (source?.dataset?.briarStage === "3.4") {
              const total = counts.get(source) || 0;
              if (
                total > 0 &&
                total <= stageCorners &&
                total === Number(source.dataset.roadCorners)
              ) {
                window.terrainPaints++;
                if (source.dataset.scenery === "reuse" && total < stageCorners) window.reuse++;
              }
              counts.delete(source);
            }
            return composite.call(this, source, ...args);
          };
        },
        { key: SAVE_KEY, value: save, stageCorners: briarManifest.vertexCount },
      );
      await page.clock.install({ time: new Date("2027-01-02T00:00:00Z") });
      await page.goto(baseUrl, { waitUntil: "networkidle" });
      await button("Continue").tap();
      await world.waitFor();
      await snap("00-road");
      await page.clock.pauseAt(new Date("2027-01-02T00:01:00Z"));
      await page.keyboard.down("KeyD");
      for (let x = 0; x < 5; x++) {
        await page.clock.runFor(15);
        if (await skip.count()) break;
      }
      await page.keyboard.up("KeyD");
      for (let x = 0; x < 50 && !(await skip.count()); x++) await page.clock.runFor(15);
      assert.equal(await skip.isVisible(), true);
      for (const [ms, label] of [
        [520, "orbit"],
        [1150, "call"],
        [1010, "landing"],
        [1150, "challenge"],
        [910, "settle"],
      ]) {
        await page.clock.runFor(ms);
        await snap(label);
        if (label === "orbit" && process.env.RELIQUARY_STAGE_WEBGL)
          assert.ok(await page.evaluate(() => window.terrainPaints > 0));
      }
      try {
        await snap("pre-handoff");
        assert.equal(await skip.isVisible(), true);
        assert.equal(await phase("command").count(), 0);
      } finally {
        await page.clock.runFor(650);
      }
      await phase("command").waitFor({ timeout: 8000 });

      const cues = await page.evaluate(() => window.choreographySounds);
      const stage = cues.filter(([pan, length]) => length <= 0.671 && pan !== 0);
      console.log("Spatial cues", stage);
      assert.equal(stage.length, 9);
      assert.ok(stage.some(([pan]) => pan < 0));
      assert.ok(stage.some(([pan]) => pan > 0));

      if (process.env.RELIQUARY_STAGE_WEBGL) {
        await page.clock.runFor(130);
        const evidence = await page.evaluate(() => [
          window.terrainPaints,
          window.transfers,
          window.reuse,
        ]);
        console.log("Terrain composites, depth transfers and reuse", evidence);
        assert.ok(evidence.every((value) => value > 0));
      }
      await snap("01-command");
      assert.deepEqual(errors, []);
    },
    {
      context: {
        viewport: portrait ? { width: 412, height: 915 } : { width: 915, height: 412 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 1,
      },
    },
  );
} finally {
  server.close();
}
