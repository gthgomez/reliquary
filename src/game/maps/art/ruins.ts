import type { Decoration } from "../../types.ts";
import type { WorldMapArt } from "./types.ts";

function ground(sprite: string, w: number, h: number): Decoration {
  return { sprite: `world-ruin-${sprite}`, x: 0, y: 0, w, h, layer: "ground" };
}

const galleryMarker = {
  width: 38 / 32, height: 50 / 32, anchorX: .5, anchorY: .94, groundX: .5, groundY: 1,
};

export const RUINS_ART: Record<string, WorldMapArt> = {
  ashenbarrow: { underlays: [ground("ashenbarrow", 18, 18)] },
  westroad: {
    underlays: [ground("westroad", 18, 10)],
    objects: {
      westroad_wayhouse: {
        sprite: "world-ruin-westroad-wayhouse-canopy",
        visual: { width: 120 / 32, height: 106 / 32, anchorX: .5, anchorY: .9, groundX: 1.5, groundY: 3 },
      },
      westroad_ashvale_gate: {
        sprite: "world-ruin-ashvale-gate-canopy",
        visual: { width: 1, height: 73 / 32, anchorX: .5, anchorY: .91, groundX: .5, groundY: 1 },
      },
    },
  },
  hollowmere_underway: {
    underlays: [ground("hollowmere-underway", 15, 11)],
    objects: {
      underway_keeper: { sprite: "world-ruin-gallery-keeper-canopy", visual: galleryMarker },
      underway_traveler: { sprite: "world-ruin-gallery-traveler-canopy", visual: galleryMarker },
      underway_stayer: { sprite: "world-ruin-gallery-stayer-canopy", visual: galleryMarker },
    },
  },
  westroad_heart: {
    underlays: [ground("westroad-heart", 13, 11)],
    objects: {
      heart_guardian: {
        sprite: "world-ruin-quiet-bell-canopy",
        visual: { width: 56 / 32, height: 61 / 32, anchorX: .5, anchorY: .89, groundX: .5, groundY: 1 },
      },
    },
  },
  cairn_vault: {
    underlays: [ground("cairn-vault", 15, 12)],
    objects: {
      cairn_hearth: {
        sprite: "world-ruin-cairn-hearth-canopy",
        visual: { width: 126 / 32, height: 92 / 32, anchorX: .5, anchorY: .88, groundX: 1.5, groundY: 2 },
      },
    },
  },
  elderhall_cellar: {
    underlays: [ground("elderhall-cellar", 14, 12)],
    objects: {
      chest_cellar: {
        sprite: "world-ruin-cellar-coffer",
        visual: { width: 39 / 32, height: 1, anchorX: .5, anchorY: .88, groundX: .5, groundY: 1 },
      },
    },
  },
};
