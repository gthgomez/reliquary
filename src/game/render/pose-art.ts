import { clipFrames, frameSurface } from "./pose-cells.ts";
import { resolveAnimationProfile } from "./technique-animation-profiles.ts";
import { studies } from "./pose-art.generated.ts";
import { PORTRAITS, type PortraitKey } from "../portraits.ts";

type Frame = readonly [number, number, number]; // left, top, duration in milliseconds
export type Atlas = {
  size: readonly [number, number];
  cell: readonly [number, number];
  clips: Readonly<Record<string, readonly Frame[]>>;
  extents?: Readonly<Record<string, readonly [number, number, number, number]>>;
};

type Images = Readonly<Record<string, HTMLImageElement>>;
const urls = new WeakMap<HTMLCanvasElement, string>();

export function registerPoseImages(add: (key: string, url: string) => void): void {
  for (const id of Object.keys(studies)) add("pose_" + id, "/game/poses/" + id + ".webp");
}

/** Resolve alternate placements through the same identity as dialogue. */
const cast = new Map<string, string>();
const portraits = new Map<string, string>();
for (const [key, spec] of Object.entries(PORTRAITS) as [PortraitKey, { npcIds: readonly string[] }][]) {
  const lead = spec.npcIds[0];
  if (!lead) continue;
  for (const id of spec.npcIds) cast.set(id, lead);
  portraits.set(key, lead);
}
portraits.set("tallow", "tallow");

export function lookFor(id: string): string {
  return cast.get(id) ?? id;
}

/** Keep the backing wash and the cel on a single readiness check. */
export function registeredAtlas(source: HTMLImageElement | undefined, sheet: string): Atlas | undefined {
  const atlas = studies[sheet];
  return source && atlas && source.naturalWidth === atlas.size[0] && source.naturalHeight === atlas.size[1]
    ? atlas : undefined;
}

/** The exact same registered pixels feed the actor and its occlusion mask.
 * Cache only touched cells. Releasing the decoded atlas releases its crops. */
export function poseFrame(images: Images, sheet: string, state: string, index = 0,
  lifetime: "retained" | "frame" = "retained"): HTMLCanvasElement | undefined {
  const source = images["pose_" + sheet];
  const atlas = registeredAtlas(source, sheet);
  if (!source || !atlas) return;
  const frame = atlas.clips[state]?.[index];
  if (!frame) return;
  const [x, y] = frame;
  const [w, h] = atlas.cell;
  const key = y * source.naturalWidth + x;
  if (lifetime === "frame") return frameSurface(source, key, x, y, w, h);
  const cache = clipFrames(source, sheet, state);
  const found = cache.get(key);
  if (found) return found;
  const canvas = source.ownerDocument.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(source, x, y, w, h, 0, 0, w, h);
  cache.set(key, canvas);
  return canvas;
}

export function poseUrl(cell?: HTMLCanvasElement): string | undefined {
  if (!cell) return;
  const cached = urls.get(cell);
  if (cached) return cached;
  const url = cell.toDataURL();
  urls.set(cell, url);
  return url;
}

export function portraitLook(images: Images, key: string): string | undefined {
  const id = portraits.get(key);
  return id && poseUrl(poseFrame(images, "cameos", id));
}

type Collection = "battle" | "likeness" | "folio" | "field";
const volumes = new Map<string, string>();
for (const [sheet, data] of Object.entries(studies)) {
  const series = sheet.split("_")[0];
  for (const id of Object.keys(data.clips)) {
    const key = series + "/" + id;
    if (volumes.has(key)) throw new Error("Duplicate illustration " + key);
    volumes.set(key, sheet);
  }
}

function volume(series: Collection, species: string): string | undefined {
  return volumes.get(series + "/" + species);
}

export function familyKeys(series: Collection, ids: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const id of ids) {
    const sheet = volume(series, id);
    if (sheet) keys.add("pose_" + sheet);
  }
  return [...keys];
}

export function creatureUrl(images: Images, id: string, detail: boolean): string | undefined {
  const sheet = volume(detail ? "folio" : "likeness", id);
  if (sheet) return poseUrl(poseFrame(images, sheet, id));
}

export function poseAt(clip: readonly Frame[], ms: number, count = clip.length): number {
  let period = 0;
  for (let i = 0; i < count; ++i) period += clip[i]![2];
  let cursor = ms % period;
  for (let i = 0; i < count; ++i) {
    cursor -= clip[i]![2];
    if (cursor < 0) return i;
  }
  return 0;
}

/** Townsfolk share a planted stance. Phase their hand-drawn blinks separately. */
export function townPose(images: Images, actorId: string, time: number, reduced: boolean) {
  const name = lookFor(actorId);
  const clip = studies.township?.clips[name];
  if (!clip) return;
  const phase = clip[0]![0] * 11 + clip[0]![1] * 5;
  return poseFrame(images, "township", name, reduced ? 0 : poseAt(clip, time + phase));
}

export function fieldCreature(images: Images, id: string, stone: boolean, time: number, reduced: boolean,
  approach?: { id: string; distance: number },
) {
  const sheet = stone ? "grovekin" : volume("field", id);
  if (!sheet) return;
  const clip = studies[sheet]?.clips[id];
  if (!clip) return;
  // At a survey site the animal responds to footfalls. The pose is
  // reversible on the same steps. Only Observe can record a sighting.
  if (!reduced && approach) {
    const reaction = studies[sheet]?.clips[approach.id];
    const distance = Math.max(1, Math.round(approach.distance));
    if (reaction && distance <= reaction.length) {
      return poseFrame(images, sheet, approach.id, reaction.length - distance);
    }
  }
  const offset = id === "mirewhelp" ? 1450 : id === "briarling" ? 787 : 0;
  const i = reduced ? 0 : poseAt(clip, time + offset);
  return poseFrame(images, sheet, id, i);
}

/** Wind-up and release follow the existing effect clock, including fast battles.
 * No timers, combat callbacks, RNG, input handling or saves belong to the art. */
export function actionPose(skillId: string, elapsed: number): number | undefined {
  const move = resolveAnimationProfile(skillId);
  if (move?.kind !== "technique") return;
  const { timing, kind } = move.profile;
  if (elapsed < timing.releaseMs) return 2;
  if (elapsed < timing.recoveryStartMs) return kind === "heal" || kind === "ward" ? 1 : 3;
  if (elapsed < timing.endMs) return 1;
  return 0;
}

export function battleCreature(images: Images, id: string, ms: number, strike: number | undefined, reduced: boolean) {
  const sheet = volume("battle", id);
  if (!sheet) return;
  const data = studies[sheet]!;
  const clip = data.clips[id];
  const box = data.extents?.[id];
  if (!clip || !box) return;
  const index = reduced ? 0 : strike ?? poseAt(clip, ms, 2);
  const source = poseFrame(images, sheet, id, index);
  if (!source) return;
  const [x, y, w, h] = box;
  return { source, bounds: { x: x/source.width, y: y/source.height, w: w/source.width, h: h/source.height } };
}
