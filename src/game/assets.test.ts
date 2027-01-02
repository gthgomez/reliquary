import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { adjacentScenes, battleAssetKeys, collectGameAssets, isElderhallCandidateBuild, sceneAssetKeys, sceneEntranceArtKeys, sceneOptionalArtKeys } from "./assets.ts";
import { ELDERHALL_ENVIRONMENT_IDS, elderhallEnvironmentUrl } from "./elderhall-assets.ts";
import { ELDERHALL_PORTRAIT_URLS } from "./portraits.ts";
import { MAPS } from "./maps.ts";
import { PLAYER_FRAMES } from "./player-frames.ts";

const root = join(import.meta.dirname, "..", "..");

test("every required asset path exists on disk in both inventories", () => {
  const missing: string[] = [];
  for (const elderhallCandidate of [false, true]) {
    for (const { url } of collectGameAssets({ elderhallCandidate })) {
      // build-web copies two separately verified packs into /game/elderhall/.
      let path = join(root, "public", url);
      if (elderhallCandidate && url.startsWith("/game/elderhall/assets/")) {
        path = join(root, "assets/elderhall-candidate", url.slice("/game/elderhall/".length));
      } else if (elderhallCandidate && url.startsWith("/game/elderhall/portraits/")) {
        path = join(root, "assets/elderhall-portraits", url.slice("/game/elderhall/portraits/".length));
      }
      if (!existsSync(path)) missing.push(url);
    }
  }
  assert.equal(missing.length, 0, `missing required assets: ${missing.join(", ")}`);
});

test("the Grove can load live art without making it a condition of entry", () => {
  const grove = new Set(sceneAssetKeys(MAPS.grove!, {}));
  const groveOptional = new Set(sceneOptionalArtKeys(MAPS.grove!));
  const optional = (id: string, cast: string[], backdrops: string[], fallback: string[], effects: string[] = []) => {
    const map = MAPS[id]!;
    const expected = isElderhallCandidateBuild()
      ? [`art_${id}`, `art_${id}-layers`, ...(id === "elderhall" ? ["art_elderhall-lights"] : []),
        ...(["elderhall", "grove"].includes(id) ? ["pose_castFaces"] : []),
        "pose_rowanJ", ...(id === "elderhall" ? ["pose_elderMaren"] : []), "pose_rowan", ...cast, ...backdrops, "pose_goods", "pose_marks", "pose_headpieces", ...effects, ...fallback]
      : fallback;
    assert.deepEqual(sceneOptionalArtKeys(map), expected, id);
    const required = new Set(sceneAssetKeys(map, {}));
    for (const key of expected) assert.ok(!required.has(key), `${id} must still open without ${key}`);
  };
  if (isElderhallCandidateBuild()) {
    const day = sceneEntranceArtKeys(MAPS.elderhall!, false);
    assert.deepEqual(day, ["art_elderhall", "art_elderhall-layers", "pose_castFaces", "pose_rowanJ", "pose_elderMaren", "pose_rowan", "art_binding_oak", "pose_township"]);
    assert.ok(sceneEntranceArtKeys(MAPS.elderhall!).includes("art_elderhall-lights"));
    assert.deepEqual(sceneEntranceArtKeys(MAPS.grove!, false), sceneEntranceArtKeys(MAPS.grove!));
  }
  optional("elderhall", ["art_binding_oak", "pose_township"], ["plate_elderhall"], ["elderhall_live_ground"]);
  optional("crownpool", [], ["plate_crownpool"], ["crownpool_live_ground"], ["pose_ripples", "pose_seasons", "pose_currents"]);
  optional("home", [], [], []);
  optional("grove", ["pose_grovekin"], [], ["grove_live_ground", "prop_grove-live-oak"], ["pose_seasons"]);
  assert.ok(sceneAssetKeys(MAPS.crownpool!, {}).includes("prop_living-wilds-crownpool"));
  const inventory = new Map(collectGameAssets().map(({ key, url }) => [key, url]));
  const layers = [
    ["grove_live_ground", "/game/props/grove-live-ground.png"],
    ["prop_grove-live-oak", "/game/props/grove-live-oak.png"],
  ];
  for (const [key, url] of layers) {
    assert.ok(!grove.has(key), key);
    assert.ok(groveOptional.has(key), key);
    assert.equal(inventory.get(key), url);
  }
  assert.ok(grove.has("prop_grove-ritual"));
  assert.ok(grove.has("prop_tree"));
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

test("the Ashvale chapter loads Sela's portrait and original leaf litter", () => {
  const scene = new Set(sceneAssetKeys(MAPS.autumn_sanctuary!, {}));
  assert.ok(scene.has("prop_ashvale-leaflitter"));
  assert.ok(scene.has("portrait_sela"));
  assert.equal(collectGameAssets().find(({ key }) => key === "prop_ashvale-leaflitter")?.url,
    "/game/props/ashvale-leaflitter.png");
  assert.equal(collectGameAssets().find(({ key }) => key === "portrait_sela")?.url,
    "/game/portraits/sela.png");
  const manor = new Set(sceneAssetKeys(MAPS.ashvale_manor!, {}));
  assert.ok(manor.has("prop_ashvale-oval-mirror"));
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

test("every walking preload is used in every starting scene", () => {
  const inventory = new Map(collectGameAssets().map(({ key, url }) => [key, url]));
  assert.equal(new Set(PLAYER_FRAMES.map(frame => frame.url)).size, 16);
  for (const { key, url } of PLAYER_FRAMES) assert.equal(inventory.get(key), url);
  for (const map of Object.values(MAPS)) {
    const required = new Set(sceneAssetKeys(map, {}));
    for (const { key } of PLAYER_FRAMES) assert.ok(required.has(key), `${key} missing in ${map.id}`);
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
