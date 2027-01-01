import type { MapObj } from "../types.ts";

/** The hand rope and the rain roost are tiles of scenery. Neither can trap a save. */
export const ROPE_POST: MapObj = {
  id: "road_haul", sprite: "sign", x: 13, y: 11, w: 1, h: 1, foot: 1, solid: false, interact: "road_haul",
};
export const RAIN_ROOST: MapObj = {
  id: "road_rain", sprite: "mothwisp", x: 5, y: 11, w: 1, h: 1, foot: 1, solid: false, interact: "road_rain",
  visual: { width: .86, height: .86, anchorX: .5, anchorY: 1, groundX: .5, groundY: .82 },
};
export const ROAD_IDS = ["road_letter", "road_cart", "road_haul", "road_rain", "road_west", "road_east"] as const;
