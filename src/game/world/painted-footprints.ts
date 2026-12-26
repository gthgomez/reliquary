import type { MapDef, MapObj } from "../types.ts";
import { isOccupied } from "./movement.ts";
import { reachableTiles } from "./reachability.ts";

// Ground contact in the Hollowmere paintings is independent of the sprite
// anchor, roof and canopy. Keep the original foot rows for depth sorting.
function paintedCollision(mapId: string, object: MapObj): MapObj["collision"] {
  if (!object.solid || object.collision) return;
  const { w, h, id } = object;
  if (object.sprite === "tree" && w === 2 && h === 2) {
    // Keep a walkable passage from the west clearing to the south-west grove.
    if (mapId === "grove" && id === "g12")
      return [
        { x: 1, y: 0, w: 1, h: 1 },
        { x: 0, y: 1, w, h: 1 },
      ];
    // The roots of the two ancient trees run beyond the trunk in opposite
    // directions. Preserve the north-south dirt track through the forest.
    if (mapId === "wildwood" && id === "w19") return [{ x: -1, y: 0, w: 3, h }];
    if (mapId === "wildwood" && id === "w20") return [{ x: 0, y: 0, w: 3, h }];
    return [{ x: 0, y: 0, w, h }];
  }
  if (object.autoEnter || (mapId === "westroad" && id === "westroad_wayhouse")) {
    // The cottage's wood pile sits a column west of the doorway footprint.
    // The guild extends one column on each side. Never move door targets.
    if (mapId === "elderhall" && id === "h_home") return [{ x: -1, y: 0, w: 4, h }];
    if (mapId === "elderhall" && id === "h_guild") return [{ x: -1, y: 0, w: 5, h }];
    return [{ x: 0, y: 0, w, h }];
  }
}

const previous = new WeakMap<MapObj, MapObj>();

export function withPaintedFootprints(map: MapDef): MapDef {
  const objects = map.objects.map((obj) => {
    const collision = paintedCollision(map.id, obj);
    const well = map.id === "briar_road" && obj.id === "briar_well" && !obj.solid;
    if (!collision && !well) return obj;
    const updated = well ? { ...obj, solid: true } : { ...obj, collision };
    previous.set(updated, obj);
    return updated;
  });
  return objects.some((obj, i) => obj !== map.objects[i]) ? { ...map, objects } : map;
}

/** Reconstruct the exact earlier revision-5 footprints for save validation.
 * Other objects (including gate posts), solid ground and NPCs still block. */
export function beforePaintedFootprints(map: MapDef): MapDef {
  return { ...map, objects: map.objects.map((obj) => previous.get(obj) ?? obj) };
}

/** Only move an occupied save if it stood on legal ground before the art pass.
 * Avoid stranding players beside a disconnected edge, on a warp, or on a wall. */
export function recoverPaintedPosition(
  map: MapDef,
  flags: Record<string, boolean>,
  x: number,
  y: number,
) {
  if (isOccupied(beforePaintedFootprints(map), flags, x, y)) return;
  let best: { x: number; y: number } | undefined;
  let distance = Infinity;
  for (const key of reachableTiles(map, map.spawn, flags)) {
    const [nx, ny] = key.split(",").map(Number) as [number, number];
    const steps = Math.abs(nx - x) + Math.abs(ny - y);
    if (steps < distance && !map.warps.some((warp) => warp.x === nx && warp.y === ny)) {
      best = { x: nx, y: ny };
      distance = steps;
    }
  }
  return best;
}
