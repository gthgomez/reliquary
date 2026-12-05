import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const release = readJson("scripts/elderhall-release.json");
process.env.VITE_ELDERHALL_CANDIDATE ??= release.revision === 5 ? "1" : "0";

const [
  { MAPS, GROUND_TILE, BLOCKED }, { worldDecorations, worldObjectArt },
  { collectGameAssets, BATTLE_BACKDROP_URL, TITLE_ART_URL },
  { ELDERHALL_WORLD_REVISION, isElderhallCandidateBuild }, { elderhallCandidateObject },
  { woodlandPalette, chapterRouteRows }, { NPC_ANIMATIONS },
  { TECHNIQUE_ANIMATION_PROFILES, CONTEXT_ANIMATION_PROFILES, DYNAMIC_STRIKE_AFFINITIES },
  { withElderhallRevisited, HOLLOWMERE_LAMPLIGHTER, HOLLOWMERE_LANTERN },
  { resolveNpcPortrait }, { WARP_TABLE },
] = await Promise.all([
  import("../src/game/maps.ts"),
  import("../src/game/maps/art/index.ts"),
  import("../src/game/assets.ts"),
  import("../src/game/build-flags.ts"),
  import("../src/game/render/elderhall-visual.ts"),
  import("../src/game/render/terrain-atlas.ts"),
  import("../src/game/world/npc-animation-registry.ts"),
  import("../src/game/render/technique-animation-profiles.ts"),
  import("../src/game/world/elderhall-revisited.ts"),
  import("../src/game/portraits.ts"),
  import("../src/game/world/interactions.ts"),
]);

const candidate = isElderhallCandidateBuild();
const maps = Object.values(MAPS).map((registered) => {
  const map = withElderhallRevisited(registered, true);
  const terrain = Object.fromEntries(
    [...new Set(map.ground.join(""))].sort().map((symbol) => [symbol, GROUND_TILE[symbol]]),
  );
  return {
    id: map.id,
    name: map.name,
    region: map.region,
    size: [map.ground[0].length, map.ground.length],
    terrain,
    woodlandAtlas: woodlandPalette(map.id),
    regionalAtlasRows: chapterRouteRows(map.id) ?? null,
    backdrop: map.id === "briar_road" ? "/game/bg/bg_briar_road.webp" : BATTLE_BACKDROP_URL[map.battleBg],
    spawn: map.spawn,
    warps: map.warps,
    objects: map.objects.map((object) => {
      const base = elderhallCandidateObject(map.id, object, candidate);
      const art = worldObjectArt(map.id, base);
      return {
        ...object,
        renderSprite: art.sprite,
        renderGeometry: art.visual ?? null,
        exit: WARP_TABLE[object.interact] ?? null,
        ...(object.id === HOLLOWMERE_LANTERN.id ? { artSource: "procedural canvas lantern" } : {}),
      };
    }),
    decorations: worldDecorations(map),
    npcs: map.npcs.map((npc) => ({
      ...npc,
      portrait: resolveNpcPortrait(npc.id, npc.sprite) ?? null,
      clips: Object.keys(NPC_ANIMATIONS[npc.sprite]?.clips ?? {}),
      ...(npc.id === HOLLOWMERE_LAMPLIGHTER.id ? { phase: "night" } : {}),
    })),
  };
});

function publicGameFiles() {
  return readdirSync(join(root, "public/game"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

const inventory = {
  elderhallWorldRevision: ELDERHALL_WORLD_REVISION,
  tileMaterials: GROUND_TILE,
  blockedTerrain: [...BLOCKED],
  titleBackdrop: TITLE_ART_URL,
  maps,
  sceneAssets: collectGameAssets(),
  npcAnimations: NPC_ANIMATIONS,
  battleAnimations: {
    techniques: Object.entries(TECHNIQUE_ANIMATION_PROFILES).map(([id, { family, visual }]) => ({
      id, family, primitive: visual.primitive,
    })),
    context: CONTEXT_ANIMATION_PROFILES,
    generatedStrikeAffinities: DYNAMIC_STRIKE_AFFINITIES,
  },
  publicGameFiles: publicGameFiles(),
};

process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
