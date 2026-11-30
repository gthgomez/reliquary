import assert from "node:assert/strict";
import test from "node:test";
import { BRAMBLE_ANIMATION } from "./bramble-art.ts";
import { npcAnimationBounds, npcAnimationFrame, type NpcAnimation } from "./npc-animation.ts";

const animation: NpcAnimation = {
  atlasUrl: "/game/test.png",
  width: 40,
  height: 44,
  columns: 4,
  pivotX: 20,
  pivotY: 42,
  stillFrame: 0,
  clips: {
    dance: { loop: true, frames: [{ frame: 2, durationMs: 100 }, { frame: 5, durationMs: 200, event: "clap" }] },
    greeting: { loop: false, frames: [{ frame: 7, durationMs: 125 }] },
  },
};

test("NPC clips sample by elapsed milliseconds and keep authored event metadata", () => {
  assert.equal(npcAnimationFrame(animation, "dance", 99, false)?.frame, 2);
  assert.deepEqual(npcAnimationFrame(animation, "dance", 100, false), { frame: 5, durationMs: 200, event: "clap" });
  assert.equal(npcAnimationFrame(animation, "dance", 300, false)?.frame, 2);
  assert.equal(npcAnimationFrame(animation, "greeting", 124, false)?.frame, 7);
  assert.equal(npcAnimationFrame(animation, "greeting", 125, false), null);
  assert.equal(npcAnimationFrame(animation, "missing", 0, false), null);
  assert.equal(npcAnimationFrame(animation, "dance", 250, true), null);
});

test("NPC art is grounded at a fixed tile baseline with integer canvas pixels", () => {
  assert.deepEqual(npcAnimationBounds(animation, 32, 96), { x: 12, y: 54, w: 40, h: 44 });
});

test("Bramble's wider silhouette uses its authored foot pivot without scaling", () => {
  const bounds = npcAnimationBounds(BRAMBLE_ANIMATION, 32, 96);
  assert.deepEqual(bounds, { x: 10, y: 54, w: 48, h: 44 });
  assert.equal(bounds.x + BRAMBLE_ANIMATION.pivotX, 32);
  assert.equal(bounds.y + BRAMBLE_ANIMATION.pivotY, 96);
});
