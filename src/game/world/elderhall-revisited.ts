import type { Encounter, MapDef, MapObj, MapNpc } from "../types.ts";
import { elderhallNightEncounters, hollowmereLanternDiscovery, isNight } from "./world-time.ts";

/** Content overlays keep the approved Elderhall map geometry and collision digest intact. */
export const HOLLOWMERE_LANTERN_ID = "hollowmere_lantern";
export const HOLLOWMERE_LANTERN_OBJECT_ID = "hollowmere_lantern_post";

export const HOLLOWMERE_LANTERN: MapObj = {
  id: HOLLOWMERE_LANTERN_OBJECT_ID,
  sprite: "elderhall-night-lantern",
  x: 20,
  y: 12,
  w: 1,
  h: 2,
  foot: 1,
  solid: true,
  interact: HOLLOWMERE_LANTERN_ID,
  interactZone: { x: 0, y: 1, w: 1, h: 1 },
  interactDirections: [3],
  visual: { width: 1, height: 2, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 2 },
};

export const HOLLOWMERE_LAMPLIGHTER: MapNpc = {
  id: "tallow",
  sprite: "traveler",
  x: 18,
  y: 12,
  name: "Tallow, the Lamplighter",
  talk: "tallow",
};

/** Return a play-scene view; never mutate the source map used by release qualification. */
const sceneVariants = new WeakMap<MapDef, { day: MapDef; night: MapDef }>();

/** Return a stable time-specific scene view; the shared renderer caches terrain by MapDef identity. */
export function withElderhallRevisited(map: MapDef, night = false): MapDef {
  // A paper on the existing cottage table. Keep its painted position and collider.
  if (map.id === "home") {
    let cottage = sceneVariants.get(map);
    if (!cottage) {
      const room = { ...map, objects: map.objects.map(o =>
        o.id === "table" && !o.interact ? { ...o, interact: "road_letter" } : o) };
      // After choosing a shelter, Lise spends evenings mending its lining in
      // the chair. The chair was already solid, so arrival cannot trap Rowan.
      const chair = room.objects.find(o => o.id === "chair" && o.solid);
      const evening = chair ? { ...room, npcs: [...room.npcs, {
        id: "villager", name: "Aunt Lise", sprite: "traveler", talk: "lise",
        x: chair.x, y: chair.y, requiredFlags: ["road_shelter"],
      }] } : room;
      cottage = { day: room, night: evening };
      sceneVariants.set(map, cottage);
    }
    return night ? cottage.night : cottage.day;
  }
  if (map.id !== "elderhall") return map;
  let variants = sceneVariants.get(map);
  if (!variants) {
    const objects = map.objects.some((object) => object.id === HOLLOWMERE_LANTERN_OBJECT_ID)
      ? map.objects
      : [...map.objects, HOLLOWMERE_LANTERN];
    const day: MapDef = { ...map, objects, npcs: map.npcs.filter((npc) => npc.id !== HOLLOWMERE_LAMPLIGHTER.id) };
    const night: MapDef = {
      ...day,
      npcs: [...day.npcs.map(npc => npc.talk === "lise"
        ? { ...npc, excludedFlags: [...(npc.excludedFlags ?? []), "road_shelter"] }
        : npc), HOLLOWMERE_LAMPLIGHTER],
    };
    variants = { day, night };
    sceneVariants.set(map, variants);
  }
  return night ? variants.night : variants.day;
}

export const HOLLOWMERE_NIGHT_GRASS = { x: 18, y: 13, w: 4, h: 3 } as const;

/** Substitute a night ecology in the marked verge; callers roll through the normal encounter pipeline. */
export function elderhallNightEncounterAt(
  mapId: string,
  x: number,
  y: number,
  worldMinutes: number,
): {
  rate: number;
  encounters: Encounter[];
} | null {
  const { x: left, y: top, w, h } = HOLLOWMERE_NIGHT_GRASS;
  if (
    mapId !== "elderhall" ||
    !isNight(worldMinutes) ||
    x < left ||
    x >= left + w ||
    y < top ||
    y >= top + h
  )
    return null;
  return {
    rate: 0.12,
    encounters: elderhallNightEncounters(worldMinutes).map(({ weight, ...entry }) => ({ ...entry, w: weight })),
  };
}

/** A separate discovery contract lets the engine commit the record only on interaction. */
export function inspectHollowmereLantern(mapId: string, objectId: string, alreadyFound: boolean) {
  return objectId === HOLLOWMERE_LANTERN_ID
    ? hollowmereLanternDiscovery(mapId, objectId, alreadyFound)
    : null;
}

export const ELDERHALL_REVISITED_INTERACT_IDS = new Set([HOLLOWMERE_LANTERN_ID]);
