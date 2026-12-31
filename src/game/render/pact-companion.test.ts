import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBeast } from "../content.ts";
import { MAPS } from "../maps.ts";
import type { Dir, MapDef } from "../types.ts";
import { objectInteractTile } from "../world/interaction.ts";
import { objectHidden } from "../world/object-state.ts";
import { DIRS, isOccupied } from "../world/movement.ts";
import { PactTrail, pactCuriosityOffset, queuePactFollower } from "./pact-companion.ts";
import { compareWorldDepth } from "./world-actors.ts";

const open: MapDef = {
  ...MAPS.grove, id: "test_grove", objects: [], npcs: [], warps: [],
  ground: Array.from({ length: 5 }, () => "....."),
};
const frame = (tx: number, ty: number, dir: Dir = 2, map = open) => ({
  map, flags: { starter: true }, tx, ty, dir, px: tx * 32, py: ty * 32, tile: 32, moving: false,
});

test("each starter follower gets a small personal idle response and reduced motion holds it still", () => {
  for (const species of ["emberkit", "mirewhelp", "briarling"]) {
    const beast = makeBeast(species, 5, { random: () => 0.5 });
    const samples = Array.from({ length: 26 }, (_, index) => index * 100).map((time) => pactCuriosityOffset(beast, time, false));
    assert.ok(new Set(samples).size > 1, `${species} should shift while Rowan pauses`);
    assert.ok(samples.every((offset) => Math.abs(offset) <= 2));
    assert.deepEqual([0, 180, 360].map((time) => pactCuriosityOffset(beast, time, true)), [0, 0, 0]);
  }
});

test("a corner follows vacated edges even beside a blocked diagonal", () => {
  const trail = new PactTrail();
  const wall = { ...open, ground: [".....", ".#...", ".....", ".....", "....."] };
  const before = frame(1, 2, 2, wall);
  assert.equal(trail.sample(before)?.x, 0);
  trail.begin(open.id, 1, 2, 2, 2);
  assert.equal(trail.sample({ ...before, px: 48, moving: true })?.x, 16);
  const corner = frame(2, 2, 3, wall);
  assert.equal(trail.sample(corner)?.x, 32);
  trail.begin(open.id, 2, 2, 2, 1);
  for (let n = 0; n <= 32; n++) {
    const p = trail.sample({ ...corner, py: 64 - n, moving: true });
    assert.ok(p);
    assert.equal(p.x, 32 + n);
    assert.equal(p.y, 64);
  }
  assert.equal(trail.sample(frame(2, 1, 3, wall))?.y, 64);
});

test("in a narrow reversal the companion passes behind Rowan and never jumps a wall", () => {
  const trail = new PactTrail();
  const m = { ...open, ground: ["#####", "#####", ".....", "#####", "#####"] };
  const first = frame(2, 2, 2, m);
  assert.equal(trail.sample(first)?.x, 32);
  trail.begin(m.id, 2, 2, 1, 2);
  assert.equal(trail.sample({ ...first, dir: 1, moving: true, px: 48 }), undefined);
  assert.equal(trail.sample(frame(1, 2, 1, m))?.x, 64);
  trail.clear();
  assert.equal(trail.sample(frame(1, 2, 2, m))?.x, 0);
});

test("respawn avoids doors, timed actors and warps even without any safe neighbor", () => {
  const trail = new PactTrail();
  const spawn = frame(2, 2);
  assert.equal(trail.sample(spawn)?.x, 32);
  const blocked = {
    ...open,
    objects: [{ ...MAPS.elderhall.objects.find(o => o.id === "sign_w")!, x: 0, y: 2, solid: false, interactZone: { x: 1, y: 0, w: 1, h: 1 } }],
    npcs: [{ ...MAPS.thornkeep.npcs.find(n => n.id === "cael")!, x: 2, y: 1 }],
    warps: [{ x: 2, y: 3, to: "elderhall", tx: 5, ty: 15 }],
  };
  assert.equal(trail.sample({ ...spawn, map: blocked }), undefined);
  const neighbor = { ...open, id: "next" };
  assert.equal(trail.sample(frame(3, 2, 3, neighbor))?.y, 96);
});

test("stationary placements across all walkable map tiles respect actors, objects, walls and exits", () => {
  const flags = { starter: true, starter_pact_emberkit: true };
  let sampled = 0;
  for (const map of Object.values(MAPS)) {
    for (const [y, row] of map.ground.entries()) {
      for (let x = 0; x < row.length; x++) {
        if (isOccupied(map, flags, x, y)) continue;
        for (const direction of Object.keys(DIRS)) {
          const dir = Number(direction) as Dir;
          const p = new PactTrail().sample({ ...frame(x, y, dir, map), flags });
          if (!p) continue;
          sampled++;
          const fx = p.x / 32, fy = p.y / 32;
          assert.equal(Math.abs(fx - x) + Math.abs(fy - y), 1);
          assert.equal(isOccupied(map, flags, fx, fy), false);
          assert.equal(map.warps.some(w => w.x === fx && w.y === fy), false);
          assert.equal(map.objects.some(o => o.interact && objectInteractTile(o, fx, fy) && !objectHidden(o, flags)), false);
        }
      }
    }
  }
  assert.ok(sampled > 1000);
});

test("reduced motion holds a gliding companion still, paints via actor depth and reuses the same mask", () => {
  const partner = makeBeast("mothwisp", 5, { random: () => .5 });
  const image = {} as HTMLImageElement;
  function paint(time: number, reduced: boolean, loaded: boolean) {
    const calls: unknown[][] = [];
    const figures: Array<(c: CanvasRenderingContext2D) => void> = [];
    const ctx = { save() {}, restore() {}, translate() {}, scale() {}, globalAlpha: 1,
      drawImage(...args: unknown[]) { calls.push(args); } } as unknown as CanvasRenderingContext2D;
    const list = [{ id: "player", y: 96, priority: 2, draw: () => {} }];
    const images: Record<string, HTMLImageElement> = loaded ? { sprite_mothwisp: image } : {};
    const settings = { ...frame(2, 2, 3), ctx, partner, list, figures, light: "sun" as const,
      trail: new PactTrail(), camX: 0, camY: 0, time, reduced, images };
    queuePactFollower(settings);
    list.sort(compareWorldDepth);
    assert.equal(list[0]!.id, "player");
    if (loaded) assert.equal(list[1]?.id, "pact-follower");
    for (const part of list) part.draw();
    for (const mask of figures) mask(ctx);
    assert.equal(calls.length, loaded ? 2 : 0);
    assert.deepEqual(calls[0], calls[1]);
    return calls[0];
  }
  assert.equal(paint(111, false, false), undefined);
  assert.deepEqual(paint(0, true, true), paint(392, true, true));
  assert.notDeepEqual(paint(0, false, true), paint(392, false, true));
});

test("stationary companions move aside for arriving residents and can use vacated stones", () => {
  const marker = { ...MAPS.grove.objects.find(o => o.interact === "starter_emberkit")!, x: 1, y: 2 };
  const inhabitant = { ...MAPS.thornkeep.npcs.find(n => n.id === "cael")!, x: 1, y: 2, requiredFlags: ["after_dark"] };
  const visiting = { ...open, objects: [marker], npcs: [inhabitant] };
  const flags: Record<string, boolean> = { starter: true, starter_pact_emberkit: true };
  const state = { ...frame(2, 2, 2, visiting), flags };
  const trail = new PactTrail();
  assert.equal(trail.sample(state)?.x, 32);
  flags.after_dark = true;
  assert.equal(trail.sample(state)?.x, 64);
  assert.equal(isOccupied(visiting, flags, 1, 2), true);
  const other = { ...state, flags: { starter: true, starter_pact_mirewhelp: true } };
  assert.equal(new PactTrail().sample(other)?.x, 64);
});
