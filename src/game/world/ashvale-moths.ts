import { prop } from "../maps/helpers.ts";
import type { FixedEncounterDef } from "../types.ts";
import type { EncounterRegion } from "./encounters.ts";

export const RAFTER_MOTH = {
  id: "ashvale_rafter_moth",
  kind: "warden",
  mapId: "ashvale_manor",
  foes: [{ speciesId: "sootmantle", level: 21 }],
  canBind: true,
  canFlee: true,
  guideAffinities: ["gale", "spirit"],
  requiredFlags: ["sela_pledged"],
  onceFlag: "ashvale_rafter_moth_met",
  repeatable: true,
  rewards: { gold: 18, items: {} },
  intro: ["Your companion stirs the dust without a step. A Sootmantle unfolds from the rafters."],
} satisfies FixedEncounterDef;

export const RAFTER_NICHE = {
  ...prop("ashvale_rafter_niche", "sootmantle", 5, 9, RAFTER_MOTH.id),
  solid: false,
  visual: { width: .8, height: .8, anchorX: .5, anchorY: 1, groundX: .5, groundY: .7 },
};

/** A side room gives any party a way to find the moth. The manor route stays clear. */
export const WEST_RAFTERS = {
  id: "ashvale_west_rafters", x: 1, y: 7, w: 3, h: 3, tiles: ["f"], rate: .18,
  encounters: [
    { species: "sootmantle", min: 20, max: 22, w: 5 },
    { species: "gravepup", min: 20, max: 22, w: 2 },
  ],
} satisfies EncounterRegion;
