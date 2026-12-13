import assert from "node:assert/strict";
import { test } from "node:test";
import { isElderhallCandidateBuild, sceneAssetKeys, sceneEntranceArtKeys, sceneOptionalArtKeys } from "../assets.ts";
import { MAPS } from "../maps.ts";
import { WORLD_MINUTES_PER_DAY } from "../world/world-time.ts";
import { paintAtmosphere } from "./atmosphere.ts";
import { studies } from "./pose-art.generated.ts";
import { drawings } from "./scene-art.generated.ts";

const sheet = studies.seasons!;
const currents = studies.currents!;
const currentImage = {
  naturalWidth: currents.size[0], naturalHeight: currents.size[1],
} as HTMLImageElement;
const scenes = {
  grove: ["coppice"], autumn_sanctuary: ["saffron"],
  briar_camp: ["kindle"], ashenbarrow: ["kiln", "seam"],
  crownpool: ["spring", "brim", "mist", "shale", "rut"], mirefen: ["reeds", "mist", "shale"],
  wildwood: ["bark", "mist", "shale", "rut"], briar_road: ["mist", "shale", "rut"],
};

type Wash = { alpha: number; area: number[]; color: string };

function observe(width = 1024, height = 1024, washes: Wash[] = []) {
  type Stamp = { clip: string; index: number; x: number; y: number; alpha: number };
  const calls: Stamp[] = [];
  const source = { naturalWidth: sheet.size[0], naturalHeight: sheet.size[1] } as HTMLImageElement;
  const state = { globalAlpha: 0.8, fillStyle: "black", globalCompositeOperation: "source-over" };
  const ctx = {
    canvas: { width, height },
    ...state,
    save() {
      assert.equal(ctx.globalAlpha, state.globalAlpha);
      assert.equal(ctx.globalCompositeOperation, state.globalCompositeOperation);
    },
    restore() { Object.assign(ctx, state); },
    fillRect(...area: number[]) {
      assert.equal(ctx.globalCompositeOperation, "multiply");
      washes.push({ alpha: ctx.globalAlpha, area, color: String(ctx.fillStyle) });
    },
    drawImage(image: HTMLImageElement, sx: number, sy: number, sw: number, sh: number,
      x: number, y: number, w: number, h: number) {
      assert.equal(ctx.globalCompositeOperation, "source-over");
      assert.deepEqual([sw, sh, w, h], [64, 64, 64, 64]);
      assert.ok(image === source || image === currentImage);
      const atlas = image === source ? sheet : currents;
      for (const [clip, frames] of Object.entries(atlas.clips)) {
        const index = frames.findIndex(([left, top]) => left === sx && top === sy);
        if (index >= 0) {
          calls.push({ clip, index, x, y, alpha: ctx.globalAlpha });
          return;
        }
      }
      assert.fail("Stamp outside its registered sheet");
    },
  } as unknown as CanvasRenderingContext2D;
  return function paint(id: string, minutes = 840, now = 0, object?: string, x = 0, y = 0,
    images: Record<string, HTMLImageElement> = { pose_seasons: source }) {
    calls.length = 0;
    paintAtmosphere(ctx, images, id, x, y, now, minutes, object);
    assert.equal(ctx.globalAlpha, 0.8);
    assert.equal(ctx.fillStyle, state.fillStyle);
    assert.equal(ctx.globalCompositeOperation, state.globalCompositeOperation);
    return calls.slice();
  };
}

test("atmosphere is optional on the eight painted maps and absent from entry dependencies", () => {
  const paint = observe();
  assert.deepEqual(sheet.cell, [64, 64]);
  assert.deepEqual(new Set(Object.keys(sheet.clips)), new Set(Object.values(scenes).flat()));
  for (const map of Object.values(MAPS)) {
    const keys = sceneOptionalArtKeys(map);
    assert.equal(keys.includes("pose_seasons"), isElderhallCandidateBuild() && Object.hasOwn(scenes, map.id), map.id);
    assert.ok(!sceneEntranceArtKeys(map).includes("pose_seasons"));
    assert.ok(!sceneAssetKeys(map, {}).includes("pose_seasons"));
    const plan = drawings[map.id]!;
    const marks = paint(map.id);
    for (const layer of plan.layers) if (layer.object) marks.push(...paint(map.id, 840, 0, layer.object));
    const clips = Object.entries(scenes).find(([id]) => id === map.id)?.[1] ?? [];
    assert.deepEqual(new Set(marks.map(m => m.clip)), new Set(clips), map.id);
    for (const m of marks) {
      assert.ok(m.x >= 0 && m.y >= 0 && m.x + 64 <= plan.size[0] && m.y + 64 <= plan.size[1], map.id);
    }
  }
});

test("rain follows the world clock, fades at each end and leaves the wind in the trees", () => {
  const paint = observe();
  assert.deepEqual(paint("crownpool", 795), []);
  assert.deepEqual(paint("crownpool", 915), []);
  assert.deepEqual(paint("crownpool", 840), paint("crownpool", 840 + WORLD_MINUTES_PER_DAY));
  const rain = paint("crownpool", 801);
  assert.ok(rain.length && rain.every(m => m.alpha === 0.4));
  assert.deepEqual(rain, paint("crownpool", 909));
  assert.ok(paint("crownpool", 807).every(m => m.alpha === 0.8));
  assert.deepEqual(paint("wildwood", 540), paint("wildwood", 840).filter(m => m.clip === "bark"));
  assert.deepEqual(paint("grove", 840), paint("grove", 0));
  assert.deepEqual(paint("briar_road", 0), []);
});

test("hot tips follow the matching hearth and leaves and rain stay under the cast", () => {
  const paint = observe();
  const sites = [
    ["briar_camp", "kindle", 240, 159, "camp_fire"],
    ["ashenbarrow", "kiln", 368, 342, "cairn_vault_entry"],
    ["crownpool", "spring", 248, 152],
    ["crownpool", "brim", 448, 59],
    ["grove", "coppice", 142, 73],
  ] as const;
  for (const [id, clip, x, y, object] of sites) {
    const mark = (now: number) => paint(id, 840, now, object, 13, 21).find(m => m.x === x-13 && m.y === y-21);
    const frames = sheet.clips[clip]!;
    assert.equal(frames.length, 16);
    let time = 0;
    for (const [index, [, , ms]] of frames.entries()) {
      assert.deepEqual(mark(time), { clip, index, x: x-13, y: y-21, alpha: 0.8 });
      time += ms;
      assert.equal(mark(time-1)?.index, index);
    }
    assert.deepEqual(mark(time), mark(0));
    assert.deepEqual(paint(id, 840, time, "other"), []);
    assert.deepEqual(paint(id, 840, time, object, 0, 0, {}), []);
    const stale = { naturalWidth: 64, naturalHeight: 64 } as HTMLImageElement;
    assert.deepEqual(paint(id, 840, time, object, 0, 0, {pose_seasons: stale}), []);
  }
  assert.deepEqual(paint("briar_camp"), []);
  assert.deepEqual(paint("ashenbarrow").map(m => m.clip), ["seam"]);
});

test("offscreen patches do not draw", () => {
  const paint = observe(96, 72);
  const fire = (x: number, y: number) => paint("briar_camp", 840, 0, "camp_fire", x, y);
  assert.deepEqual(fire(144, 159), []);
  assert.deepEqual(fire(240, 87), []);
  assert.deepEqual(fire(304, 159), []);
  assert.deepEqual(fire(240, 223), []);
  assert.equal(fire(303, 222).length, 1);
  assert.equal(fire(145, 88).length, 1);
});

test("the rain shadow follows the floor, stays off the margins and needs a complete sheet", () => {
  const marks: Wash[] = [];
  const paint = observe(480, 272, marks);
  for (const id of ["crownpool", "mirefen", "wildwood", "briar_road"]) {
    marks.length = 0;
    paint(id, 720);
    paint(id, 840, 0, undefined, 0, 0, {});
    paint(id, 840, 0, undefined, 0, 0, { pose_seasons: { naturalWidth: 64 } as HTMLImageElement });
    assert.equal(marks.length, 0);
    paint(id, 840, 0, undefined, 23, -16);
    paint(id, 801, 0, undefined, 23, -16);
    assert.equal(marks.length, 2);
    assert.deepEqual(marks[0]!.area, [-23, 16, ...drawings[id]!.size]);
    assert.match(marks[0]!.color, /^#[0-9a-f]{6}$/);
    assert.ok(marks[0]!.alpha > 0 && marks[0]!.alpha < 0.8);
    assert.equal(marks[1]!.alpha, marks[0]!.alpha / 2);
  }
});

const waterSites = [
  ["cataract", "crownpool", 205, 157],
  ["beech", "crownpool", 69, 43],
  ["chutes", "crownpool", 448, 39],
  ["sill", "crownpool", 183, 20],
  ["lotus", "mirefen", 284, 36],
  ["bracken", "mirefen", 282, 360],
  ["millrace", "westroad", 370, 67],
  ["lock", "hollowmere_underway", 286, 94],
  ["sapphire", "meridian_well", 62, 38],
  ["indigo", "meridian_well", 354, 81],
  ["sluice", "reedcrypt_intake", 92, 110],
  ["screen", "reedcrypt_intake", 318, 101],
  ["sump", "reedcrypt_intake", 277, 232],
  ["pipe", "reedcrypt_reservoir", 85, 35],
  ["sluiceway", "reedcrypt_reservoir", 285, 6],
  ["inlet", "reedcrypt_reservoir", 357, 84],
] as const;

test("currents follow painted banks year round and never hold a transition", () => {
  const paint = observe();
  assert.deepEqual(currents.cell, [64, 64]);
  assert.deepEqual(new Set(Object.keys(currents.clips)), new Set(waterSites.map(([name]) => name)));
  const water = { pose_currents: currentImage };
  for (const map of Object.values(MAPS)) {
    const sites = waterSites.filter(([, id]) => map.id === id);
    const optional = sceneOptionalArtKeys(map);
    assert.equal(optional.includes("pose_currents"), isElderhallCandidateBuild() && !!sites.length, map.id);
    const still = sceneOptionalArtKeys(map, true);
    for (const key of ["pose_currents", "pose_seasons", "pose_ripples"]) {
      assert.ok(!sceneEntranceArtKeys(map).includes(key));
      assert.ok(!sceneAssetKeys(map, {}).includes(key));
      assert.ok(!still.includes(key), map.id);
    }
    assert.deepEqual(paint(map.id, 540, 0, undefined, 0, 0, water).map(m => m.clip),
      sites.map(([name]) => name), map.id);
    assert.deepEqual(paint(map.id, 840, 0, "object", 0, 0, water), []);
    const stale = { naturalWidth: currents.size[0], naturalHeight: 64 } as HTMLImageElement;
    assert.deepEqual(paint(map.id, 840, 0, undefined, 0, 0, { pose_currents: stale }), []);
  }
  for (const [clip, id, x, y] of waterSites) {
    const [w, h] = drawings[id]!.size;
    assert.ok(x >= 0 && y >= 0 && x + 64 <= w && y + 64 <= h, clip);
    const mark = (t: number, minutes = 840) => paint(id, minutes, t, undefined, 12, -8, water)
      .find(m => m.clip === clip);
    const frames = currents.clips[clip]!;
    assert.equal(frames.length, 16);
    let now = 0;
    for (const [index, [, , ms]] of frames.entries()) {
      assert.deepEqual(mark(now), { clip, index, x: x - 12, y: y + 8, alpha: 0.8 });
      now += ms;
      assert.equal(mark(now - 1, 15)?.index, index);
    }
    assert.deepEqual(mark(now), mark(0));
  }
});
