// Adapted from PR #99. Read current runtime registrations rather than an old art branch.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { elderhallArtifactDigest } from "./elderhall-release.mjs";

process.env.VITE_ELDERHALL_CANDIDATE = "1";
const { MAPS, GROUND_TILE, BLOCKED } = await import("../src/game/maps.ts");
const { collectGameAssets, sceneAssetKeys, sceneEntranceArtKeys, sceneOptionalArtKeys } =
  await import("../src/game/assets.ts");
const { hasShoreRipples } = await import("../src/game/render/shore-ripples.ts");
const { hasCurrents, hasAtmosphere } = await import("../src/game/render/atmosphere.ts");
const { ELDERHALL_WORLD_REVISION } = await import("../src/game/build-flags.ts");
const { withElderhallRevisited } = await import("../src/game/world/elderhall-revisited.ts");

export function inventory(root) {
  assert.equal(ELDERHALL_WORLD_REVISION, 5);
  const urls = new Map(collectGameAssets().map(({ key, url }) => [key, url]));
  const files = new Map();
  function group(keys) {
    const entries = [...new Set(keys)].sort().map((key) => {
      const url = urls.get(key);
      assert(url?.startsWith("/game/"), "Missing runtime registration: " + key);
      if (!files.has(url)) {
        const data = readFileSync(join(root, url));
        files.set(url, {
          bytes: data.length,
          sha256: createHash("sha256").update(data).digest("hex"),
        });
      }
      return url;
    });
    const unique = [...new Set(entries)];
    return { urls: unique, bytes: unique.reduce((n, url) => n + files.get(url).bytes, 0) };
  }
  const maps = Object.values(MAPS).map((registered) => {
    const map = withElderhallRevisited(registered, true);
    const base = sceneAssetKeys(map, {});
    const entry = sceneEntranceArtKeys(map);
    const optional = sceneOptionalArtKeys(map);
    const terrain = Object.fromEntries(
      [...new Set(map.ground.join(""))].sort().map((symbol) => [symbol, GROUND_TILE[symbol]]),
    );
    return {
      id: map.id,
      name: map.name,
      region: map.region,
      size: [map.ground[0].length, map.ground.length],
      terrain,
      spawn: map.spawn,
      warps: map.warps,
      objects: map.objects,
      npcs: map.npcs,
      decorations: map.decorations,
      effects: {
        waterTiles: map.ground.join("").split("w").length - 1,
        ripples: hasShoreRipples(map.id),
        currents: hasCurrents(map.id),
        atmosphere: hasAtmosphere(map.id),
      },
      core: group(base),
      entry: group(entry),
      optional: group(optional),
      combined: group([...base, ...entry, ...optional]),
    };
  });
  return {
    schema: "reliquary.world-art.v1",
    revision: ELDERHALL_WORLD_REVISION,
    artifactSha256: elderhallArtifactDigest(root),
    blockedTerrain: [...BLOCKED],
    maps,
    files: Object.fromEntries(files),
    uniqueBytes: [...files.values()].reduce((n, f) => n + f.bytes, 0),
  };
}
if (import.meta.main) {
  assert.equal(
    process.argv.length,
    3,
    "usage: node scripts/inventory-world-art.mjs <built-static-root>",
  );
  process.stdout.write(JSON.stringify(inventory(process.argv[2]), null, 2) + "\n");
}
