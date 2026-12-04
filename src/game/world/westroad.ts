import type { MapDef } from "../types.ts";
import { prop, tree } from "../maps/helpers.ts";

export const WESTROAD_KEEPER = "westroad_keeper_answered";
export const WESTROAD_TRAVELER = "westroad_traveler_answered";
export const WESTROAD_BELL = "westroad_bell_answered";

export const WESTROAD: MapDef = {
  id: "westroad", name: "Hollowmere Westroad", region: "Hollowmere", battleBg: "grass",
  encounterRate: 0, encounters: [], terrainPathStyle: "soft", spawn: { x: 2, y: 7 },
  ground: [
    "..................", "....pppp....w.....", "....pppp....w.....",
    ",,,,p..p,,,,w,,,,,", ",,,,p..p,,,,w,,,,,", "pppppppppppppppp..",
    ",,,,,,,,,,,,w,,,,,", ",,,,,,,,,,,,,,,,,,", ",,,,,,,,,,,,,,,,,,",
    "..................",
  ],
  objects: [
    tree("westroad_ash_oak", 2, 1),
    { id: "westroad_wayhouse", sprite: "cottage", x: 14, y: 1, w: 3, h: 3, foot: 2, solid: true },
    prop("westroad_waystone", "westroad-listening-stone", 7, 3),
    prop("westroad_sign", "sign", 4, 7, "sign_westroad"),
    prop("westroad_entry", "reedcrypt-grate", 15, 7, "enter_hollowmere_underway"),
    prop("westroad_ashvale_gate", "reedcrypt-grate", 17, 4, "enter_ashvale_sanctuary"),
    prop("westroad_boulder", "boulder", 4, 3),
    prop("westroad_shrub", "shrub", 2, 6),
  ],
  npcs: [{ id: "sela", sprite: "traveler", x: 10, y: 5, name: "Sela, bridgekeeper", talk: "sela_westroad" }],
  warps: [{ x: 0, y: 4, to: "ashenbarrow", tx: 1, ty: 8 }, { x: 0, y: 5, to: "ashenbarrow", tx: 1, ty: 8 }],
};

export const HOLLOWMERE_UNDERWAY: MapDef = {
  id: "hollowmere_underway", name: "The Hushed Gallery", region: "Hollowmere", battleBg: "cave",
  encounterRate: 0, encounters: [], spawn: { x: 6, y: 9 },
  ground: [
    "###############", "###ssssssssss##", "##sssssssssss##", "#sssssssswwsss#",
    "#sssssssswwsss#", "#sssssssssssss#", "##sssssssssss##", "###ssssssssss##",
    "####sssssss####", "#####sssss#####", "#####sssss#####",
  ],
  objects: [
    prop("underway_tablet", "sign", 4, 3, "sign_underway"),
    prop("underway_keeper", "reedcrypt-inscription", 4, 5, "underway_keeper"),
    prop("underway_traveler", "well", 10, 5, "underway_traveler"),
    prop("underway_stayer", "shrine", 7, 2, "underway_stayer"),
    prop("underway_inner_door", "reedcrypt-grate", 7, 4, "enter_westroad_heart"),
    prop("underway_exit", "reedcrypt-grate", 7, 9, "exit_hollowmere_underway"),
  ], npcs: [],
  warps: [{ x: 7, y: 10, to: "westroad", tx: 14, ty: 7 }],
};

export const WESTROAD_HEART: MapDef = {
  id: "westroad_heart", name: "The Quiet Heart", region: "Hollowmere", battleBg: "cave",
  encounterRate: 0, encounters: [], spawn: { x: 6, y: 8 },
  ground: [
    "#############", "#####sss#####", "###sssssss###", "##sssssssss##",
    "#sssssssssss#", "#sssssssssss#", "##sssssssss##", "###sssssss###",
    "####sssss####", "#####sss#####", "#############",
  ],
  objects: [
    prop("heart_inscription", "reedcrypt-inscription", 3, 5, "sign_westroad_heart"),
    prop("heart_guardian", "reedcrypt-watch-basin", 6, 3, "westroad_guardian"),
    prop("heart_exit", "reedcrypt-grate", 6, 9, "exit_westroad_heart"),
  ], npcs: [], warps: [],
};

export const WESTROAD_WATCH = {
  id: "westroad_watch", kind: "boss" as const, mapId: WESTROAD_HEART.id,
  foes: [{ speciesId: "fenwitch", level: 17 }, { speciesId: "rootwight", level: 18 }],
  canBind: false, canFlee: true, requiredFlags: [WESTROAD_BELL], onceFlag: "westroad_watch_first_win",
  repeatable: true, firstWinItems: { relic_sigil: 1 }, rewards: { gold: 55, items: { greater_tonic: 1 } },
  intro: ["The sound returns from the far wall with two sets of footsteps.", "A Fenwitch and Rootwight emerge, guarding the old road's silence."],
};
