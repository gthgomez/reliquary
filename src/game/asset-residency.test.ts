import assert from "node:assert/strict";
import { test } from "node:test";
import { AssetPriority, AssetScheduler } from "./asset-scheduler.ts";
import { retroSettings, retroProfiles } from "./retro-profile.ts";
import { poseFrame } from "./render/pose-art.ts";
import { studies } from "./render/pose-art.generated.ts";

test("residency counts aliases once, keeps active sheets, releases and reloads cold layers", async () => {
  const keys = ["pose_shared", "pose_alias", "npc_atlas_guard", "art_hall", "pose_cast", "player_up0"];
  let loads = 0;
  const inventory = keys.map(key => ({
    key, url: key === "pose_alias" ? "/pose_shared" : "/" + key, type: "image" as const,
  }));
  const scheduler = new AssetScheduler(inventory, () => {}, async () => ({
    image: { naturalWidth: 16, naturalHeight: 8 } as HTMLImageElement, encodedBytes: 23, source: "blob:" + ++loads,
  }));
  try {
    await scheduler.prepare(keys, AssetPriority.Prefetch);
    await scheduler.prepare(["pose_cast"], AssetPriority.Scene);
    assert.equal(loads, 5);
    assert.equal(scheduler.memoryProfile().knownEncodedBytes, 115);
    assert.equal(scheduler.memoryProfile().decodedBytes, 5 * 512);
    assert.deepEqual(scheduler.releaseDistant(keys, ["pose_alias", "art_hall"]), ["npc_atlas_guard"]);
    assert.equal(scheduler.image("pose_shared"), scheduler.image("pose_alias"));
    assert.deepEqual(scheduler.releaseDistant(keys, []), ["pose_shared", "pose_alias", "art_hall"]);
    assert.equal(scheduler.isReady(["pose_cast", "player_up0"]), true);
    assert.equal(scheduler.memoryProfile().decodedBytes, 2 * 512);
    assert.equal(scheduler.memoryProfile().knownEncodedBytes, 46);
    assert.equal(scheduler.memoryProfile().peakDecodedBytes, 5 * 512);
    assert.equal(await scheduler.prepare(keys, AssetPriority.Prefetch), true);
    assert.equal(loads, 8);
  } finally {
    scheduler.dispose();
  }
  assert.equal(scheduler.memoryProfile().estimatedBytes, 0);
});

test("registered actor sheets crop on demand, keep two clips, and recreate evicted frames", async () => {
  for (const sheet of ["rowanJ", "elderMaren", "wardenCael"]) {
    const key = "pose_" + sheet;
    const { size, cell, clips } = studies[sheet]!;
    const source = {
      naturalWidth: size[0], naturalHeight: size[1],
      ownerDocument: { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) },
    } as unknown as HTMLImageElement;
    const scheduler = new AssetScheduler([{ key, url: "/" + sheet, type: "image" }], () => {},
      async () => ({ image: source, source: "blob:" + sheet }), undefined, retroSettings("?retro=ds"));
    try {
      await scheduler.prepare([key], AssetPriority.Encounter);
      assert.equal(scheduler.memoryProfile().unknownEncodedCount, 1);
      const images = { [key]: source };
      const first = Object.keys(clips)[0]!;
      const initial = poseFrame(images, sheet, first);
      assert.ok(initial);
      assert.equal(poseFrame(images, sheet, first), initial);
      const maxFrames = Math.max(...Object.values(clips).map(clip => clip.length)) * 2;
      for (const [state, frames] of Object.entries(clips)) {
        for (let i = 0; i < frames.length; ++i) assert.ok(poseFrame(images, sheet, state, i));
        const { cropBytes } = scheduler.memoryProfile();
        assert.ok(cropBytes > 0 && cropBytes <= maxFrames * cell[0] * cell[1] * 4);
      }
      assert.notEqual(poseFrame(images, sheet, first), initial);
      assert.deepEqual(scheduler.releaseDistant([key], []), [key]);
      assert.equal(scheduler.memoryProfile().estimatedBytes, 0);
    } finally {
      scheduler.dispose();
    }
  }
});

test("missing and unknown profile names preserve release behavior, explicit baseline wins over adaptive", () => {
  const original = { profile: "baseline", boundedCrops: false, sceneEviction: false, adaptive: false };
  for (const query of ["", "?retro=unknown", "?retro=baseline&adaptive=1", "?retro=__proto__"]) {
    assert.deepEqual(retroSettings(query), original);
  }
  assert.deepEqual(retroSettings("?adaptive=1"), retroSettings("?retro=mobile"));
});

test("each profile enforces its own crop and eviction policy on the same inputs", async () => {
  for (const profile of retroProfiles) {
    const key = "pose_rowanJ";
    const { size, clips } = studies.rowanJ;
    const art = [
      { key, url: "/rowan", type: "image" as const },
      { key: "art_road", url: "/road", type: "image" as const },
    ];
    const scheduler = new AssetScheduler(art, () => {}, async ({ url }) => ({
      image: {
        naturalWidth: size[0], naturalHeight: size[1],
        ownerDocument: { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) },
      } as unknown as HTMLImageElement, source: "blob:" + url,
    }), undefined, retroSettings("?retro=" + profile));
    try {
      await scheduler.prepare([key, "art_road"], AssetPriority.Prefetch);
      const images = { [key]: scheduler.image(key)! };
      const actions = Object.keys(clips);
      const first = poseFrame(images, "rowanJ", actions[0]);
      assert.ok(first);
      for (const action of actions.slice(1)) assert.ok(poseFrame(images, "rowanJ", action));
      assert.equal(first === poseFrame(images, "rowanJ", actions[0]), !["ds", "hybrid"].includes(profile));
      const releases = scheduler.releaseScene([key, "art_road"], [], [], true);
      assert.deepEqual(releases, ["psp", "hybrid"].includes(profile) ? [key, "art_road"] : ["art_road"]);
      assert.equal(scheduler.memoryProfile().loads, 2);
      assert.equal(scheduler.memoryProfile().releases, releases.length);
    } finally {
      scheduler.dispose();
    }
  }
});

test("battle art follows the active route and releases distant sheets without losing shared actors", async () => {
  const road = ["cinema_briar-road", "cinema_crossing", "cinema_gutterrat"];
  const party = ["cinema_emberkit", "cinema_heralds"];
  const keep = ["cinema_thornkeep", "cinema_ironnewt", "cinema_chapelite", "cinema_keepdrake"];
  const keys = [...road, ...party, ...keep, "sprite_emberkit"];
  for (const profile of retroProfiles) {
    const scheduler = new AssetScheduler(keys.map(key => ({ key, url: "/" + key, type: "image" as const })),
      () => {}, async ({ url }) => ({ image: { naturalWidth: 1024, naturalHeight: 1024 } as HTMLImageElement,
        source: "blob:" + url }), undefined, retroSettings("?retro=" + profile));
    try {
      await scheduler.prepare(keys, AssetPriority.Encounter);
      const before = scheduler.memoryProfile().decodedBytes;
      assert.deepEqual(scheduler.releaseScene(keys, ["sprite_emberkit"], [...party, ...keep], true), road);
      assert.ok(scheduler.isReady([...party, ...keep, "sprite_emberkit"]));
      assert.equal(before - scheduler.memoryProfile().decodedBytes, 3 * 1024 * 1024 * 4);
      assert.ok(await scheduler.prepare(road, AssetPriority.Encounter));
      assert.deepEqual(scheduler.releaseScene(keys, ["sprite_emberkit"], [...party, ...road], true), keep);
      assert.ok(scheduler.isReady([...party, ...road]));
    } finally {
      scheduler.dispose();
    }
  }
});
