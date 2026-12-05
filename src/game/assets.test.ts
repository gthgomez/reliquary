import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { adjacentScenes, battleAssetKeys, collectGameAssets, sceneAssetKeys } from "./assets.ts";
import { ELDERHALL_ENVIRONMENT_IDS, elderhallEnvironmentUrl } from "./elderhall-assets.ts";
import { ELDERHALL_PORTRAIT_URLS } from "./portraits.ts";
import { MAPS } from "./maps.ts";

const root = join(import.meta.dirname, "..", "..");

test("every required asset path exists on disk", () => {
  const missing: string[] = [];
  for (const entry of collectGameAssets()) {
    const path = join(root, "public", entry.url);
    if (!existsSync(path)) missing.push(entry.url);
  }
  assert.equal(missing.length, 0, `missing required assets: ${missing.join(", ")}`);
});

test("new release creatures register sprite paths", () => {
  for (const id of ["dewslime", "bogslime", "slime_king", "gutterrat", "gravegnaw", "blighted_gravepup", "ashforged_ironnewt"]) {
    const hit = collectGameAssets().some((a) => a.url === `/game/sprites/${id}.png`);
    assert.equal(hit, true, id);
  }
});

test("the Westroad listening stone is authored and precached as part of its scene", () => {
  const scene = new Set(sceneAssetKeys(MAPS.westroad!, {}));
  assert.ok(scene.has("prop_westroad-listening-stone"));
  assert.equal(collectGameAssets().find(({ key }) => key === "prop_westroad-listening-stone")?.url,
    "/game/props/westroad-listening-stone.png");
});

test("the Ashvale chapter loads Sela's portrait and its authored scenery", () => {
  const scene = new Set(sceneAssetKeys(MAPS.autumn_sanctuary!, {}));
  assert.ok(scene.has("prop_world-woodland-sanctuary-floor"));
  assert.ok(scene.has("prop_ashvale-leaflitter"));
  assert.ok(scene.has("portrait_sela"));
  assert.equal(collectGameAssets().find(({ key }) => key === "prop_ashvale-leaflitter")?.url,
    "/game/props/ashvale-leaflitter.png");
  assert.equal(collectGameAssets().find(({ key }) => key === "portrait_sela")?.url,
    "/game/portraits/sela.png");
  const manor = new Set(sceneAssetKeys(MAPS.ashvale_manor!, {}));
  assert.ok(manor.has("prop_world-interior-ashvale-mirror"));
  assert.ok(manor.has("prop_world-interior-ashvale-manor"));
  assert.ok(manor.has("prop_ashvale-runner"));
});

test("only the candidate inventory contains its selected environment art and portraits", () => {
  const normal = collectGameAssets({ elderhallCandidate: false });
  const candidate = collectGameAssets({ elderhallCandidate: true });
  const selected = (assets: typeof candidate) => assets.filter(({ url }) => url.startsWith("/game/elderhall/"));
  assert.deepEqual(selected(normal), []);
  assert.deepEqual(selected(candidate).map(({ url }) => url).sort(),
    [...ELDERHALL_ENVIRONMENT_IDS.map(elderhallEnvironmentUrl), ...ELDERHALL_PORTRAIT_URLS].sort());

});

test("every rendered scene and encounter resolves through the inventory", () => {
  const keys = new Set(collectGameAssets().map(({ key }) => key));
  for (const map of Object.values(MAPS)) {
    for (const key of sceneAssetKeys(map, {})) assert.ok(keys.has(key), `${map.id} depends on ${key}`);
    for (const key of battleAssetKeys(map, map.battleBg, map.encounters.map(({ species }) => species))) {
      assert.ok(keys.has(key), `${map.id} encounter depends on ${key}`);
    }
  }
});

test("the new journey only depends on visible cottage art and player frames", () => {
  const cottage = new Set(sceneAssetKeys(MAPS.home!, {}));
  for (const key of ["room_rowan_cottage", "prop_bed", "prop_hearth", "player_down0", "player_left3"]) {
    assert.ok(cottage.has(key), key);
  }
  for (const key of ["prop_boulder", "bg_cave", "sprite_emberkit", "portrait_elder-maren"]) {
    assert.ok(!cottage.has(key), key);
  }
  const grove = sceneAssetKeys(MAPS.grove!, {});
  assert.ok(grove.includes("sprite_emberkit"), "the solid starter is visible in the Grove");
  assert.deepEqual(adjacentScenes(MAPS.home!, {}, 5, 6), ["elderhall"]);
  assert.ok(!adjacentScenes(MAPS.elderhall!, {}, 12, 5).includes("briar_road"));
  assert.ok(adjacentScenes(MAPS.elderhall!, { starter: true }, 12, 5).includes("briar_road"));
});
