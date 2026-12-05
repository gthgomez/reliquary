import type { MapDef } from "../types.ts";

const scenes = new WeakMap<MapDef, MapDef>();

/** Apply the local comparison artwork through the standard scene layers. */
export function withSupplementalSceneArt(map: MapDef): MapDef {
  if (map.id !== "grove" && map.id !== "mirefen") return map;
  const cached = scenes.get(map);
  if (cached) return cached;

  const decorations = map.decorations ?? [];
  const floor = {
    sprite: `supplemental-${map.id}-floor`,
    x: 0,
    y: 0,
    w: map.ground[0]!.length,
    h: map.ground.length,
    layer: "ground",
  } as const;
  const scene: MapDef = map.id === "grove" ? {
    ...map,
    objects: map.objects.map((object) => object.id === "g8" ? {
      ...object,
      sprite: "supplemental-grove-tree",
      visual: { width: 9.5, height: 5, anchorX: 102 / 152, anchorY: 1, groundX: 0.5, groundY: 2 },
    } : object),
    decorations: [floor, ...decorations],
  } : {
    ...map,
    decorations: [floor, ...decorations,
      { sprite: "supplemental-mirefen-gauge", x: 8.625, y: 3.9375, w: 2.75, h: 2.625, layer: "canopy" }],
  };
  scenes.set(map, scene);
  return scene;
}
