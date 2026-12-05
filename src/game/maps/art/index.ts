import { isElderhallCandidateBuild } from "../../build-flags.ts";
import type { Decoration, MapDef, MapObj } from "../../types.ts";
import { INTERIOR_ART } from "./interiors.ts";
import { RUINS_ART } from "./ruins.ts";
import { SETTLEMENT_ART } from "./settlements.ts";
import { WETLAND_ART } from "./wetlands.ts";
import { WOODLAND_ART } from "./woodlands.ts";
import type { WorldMapArt } from "./types.ts";

/** Presentation for registered worlds. Collision and saves use the original MapDef. */
export const WORLD_ART: Readonly<Record<string, WorldMapArt>> = {
  ...SETTLEMENT_ART,
  ...INTERIOR_ART,
  ...RUINS_ART,
  ...WETLAND_ART,
  ...WOODLAND_ART,
};

const decorationsByMap = new WeakMap<MapDef, readonly Decoration[]>();

export function worldDecorations(map: MapDef): readonly Decoration[] {
  const art = WORLD_ART[map.id];
  if (!art) return map.decorations ?? [];
  const cached = decorationsByMap.get(map);
  if (cached) return cached;
  // The new village road and well apron were painted against revision 5.
  const underlays = map.id === "elderhall" && !isElderhallCandidateBuild() ? [] : art.underlays ?? [];
  const decorations = [...underlays, ...(map.decorations ?? []), ...(art.decorations ?? [])];
  decorationsByMap.set(map, decorations);
  return decorations;
}

export function worldObjectArt(mapId: string, object: MapObj): MapObj {
  const art = WORLD_ART[mapId]?.objects?.[object.id];
  return art ? { ...object, ...art } : object;
}
