import { BRIAR_SIGHTING } from "./briar-habitats.ts";
import type { MapObj } from "../types.ts";
import { SPECIAL_INTERACTIONS } from "./interactions.ts";

/** Objects hidden after story flags (boss removed, chest opened, etc.). */
const HIDE_WHEN_FLAG: Record<string, string> = {
  slime_king_statue: "defeated_slime_king",
  goblin_king_npc: "defeated_goblin_king",
};

const OPEN_CHEST_PREFIX = "chest_";
const STARTER_SPECIES = Object.values(SPECIAL_INTERACTIONS).flatMap(
  (interaction) => interaction.kind === "starter" ? [interaction.speciesId] : [],
);

export function starterPactFlag(speciesId: string): string {
  return `starter_pact_${speciesId}`;
}

/** Old saves and ambiguous records have no identifiable stone. */
export function chosenStarter(flags: Record<string, boolean>): string | undefined {
  if (!flags.starter) return;
  const chosen = STARTER_SPECIES.filter((speciesId) => flags[starterPactFlag(speciesId)]);
  return chosen.length === 1 ? chosen[0] : undefined;
}

export function objectHidden(obj: MapObj, flags: Record<string, boolean>): boolean {
  if (obj.id === BRIAR_SIGHTING.id && (!flags.starter || flags[BRIAR_SIGHTING.flag])) return true;
  if (obj.id === "crownpool_echo" && !flags.defeated_slime_king) return true;
  const hideFlag = HIDE_WHEN_FLAG[obj.id];
  if (hideFlag && flags[hideFlag]) return true;
  if (obj.interact?.startsWith(OPEN_CHEST_PREFIX) && flags[obj.interact]) return true;
  if (flags.starter && obj.id.startsWith("st_")) {
    const chosen = chosenStarter(flags);
    // Existing saves have no recorded choice. Keep their established Grove layout.
    if (!chosen) return true;
    const interaction = obj.interact ? SPECIAL_INTERACTIONS[obj.interact] : undefined;
    return interaction?.kind === "starter" && interaction.speciesId === chosen;
  }
  return false;
}

export function isObjectSolidAt(obj: MapObj, flags: Record<string, boolean>, x: number, y: number): boolean {
  if (!obj.solid || objectHidden(obj, flags)) return false;
  if (obj.collision) return obj.collision.some((box) => x >= obj.x + box.x && x < obj.x + box.x + box.w && y >= obj.y + box.y && y < obj.y + box.y + box.h);
  const fy = obj.y + obj.h - obj.foot;
  return x >= obj.x && x < obj.x + obj.w && y >= fy && y < obj.y + obj.h;
}

export function visibleObjects(objects: MapObj[], flags: Record<string, boolean>): MapObj[] {
  return objects.filter((o) => !objectHidden(o, flags));
}
