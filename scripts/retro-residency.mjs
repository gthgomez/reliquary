// A deterministic working-set model, not a browser, network or GPU measurement.
import assert from "node:assert/strict";
import * as art from "../src/game/assets.ts";
import { MAPS } from "../src/game/maps.ts";
import { AssetScheduler, AssetPriority } from "../src/game/asset-scheduler.ts";
import { studies } from "../src/game/render/pose-art.generated.ts";
import { retroSettings, retroProfiles } from "../src/game/retro-profile.ts";
import { poseFrame } from "../src/game/render/pose-art.ts";

assert(art.isElderhallCandidateBuild(), "Set VITE_ELDERHALL_CANDIDATE=1 before running");

async function route(settings) {
  let loads = 0;
  const scheduler = new AssetScheduler(art.collectGameAssets(), () => {}, async ({ key }) => {
    // Only registered pose sheets contribute bytes. Count every loader call.
    const [naturalWidth, naturalHeight] = (key.startsWith("pose_") && studies[key.slice(5)]?.size) || [0, 0];
    return { image: { naturalWidth, naturalHeight }, source: "blob:fixture-" + ++loads };
  }, undefined, settings);
  const laps = [];
  for (let lap = 0; lap < 3; lap++) {
    const rows = {};
    for (const m of Object.values(MAPS)) {
      const need = art.sceneAssetKeys(m, {});
      const exits = art.adjacentScenes(m, {}, m.spawn.x, m.spawn.y).slice(0, 2);
      const keys = [...need, ...art.sceneOptionalArtKeys(m, false),
        ...art.sceneNpcDetailKeys(m, {}, false), ...exits.flatMap(id => [
          ...art.sceneAssetKeys(MAPS[id], {}), ...art.sceneOptionalArtKeys(MAPS[id], false, false),
        ])];
      const loaded = scheduler.memoryProfile().resources.flatMap(r => r.keys);
      scheduler.releaseScene(loaded, need, keys, true);
      await scheduler.prepare(need, AssetPriority.Scene);
      await scheduler.prepare(keys, AssetPriority.Prefetch);
      assert(scheduler.isReady(keys));
      rows[m.id] = scheduler.memoryProfile().decodedBytes;
    }
    laps.push(rows);
  }
  const { releases } = scheduler.memoryProfile();
  scheduler.dispose();
  assert.deepEqual(laps[1], laps[2]);
  const bytes = Object.values(laps[2]);
  return { loads, releases, maps: bytes.length, max: Math.max(...bytes),
    mean: bytes.reduce((sum, value) => sum + value, 0) / bytes.length, lastLap: laps[2] };
}

async function actor(id, settings) {
  const { size, cell, clips } = studies[id];
  const key = "pose_" + id;
  const source = { naturalWidth: size[0], naturalHeight: size[1], ownerDocument: {
    createElement() {
      const canvas = { getContext: () => ({ drawImage(_image, ...rect) { canvas.rect = rect; } }) };
      return canvas;
    },
  } };
  const scheduler = new AssetScheduler(art.collectGameAssets(), () => {}, async () =>
    ({ image: source, source: "blob:fixture" }), undefined, settings);
  let requests = 0, peak = 0;
  const coords = new Set();
  for (let lap = 0; lap < 2; ++lap) {
    await scheduler.prepare([key], AssetPriority.Encounter);
    for (const [action, frames] of Object.entries(clips)) {
      for (const [i, [x, y]] of frames.entries()) {
        const frame = poseFrame({ [key]: source }, id, action, i);
        assert.deepEqual(frame.rect, [x, y, ...cell, 0, 0, ...cell]);
        coords.add(x + "," + y);
        requests++;
        peak = Math.max(peak, scheduler.memoryProfile().cropBytes);
      }
    }
    scheduler.releaseDistant([key], []);
    assert.equal(scheduler.memoryProfile().estimatedBytes, 0);
  }
  scheduler.dispose();
  return { id, requests, peak, allCells: coords.size * cell[0] * cell[1] * 4 };
}

const profiles = {};
for (const profile of retroProfiles) {
  const settings = retroSettings("?retro=" + profile);
  profiles[profile] = {
    ...settings, route: await route(settings),
    actors: await Promise.all(["rowanJ", "elderMaren", "wardenCael"].map(id => actor(id, settings))),
  };
}
console.log(JSON.stringify(profiles, null, 2));
