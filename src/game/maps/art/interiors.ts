import type { Decoration, MapObj } from "../../types.ts";
import type { WorldMapArt } from "./types.ts";

function floor(sprite: string, w: number, h: number): Decoration {
  return { sprite: `world-interior-${sprite}`, layer: "ground", x: 0, y: 0, w, h };
}

function fixture(sprite: string, pixelWidth: number, pixelHeight: number): Pick<MapObj, "sprite" | "visual"> {
  return {
    sprite: `world-interior-${sprite}`,
    visual: {
      width: pixelWidth / 16, height: pixelHeight / 16,
      anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1,
    },
  };
}

export const INTERIOR_ART: Record<string, WorldMapArt> = {
  home: {
    decorations: [floor("rowan-details", 11, 9)],
  },
  inn_in: {
    underlays: [floor("quiet-lantern", 13, 10)],
    objects: {
      counter: fixture("inn-counter", 30, 22),
      bed1: fixture("bed-moss", 24, 26),
      bed2: fixture("bed-moss", 24, 26),
      hearth: fixture("firebox", 24, 28),
    },
  },
  shop_in: {
    underlays: [floor("calders", 11, 9)],
    objects: {
      counter: fixture("shop-counter", 30, 22),
      p1: fixture("calders-jar", 15, 15),
    },
  },
  guild_in: {
    underlays: [floor("chapter", 13, 11)],
    objects: { hearth: fixture("firebox", 24, 28) },
  },
  keep_inn: {
    underlays: [floor("keep-inn", 13, 10)],
    objects: {
      counter: fixture("inn-counter", 30, 22),
      bed1: fixture("bed-slate", 24, 26),
      hearth: fixture("firebox", 24, 28),
    },
  },
  keep_shop: {
    underlays: [floor("chandler", 11, 9)],
    objects: { counter: fixture("wax-counter", 30, 22) },
  },
  warden_hall: {
    underlays: [floor("warden-hall", 14, 12)],
    objects: { throne: fixture("warden-seat", 27, 34) },
  },
  ashvale_manor: {
    underlays: [floor("ashvale-manor", 15, 11)],
    decorations: [{ sprite: "world-interior-ashvale-runner-wear", layer: "ground", x: 4, y: 5, w: 7, h: 1 }],
    objects: {
      manor_door: fixture("ashvale-sealed-door", 20, 27),
      manor_entry: fixture("ashvale-sill", 19, 14),
      manor_hearth: fixture("ash-grate", 24, 28),
      manor_mirror: fixture("ashvale-mirror", 23, 33),
    },
  },
};
