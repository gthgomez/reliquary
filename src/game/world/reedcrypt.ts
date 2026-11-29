import { prop } from "../maps/helpers.ts";
import type { FixedEncounterDef, MapDef } from "../types.ts";

export const REEDCRYPT_SLUICE_OPEN = "reedcrypt_sluice_open";

export const REEDCRYPT_INTAKE: MapDef = {
  id: "reedcrypt_intake",
  name: "Reedcrypt Intake",
  region: "Hollowmere",
  arrivalDiscovery: { priorEvidenceFlag: REEDCRYPT_SLUICE_OPEN },
  battleBg: "cave",
  encounterRate: 0,
  encounters: [],
  spawn: { x: 7, y: 11 },
  ground: [
    "###############",
    "######sss######",
    "#####sscss#####",
    "##ssssscsssss##",
    "##swwsscsswws##",
    "##sssssccssss##",
    "##ssscccsssss##",
    "##sscccsccsss##",
    "###sswscswss###",
    "####ssscsss####",
    "#####sscss#####",
    "######scs######",
    "######scs######",
    "###############",
  ],
  objects: [
    prop("reedcrypt_inner_gate", "reedcrypt-grate", 7, 2, "enter_reedcrypt_reservoir"),
    prop("reedcrypt_cut_stone", "reedcrypt-inscription", 4, 5, "sign_reedcrypt_intake"),
    prop("reedcrypt_bypass_wheel", "reedcrypt-wheel", 10, 5, "reedcrypt_sluice"),
  ],
  npcs: [],
  warps: [{ x: 7, y: 12, to: "crownpool", tx: 4, ty: 16, dir: 0 }],
};

export const REEDCRYPT_RESERVOIR: MapDef = {
  id: "reedcrypt_reservoir",
  name: "Reedcrypt Reservoir",
  region: "Hollowmere",
  battleBg: "marsh",
  encounterRate: 0,
  encounters: [],
  encounterRegions: [{
    id: "reedcrypt_seep",
    x: 9,
    y: 5,
    w: 4,
    h: 4,
    tiles: ["m"],
    rate: 0.12,
    encounters: [
      { species: "bogslime", min: 13, max: 15, w: 5 },
      { species: "bogwallow", min: 13, max: 15, w: 3 },
      { species: "fenwitch", min: 15, max: 16, w: 1 },
    ],
  }],
  spawn: { x: 7, y: 10 },
  ground: [
    "###############",
    "#####wwwww#####",
    "###wwsssssww###",
    "##wwssscsssww##",
    "##wwssscssmmw##",
    "##wsssscssmmw##",
    "##wsswscssmmw##",
    "##wsswscssmmw##",
    "###wwsscssmw###",
    "####ssscsss####",
    "#####sscss#####",
    "######scs######",
    "###############",
  ],
  objects: [
    { ...prop("reedcrypt_watch_basin", "reedcrypt-watch-basin", 7, 3, "reedcrypt_watch"), visual: {
      width: 1.5, height: 1.7, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 1,
    } },
    prop("reedcrypt_reedstone", "reedcrypt-inscription", 5, 8, "sign_reedcrypt_reservoir"),
  ],
  npcs: [],
  warps: [{ x: 7, y: 11, to: REEDCRYPT_INTAKE.id, tx: 7, ty: 3, dir: 0 }],
};

export const REEDCRYPT_WATCH: FixedEncounterDef = {
  id: "reedcrypt_watch",
  kind: "boss",
  mapId: REEDCRYPT_RESERVOIR.id,
  foes: [{ speciesId: "bogslime", level: 15 }, { speciesId: "fenwitch", level: 17 }],
  canBind: false,
  canFlee: true,
  requiredFlags: ["defeated_slime_king", REEDCRYPT_SLUICE_OPEN],
  onceFlag: "reedcrypt_watch_first_win",
  repeatable: true,
  firstWinItems: { relic_sigil: 1 },
  rewards: { gold: 42, items: { greater_tonic: 1 } },
  intro: ["A Bogslime seals the channel. Beyond it, a Fenwitch lifts its roots from the stone."],
};
