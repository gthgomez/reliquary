import { chosenStarter } from "../world/object-state.ts";
import type { GameSave } from "../types.ts";
import { isNight, worldMinuteOfDay, WORLD_DUSK_MINUTE } from "../world/world-time.ts";

export type RoadPeriod = "day" | "sunset" | "night";
export interface RoadScene {
  period: RoadPeriod;
  partner?: string;
  stage: "arrival" | "pact" | "restored";
}

// Use the same validated slot as Continue. The live simulation has not loaded
// it at the title, and browser storage may be unavailable or read-only.
export function oldRoad(save: Pick<GameSave, "worldMinutes" | "flags"> | null): RoadScene {
  const minutes = save?.worldMinutes;
  const period = minutes == null || !Number.isFinite(minutes) ? "sunset"
    : isNight(minutes) ? "night"
    : worldMinuteOfDay(minutes) >= WORLD_DUSK_MINUTE - 120 ? "sunset" : "day";
  const stage = save?.flags.ending_seen ? "restored" : save?.flags.starter ? "pact" : "arrival";
  const partner = save && chosenStarter(save.flags);
  return partner ? { period, stage, partner } : { period, stage };
}
