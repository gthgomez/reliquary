import { BRAMBLE_ANIMATION } from "./bramble-art.ts";
import type { NpcAnimation } from "./npc-animation.ts";

/** Animation profiles are keyed by the same sprite identity as static art. */
export const NPC_ANIMATIONS: Readonly<Record<string, NpcAnimation>> = { bramble: BRAMBLE_ANIMATION };
