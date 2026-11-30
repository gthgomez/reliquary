import type { MapNpc } from "../types.ts";

export function isNpcPresent(npc: MapNpc, flags: Record<string, boolean>): boolean {
  return (npc.requiredFlags?.every((flag) => flags[flag]) ?? true)
    && !(npc.excludedFlags?.some((flag) => flags[flag]) ?? false);
}
