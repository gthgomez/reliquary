import { studyWalk } from "./study-walk.ts";
declare const __RELIQUARY_BROWSER_TEST__: boolean;
import { studies } from "./pose-art.generated.ts";
import { lookFor, poseAt, poseFrame, poseUrl } from "./pose-art.ts";
import type { MapDef } from "../types.ts";

type Images = Readonly<Record<string, HTMLImageElement>>;
const player = "rowanJ";
const residents = new Map([["maren", "elderMaren"], ["cael", "wardenCael"]]);

/** Resolve by the named role, never a reused NPC sprite or display name. */
export function fieldCastKeys(map: MapDef): string[] {
  const keys = new Set(["pose_" + player]);
  for (const npc of map.npcs) {
    const id = residents.get(lookFor(npc.id));
    if (id) keys.add("pose_" + id);
  }
  return [...keys];
}

export function fieldPortrait(images: Images, key: string) {
  return poseUrl(poseFrame(images, "castFaces", key));
}

export function fieldStride(progress: number, leadFoot: 1 | 3) {
  return ((leadFoot === 3 ? 1 : 0) + Math.min(1, Math.max(0, progress))) / 2 % 1;
}

/** Walking stays tied to displacement. Only secondary movement is decorative. */
export function playerPose(
  images: Images, direction: string, time: number, cycle: number | null,
  haste: boolean, reduced: boolean, reachMs?: number, lifetime: "retained" | "frame" = "retained",
) {
  const reaching = !reduced && reachMs !== undefined && reachMs >= 0 && reachMs < 800;
  const action = cycle !== null ? (haste ? "run" : "walk") : reaching ? "reach" : "idle";
  const key = action + "_" + direction;
  const clip = studies[player]?.clips[key];
  if (!clip) return;
  const frame = cycle !== null ? Math.round(cycle * clip.length) % clip.length
    : reduced ? 0 : poseAt(clip, reaching ? reachMs! : time);
  if (typeof __RELIQUARY_BROWSER_TEST__ !== "undefined" && __RELIQUARY_BROWSER_TEST__ &&
      action === "walk" && !reduced) {
    const cel = studyWalk(direction, frame);
    if (cel) return cel;
  }
  return poseFrame(images, player, key, frame, lifetime);
}

/** Face the visitor for a single greeting, then hold the same orientation.
 * Presentation only. The animation cannot advance a dialogue or change a flag. */
export function residentPose(
  images: Images, actorId: string, time: number, reduced: boolean,
  dx: number, dy: number, speakingMs?: number,
) {
  const sheet = residents.get(lookFor(actorId));
  if (!sheet) return;
  const talking = speakingMs !== undefined;
  const greeting = talking && !reduced && speakingMs >= 0 && speakingMs < 1000;
  const facing = !talking ? "down" : dy < 0 ? "up" : dx < 0 ? "west" : dx > 0 ? "east" : "down";
  const key = (greeting ? "greet_" : "idle_") + facing;
  const clip = studies[sheet]?.clips[key];
  if (!clip) return;
  const elapsed = greeting ? speakingMs : talking ? Math.max(0, speakingMs - 1000) : time;
  return poseFrame(images, sheet, key, reduced ? 0 : poseAt(clip, elapsed));
}
