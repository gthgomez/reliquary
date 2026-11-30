import type { MapDef } from "../types.ts";
import { prop, tree } from "../maps/helpers.ts";

export const AUTUMN_SANCTUARY: MapDef = {
  id: "autumn_sanctuary", name: "Autumn Sanctuary", region: "Hollowmere", battleBg: "forest",
  encounterRate: 0.12, encounters: [
    { species: "mothwisp", min: 18, max: 20, w: 4 },
    { species: "rootwight", min: 19, max: 21, w: 3 },
    { species: "thornback", min: 20, max: 22, w: 2 },
  ], terrainPathStyle: "soft", spawn: { x: 2, y: 9 },
  ground: [
    ",,,,,,,,,,,,,,,,,,,,", ",,,,,,,,,,,,,,,,,,,,", "..,,,,,,,,,,,,,,,,..", "..,,,,,,ppp,,,,,,,..",
    "..,,,,,,ppp,,,,,,,..", "..,,,,,,ppp,,,,,,,..", "..,,,,,,ppp,,,,,,,..", "..,,,,,,ppp,,,,,,,..",
    "..,,,,,,ppp,,,,,,,..", "..pppppppppppppppp..", "..,,,,,,ppp,,,,,,,..", "..,,,,,,ppp,,,,,,,..",
    "..,,,,,,ppp,,,,,,,..", "..,,,,,,,,,,,,,,,,..", "..,,,,,,,,,,,,,,,,..", "....................",
  ],
  objects: [
    ...[0, 4, 8, 12, 16].map((x) => tree(`sanctuary_tree_${x}`, x, 1)),
    prop("sanctuary_gate", "reedcrypt-grate", 9, 3, "enter_ashvale_manor"),
    prop("sanctuary_well", "well", 4, 8),
    prop("sanctuary_lantern", "shrine", 15, 8, "sanctuary_lantern"),
    prop("chest_autumn", "crate", 3, 13, "chest_autumn"),
    prop("sanctuary_sign", "sign", 10, 12, "sign_autumn_sanctuary"),
  ],
  decorations: [
    { sprite: "ashvale-leaflitter", x: 3, y: 11, w: 3, h: 1, layer: "ground" },
    { sprite: "ashvale-leaflitter", x: 14, y: 11, w: 3, h: 1, layer: "ground" },
  ],
  npcs: [{ id: "sela_sanctuary", sprite: "traveler", x: 11, y: 10, name: "Sela", talk: "sela_sanctuary" }],
  warps: [{ x: 0, y: 9, to: "westroad", tx: 17, ty: 5 }, { x: 0, y: 10, to: "westroad", tx: 17, ty: 5 }],
};

export const ASHVALE_MANOR: MapDef = {
  id: "ashvale_manor", name: "Ashvale Manor", region: "Hollowmere", battleBg: "keep",
  encounterRate: 0.08, encounters: [
    { species: "gravepup", min: 20, max: 22, w: 3 },
    { species: "mothwisp", min: 21, max: 23, w: 3 },
    { species: "fenwitch", min: 22, max: 24, w: 2 },
  ], spawn: { x: 7, y: 9 },
  ground: [
    "###############", "#fffffffffffff#", "#fff#fffff#fff#", "#fff#fffff#fff#", "#fffffffffffff#",
    "#fffff#fffffff#", "#fffffffffffff#", "#fffffffffffff#", "#fffffffffffff#", "#ffff,ffffffff#",
    "###############",
  ],
  objects: [
    prop("manor_entry", "reedcrypt-grate", 7, 10, "exit_ashvale_manor"),
    prop("manor_mirror", "ashvale-oval-mirror", 3, 3, "manor_mirror"),
    prop("manor_ledger", "bookshelf", 11, 3, "sign_manor_ledger"),
    prop("manor_hearth", "hearth", 7, 5, "sign_manor_hearth"),
    prop("chest_manor", "crate", 2, 9, "chest_manor"),
    prop("manor_door", "reedcrypt-grate", 7, 1, "sign_manor_door"),
  ],
  decorations: [
    { sprite: "ashvale-runner", x: 4, y: 5, w: 7, h: 1, layer: "ground" },
  ],
  npcs: [], warps: [],
};
