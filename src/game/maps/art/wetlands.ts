import type { Decoration, MapObj } from "../../types.ts";
import type { WorldMapArt } from "./types.ts";

function ground(name: string, w: number, h: number): Decoration {
  return { sprite: `world-wetland-${name}`, x: 0, y: 0, w, h, layer: "ground" };
}

const willow = {
  width: 4.75, height: 4.5, anchorX: 0.5, anchorY: 0.96, groundX: 1, groundY: 2,
};

const shrine = {
  sprite: "world-wetland-crown-shrine",
  visual: { width: 4, height: 3.6875, anchorX: 0.5, anchorY: 0.92, groundX: 1, groundY: 2 },
} satisfies Pick<MapObj, "sprite" | "visual">;

export const WETLAND_ART: Record<string, WorldMapArt> = {
  mirefen: {
    decorations: [ground("mirefen", 20, 18)],
    objects: {
      m1: { sprite: "world-wetland-willow-1", visual: willow },
      m2: { sprite: "world-wetland-willow-2", visual: willow },
      m3: { sprite: "world-wetland-willow-2", visual: willow },
      m4: { sprite: "world-wetland-willow-1", visual: willow },
    },
  },
  crownpool: {
    decorations: [ground("crownpool", 20, 18)],
    objects: { slime_king_statue: shrine, crownpool_echo: shrine },
  },
  reedcrypt_intake: {
    decorations: [ground("reedcrypt-intake", 15, 14)],
    objects: {
      reedcrypt_inner_gate: {
        sprite: "world-wetland-intake-gate",
        visual: { width: 2.625, height: 2.4375, anchorX: 0.5, anchorY: 0.93, groundX: 0.5, groundY: 1 },
      },
    },
  },
  reedcrypt_reservoir: {
    decorations: [ground("reedcrypt-reservoir", 15, 13)],
    objects: {
      reedcrypt_watch_basin: {
        sprite: "world-wetland-watch-basin",
        visual: { width: 2.5, height: 2.3125, anchorX: 0.5, anchorY: 0.90, groundX: 0.5, groundY: 1 },
      },
    },
  },
  meridian_well: {
    decorations: [ground("meridian-well", 15, 12)],
    objects: {
      meridian_orrery: {
        sprite: "world-wetland-meridian-orrery",
        visual: { width: 3.875, height: 3.375, anchorX: 0.5, anchorY: 0.91, groundX: 1.5, groundY: 2 },
      },
    },
  },
};
