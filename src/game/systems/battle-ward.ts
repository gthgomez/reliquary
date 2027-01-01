import type { Beast } from "../types.ts";
import { applyStatus, clearStatus } from "./status.ts";

/** The incoming companion takes the remainder, including the switch turn.
 * A switch does not refresh Ward or displace any existing condition. */
export function sharedWardTurns(outgoing: Beast, incoming: Beast): number {
  return outgoing.uid !== incoming.uid && outgoing.hp > 0 && incoming.hp > 0 &&
    outgoing.status === "ward" && outgoing.statusTurns > 0 && incoming.status === null
    ? outgoing.statusTurns : 0;
}

export function passWard(outgoing: Beast, incoming: Beast): number {
  const turns = sharedWardTurns(outgoing, incoming);
  if (turns) {
    clearStatus(outgoing);
    applyStatus(incoming, "ward", turns);
  }
  return turns;
}
