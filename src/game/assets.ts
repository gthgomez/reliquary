import { CINEMA_CAST } from "./render/battle-art.ts";
import { elderhallNightEncounters } from "./world/world-time.ts";
import { landscapeKeys, registerLandscapes } from "./render/landscape.ts";
import { fieldCastKeys } from "./render/field-cast.ts";
import { familyKeys, registerPoseImages } from "./render/pose-art.ts";
import { hasAtmosphere, hasCurrents } from "./render/atmosphere.ts";
import { hasShoreRipples } from "./render/shore-ripples.ts";
import { drawingKeys, registerSceneImages } from "./render/scene-art.ts";
import { SPECIES } from "./content.ts";
import { MAPS, GROUND_TILE } from "./maps.ts";
import { PLAYER_FRAMES } from "./player-frames.ts";
import { isElderhallCandidateBuild } from "./build-flags.ts";
import { ELDERHALL_ENVIRONMENT_IDS, elderhallEnvironmentUrl } from "./elderhall-assets.ts";
import { bramblePortraitKey, PORTRAITS, portraitSource, resolveNpcPortrait, type PortraitKey } from "./portraits.ts";
import { elderhallCandidateObject, elderhallTerrainAtlas } from "./render/elderhall-visual.ts";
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

const PLAYER_KEYS = PLAYER_FRAMES.map(({ key }) => key);
const NPC_SPRITES = new Set(Object.values(MAPS).flatMap((map) => map.npcs.map((npc) => npc.sprite)));
const PROP_SPRITES = new Set(["tallgrass", ...Object.values(MAPS).flatMap((map) => [
  ...(map.decorations ?? []).map(({ sprite }) => sprite),
  ...map.objects.map(({ sprite }) => sprite).filter((sprite) => !SPECIES[sprite] && !NPC_SPRITES.has(sprite)),
])]);

const SCENE_GROUND_ART = new Map<string, { key: string; url: string; replacesDecoration?: string }>([
  ["grove", { key: "grove_live_ground", url: "/game/props/grove-live-ground.png" }],
  ["elderhall", { key: "elderhall_live_ground", url: "/game/props/elderhall-live-ground.webp" }],
  ["crownpool", {
    key: "crownpool_live_ground", url: "/game/props/crownpool-live-ground.webp",
    replacesDecoration: "living-wilds-crownpool",
  }],
]);

export function sceneGroundArt(mapId: string) {
  return SCENE_GROUND_ART.get(mapId);
}

/** One inventory for scene planning, renderer keys and offline coverage. */
export function collectGameAssets(options: { elderhallCandidate?: boolean } = {}): readonly AssetEntry[] {
  const candidate = options.elderhallCandidate ?? isElderhallCandidateBuild();
  const out: AssetEntry[] = [];
  const add = (key: string, url: string) => out.push({ key, url, type: "image", integrity: integrity[url] });
  if (candidate) {
    for (const id of [...CINEMA_CAST, "briar-road", "crossing", "thornkeep", "heralds", "rowan_commands", "rowan_pact", "rowan_turns"]) {
      add("cinema_" + id, "/game/cinema/" + id + ".webp");
    }
    registerSceneImages(add);
    add("art_binding_oak", "/game/waymarks/binding-oak.webp");
    add("first_road", "/game/waymarks/first-road.webp");
    registerLandscapes(add);
    registerPoseImages(add);
  }
  add("title", TITLE_ART_URL);
  add("room_rowan_cottage", "/game/rooms/rowan-cottage.png");
  for (const { key, url } of SCENE_GROUND_ART.values()) add(key, url);
  add("prop_grove-live-oak", "/game/props/grove-live-oak.png");
  add("bg_briar_road", "/game/bg/bg_briar_road.webp");
  add("woodland_terrain", "/game/tiles/woodland-atlas.png");
  add("chapter_route_terrain", "/game/tiles/chapter-route-atlas.png");
  for (const tile of new Set(Object.values(GROUND_TILE))) {
    add(`tile_${tile}`, `/game/tiles/${tile}.png`);
    add(`tile_${tile}-2x2`, `/game/tiles/${tile}-2x2.png`);
  }
  for (const { key, url } of PLAYER_FRAMES) add(key, url);
  for (const id of Object.keys(SPECIES)) add(`sprite_${id}`, `/game/sprites/${id}.png`);
  for (const sprite of NPC_SPRITES) add(`npc_${sprite}`, `/game/sprites/npc/${sprite}.png`);
  for (const [sprite, animation] of Object.entries(NPC_ANIMATIONS)) add(`npc_atlas_${sprite}`, animation.atlasUrl);
  for (const sprite of PROP_SPRITES) {
    if (!candidate && sprite.startsWith("elderhall-") && !["elderhall-verge-grass", "elderhall-road-wear"].includes(sprite)) continue;
    if (ELDERHALL_ENVIRONMENT_IDS.some((id) => sprite === `elderhall-${id}`)) continue;
    add(`prop_${sprite}`, `/game/props/${sprite}.png`);
  }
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
  const keys = new Set([...terrainKeys(map), ...PLAYER_KEYS]);
  for (const object of visibleObjects(map.objects, flags)) {
    if (object.id === HOLLOWMERE_LANTERN_OBJECT_ID) continue; // Drawn directly by the world renderer.
    const sprite = elderhallCandidateObject(map.id, object, isElderhallCandidateBuild()).sprite;
    keys.add(SPECIES[sprite] ? `sprite_${sprite}` : NPC_SPRITES.has(sprite) ? `npc_${sprite}` : `prop_${sprite}`);
  }
  for (const npc of map.npcs) {
    if (!isNpcPresent(npc, flags)) continue;
    keys.add(`npc_${npc.sprite}`);
    const portrait = resolveNpcPortrait(npc.id, npc.sprite);
    if (portrait && portraitSource(portrait, isElderhallCandidateBuild())) keys.add(`portrait_${portrait}`);
  }
  if (flags.ending && !flags.ending_seen) keys.add("portrait_warden-cael");
  for (const decoration of map.decorations ?? []) keys.add(`prop_${decoration.sprite}`);
  for (const companion of companions) keys.add(`sprite_${companion.speciesId}`);
  return [...keys];
}

/** Warm just the destination and its visible cast while the entry action is
 * being prepared. Never include these in the playable readiness predicate. */
export function sceneEntranceArtKeys(map: MapDef, includeLights = true): string[] {
  if (!isElderhallCandidateBuild()) return [];
  // Cold dialogue can arrive before speculative detail. Warm the small
  // portrait sheet alongside the cast, without delaying scene entry.
  const cast = fieldCastKeys(map);
  const portraits = cast.length > 1 || map.id === "grove" ? ["pose_castFaces"] : [];
  const keys = [...drawingKeys(map.id, includeLights), ...portraits, ...cast, "pose_rowan"];
  if (map.id === "elderhall") keys.push("art_binding_oak");
  if (map.npcs.length) keys.push("pose_township");
  if (map.id === "grove") keys.push("pose_grovekin");
  else keys.push(...familyKeys("field", map.objects.map(o => o.sprite)));
  return keys;
}

export function sceneOptionalArtKeys(map: MapDef, reducedMotion = false, includeLights = true): string[] {
  const ground = sceneGroundArt(map.id);
  const keys = sceneEntranceArtKeys(map, includeLights);
  if (isElderhallCandidateBuild()) {
    keys.push(...landscapeKeys(map.id, map.battleBg), "pose_goods", "pose_marks", "pose_headpieces");
    if (map.id === "shop_in" || map.id === "keep_shop") keys.push("pose_shopgoods");
    if (!reducedMotion) {
      if (hasShoreRipples(map.id)) keys.push("pose_ripples");
      if (hasAtmosphere(map.id)) keys.push("pose_seasons");
      if (hasCurrents(map.id)) keys.push("pose_currents");
    }
  }
  if (ground) keys.push(ground.key);
  if (map.id === "grove") keys.push("prop_grove-live-oak");
  return keys;
}

export function sceneNpcDetailKeys(map: MapDef, flags: Record<string, boolean>, reducedMotion: boolean): string[] {
  const keys = new Set<string>();
  // The ending can be owed on reload even in a room without residents.
  const illustrated = isElderhallCandidateBuild();
  if (illustrated && (map.npcs.length || map.id === "grove" || flags.ending)) keys.add("pose_castFaces");
  if (illustrated && flags.ending && !flags.ending_seen) keys.add("pose_cameos");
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
    } else if (illustrated) keys.add("pose_cameos");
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

export const ROAD_CAMERAS = ["cinema_briar-road", "cinema_rowan_commands", "cinema_crossing", "cinema_rowan_pact", "cinema_rowan_turns"] as const;

/** The base actor and environment stay available if an enhanced view fails. */
export function battleArtKeys(mapId: string, bg: BattleBg, ids: readonly string[]) {
  const keys = CINEMA_CAST.filter(id => ids.includes(id)).map(id => "cinema_" + id);
  if (mapId === "briar_road") keys.unshift(...ROAD_CAMERAS);
  if (bg === "keep") keys.push("cinema_thornkeep", "pose_wardenCael");
  keys.push("pose_rowanJ", "cinema_heralds");
  return keys;
}

export function encounterAssetKeys(map: MapDef, flags: Record<string, boolean>, companions: readonly { speciesId: string }[], worldMinutes = 540): string[] {
  if (!companions.length) return [];
  const wild = [map.encounters, ...(map.encounterRegions ?? []).map((region) => region.encounters)].flat();
  const fixed = Object.values(FIXED_ENCOUNTERS).filter((encounter) =>
    encounter.mapId === map.id && (encounter.repeatable || !flags[encounter.onceFlag]) && encounter.requiredFlags.every((flag) => flags[flag]),
  ).flatMap((encounter) => encounter.foes.map(({ speciesId }) => speciesId));
  const party = companions.map(({ speciesId }) => speciesId);
  const night = isElderhallCandidateBuild() && map.id === "elderhall" ? elderhallNightEncounters(worldMinutes) : [];
  const foes = [...wild.map(({ species }) => species), ...fixed, ...night.map(({ species }) => species)];
  const local = foes.length ? battleAssetKeys(map, map.battleBg, [...party, ...foes]) : [];
  if (map.npcs.some((npc) => npc.talk === "cael" || npc.id === "cael_hall") && !flags.trial) {
    if (isElderhallCandidateBuild()) local.push(...landscapeKeys(map.id, "keep"));
    local.push(...battleAssetKeys(map, "keep", [...party, ...WARDEN_TRIAL_TEAM.map(({ speciesId }) => speciesId)]));
  }
  if (isElderhallCandidateBuild()) {
    const ids = local.filter(k => k.startsWith("sprite_")).map(k => k.slice(7));
    if (ids.length) local.push(...familyKeys("battle", ids), ...battleArtKeys(map.id, local.includes("bg_keep") ? "keep" : map.battleBg, ids));
  }
  return [...new Set(local)];
}
