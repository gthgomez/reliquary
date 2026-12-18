import assert from "node:assert/strict";
import { test } from "node:test";
import { isElderhallCandidateBuild, sceneAssetKeys, sceneEntranceArtKeys, sceneOptionalArtKeys } from "../assets.ts";
import { MAPS } from "../maps.ts";
import { withBriarHabitats } from "../world/briar-habitats.ts";
import type { MapDef } from "../types.ts";
import { studies } from "./pose-art.generated.ts";
import { ShoreRipples } from "./shore-ripples.ts";

const atlas = studies.ripples!;
const pool = MAPS.crownpool!;
const sites = [
  ["crownpool", 8, 7, "spring", 8, 6],
  ["crownpool", 6, 7, "stones", 6, 6],
  ["mirefen", 9, 7, "reed", 9, 6],
  ["mirefen", 10, 7, "pier", 10, 8],
  ["westroad", 12, 5, "brook", 12, 4],
  ["reedcrypt_reservoir", 6, 7, "canal", 5, 7],
  ["briar_road", 9, 19, "seep", 8, 19],
] as const;

// Follow the two draws from the atlas through the cached cut to the map.
function fixture() {
  const waves = new ShoreRipples();
  const calls: number[][] = [];
  const source = {
    naturalWidth: atlas.size[0], naturalHeight: atlas.size[1],
    ownerDocument: {
      createElement() {
        const cell = { left: 0, top: 0, getContext: () => ({
          drawImage(_image: unknown, x: number, y: number) { cell.left = x; cell.top = y; },
        }) };
        return cell;
      },
    },
  } as unknown as HTMLImageElement;
  const ctx = {
    drawImage(cell: { left: number; top: number }, x: number, y: number) {
      calls.push([cell.left, cell.top, x, y]);
    },
  } as unknown as CanvasRenderingContext2D;
  return {
    waves,
    paint(map: MapDef, time: number, images: Record<string, HTMLImageElement> = { pose_ripples: source }) {
      calls.length = 0;
      waves.paint(ctx, images, map, 17, 41, time);
      return calls.slice();
    },
  };
}

test("only optional art for shoreline scenes asks for the ripple sheet", () => {
  assert.deepEqual(Object.keys(atlas.clips).sort(), sites.map(site => site[3]).sort());
  assert.deepEqual(atlas.cell, [32, 32]);
  for (const map of Object.values(MAPS)) {
    const wanted = isElderhallCandidateBuild() && sites.some(([id]) => id === map.id);
    assert.equal(sceneOptionalArtKeys(map).includes("pose_ripples"), wanted, map.id);
    assert.ok(!sceneEntranceArtKeys(map).includes("pose_ripples"));
    assert.ok(!sceneAssetKeys(map, {}).includes("pose_ripples"));
  }
});

test("a step visits each authored water frame once at the correct bank and clears at the last boundary", () => {
  for (const [id, x, y, label, wx, wy] of sites) {
    const map = withBriarHabitats(MAPS[id]!, 540);
    const { waves, paint } = fixture();
    waves.step(map, x, y, 100);
    let time = 100;
    for (const [left, top, ms] of atlas.clips[label]!) {
      const draw = [[left, top, wx * 32 - 17, wy * 32 - 41]];
      assert.deepEqual(paint(map, time), draw, label);
      time += ms;
      assert.deepEqual(paint(map, time - 1), draw, label);
    }
    assert.deepEqual(paint(map, time), []);
    assert.deepEqual(paint(map, time + 100), []);
  }
});

test("darkness at the seep, dry cells and an unrelated step stay quiet", () => {
  const { waves, paint } = fixture();
  const day = withBriarHabitats(MAPS.briar_road!, 540);
  const night = withBriarHabitats(MAPS.briar_road!, 0);
  waves.step(night, 9, 19, 0);
  assert.deepEqual(paint(night, 1), []);
  waves.step(day, 9, 19, 50);
  assert.equal(paint(day, 50).length, 1);
  assert.deepEqual(paint(night, 60), []);
  assert.deepEqual(paint(day, 70), []);
  const dry = { ...pool, ground: pool.ground.map(row => row.replaceAll("w", ".")) };
  waves.step(dry, 8, 7, 90);
  waves.step(pool, 7, 7, 100);
  assert.deepEqual(paint(pool, 110), []);
  waves.step(pool, 8, 7, 130);
  assert.deepEqual(paint(dry, 145), []);
  assert.deepEqual(paint(pool, 150), []);
});

test("two adjacent crests never stack at the same impact or survive a clock or scene reset", () => {
  const { waves, paint } = fixture();
  waves.step(pool, 8, 7, 10);
  assert.deepEqual(paint(pool, 10, {}), []);
  assert.deepEqual(paint(pool, 20, { pose_ripples: { naturalWidth: 1 } as HTMLImageElement }), []);
  waves.step(pool, 6, 7, 200);
  waves.step(pool, 8, 7, 400);
  assert.equal(paint(pool, 410).length, 2);
  waves.clear();
  assert.deepEqual(paint(pool, 420), []);
  waves.step(pool, 8, 7, 440);
  assert.deepEqual(paint(pool, 439), []);
  assert.deepEqual(paint(pool, 441), []);
  waves.step(pool, 8, 7, 500);
  assert.deepEqual(paint(MAPS.mirefen!, 510), []);
  assert.deepEqual(paint(pool, 520), []);
});
