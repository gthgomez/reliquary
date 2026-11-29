import type { FixedEncounterDef, MapDef } from "../types.ts";
import { prop } from "../maps/helpers.ts";

export const CAIRN_INSCRIPTION = "cairn_inscription_read";
export const MERIDIAN_INSCRIPTION = "meridian_inscription_read";
export const CAIRN_COMPLETE = "cairnmaw_trial_complete";
export const MERIDIAN_COMPLETE = "vesperion_trial_complete";

export const EXALTED_ENCOUNTERS = {
  cairnmaw_trial: {
    id: "cairnmaw_trial",
    kind: "boss",
    mapId: "cairn_vault",
    foes: [{ speciesId: "cairnmaw", level: 21 }],
    canBind: true,
    canFlee: true,
    uniqueBinding: true,
    requiredFlags: ["trial", CAIRN_INSCRIPTION],
    onceFlag: CAIRN_COMPLETE,
    repeatable: true,
    rewards: { gold: 85, items: { greater_tonic: 1 } },
    intro: ["Dust falls from the ribs overhead. The cairn's heart draws a breath."],
  },
  vesperion_trial: {
    id: "vesperion_trial",
    kind: "boss",
    mapId: "meridian_well",
    foes: [{ speciesId: "vesperion", level: 25 }],
    canBind: true,
    canFlee: true,
    uniqueBinding: true,
    requiresNight: true,
    requiredFlags: ["trial", CAIRN_COMPLETE, MERIDIAN_INSCRIPTION],
    onceFlag: MERIDIAN_COMPLETE,
    repeatable: true,
    rewards: { gold: 110, items: { etherdrop: 1 } },
    intro: ["One star shines beneath the water. Its reflection rises to meet you."],
  },
} satisfies Record<string, FixedEncounterDef>;

export const CAIRN_VAULT: MapDef = {
  id: "cairn_vault",
  name: "Cairn Vault",
  region: "Hollowmere",
  arrivalDiscovery: { priorEvidenceFlag: CAIRN_INSCRIPTION },
  battleBg: "cave",
  encounterRate: 0,
  encounters: [],
  spawn: { x: 7, y: 9 },
  ground: [
    "###############",
    "####sssssss####",
    "###sssssssss###",
    "##ssssscsssss##",
    "##ssssscsssss##",
    "###sssscssss###",
    "####ssscsss####",
    "#####sscss#####",
    "#####sscss#####",
    "#####sscss#####",
    "######sss######",
    "###############",
  ],
  objects: [
    { ...prop("cairn_hearth", "cairn-hearth", 6, 2, "cairnmaw_trial"), w: 3, h: 2, foot: 1 },
    prop("cairn_tablet", "sign", 6, 6, "cairn_inscription"),
    prop("cairn_west_rubble", "boulder", 4, 4),
    prop("cairn_east_rubble", "boulder", 10, 4),
    { ...prop("cairn_return_sign", "sign", 8, 9, "sign_cairn_exit"), solid: false },
  ],
  npcs: [],
  warps: [{ x: 7, y: 10, to: "ashenbarrow", tx: 12, ty: 13 }],
};

export const MERIDIAN_WELL: MapDef = {
  id: "meridian_well",
  name: "Meridian Well",
  region: "Hollowmere",
  arrivalDiscovery: { priorEvidenceFlag: MERIDIAN_INSCRIPTION },
  battleBg: "marsh",
  encounterRate: 0,
  encounters: [],
  spawn: { x: 7, y: 9 },
  ground: [
    "###############",
    "##wwwwwwwwwww##",
    "##ww.wwwww.ww##",
    "##w.........w##",
    "##w.ww...ww.w##",
    "##w.ww...ww.w##",
    "##w.........w##",
    "###ww..c.ww####",
    "#####sscss#####",
    "#####sscss#####",
    "######sss######",
    "###############",
  ],
  objects: [
    { ...prop("meridian_orrery", "meridian-basin", 6, 2, "vesperion_trial"), w: 3, h: 2, foot: 1 },
    prop("meridian_tablet", "sign", 6, 6, "meridian_inscription"),
    prop("meridian_watch", "sign", 9, 6, "meridian_wait"),
    { ...prop("meridian_return_sign", "sign", 8, 9, "sign_meridian_exit"), solid: false },
  ],
  npcs: [],
  warps: [{ x: 7, y: 10, to: "crownpool", tx: 15, ty: 11 }],
};
