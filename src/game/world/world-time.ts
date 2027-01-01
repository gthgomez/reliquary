/** Persistent Hollowmere clock. One game minute is advanced only by committed actions. */
export const WORLD_MINUTES_PER_DAY = 24 * 60;
export const INITIAL_WORLD_MINUTES = 8 * 60;
export const WORLD_DAWN_MINUTE = 6 * 60;
export const WORLD_DUSK_MINUTE = 18 * 60;
export const WORLD_STEP_MINUTES = 5;

export type RestDestination = "dawn" | "dusk";
export type NightActivity = "quiet" | "lamps-lit" | "deep-night";

export function advanceWorldMinutes(worldMinutes: number, amount = WORLD_STEP_MINUTES): number {
  const current = Number.isFinite(worldMinutes) ? Math.max(0, Math.floor(worldMinutes)) : 0;
  const step = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  return Math.min(Number.MAX_SAFE_INTEGER, current + step);
}

/** Rest to the next requested threshold, preserving the absolute day count. */
export function restUntil(worldMinutes: number, destination: RestDestination): number {
  const current = Number.isFinite(worldMinutes) ? Math.max(0, Math.floor(worldMinutes)) : 0;
  const target = destination === "dawn" ? WORLD_DAWN_MINUTE : WORLD_DUSK_MINUTE;
  const withinDay = current % WORLD_MINUTES_PER_DAY;
  const delta =
    (target - withinDay + WORLD_MINUTES_PER_DAY) % WORLD_MINUTES_PER_DAY || WORLD_MINUTES_PER_DAY;
  return Math.min(Number.MAX_SAFE_INTEGER, current + delta);
}

export function worldMinuteOfDay(worldMinutes: number): number {
  const current = Number.isFinite(worldMinutes) ? Math.floor(worldMinutes) : 0;
  return ((current % WORLD_MINUTES_PER_DAY) + WORLD_MINUTES_PER_DAY) % WORLD_MINUTES_PER_DAY;
}

// The shower gathers and eases over twelve game minutes at each end.
// This is a reading of the world clock. It adds no state to a journey.
export function rainfall(minutes: number): number {
  const t = worldMinuteOfDay(minutes);
  return Math.max(0, Math.min(1, (t - 795) / 12, (915 - t) / 12));
}

export function isNight(worldMinutes: number): boolean {
  const minute = worldMinuteOfDay(worldMinutes);
  return minute >= WORLD_DUSK_MINUTE || minute < WORLD_DAWN_MINUTE;
}

export function worldClockLabel(worldMinutes: number): string {
  const minute = worldMinuteOfDay(worldMinutes);
  const hour24 = Math.floor(minute / 60);
  const hour = hour24 % 12 || 12;
  return `${hour}:${String(minute % 60).padStart(2, "0")} ${hour24 < 12 ? "AM" : "PM"}`;
}

export function elderhallNightActivity(worldMinutes: number): NightActivity {
  const minute = worldMinuteOfDay(worldMinutes);
  if (minute >= 22 * 60 || minute < 4 * 60) return "deep-night";
  return isNight(worldMinutes) ? "lamps-lit" : "quiet";
}

/** Ambient alpha for the village wash; the renderer adds local lantern glow above it. */
export function nightWashAlpha(worldMinutes: number): number {
  const minute = worldMinuteOfDay(worldMinutes);
  if (minute >= 22 * 60 || minute < 4 * 60) return 0.44;
  if (isNight(worldMinutes)) return 0.31;
  if (minute >= 17 * 60 || minute < 7 * 60) return 0.12;
  return 0;
}

export interface NightEncounter {
  species: "hollowowl" | "mothwisp";
  min: number;
  max: number;
  weight: number;
}

/** Rare, ecologically appropriate nocturnal wildlife on the village verge. */
export function elderhallNightEncounters(worldMinutes: number): NightEncounter[] {
  if (!isNight(worldMinutes)) return [];
  return [
    { species: "mothwisp", min: 3, max: 5, weight: 8 },
    { species: "hollowowl", min: 4, max: 6, weight: 1 },
  ];
}

export interface HollowmereDiscovery {
  id: "hollowmere_lantern";
  title: string;
  rumor: string;
  reward: { item: "relic_sigil"; count: 1 };
}

/** A discovery is committed by inspecting the marked lamp; approach alone does nothing. */
export function hollowmereLanternDiscovery(
  mapId: string,
  objectId: string,
  alreadyFound: boolean,
): HollowmereDiscovery | null {
  if (mapId !== "elderhall" || objectId !== "hollowmere_lantern" || alreadyFound) return null;
  return {
    id: "hollowmere_lantern",
    title: "The Warden's Lamp",
    rumor:
      "Tallow's old rumor was true: a lamp at Elderhall's verge marks the first watch of the Hollowmere wardens.",
    reward: { item: "relic_sigil", count: 1 },
  };
}
