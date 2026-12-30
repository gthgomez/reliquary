import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldCastKeys, fieldPortrait, fieldStride, playerPose, residentPose } from "./field-cast.ts";
import { studies } from "./pose-art.generated.ts";
import { configureCrops, poseCropBytes } from "./pose-cells.ts";
import { MAPS } from "../maps.ts";
import { sceneAssetKeys, sceneEntranceArtKeys, sceneNpcDetailKeys, isElderhallCandidateBuild } from "../assets.ts";
import { ReliquaryGame } from "../engine.ts";

function sheet(id: string, dx = 0) {
  const [w, h] = studies[id]!.size;
  return {
    naturalWidth: w + dx, naturalHeight: h, ownerDocument: {
      createElement() {
        let crop: number[] = [];
        return {
          getContext: () => ({ clearRect() {}, drawImage(_img: unknown, ...args: number[]) { crop = args.slice(0, 4); } }),
          toDataURL: () => id + "/" + crop.join(","),
        };
      },
    },
  } as unknown as HTMLImageElement;
}
function cel(sheet: string, key: string, index = 0) {
  const entry = studies[sheet]!;
  const [x, y] = entry.clips[key]![index]!;
  return sheet + "/" + [x, y, ...entry.cell].join(",");
}

test("both leading feet continue through registered walk and haste poses in every direction", () => {
  const images = { pose_rowanJ: sheet("rowanJ") };
  for (const dir of ["up", "down", "right", "left"]) {
    for (const [action, count] of [["walk", 24], ["run", 16]] as const) {
      for (let i = 0; i <= count; i++) {
        const cycle = fieldStride((2 * i / count) % 1, i < count / 2 || i === count ? 1 : 3);
        const frame = playerPose(images, dir, 4321, cycle, action === "run", i % 2 === 0);
        assert.equal(frame?.toDataURL(), cel("rowanJ", action + "_" + dir, i % count));
      }
    }
    assert.equal(playerPose(images, dir, 125, null, false, false, 799)?.toDataURL(), cel("rowanJ", "reach_" + dir, 19));
    assert.equal(playerPose(images, dir, 125, null, false, false, 800)?.toDataURL(), cel("rowanJ", "idle_" + dir, 1));
    assert.equal(playerPose(images, dir, 125, null, false, true, 300)?.toDataURL(), cel("rowanJ", "idle_" + dir));
    assert.equal(playerPose(images, dir, 125, 0.25, false, false, 300)?.toDataURL(), cel("rowanJ", "walk_" + dir, 6));
  }
  assert.equal(fieldStride(1, 1), fieldStride(0, 3));
  assert.equal(fieldStride(1, 3), fieldStride(0, 1));
});

test("only the correct resident and portrait are selected for each location and speaking direction", () => {
  const images = { pose_elderMaren: sheet("elderMaren"), pose_wardenCael: sheet("wardenCael"), pose_castFaces: sheet("castFaces") };
  for (const [map, actor, id, key] of [
    ["elderhall", "maren", "elderMaren", "elder-maren"], ["guild_in", "maren2", "elderMaren", "elder-maren"],
    ["thornkeep", "cael", "wardenCael", "warden-cael"], ["warden_hall", "cael_hall", "wardenCael", "warden-cael"],
  ] as const) {
    const location = MAPS[map]!;
    assert.deepEqual(fieldCastKeys(location), ["pose_rowanJ", "pose_" + id]);
    assert.equal(fieldPortrait(images, key), cel("castFaces", key));
    const required = sceneAssetKeys(location, {});
    for (const k of [...fieldCastKeys(location), "pose_castFaces"]) assert.ok(!required.includes(k));
    assert.equal(sceneEntranceArtKeys(location).includes("pose_castFaces"), isElderhallCandidateBuild());
    assert.equal(sceneNpcDetailKeys(location, {}, true).includes("pose_castFaces"), isElderhallCandidateBuild());
    for (const [x, y, dir] of [[-1, 0, "west"], [1, 0, "east"], [0, -1, "up"], [0, 1, "down"]] as const) {
      const pose = (reduced: boolean, ms?: number) => residentPose(images, actor, 125, reduced, x, y, ms)?.toDataURL();
      assert.equal(pose(false), cel(id, "idle_down", 1));
      assert.equal(pose(false, 500), cel(id, "greet_" + dir, 10));
      assert.equal(pose(false, 1000), cel(id, "idle_" + dir));
      assert.equal(pose(true, 500), cel(id, "idle_" + dir));
    }
  }
  assert.equal(residentPose(images, "guard", 0, false, 0, 1), undefined);
  assert.equal(fieldPortrait(images, "guard"), undefined);
});

test("new portraits win over old cameos only with valid art in revision five", () => {
  const game = new ReliquaryGame();
  const original = { pose_cameos: sheet("cameos") };
  const key = "cameo_elder-maren";
  const match = isElderhallCandidateBuild();
  Object.assign(game, { images: { ...original, pose_castFaces: sheet("castFaces", -1) } });
  assert.equal(game.imageSource(key), match ? cel("cameos", "maren") : undefined);
  Object.assign(game, { images: { ...original, pose_castFaces: sheet("castFaces") } });
  assert.equal(game.imageSource(key), match ? cel("castFaces", "elder-maren") : undefined);
});

test("failed downloads, wrong sizes and unknown directions keep the earlier art path", () => {
  const incomplete: Record<string, HTMLImageElement>[] = [{}, { pose_rowanJ: sheet("rowanJ", 1), pose_elderMaren: sheet("elderMaren", -1) }];
  for (const images of incomplete) {
    assert.equal(playerPose(images, "down", 0, 0.5, false, false), undefined);
    assert.equal(residentPose(images, "maren", 0, false, 0, 1), undefined);
  }
  assert.equal(playerPose({pose_rowanJ: sheet("rowanJ")}, "sideways", 0, null, false, false), undefined);
});

test("the synchronous field draw reuses one crop across turns without mutating retained poses", () => {
  const source = sheet("rowanJ");
  configureCrops(source, true);
  const images = { pose_rowanJ: source };
  const retained = playerPose(images, "up", 0, 0, false, false)!;
  const initial = retained.toDataURL();
  const borrowed = new Set<HTMLCanvasElement>();
  for (let lap = 0; lap < 10; lap++) {
    for (const dir of ["up", "down", "right", "left"]) {
      for (let slot = 0; slot < 24; slot++) {
        const frame = playerPose(images, dir, 0, slot / 24, false, false, undefined, "frame")!;
        assert.equal(frame.toDataURL(), cel("rowanJ", "walk_" + dir, slot));
        borrowed.add(frame);
      }
    }
  }
  assert.equal(borrowed.size, 1);
  assert.equal(borrowed.has(retained), false);
  assert.equal(retained.toDataURL(), initial);
  const [w, h] = studies.rowanJ!.cell;
  assert.equal(poseCropBytes(source), 2 * w * h * 4);
  configureCrops(source, false);
  assert.equal(poseCropBytes(source), 0);
});
