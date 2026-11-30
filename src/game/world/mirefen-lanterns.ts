import type { FixedEncounterDef, MapDef, MapObj } from "../types.ts";
import { prop } from "../maps/helpers.ts";
import { isNight } from "./world-time.ts";

export const LANTERN_POOL = {
  id: "mirefen_lantern_pool",
  kind: "warden",
  mapId: "mirefen",
  foes: [{ speciesId: "lantern_skater", level: 10 }],
  canBind: true,
  canFlee: true,
  requiresNight: true,
  guideAffinities: ["tide", "light"],
  requiredFlags: ["starter"],
  onceFlag: "mirefen_lantern_pool_first_pact",
  repeatable: true,
  rewards: { gold: 10, items: {} },
  intro: ["A still ripple reaches the reeds. A Lantern Skater answers it with a glow of its own."],
} satisfies FixedEncounterDef;

export const LANTERN_POOL_MARKER: MapObj = {
  ...prop("mirefen_lantern_pool", "sign", 13, 9, LANTERN_POOL.id),
  solid: false,
};

export const FEEDING_SKATER: MapObj = {
  ...prop("mirefen_feeding_skater", "lantern_skater", 15, 10),
  solid: false,
  visual: { width: .85, height: .85, anchorX: .5, anchorY: 1, groundX: .5, groundY: .85 },
};

const scenes = new WeakMap<MapDef, { day: MapDef; night: MapDef }>();

/** Skaters lower their lamps and hide by day. Keep ordinary marsh encounters in both scenes. */
export function withMirefenLanterns(map: MapDef, minutes: number): MapDef {
  if (map.id !== LANTERN_POOL.mapId) return map;
  let variants = scenes.get(map);
  if (!variants) {
    variants = {
      day: { ...map, objects: map.objects.filter(({ id }) => id !== FEEDING_SKATER.id) },
      night: {
        ...map,
        encounterRegions: [...(map.encounterRegions ?? []), {
          id: "mirefen_lantern_reeds",
          x: 14, y: 10, w: 4, h: 2, tiles: ["m"],
          rate: map.encounterRate,
          encounters: [...map.encounters, { species: "lantern_skater", min: 9, max: 11, w: 2 }],
        }],
      },
    };
    scenes.set(map, variants);
  }
  return isNight(minutes) ? variants.night : variants.day;
}
