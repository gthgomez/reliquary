import type { FixedEncounterDef } from "./types.ts";
import { CROWNPOOL_REMATCH } from "./world/crownpool-rematch.ts";

import { EXALTED_ENCOUNTERS } from "./world/exalted-sanctuaries.ts";
import { REEDCRYPT_WATCH } from "./world/reedcrypt.ts";
import { LANTERN_POOL } from "./world/mirefen-lanterns.ts";
import { WESTROAD_WATCH } from "./world/westroad.ts";
import { RAFTER_MOTH } from "./world/ashvale-moths.ts";

export const FIXED_ENCOUNTERS: Record<string, FixedEncounterDef> = {
  ...EXALTED_ENCOUNTERS,
  [REEDCRYPT_WATCH.id]: REEDCRYPT_WATCH,
  [LANTERN_POOL.id]: LANTERN_POOL,
  [WESTROAD_WATCH.id]: WESTROAD_WATCH,
  [RAFTER_MOTH.id]: RAFTER_MOTH,
  [CROWNPOOL_REMATCH.id]: {
    id: CROWNPOOL_REMATCH.id,
    kind: "boss",
    mapId: CROWNPOOL_REMATCH.mapId,
    foes: [...CROWNPOOL_REMATCH.foes],
    canBind: false,
    canFlee: true,
    requiredFlags: [...CROWNPOOL_REMATCH.requiredFlags],
    onceFlag: CROWNPOOL_REMATCH.uniqueReward.flag,
    repeatable: true,
    rewards: CROWNPOOL_REMATCH.rewards,
    firstWinItems: CROWNPOOL_REMATCH.uniqueReward.items,
    intro: [...CROWNPOOL_REMATCH.intro],
  },
  slime_king: {
    id: "slime_king",
    kind: "boss",
    mapId: "crownpool",
    foes: [{ speciesId: "slime_king", level: 12 }],
    canBind: false,
    canFlee: true,
    requiredFlags: ["starter"],
    onceFlag: "defeated_slime_king",
    rewards: { gold: 60, items: { thorn_sigil: 2 } },
    intro: [
      "The basin stills. Relic-light gathers on the islet.",
      "Slime King rises — one colony, many crowns of glass.",
    ],
  },
  goblin_scout: {
    id: "goblin_scout",
    kind: "warden",
    mapId: "briar_camp",
    foes: [
      { speciesId: "gutterrat", level: 8 },
      { speciesId: "galeskip", level: 9 },
    ],
    canBind: false,
    canFlee: true,
    requiredFlags: [],
    onceFlag: "defeated_goblin_scout",
    rewards: { gold: 30, items: { etherdrop: 1 } },
    intro: ["The scout clicks her nails on a pact-stone.", "Her Gutterrat lunges first."],
  },
  goblin_king: {
    id: "goblin_king",
    kind: "boss",
    mapId: "briar_camp",
    foes: [
      { speciesId: "gravegnaw", level: 13 },
      { speciesId: "rootwight", level: 14 },
    ],
    canBind: false,
    canFlee: true,
    requiredFlags: ["trial"],
    onceFlag: "defeated_goblin_king",
    rewards: { gold: 80, items: { relic_sigil: 1 } },
    intro: ["The Goblin King stands from the fire-circle.", "Gravegnaw and Rootwight answer his nod."],
  },
};
