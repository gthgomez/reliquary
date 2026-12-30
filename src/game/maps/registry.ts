import { RAIN_ROOST, ROPE_POST } from "../world/road-sites.ts";
import { withPaintedFootprints } from "../world/painted-footprints.ts";
import type { MapDef } from "../types.ts";
import { house, prop, tree } from "./helpers.ts";
import { BRIAR_SITES } from "../world/briar-habitats.ts";
import { CAIRN_VAULT, MERIDIAN_WELL } from "../world/exalted-sanctuaries.ts";
import { REEDCRYPT_INTAKE, REEDCRYPT_RESERVOIR } from "../world/reedcrypt.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { makeElderhallCandidate, makeElderhallCandidateInterior } from "./elderhall-candidate.ts";
import { BRAMBLE_APPEARANCES } from "../world/bramble.ts";
import { FEEDING_SKATER, LANTERN_POOL_MARKER } from "../world/mirefen-lanterns.ts";
import { HOLLOWMERE_UNDERWAY, WESTROAD, WESTROAD_HEART } from "../world/westroad.ts";
import { ASHVALE_MANOR, AUTUMN_SANCTUARY } from "../world/autumn-sanctuary.ts";
import { RAFTER_NICHE, WEST_RAFTERS } from "../world/ashvale-moths.ts";

export const elderhallBase: MapDef = {
  id: "elderhall",
  name: "Elderhall",
  region: "Hollowmere",
  battleBg: "grass",
  encounterRate: 0,
  encounters: [],
  terrainPathStyle: "soft",
  roadBorder: "stone",
  spawn: { x: 12, y: 14 },
  ground: [
    "..........pp............",
    "..........pp............",
    "..........pp............",
    "..........pp............",
    "..........pp....pp......",
    "..........pppppppp......",
    "..........pp............",
    "..........pp............",
    "....pp....pp....pp......",
    "pppppppp..pppppppp......",
    "pppppppp..pppppppp......",
    ".......ppppppppppp......",
    "..........pp............",
    "..........pp............",
    "....pp....pp............",
    "....pppppppp............",
    "........................",
    "........................",
  ],
  objects: [
    tree("t1", 0, 0), tree("t2", 2, 0), tree("t3", 4, 0), tree("t4", 6, 0), tree("t5", 16, 0), tree("t6", 18, 0), tree("t7", 20, 0), tree("t8", 22, 0),
    tree("t9", 0, 2), tree("t10", 22, 2), tree("t11", 0, 4), tree("t12", 22, 4),
    tree("t14", 22, 8), tree("t15", 0, 12), tree("t16", 22, 12),
    tree("t17", 0, 16), tree("t18", 2, 16), tree("t19", 20, 16), tree("t20", 22, 16),
    { id: "green_tree", sprite: "tree", x: 13, y: 12, w: 1, h: 1, foot: 1, solid: true,
      visual: { width: 2.8, height: 3.2, anchorX: 0.5, anchorY: 115 / 128, groundX: 0.5, groundY: 1 } },
    house("h_home", "cottage", 4, 12, "enter_home"),
    house("h_guild", "cottage", 4, 6, "enter_guild"),
    house("h_inn", "inn", 16, 2, "enter_inn"),
    house("h_shop", "shop", 16, 6, "enter_shop"),
    { id: "shrine", sprite: "shrine", x: 16, y: 12, w: 1, h: 2, foot: 1, solid: true, interact: "shrine",
      interactZone: { x: 0, y: 1, w: 1, h: 1 } },
    prop("well", "well", 8, 10),
    prop("sign_n", "sign", 13, 1, "sign_road"),
    prop("sign_w", "sign", 2, 8, "sign_grove"),
    // Service signs sit beside each painted frontage and identify the stop
    // before the player commits to the auto-enter door.
    { ...prop("inn_sign", "sign", 19, 4, "sign_inn"), solid: false },
    { ...prop("shop_sign", "sign", 19, 8, "sign_shop"), solid: false },
    prop("barrel1", "barrel", 19, 9),
    prop("crate1", "crate", 20, 9),
    prop("shrub1", "shrub", 9, 4),
    prop("shrub2", "shrub", 14, 8),
    // Scenery only. A sign sprite here sat beside the real Briar Road sign and did not speak.
    prop("lantern1", "shrub", 12, 3),
  ],
  decorations: [
    { sprite: "shrub", x: 3, y: 15, w: 1, h: 1, layer: "ground" },
    { sprite: "shrub", x: 19, y: 4, w: 1, h: 1, layer: "ground" },
    { sprite: "barrel", x: 18, y: 8, w: 1, h: 1, layer: "ground" },
    { sprite: "tree", x: 21, y: 14, w: 2, h: 2, layer: "canopy" },
    { sprite: "tree", x: 1, y: 1, w: 2, h: 2, layer: "canopy" },
  ],
  npcs: [
    { id: "maren", sprite: "elder", x: 7, y: 9, name: "Elder Maren", talk: "maren" },
    { id: "guard", sprite: "guard", x: 11, y: 2, name: "Gateward", talk: "guard" },
    { id: "villager", sprite: "traveler", x: 15, y: 11, name: "Aunt Lise", talk: "lise" },
  ],
  warps: [
    { x: 10, y: 0, to: "briar_road", tx: 9, ty: 26 },
    { x: 11, y: 0, to: "briar_road", tx: 10, ty: 26 },
    { x: 0, y: 9, to: "grove", tx: 13, ty: 7 },
    { x: 0, y: 10, to: "grove", tx: 13, ty: 7 },
  ],
};

const elderhallCandidate = isElderhallCandidateBuild();
const elderhall = elderhallCandidate ? makeElderhallCandidate(elderhallBase) : elderhallBase;

// Center the feet near the back of each stone to clear Rowan's head on approach.
const GROVE_STARTER_VISUAL = { width: 1, height: 1, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 0.7 };

const grove: MapDef = {
  id: "grove",
  name: "Binding Grove",
  region: "Hollowmere",
  battleBg: "forest",
  encounterRate: 0,
  encounters: [],
  terrainPathStyle: "soft",
  spawn: { x: 8, y: 11 },
  ground: [
    "................",
    "..,..........,..",
    "................",
    "................",
    "................",
    "........p.......",
    "....pp.ppppp..pp",
    "....pppppppppppp",
    "......pppppppppp",
    ".........p......",
    "................",
    "................",
    "................",
    "................",
  ],
  objects: [
    tree("g1", 0, 0), tree("g2", 2, 0), tree("g3", 4, 0), tree("g4", 10, 0), tree("g5", 12, 0), tree("g6", 14, 0),
    tree("g7", 0, 3), tree("g8", 12, 3), tree("g9", 0, 6),
    tree("g11", 0, 10), tree("g12", 2, 12), tree("g13", 12, 12),
    { id: "st_ember", sprite: "emberkit", x: 4, y: 6, w: 1, h: 1, foot: 1, solid: true,
      interact: "starter_emberkit", visual: GROVE_STARTER_VISUAL },
    { id: "st_mire", sprite: "mirewhelp", x: 8, y: 5, w: 1, h: 1, foot: 1, solid: true,
      interact: "starter_mirewhelp", visual: GROVE_STARTER_VISUAL },
    { id: "st_briar", sprite: "briarling", x: 11, y: 6, w: 1, h: 1, foot: 1, solid: true,
      interact: "starter_briarling", visual: GROVE_STARTER_VISUAL },
    // On the path spur, one tile north of the grass, so the post stays in frame at the crossroads.
    prop("gsign", "sign", 9, 9, "sign_grove_inner"),
  ],
  decorations: [
    { sprite: "grove-ritual", x: 3, y: 4.75, w: 10, h: 3, layer: "ground" },
  ],
  npcs: [],
  warps: [
    { x: 15, y: 6, to: "elderhall", tx: 1, ty: 10 },
    { x: 15, y: 7, to: "elderhall", tx: 1, ty: 10 },
    { x: 15, y: 8, to: "elderhall", tx: 1, ty: 10 },
  ],
};

function interior(id: string, name: string, w: number, h: number, doorX: number, to: string, tx: number, ty: number, extras: Partial<MapDef> = {}): MapDef {
  const ground: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = "";
    for (let x = 0; x < w; x++) {
      if (y === 0) row += "#";
      else if (x === 0 || x === w - 1 || y === h - 1) row += "x";
      else row += "f";
    }
    ground.push(row);
  }
  const g = ground[h - 1]!.split("");
  g[doorX] = "f";
  ground[h - 1] = g.join("");
  return {
    id,
    name,
    region: "Hollowmere",
    battleBg: "keep",
    encounterRate: 0,
    encounters: [],
    spawn: { x: doorX, y: h - 2 },
    ground,
    objects: extras.objects ?? [],
    npcs: extras.npcs ?? [],
    warps: [{ x: doorX, y: h - 1, to, tx, ty, dir: 0 }],
  };
}

const home = interior("home", "Rowan's Cottage", 11, 9, 5, "elderhall", 4, 15, {
  objects: [
    { id: "bed", sprite: "bed", x: 2, y: 2, w: 1, h: 1, foot: 1, solid: true, interact: "bed",
      visual: { width: 1.5, height: 1.5, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1 } },
    { id: "table", sprite: "table", x: 5, y: 3, w: 1, h: 1, foot: 1, solid: true,
      visual: { width: 1.3, height: 1.3, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1 } },
    { id: "chair", sprite: "chair", x: 6, y: 3, w: 1, h: 1, foot: 1, solid: true },
    { id: "books", sprite: "bookshelf", x: 8, y: 1, w: 1, h: 1, foot: 1, solid: true, interact: "books",
      visual: { width: 1.35, height: 1.35, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1 } },
    { id: "hearth", sprite: "hearth", x: 2, y: 5, w: 1, h: 1, foot: 1, solid: true,
      visual: { width: 1.45, height: 1.45, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1 } },
  ],
});

const inn_in = interior("inn_in", "The Quiet Lantern", 13, 10, 6, "elderhall", 16, 5, {
  objects: [
    { id: "counter", sprite: "counter", x: 3, y: 3, w: 1, h: 1, foot: 1, solid: true },
    { id: "bed1", sprite: "bed", x: 9, y: 2, w: 1, h: 1, foot: 1, solid: true },
    { id: "bed2", sprite: "bed", x: 9, y: 5, w: 1, h: 1, foot: 1, solid: true },
    { id: "table", sprite: "table", x: 5, y: 5, w: 1, h: 1, foot: 1, solid: true },
    { id: "hearth", sprite: "hearth", x: 1, y: 4, w: 1, h: 1, foot: 1, solid: true },
  ],
  npcs: [{ id: "innkeep", sprite: "innkeep", x: 4, y: 4, name: "Innmother Cald", talk: "innkeep" }],
});

const shop_in = interior("shop_in", "Calders' Sundries", 11, 9, 5, "elderhall", 16, 9, {
  objects: [
    { id: "counter", sprite: "counter", x: 3, y: 3, w: 1, h: 1, foot: 1, solid: true },
    prop("cellar_hatch", "cellar-hatch", 8, 6, "enter_cellar"),
    prop("b1", "barrel", 8, 2),
    prop("c1", "crate", 8, 3),
    prop("p1", "pot", 2, 6),
  ],
  npcs: [{ id: "shopkeep", sprite: "shopkeep", x: 4, y: 4, name: "Calder", talk: "shopkeep" }],
});

const guild_in = interior("guild_in", "Reliquary Chapter", 13, 11, 6, "elderhall", 4, 9, {
  objects: [
    { id: "books1", sprite: "bookshelf", x: 2, y: 1, w: 1, h: 1, foot: 1, solid: true },
    { id: "books2", sprite: "bookshelf", x: 3, y: 1, w: 1, h: 1, foot: 1, solid: true },
    { id: "table", sprite: "table", x: 6, y: 4, w: 1, h: 1, foot: 1, solid: true },
    { id: "hearth", sprite: "hearth", x: 10, y: 3, w: 1, h: 1, foot: 1, solid: true },
    { id: "shrine", sprite: "shrine", x: 6, y: 1, w: 1, h: 2, foot: 1, solid: true, interact: "shrine",
      interactZone: { x: 0, y: 1, w: 1, h: 1 } },
  ],
  npcs: [{ id: "maren2", sprite: "elder", x: 6, y: 6, name: "Elder Maren", talk: "maren_guild" }],
});

const briar_road: MapDef = {
  id: "briar_road",
  name: "Briar Road",
  region: "Hollowmere",
  battleBg: "grass",
  encounterRate: 0.11,
  terrainPathStyle: "soft",
  encounters: [
    { species: "gutterrat", min: 3, max: 4, w: 5 },
    { species: "mothwisp", min: 2, max: 3, w: 3 },
    { species: "galeskip", min: 2, max: 3, w: 2 },
    { species: "dewslime", min: 2, max: 3, w: 2 },
  ],
  spawn: { x: 10, y: 26 },
  ground: [
    ".........ppp........",
    ".........ppp........",
    "....,,,,.pp...,,,,..",
    "....,,,,.pp...,,,,..",
    ".........pp.........",
    ".........ppp........",
    "..,,,,,,..pp........",
    "..,,,,,,..pp..,,,,..",
    "..........ppp.,,,,..",
    "..........ppp.......",
    "..........pppppppppp",
    ".........ppp....pppp",
    ".........pp...,,,,..",
    "..,,,,...pp...,,,,..",
    "..,,,,...ppp........",
    "..........ppp.......",
    "..........ppp.......",
    "....,,,,..pp..,,,,..",
    "....,,,,..pp..,,,,..",
    ".........ppp........",
    ".........pp.........",
    "..,,,,,,.pp.........",
    "..,,,,,,.ppp........",
    ".........ppp........",
    "..........pp........",
    "..........pp........",
    "..........pp........",
    ".........ppp........",
  ],
  objects: [
    tree("b1", 0, 0), tree("b2", 2, 0), tree("b3", 16, 0), tree("b4", 18, 0),
    tree("b5", 0, 4), tree("b6", 18, 4), tree("b7", 0, 10), tree("b8", 18, 8),
    tree("b9", 0, 16), tree("b10", 18, 16), tree("b11", 0, 22), tree("b12", 18, 22),
    tree("b13", 0, 26), tree("b14", 2, 26), tree("b15", 16, 26), tree("b16", 18, 26),
    prop("bsign", "sign", 12, 24, "sign_briar"),
    // The original decoration gained a solid base in the painted map.
    { ...prop("briar_well", "well", 3, 11), solid: false },
    prop("rock1", "boulder", 7, 12),
    prop("rock2", "boulder", 14, 6, "road_east"),
    prop("fence1", "boulder", 8, 10),
    { id: "chest_briar", sprite: "crate", x: 16, y: 13, w: 1, h: 1, foot: 1, solid: true, interact: "chest_briar" },
    prop("cart_wreck", "crate", 15, 11, "road_cart"),
    ROPE_POST, RAIN_ROOST,
    prop("waystone", "boulder", 5, 8, "road_west"),
    ...BRIAR_SITES.map(({ object }) => object),
  ],
  encounterRegions: [
    // The grass beside the entrance stays easy on return visits.
    {
      id: "road_verge", x: 2, y: 21, w: 6, h: 2, tiles: [","], rate: 0.11,
      encounters: [
        { species: "gutterrat", min: 2, max: 3, w: 3 },
        { species: "dewslime", min: 2, max: 3, w: 2 },
        { species: "galeskip", min: 2, max: 3, w: 2 },
      ],
    },
    {
      id: "road_damp",
      x: 2,
      y: 10,
      w: 6,
      h: 4,
      tiles: [","],
      rate: 0.1,
      encounters: [
        { species: "dewslime", min: 3, max: 5, w: 6 },
        { species: "mothwisp", min: 3, max: 5, w: 2 },
        { species: "galeskip", min: 3, max: 5, w: 2 },
      ],
    },
    {
      id: "road_cart",
      x: 14,
      y: 10,
      w: 4,
      h: 4,
      tiles: [","],
      rate: 0.1,
      encounters: [
        { species: "gutterrat", min: 3, max: 5, w: 6 },
        { species: "pebblet", min: 4, max: 5, w: 2 },
        { species: "mothwisp", min: 3, max: 5, w: 2 },
      ],
    },
  ],
  decorations: [
    { sprite: "living-wilds-briar-road", x: 0, y: 0, w: 20, h: 28, layer: "ground" },
    { sprite: "shrub", x: 4, y: 6, w: 1, h: 1, layer: "ground" },
    { sprite: "shrub", x: 17, y: 14, w: 1, h: 1, layer: "ground" },
    { sprite: "barrel", x: 14, y: 11, w: 1, h: 1, layer: "ground" },
    { sprite: "crate", x: 15, y: 12, w: 1, h: 1, layer: "ground" },
    { sprite: "tree", x: 1, y: 7, w: 2, h: 2, layer: "canopy" },
    { sprite: "tree", x: 16, y: 3, w: 2, h: 2, layer: "canopy" },
  ],
  npcs: [{ id: "road_traveler", sprite: "traveler", x: 12, y: 16, name: "Wayfarer", talk: "wayfarer" }],
  warps: [
    { x: 9, y: 27, to: "elderhall", tx: 11, ty: 1 },
    { x: 10, y: 27, to: "elderhall", tx: 11, ty: 1 },
    { x: 11, y: 27, to: "elderhall", tx: 11, ty: 1 },
    { x: 9, y: 0, to: "wildwood", tx: 10, ty: 20 },
    { x: 10, y: 0, to: "wildwood", tx: 10, ty: 20 },
    { x: 11, y: 0, to: "wildwood", tx: 10, ty: 20 },
    { x: 19, y: 10, to: "mirefen", tx: 1, ty: 9 },
    { x: 19, y: 11, to: "mirefen", tx: 1, ty: 9 },
  ],
};

const wildwood: MapDef = {
  id: "wildwood",
  name: "Wildwood",
  region: "Hollowmere",
  battleBg: "forest",
  encounterRate: 0.13,
  overgrownPaths: [{ x: 10, y: 1 }, { x: 11, y: 1 }, { x: 10, y: 2 }, { x: 11, y: 2 }],
  encounters: [
    { species: "rootwight", min: 6, max: 10, w: 3 },
    { species: "hollowowl", min: 6, max: 10, w: 3 },
    { species: "mothwisp", min: 6, max: 9, w: 2 },
    { species: "briarling", min: 6, max: 8, w: 1 },
    { species: "sunhart", min: 9, max: 11, w: 1 },
  ],
  encounterRegions: [
    {
      id: "wood_edge", x: 0, y: 13, w: 22, h: 4, tiles: [","], rate: 0.12,
      encounters: [
        { species: "rootwight", min: 5, max: 7, w: 3 },
        { species: "hollowowl", min: 5, max: 7, w: 2 },
        { species: "mothwisp", min: 5, max: 7, w: 2 },
        { species: "galeskip", min: 5, max: 7, w: 3 },
      ],
    },
  ],
  spawn: { x: 10, y: 20 },
  ground: [
    "..........pp..........",
    "......s..,,,,..s......",
    "......s..,,,,..s......",
    "..,,,,....pp....,,,,..",
    "..,,,,....pp....,,,,..",
    "..........pp..........",
    "....,,,,..pp..,,,,....",
    "....,,,,..pp..,,,,....",
    "..........pp..........",
    "..pppppppppppppppp....",
    "..........pp..........",
    "....,,,,..pp..,,,,....",
    "....,,,,..pp..........",
    "..........pp....,,,,..",
    "..........pp....,,,,..",
    "..,,,,....pp..........",
    "..,,,,....pp..........",
    "..........pp..........",
    "..........pp..........",
    "..........pp..........",
    "..........pp..........",
    ".........ppp..........",
  ],
  objects: [
    tree("w1", 0, 0), tree("w2", 2, 0), tree("w3", 4, 0), tree("w4", 16, 0), tree("w5", 18, 0), tree("w6", 20, 0),
    tree("w7", 0, 4), tree("w8", 20, 4), tree("w9", 0, 8), tree("w10", 18, 8),
    tree("w11", 2, 12), tree("w12", 16, 12), tree("w13", 0, 16), tree("w14", 20, 16),
    tree("w15", 0, 20), tree("w16", 2, 20), tree("w17", 18, 20), tree("w18", 20, 20),
    tree("w19", 8, 6), tree("w20", 12, 14),
    prop("wsign", "sign", 12, 18, "sign_wildwood"),
    { id: "chest_wood", sprite: "crate", x: 18, y: 5, w: 1, h: 1, foot: 1, solid: true, interact: "chest_wood" },
    { id: "cave_mouth", sprite: "boulder", x: 6, y: 1, w: 1, h: 1, foot: 1, solid: false, interact: "enter_cave" },
  ],
  decorations: [
    { sprite: "shrub", x: 4, y: 4, w: 1, h: 1, layer: "ground" },
    { sprite: "shrub", x: 15, y: 6, w: 1, h: 1, layer: "ground" },
    { sprite: "boulder", x: 5, y: 2, w: 1, h: 1, layer: "ground" },
    { sprite: "fence", x: 9, y: 12, w: 1, h: 1, layer: "ground" },
    { sprite: "tree", x: 19, y: 7, w: 2, h: 2, layer: "canopy" },
    { sprite: "tree", x: 1, y: 10, w: 2, h: 2, layer: "canopy" },
  ],
  npcs: [],
  warps: [
    { x: 9, y: 21, to: "briar_road", tx: 10, ty: 1 },
    { x: 10, y: 21, to: "briar_road", tx: 10, ty: 1 },
    { x: 11, y: 21, to: "briar_road", tx: 10, ty: 1 },
    { x: 6, y: 1, to: "ashenbarrow", tx: 9, ty: 14 },
    { x: 21, y: 10, to: "briar_camp", tx: 1, ty: 8 },
    { x: 10, y: 0, to: "thornkeep", tx: 10, ty: 14 },
    { x: 11, y: 0, to: "thornkeep", tx: 10, ty: 14 },
  ],
};

const mirefen: MapDef = {
  id: "mirefen",
  name: "Mirefen",
  region: "Hollowmere",
  battleBg: "marsh",
  encounterRate: 0.12,
  encounters: [
    { species: "bogwallow", min: 7, max: 10, w: 4 },
    { species: "dewslime", min: 7, max: 10, w: 2 },
    { species: "ironnewt", min: 8, max: 10, w: 2 },
    { species: "mirewhelp", min: 6, max: 9, w: 1 },
    { species: "fenwitch", min: 9, max: 11, w: 1 },
  ],
  spawn: { x: 1, y: 9 },
  ground: [
    "....................",
    "..mm....wwww....mm..",
    "..mm....wwww....mm..",
    "........w==w........",
    "..mmmm..w==w..mmmm..",
    "..mmmm..wwww..mmmm..",
    "........wwww........",
    "pppppppp====pppppppp",
    "pp......wwww........",
    ".p......w==w........",
    "..mmmm..w==w..mmmm..",
    "..mmmm..wwww..mmmm..",
    "........wwww........",
    "....mm..wwww..mm....",
    "....mm..........mm..",
    "....................",
    "....................",
    "....................",
  ],
  objects: [
    tree("m1", 0, 0), tree("m2", 18, 0), tree("m3", 0, 14), tree("m4", 18, 14),
    prop("msign", "sign", 2, 7, "sign_mire"),
    { id: "chest_mire", sprite: "crate", x: 17, y: 3, w: 1, h: 1, foot: 1, solid: true, interact: "chest_mire" },
    prop("reed1", "shrub", 4, 4),
    prop("reed2", "shrub", 14, 10),
    LANTERN_POOL_MARKER,
    FEEDING_SKATER,
  ],
  npcs: [{ id: "fen_walker", sprite: "traveler", x: 10, y: 14, name: "Reed-cutter", talk: "reedcutter" }],
  decorations: [
    { sprite: "shrub", x: 3, y: 3, w: 1, h: 1, layer: "ground" },
    { sprite: "shrub", x: 15, y: 11, w: 1, h: 1, layer: "ground" },
    { sprite: "boulder", x: 8, y: 5, w: 1, h: 1, layer: "ground" },
    { sprite: "tree", x: 17, y: 1, w: 2, h: 2, layer: "canopy" },
  ],
  warps: [
    { x: 0, y: 7, to: "briar_road", tx: 18, ty: 11 },
    { x: 0, y: 8, to: "briar_road", tx: 18, ty: 11 },
    { x: 19, y: 7, to: "crownpool", tx: 1, ty: 9 },
    { x: 19, y: 8, to: "crownpool", tx: 1, ty: 9 },
  ],
};

const ashenbarrow: MapDef = {
  id: "ashenbarrow",
  name: "Ashenbarrow",
  region: "Hollowmere",
  battleBg: "cave",
  encounterRate: 0.14,
  encounters: [
    { species: "gravepup", min: 9, max: 12, w: 3 },
    { species: "ironnewt", min: 9, max: 12, w: 3 },
    { species: "pebblet", min: 9, max: 11, w: 2 },
    { species: "chapelite", min: 10, max: 13, w: 1 },
    { species: "keepdrake", min: 12, max: 14, w: 1 },
  ],
  spawn: { x: 9, y: 14 },
  encounterTiles: ["s"],
  encounterRegions: [
    {
      id: "cave_safe_entry",
      x: 7,
      y: 13,
      w: 4,
      h: 4,
      tiles: ["s"],
      rate: 0,
      encounters: [],
    },
    {
      id: "relic_pocket",
      x: 1,
      y: 1,
      w: 8,
      h: 3,
      tiles: ["s"],
      rate: 0.11,
      encounters: [
        { species: "gravepup", min: 9, max: 12, w: 4 },
        { species: "blighted_gravepup", min: 10, max: 13, w: 3 },
        { species: "rootwight", min: 10, max: 12, w: 3 },
      ],
    },
    {
      id: "ore_pocket",
      x: 10,
      y: 5,
      w: 6,
      h: 6,
      tiles: ["s"],
      rate: 0.11,
      encounters: [
        { species: "ironnewt", min: 9, max: 12, w: 4 },
        { species: "ashforged_ironnewt", min: 11, max: 14, w: 3 },
        { species: "pebblet", min: 9, max: 12, w: 3 },
      ],
    },
  ],
  ground: [
    "##################",
    "#ssss##ssss##ssss#",
    "#ssss##ssss##ssss#",
    "#ss#####s#######s#",
    "#ssssssssssssssss#",
    "#ss##ssssss##ssss#",
    "#ss##ssssss##ssss#",
    "#ss##ssssss##ssss#",
    "#ssssssssssssssss#",
    "####ssssssss######",
    "#ssssssssssssssss#",
    "#ss##ssss####ssss#",
    "#ss##ssss####ssss#",
    "#ssssssssssssssss#",
    "#ssssssssssssssss#",
    "#ssssssssssssssss#",
    "#ssssssssssssssss#",
    "##################",
  ],
  objects: [
    { id: "chest_cave", sprite: "crate", x: 15, y: 2, w: 1, h: 1, foot: 1, solid: true, interact: "chest_cave" },
    prop("westroad_passage", "reedcrypt-grate", 3, 15, "enter_westroad"),
    prop("ore1", "boulder", 4, 6, "living_stair"),
    prop("ore2", "boulder", 12, 11),
    prop("cairn_vault_entry", "cairn-hearth", 12, 12, "enter_cairn_vault"),
  ],
  npcs: [],
  warps: [
    { x: 8, y: 15, to: "wildwood", tx: 6, ty: 2 },
    { x: 9, y: 15, to: "wildwood", tx: 6, ty: 2 },
    { x: 10, y: 15, to: "wildwood", tx: 6, ty: 2 },
    { x: 9, y: 1, to: "thornkeep", tx: 4, ty: 8 },
  ],
};

const thornkeep: MapDef = {
  id: "thornkeep",
  name: "Thornkeep",
  region: "Hollowmere",
  battleBg: "grass",
  encounterRate: 0,
  encounters: [],
  terrainPathStyle: "soft",
  spawn: { x: 10, y: 14 },
  ground: [
    "......................",
    "......................",
    "......................",
    "..........cc..........",
    "....cc....cc..cc......",
    "....cccccccccccc......",
    "....cccccccccccc......",
    "..........cc..........",
    "..........cc..........",
    "........cccc..cc......",
    "........cccccccc......",
    "..........cc..........",
    "..........cc..........",
    "..........pp..........",
    "..........pp..........",
    ".........ppp..........",
  ],
  objects: [
    tree("k1", 0, 0), tree("k2", 2, 0), tree("k3", 18, 0), tree("k4", 20, 0),
    tree("k5", 0, 14), tree("k6", 2, 14), tree("k7", 18, 14), tree("k8", 20, 14),
    house("k_inn", "inn", 4, 2, "enter_keep_inn"),
    house("k_hall", "cottage", 14, 2, "enter_hall"),
    house("k_shop", "shop", 14, 7, "enter_keep_shop"),
    { id: "kshrine", sprite: "shrine", x: 8, y: 7, w: 1, h: 2, foot: 1, solid: true, interact: "shrine",
      interactZone: { x: 0, y: 1, w: 1, h: 1 } },
    prop("ksign", "sign", 12, 12, "sign_keep"),
    prop("cave_return", "sign", 4, 7, "enter_ashen_north"),
  ],
  npcs: [
    { id: "cael", sprite: "warden", x: 11, y: 6, name: "Warden Cael", talk: "cael" },
    { id: "keep_guard", sprite: "guard", x: 10, y: 3, name: "Keep Guard", talk: "keep_guard" },
  ],
  warps: [
    { x: 9, y: 15, to: "wildwood", tx: 10, ty: 1 },
    { x: 10, y: 15, to: "wildwood", tx: 10, ty: 1 },
    { x: 11, y: 15, to: "wildwood", tx: 10, ty: 1 },
  ],
};

const keep_inn = interior("keep_inn", "Thornkeep Inn", 13, 10, 6, "thornkeep", 4, 5, {
  objects: [
    { id: "counter", sprite: "counter", x: 3, y: 3, w: 1, h: 1, foot: 1, solid: true },
    { id: "bed1", sprite: "bed", x: 9, y: 2, w: 1, h: 1, foot: 1, solid: true },
    { id: "hearth", sprite: "hearth", x: 1, y: 4, w: 1, h: 1, foot: 1, solid: true },
  ],
  npcs: [{ id: "keep_innkeep", sprite: "innkeep", x: 4, y: 4, name: "Innmother", talk: "innkeep" }],
});

const keep_shop = interior("keep_shop", "Thornkeep Chandler", 11, 9, 5, "thornkeep", 14, 10, {
  objects: [
    { id: "counter", sprite: "counter", x: 3, y: 3, w: 1, h: 1, foot: 1, solid: true },
    prop("b1", "barrel", 8, 2),
  ],
  npcs: [{ id: "keep_shop", sprite: "shopkeep", x: 4, y: 4, name: "Chandler", talk: "shopkeep" }],
});

const warden_hall: MapDef = {
  id: "warden_hall",
  name: "Warden's Hall",
  region: "Thornkeep",
  battleBg: "keep",
  encounterRate: 0,
  encounters: [],
  spawn: { x: 7, y: 10 },
  ground: [
    "##############",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "#ffffccccffff#",
    "#ffffccccffff#",
    "#ffffccccffff#",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "######pp######",
  ],
  objects: [
    { id: "throne", sprite: "hearth", x: 6, y: 2, w: 1, h: 1, foot: 1, solid: true },
    { id: "b1", sprite: "bookshelf", x: 1, y: 1, w: 1, h: 1, foot: 1, solid: true },
    { id: "b2", sprite: "bookshelf", x: 12, y: 1, w: 1, h: 1, foot: 1, solid: true },
  ],
  npcs: [{ id: "cael_hall", sprite: "warden", x: 7, y: 4, name: "Warden Cael", talk: "cael_trial" }],
  warps: [{ x: 6, y: 11, to: "thornkeep", tx: 14, ty: 5, dir: 0 }, { x: 7, y: 11, to: "thornkeep", tx: 14, ty: 5, dir: 0 }],
};

const elderhall_cellar: MapDef = {
  id: "elderhall_cellar",
  name: "Elderhall Cellar",
  region: "Hollowmere",
  battleBg: "cave",
  encounterRate: 0,
  encounters: [],
  encounterRegions: [
    {
      id: "cellar_storage",
      x: 2,
      y: 2,
      w: 10,
      h: 6,
      tiles: [","],
      rate: 0.1,
      encounters: [
        { species: "gutterrat", min: 4, max: 6, w: 6 },
        { species: "pebblet", min: 4, max: 6, w: 2 },
        { species: "gravepup", min: 4, max: 6, w: 2 },
      ],
    },
  ],
  spawn: { x: 7, y: 10 },
  ground: [
    "##############",
    "#ffffffffffff#",
    "#ffffffffffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffff,,,,ffff#",
    "#ffffffffffff#",
  ],
  objects: [
    prop("c1", "crate", 3, 3),
    prop("c2", "crate", 4, 3),
    prop("c3", "barrel", 9, 4),
    { id: "chest_cellar", sprite: "crate", x: 10, y: 3, w: 1, h: 1, foot: 1, solid: true, interact: "chest_cellar" },
  ],
  npcs: [],
  warps: [{ x: 7, y: 11, to: "shop_in", tx: 8, ty: 5 }],
};

const crownpool: MapDef = {
  id: "crownpool",
  name: "Crownpool",
  region: "Hollowmere",
  battleBg: "marsh",
  encounterRate: 0,
  encounters: [],
  encounterRegions: [
    {
      id: "pool_margins",
      x: 2,
      y: 4,
      w: 16,
      h: 10,
      tiles: ["m", ","],
      rate: 0.11,
      encounters: [
        { species: "dewslime", min: 8, max: 11, w: 4 },
        { species: "bogwallow", min: 8, max: 11, w: 3 },
        { species: "bogslime", min: 12, max: 13, w: 2 },
        { species: "mirewhelp", min: 8, max: 10, w: 1 },
      ],
    },
    {
      id: "pool_safe",
      x: 1,
      y: 14,
      w: 4,
      h: 3,
      tiles: [","],
      rate: 0,
      encounters: [],
    },
  ],
  spawn: { x: 1, y: 9 },
  ground: [
    "....................",
    "..wwwwwwwwwwwwwwww..",
    "..ww,,,,,,,,,,ww,,..",
    "..ww,,,,,,,,,,ww,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,wwww,,,,,,,,..",
    "..,,,,wwww,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,,,..",
    "....................",
  ],
  objects: [
    {
      id: "slime_king_statue",
      sprite: "shrine",
      x: 13,
      y: 5,
      w: 2,
      h: 2,
      foot: 1,
      solid: true,
      interact: "slime_king",
    },
    { id: "crownpool_echo", sprite: "shrine", x: 13, y: 5, w: 2, h: 2, foot: 1, solid: true,
      interact: "crownpool_rematch" },
    prop("pool_sign", "sign", 3, 8, "sign_crownpool"),
    { ...prop("meridian_well_entry", "meridian-basin", 15, 10, "enter_meridian_well"), solid: false },
    { ...prop("reedcrypt_entry", "reedcrypt-grate", 4, 15, "enter_reedcrypt"), solid: false },
  ],
  decorations: [
    { sprite: "living-wilds-crownpool", x: 0, y: 0, w: 20, h: 18, layer: "ground" },
  ],
  npcs: [],
  warps: [{ x: 0, y: 9, to: "mirefen", tx: 18, ty: 7 }],
};

const briar_camp: MapDef = {
  id: "briar_camp",
  name: "Briar Camp",
  region: "Hollowmere",
  battleBg: "forest",
  encounterRate: 0,
  encounters: [],
  spawn: { x: 1, y: 8 },
  ground: [
    "..................",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,pp,,,,,,,,..",
    "..,,,,pp,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..,,,,,,,,,,,,,,..",
    "..................",
  ],
  objects: [
    prop("camp_fire", "hearth", 8, 6),
    prop("camp_tent", "cottage", 11, 4),
    { id: "goblin_scout_npc", sprite: "traveler", x: 6, y: 7, w: 1, h: 1, foot: 1, solid: true, interact: "goblin_scout" },
    { id: "goblin_king_npc", sprite: "warden", x: 13, y: 4, w: 1, h: 1, foot: 1, solid: true, interact: "goblin_king" },
  ],
  npcs: [{ id: "goblin_trader", sprite: "shopkeep", x: 4, y: 5, name: "Patch", talk: "goblin_trader" }],
  warps: [{ x: 0, y: 8, to: "wildwood", tx: 20, ty: 10 }],
};

export const MAPS: Record<string, MapDef> = {
  elderhall,
  grove,
  home: elderhallCandidate ? makeElderhallCandidateInterior(home) : home,
  inn_in,
  shop_in: elderhallCandidate ? makeElderhallCandidateInterior(shop_in) : shop_in,
  guild_in: elderhallCandidate ? makeElderhallCandidateInterior(guild_in) : guild_in,
  briar_road,
  wildwood,
  mirefen,
  ashenbarrow,
  thornkeep,
  keep_inn,
  keep_shop,
  warden_hall,
  elderhall_cellar,
  crownpool,
  westroad: WESTROAD,
  hollowmere_underway: HOLLOWMERE_UNDERWAY,
  westroad_heart: WESTROAD_HEART,
  autumn_sanctuary: AUTUMN_SANCTUARY,
  ashvale_manor: {
    ...ASHVALE_MANOR,
    objects: [...ASHVALE_MANOR.objects, RAFTER_NICHE],
    encounterRegions: [...(ASHVALE_MANOR.encounterRegions ?? []), WEST_RAFTERS],
  },
  reedcrypt_intake: REEDCRYPT_INTAKE,
  reedcrypt_reservoir: REEDCRYPT_RESERVOIR,
  briar_camp,
  cairn_vault: CAIRN_VAULT,
  meridian_well: MERIDIAN_WELL,
};

for (const { mapId, ...placement } of BRAMBLE_APPEARANCES) {
  const map = MAPS[mapId];
  if (!map) throw new Error(`Unknown map for ${placement.id}: ${mapId}`);
  MAPS[mapId] = {
    ...map,
    npcs: [...map.npcs, { ...placement, characterId: "bramble", name: "Bramble", sprite: "bramble", talk: placement.id }],
  };
}

if (elderhallCandidate) {
  for (const [id, map] of Object.entries(MAPS)) {
    if (id !== "elderhall") MAPS[id] = withPaintedFootprints(map);
  }
}
