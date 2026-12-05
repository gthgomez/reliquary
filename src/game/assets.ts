import { SPECIES } from "./content.ts";
import { MAPS, GROUND_TILE } from "./maps.ts";
import { isElderhallCandidateBuild } from "./build-flags.ts";
import { ELDERHALL_ENVIRONMENT_IDS, elderhallEnvironmentUrl } from "./elderhall-assets.ts";
import { bramblePortraitKey, PORTRAITS, portraitSource, resolveNpcPortrait, type PortraitKey } from "./portraits.ts";
import { elderhallCandidateObject, elderhallTerrainAtlas } from "./render/elderhall-visual.ts";
import { AGES_LANDMARK_SPRITES, agesGroundDecoration, agesLandmarkVisual } from "./render/ages-scene-art.ts";
import { chapterRouteRows, woodlandPalette } from "./render/terrain-atlas.ts";
import { FIXED_ENCOUNTERS } from "./encounters.ts";
import { bakeMapTerrain } from "./world/terrain.ts";
import { visibleObjects } from "./world/object-state.ts";
import { isNpcPresent } from "./world/npc-presence.ts";
import { NPC_ANIMATIONS } from "./world/npc-animation-registry.ts";
import { getBrambleDialogue, isBrambleDialogueId } from "./world/bramble.ts";
import { HOLLOWMERE_LANTERN_OBJECT_ID } from "./world/elderhall-revisited.ts";
import { WARDEN_TRIAL_TEAM, WARP_TABLE } from "./world/interactions.ts";
import type { BattleBg, MapDef } from "./types.ts";

export { isElderhallCandidateBuild } from "./build-flags.ts";

export type AssetEntry = Readonly<{ key: string; url: string; type: "image"; integrity?: string }>;
declare const __RELIQUARY_IMAGE_INTEGRITY__: Record<string, string> | undefined;
const integrity = typeof __RELIQUARY_IMAGE_INTEGRITY__ === "undefined" ? {} : __RELIQUARY_IMAGE_INTEGRITY__;
export const TITLE_ART_URL = "/game/bg/title.webp";
export const BATTLE_BACKDROP_URL = {
  grass: "/game/bg/bg_grass.webp",
  forest: "/game/bg/bg_forest.webp",
  cave: "/game/bg/bg_cave.webp",
  marsh: "/game/bg/bg_marsh.webp",
  keep: "/game/bg/bg_keep.webp",
} satisfies Record<BattleBg, string>;

const PLAYER_FRAMES = ["down", "left", "right", "up"].flatMap((direction) =>
  Array.from({ length: 4 }, (_, frame) => `player_${direction}${frame}`),
);
const NPC_SPRITES = new Set(Object.values(MAPS).flatMap((map) => map.npcs.map((npc) => npc.sprite)));
const PROP_SPRITES = new Set(["tallgrass", ...Object.values(MAPS).flatMap((map) => [
  ...(map.decorations ?? []).map(({ sprite }) => sprite),
  ...map.objects.map(({ sprite }) => sprite).filter((sprite) => !SPECIES[sprite] && !NPC_SPRITES.has(sprite)),
])]);

const PAINTED_GROUND_SCENES = new Set([
  "elderhall", "grove", "briar_road", "wildwood", "crownpool", "mirefen",
  "autumn_sanctuary", "ashvale_manor", "reedcrypt_intake", "reedcrypt_reservoir", "hollowmere_underway",
  "briar_camp", "thornkeep", "westroad", "westroad_heart", "ashenbarrow", "cairn_vault", "meridian_well",
  "elderhall_cellar", "warden_hall", "home", "inn_in", "shop_in", "guild_in", "keep_inn", "keep_shop",
]);

export function paintedGroundKey(mapId: string): string | undefined {
  return PAINTED_GROUND_SCENES.has(mapId) ? `ground_${mapId}` : undefined;
}

/** One inventory for scene planning, renderer keys and offline coverage. */
export function collectGameAssets(options: { elderhallCandidate?: boolean } = {}): readonly AssetEntry[] {
  const candidate = options.elderhallCandidate ?? isElderhallCandidateBuild();
  const out: AssetEntry[] = [];
  const add = (key: string, url: string) => out.push({ key, url, type: "image", integrity: integrity[url] });
  add("title", TITLE_ART_URL);
  add("room_rowan_cottage", "/game/rooms/rowan-cottage.png");
  add("bg_briar_road", "/game/bg/bg_briar_road.webp");
  add("woodland_terrain", "/game/tiles/woodland-atlas.png");
  add("chapter_route_terrain", "/game/tiles/chapter-route-atlas.png");
  for (const scene of PAINTED_GROUND_SCENES) add(`ground_${scene}`, `/game/scenes/${scene}.png`);
  for (const tile of new Set(Object.values(GROUND_TILE))) {
    add(`tile_${tile}`, `/game/tiles/${tile}.png`);
    add(`tile_${tile}-2x2`, `/game/tiles/${tile}-2x2.png`);
  }
  for (const key of PLAYER_FRAMES) add(key, `/game/sprites/player/${key.slice(7)}.png`);
  for (const id of Object.keys(SPECIES)) add(`sprite_${id}`, `/game/sprites/${id}.png`);
  for (const sprite of NPC_SPRITES) add(`npc_${sprite}`, `/game/sprites/npc/${sprite}.png`);
  for (const [sprite, animation] of Object.entries(NPC_ANIMATIONS)) add(`npc_atlas_${sprite}`, animation.atlasUrl);
  for (const sprite of PROP_SPRITES) {
    if (!candidate && sprite.startsWith("elderhall-") && !["elderhall-verge-grass", "elderhall-road-wear"].includes(sprite)) continue;
    if (ELDERHALL_ENVIRONMENT_IDS.some((id) => sprite === `elderhall-${id}`)) continue;
    add(`prop_${sprite}`, `/game/props/${sprite}.png`);
  }
  for (const sprite of AGES_LANDMARK_SPRITES) add(`prop_${sprite}`, `/game/props/${sprite}.png`);
  if (candidate) {
    for (const id of ELDERHALL_ENVIRONMENT_IDS) {
      add(`${id.endsWith("-atlas") ? "tile" : "prop"}_elderhall-${id}`, elderhallEnvironmentUrl(id));
    }
  }
  for (const key of Object.keys(PORTRAITS) as PortraitKey[]) {
    const url = portraitSource(key, candidate);
    if (url) add(`portrait_${key}`, url);
  }
  for (const [bg, url] of Object.entries(BATTLE_BACKDROP_URL)) add(`bg_${bg}`, url);
  return out;
}

const terrainByMap = new WeakMap<MapDef, Set<string>>();

function terrainKeys(map: MapDef): Set<string> {
  const cached = terrainByMap.get(map);
  if (cached) return cached;
  const keys = new Set<string>();
  const painting = paintedGroundKey(map.id);
  if (painting) keys.add(painting);
  const candidate = isElderhallCandidateBuild();
  const woodland = woodlandPalette(map.id);
  const route = chapterRouteRows(map.id);
  if (map.id === "home") keys.add("room_rowan_cottage");
  if (woodland) keys.add("woodland_terrain");
  if (route) keys.add("chapter_route_terrain");
  if (map.id === "grove" && !candidate) keys.add("tile_dirt");
  if (candidate && (map.id === "elderhall" || map.id === "grove")) {
    keys.add("tile_elderhall-grass-atlas");
    keys.add("tile_elderhall-dirt-atlas");
  }
  bakeMapTerrain({
    map, tileSize: 1, candidateTerrain: candidate, chapterRouteTerrain: Boolean(route),
    woodlandTerrain: woodland ? { drawEncounter() {} } : undefined,
    drawOverlay() {},
    drawDecoration: (sprite) => keys.add(`prop_${sprite}`),
    drawTile(name, x, y, variant, _pathMask, stoneMask) {
      const material = map.id === "mirefen" && map.ground[y]?.[x] === "=" ? "bridge" : name;
      const authored = route?.[material] !== undefined || (woodland && (name === "grass" || name === "dirt"));
      if (!authored) {
        const atlas = elderhallTerrainAtlas(map.id, name, candidate);
        keys.add(atlas ?? (variant ? `tile_${name}-2x2` : `tile_${name}`));
      }
      if (stoneMask && route?.cobble === undefined) keys.add(elderhallTerrainAtlas(map.id, "cobble", candidate) ?? "tile_cobble");
    },
  });
  terrainByMap.set(map, keys);
  return keys;
}

export function sceneAssetKeys(map: MapDef, flags: Record<string, boolean>, companions: readonly { speciesId: string }[] = []): string[] {
  const keys = new Set([...terrainKeys(map), ...PLAYER_FRAMES]);
  for (const object of visibleObjects(map.objects, flags)) {
    if (object.id === HOLLOWMERE_LANTERN_OBJECT_ID) continue; // Drawn directly by the world renderer.
    const original = elderhallCandidateObject(map.id, object, isElderhallCandidateBuild());
    const sprite = original.sprite;
    keys.add(SPECIES[sprite] ? `sprite_${sprite}` : NPC_SPRITES.has(sprite) ? `npc_${sprite}` : `prop_${sprite}`);
    const landmark = agesLandmarkVisual(map.id, original);
    if (landmark !== original) keys.add(`prop_${landmark.sprite}`);
  }
  for (const npc of map.npcs) {
    if (!isNpcPresent(npc, flags)) continue;
    keys.add(`npc_${npc.sprite}`);
    const portrait = resolveNpcPortrait(npc.id, npc.sprite);
    if (portrait && portraitSource(portrait, isElderhallCandidateBuild())) keys.add(`portrait_${portrait}`);
  }
  if (flags.ending && !flags.ending_seen) keys.add("portrait_warden-cael");
  for (const decoration of map.decorations ?? []) {
    keys.add(`prop_${decoration.sprite}`);
    if (decoration.layer === "ground") keys.add(`prop_${agesGroundDecoration(map.id, decoration.sprite)}`);
  }
  for (const companion of companions) keys.add(`sprite_${companion.speciesId}`);
  return [...keys];
}

export function sceneNpcDetailKeys(map: MapDef, flags: Record<string, boolean>, reducedMotion: boolean): string[] {
  const keys = new Set<string>();
  for (const npc of map.npcs) {
    if (!isNpcPresent(npc, flags)) continue;
    if (NPC_ANIMATIONS[npc.sprite]) {
      // Story flags can wake an actor after the current map already loaded.
      keys.add(`npc_${npc.sprite}`);
      if (!reducedMotion) keys.add(`npc_atlas_${npc.sprite}`);
    }
    if (isBrambleDialogueId(npc.talk)) {
      const dialogue = getBrambleDialogue(npc.talk, flags);
      keys.add(`portrait_${bramblePortraitKey(dialogue.expression)}`);
      if (dialogue.offer) keys.add(`portrait_${bramblePortraitKey(dialogue.offer.expression)}`);
    }
  }
  return [...keys];
}

export function adjacentScenes(map: MapDef, flags: Record<string, boolean>, x: number, y: number): string[] {
  const exits = [...map.warps];
  for (const object of visibleObjects(map.objects, flags)) {
    const warp = object.interact && WARP_TABLE[object.interact];
    if (warp && (!warp.gate || flags[warp.gate.flag])) exits.push({ to: warp.to, x: object.x, y: object.y + object.h - 1, tx: warp.x, ty: warp.y });
  }
  const distance = (point: { x: number; y: number }) => Math.abs(point.x - x) + Math.abs(point.y - y);
  return [...new Set(exits
    .filter((exit) => exit.to !== "briar_road" || map.id !== "elderhall" || flags.starter)
    .sort((a, b) => distance(a) - distance(b))
    .map(({ to }) => to))];
}

export function battleAssetKeys(map: MapDef, bg: BattleBg, species: readonly string[]): string[] {
  return [map.id === "briar_road" ? "bg_briar_road" : `bg_${bg}`, ...species.map((id) => `sprite_${id}`)];
}

export function encounterAssetKeys(map: MapDef, flags: Record<string, boolean>, companions: readonly { speciesId: string }[]): string[] {
  if (!companions.length) return [];
  const wild = [map.encounters, ...(map.encounterRegions ?? []).map((region) => region.encounters)].flat();
  const fixed = Object.values(FIXED_ENCOUNTERS).filter((encounter) =>
    encounter.mapId === map.id && (encounter.repeatable || !flags[encounter.onceFlag]) && encounter.requiredFlags.every((flag) => flags[flag]),
  ).flatMap((encounter) => encounter.foes.map(({ speciesId }) => speciesId));
  const party = companions.map(({ speciesId }) => speciesId);
  const foes = [...wild.map(({ species }) => species), ...fixed];
  const local = foes.length ? battleAssetKeys(map, map.battleBg, [...party, ...foes]) : [];
  if (map.npcs.some((npc) => npc.talk === "cael" || npc.id === "cael_hall") && !flags.trial) {
    local.push(...battleAssetKeys(map, "keep", [...party, ...WARDEN_TRIAL_TEAM.map(({ speciesId }) => speciesId)]));
  }
  return local;
}
