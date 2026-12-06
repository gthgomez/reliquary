import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collectGameAssets } from "../src/game/assets.ts";
import { MAPS } from "../src/game/maps.ts";
import { WORLD_ART } from "../src/game/maps/art/index.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const manifest = JSON.parse(read("assets/world-art/manifest.json"));
const propsDir = fileURLToPath(new URL("../public/game/props/", import.meta.url));

test("reconstruction artwork is used by each registered map and pinned to original recipes", () => {
  assert.deepEqual(Object.keys(WORLD_ART).sort(), Object.keys(MAPS).sort());
  const used = new Set();
  for (const [id, art] of Object.entries(WORLD_ART)) {
    const map = MAPS[id];
    const decorations = [...(art.underlays ?? []), ...(art.decorations ?? [])];
    assert.ok(decorations.some(deco => deco.layer === "ground"), `${id} has no authored ground`);
    for (const deco of decorations) used.add(deco.sprite);
    for (const [objectId, artObject] of Object.entries(art.objects ?? {})) {
      assert.ok(map.objects.some(object => object.id === objectId), `${id}:${objectId} is not in the map`);
      if (artObject.sprite) used.add(artObject.sprite);
    }
  }
  const manifestPaths = manifest.recipes.flatMap(recipe => recipe.assets.map(asset => asset.path));
  const runtimePaths = collectGameAssets().filter(({ url }) => url.startsWith("/game/props/world-"))
    .map(({ url }) => `public${url}`).sort();
  assert.deepEqual(runtimePaths, [...used].map(sprite => `public/game/props/${sprite}.png`).sort());
  assert.deepEqual(manifestPaths.sort(), runtimePaths);
  assert.deepEqual(readdirSync(propsDir).filter(name => name.startsWith("world-")).sort(),
    runtimePaths.map(path => path.split("/").at(-1)));
  for (const recipe of manifest.recipes) {
    const source = read(recipe.path);
    assert.ok(!source.includes(0x0d), `Expected LF recipe checkout: ${recipe.path}`);
    assert.equal(createHash("sha256").update(source).digest("hex"), recipe.sha256, recipe.path);
    for (const asset of recipe.assets) {
      const image = read(asset.path);
      assert.equal(image.length, asset.bytes, asset.path);
      assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], asset.pixels, asset.path);
      assert.equal(createHash("sha256").update(image).digest("hex"), asset.sha256, asset.path);
    }
  }
});
