import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { currentStats } from "../../content.ts";
import { SAVE_RESUMED_MESSAGE } from "../../save.ts";
import { getChronicleAchievements, type ChronicleAchievement } from "../../systems/chronicle.ts";
import { objectivePreview } from "../../systems/objective.ts";
import type { LocationArrival, Snapshot } from "../../types.ts";
import type { PwaStatus } from "../../../pwa/register.ts";
import { companionHealthCondition, type CompanionHealthCondition } from "./companion-health.ts";

const REVISIT_DELAY_MS = 10_000;
const ARRIVAL_MS = 3_000;
type HealthEpisode = { uid: string; nickname: string; condition: CompanionHealthCondition };
type Notice = { remainingMs: number; started?: boolean } & (
  | { kind: "arrival" | "discovery"; arrival: LocationArrival }
  | { kind: "health"; episodes: HealthEpisode[] }
  | { kind: "achievement"; achievements: ChronicleAchievement[] }
  | { kind: "objective" }
  | { kind: "activity" | "offline"; message: string }
);
type NoticeState = {
  objective: Snapshot["objective"];
  chronicle: Snapshot["chronicle"];
  achievementIds: ReadonlySet<string>;
  health: Map<string, CompanionHealthCondition>;
  arrivalSequence?: number;
  discoverySequence: number;
  arrivalsShown: Map<string, number>;
  pwa: PwaStatus;
  toast: Snapshot["toast"];
  pending: Notice[];
};

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function documentVisible() {
  return document.visibilityState !== "hidden";
}

function initialize(snap: Snapshot, pwa: PwaStatus): NoticeState {
  return {
    objective: snap.objective,
    chronicle: snap.chronicle,
    achievementIds: new Set(getChronicleAchievements(snap.chronicle).map(({ id }) => id)),
    health: new Map(),
    discoverySequence: 0,
    arrivalsShown: new Map(),
    pwa,
    toast: snap.toast,
    pending: [],
  };
}

function remove(state: NoticeState, notice: Notice | undefined) {
  if (notice) state.pending = state.pending.filter((candidate) => candidate !== notice);
}

function collectHealth(state: NoticeState, snap: Snapshot) {
  const injured = new Map<string, HealthEpisode>();
  for (const beast of snap.party) {
    const condition = companionHealthCondition(beast.hp, currentStats(beast).hp);
    if (condition) injured.set(beast.uid, { uid: beast.uid, nickname: beast.nickname, condition });
  }
  const newEpisodes = [...injured.values()].filter(({ uid, condition }) => state.health.get(uid) !== condition);
  state.health = new Map([...injured.values()].map(({ uid, condition }) => [uid, condition]));

  const previous = state.pending.find((notice) => notice.kind === "health");
  const unresolved = previous?.episodes.filter(({ uid, condition }) => injured.get(uid)?.condition === condition) ?? [];
  if (!newEpisodes.length && unresolved.length === (previous?.episodes.length ?? 0)) return;
  remove(state, previous);
  const episodes = [...unresolved, ...newEpisodes];
  if (episodes.length) state.pending.push({ kind: "health", episodes, remainingMs: 4_000 });
}

function collectProgress(state: NoticeState, snap: Snapshot, pwa: PwaStatus) {
  if (state.chronicle !== snap.chronicle) {
    const achievements = getChronicleAchievements(snap.chronicle);
    const unlocked = achievements.filter(({ id }) => !state.achievementIds.has(id));
    if (unlocked.length) {
      const previous = state.pending.find((notice) => notice.kind === "achievement");
      remove(state, previous);
      state.pending.push({ kind: "achievement", achievements: [...previous?.achievements ?? [], ...unlocked], remainingMs: 3_600 });
    }
    state.achievementIds = new Set(achievements.map(({ id }) => id));
    state.chronicle = snap.chronicle;
  }
  if (state.objective !== snap.objective) {
    remove(state, state.pending.find((notice) => notice.kind === "objective"));
    state.pending.push({ kind: "objective", remainingMs: 3_600 });
    state.objective = snap.objective;
  }
  if (state.pwa !== pwa) {
    remove(state, state.pending.find((notice) => notice.kind === "offline"));
    if (state.pwa === "downloading" && pwa === "ready") {
      state.pending.push({ kind: "offline", message: "Available offline", remainingMs: 3_000 });
    }
    state.pwa = pwa;
  }
}

function collectLocations(state: NoticeState, snap: Snapshot, eligible: boolean, mapId: string) {
  const arrival = snap.locationArrival;
  const previous = state.pending.find((notice) => notice.kind === "arrival");
  if (previous && "arrival" in previous &&
    (previous.arrival.mapId !== mapId || (!eligible && (!previous.arrival.initial || previous.started)))) {
    remove(state, previous);
  }
  if (arrival && state.arrivalSequence !== arrival.sequence) {
    state.arrivalSequence = arrival.sequence;
    remove(state, previous);
    const lastShown = state.arrivalsShown.get(arrival.mapId);
    const repeat = lastShown !== undefined && performance.now() - lastShown < REVISIT_DELAY_MS;
    if (arrival.mapId === mapId && (arrival.initial || (eligible && !repeat))) {
      // Returning while an earlier discovery is queued turns that receipt
      // into this visit's title. Give it the usual reading time only once.
      const pending = state.pending.find((notice) => notice.kind === "discovery" && notice.arrival.mapId === mapId);
      if (pending) pending.remainingMs = Math.max(ARRIVAL_MS, pending.remainingMs);
      else state.pending.push({ kind: "arrival", arrival, remainingMs: ARRIVAL_MS });
    }
  }
  for (const discovery of snap.locationDiscoveries) {
    if (discovery.sequence <= state.discoverySequence) continue;
    const ordinary = state.pending.find((notice) => notice.kind === "arrival" && notice.arrival.mapId === discovery.mapId);
    remove(state, ordinary);
    state.pending.push({ kind: "discovery", arrival: discovery, remainingMs: 4_200 });
    state.discoverySequence = discovery.sequence;
  }
}

function collectActivity(state: NoticeState, snap: Snapshot, eligible: boolean) {
  const changed = state.toast !== snap.toast;
  state.toast = snap.toast;
  if (!eligible || (changed && snap.toast)) {
    remove(state, state.pending.find((notice) => notice.kind === "activity"));
  }
  if (eligible && changed && snap.toast && snap.toast !== SAVE_RESUMED_MESSAGE) {
    state.pending.push({ kind: "activity", message: snap.toast, remainingMs: 2_200 });
  }
}

function nextNotice(state: NoticeState, showHealth: boolean, mapId: string) {
  // One slot for each routine kind, one bounded batch for the finite achievement
  // roster, and one receipt per authored location. Battle and menus own their own feedback.
  const priorities: Notice["kind"][] = ["activity", "discovery", "arrival", "health", "achievement", "objective", "offline"];
  for (const kind of priorities) {
    if (kind === "health" && !showHealth) continue;
    const next = state.pending.find((notice) => notice.kind === kind &&
      (notice.kind !== "discovery" || notice.arrival.mapId === mapId));
    if (next) return next;
  }
  // Save recovery can release several discoveries at once. Give the current
  // place its title first, then acknowledge earlier visits in the Chronicle.
  return state.pending.find((notice) => notice.kind === "discovery");
}

// A save or arrival can delay an objective until the player is on another map.
// Keep the queue timer, but resolve the direction only when displaying it.
export function objectiveNotice(objective: Snapshot["objective"], flags: Snapshot["flags"], mapId: string) {
  const preview = objective && objectivePreview(flags, mapId);
  return preview ? `Objective updated. ${preview}.` : "Objective completed.";
}

type TextNotice = Exclude<Notice, { arrival: LocationArrival } | { kind: "objective" }> | { kind: "objective"; message: string };

export function noticeMessage(notice: TextNotice): string {
  if (notice.kind === "achievement") {
    if (notice.achievements.length === 1) return `Chronicle unlocked ${notice.achievements[0]!.title}.`;
    // Name a short batch so a simultaneous research distinction cannot hide
    // the authored quest milestone. Keep a bounded generic summary for large
    // historical batches.
    if (notice.achievements.length <= 3) {
      return notice.achievements.map(({ title }) => `Chronicle unlocked ${title}.`).join(" ");
    }
    return `${notice.achievements.length} Chronicle achievements unlocked.`;
  }
  if (notice.kind === "health") {
    if (notice.episodes.length === 1) {
      const { nickname, condition } = notice.episodes[0]!;
      return condition === "fainted" ? `${nickname} has fainted.` : `${nickname} is low on HP.`;
    }
    const fainted = notice.episodes.filter(({ condition }) => condition === "fainted").length;
    const critical = notice.episodes.length - fainted;
    return [fainted ? `${fainted} ${fainted === 1 ? "companion has" : "companions have"} fainted.` : "",
      critical ? `${critical} ${critical === 1 ? "companion is" : "companions are"} low on HP.` : ""].filter(Boolean).join(" ");
  }
  return notice.message;
}

/** Only summarize information also available from the party, Chronicle
 * or objective. Never replace an activity receipt or a save warning. */
export function briefMessage(notice: TextNotice): string | undefined {
  if (notice.kind === "achievement") {
    const count = notice.achievements.length;
    return count === 1 ? "Chronicle updated" : `${count} achievements unlocked`;
  }
  if (notice.kind === "health") {
    const fainted = notice.episodes.filter(({ condition }) => condition === "fainted").length;
    const low = notice.episodes.length - fainted;
    return [fainted && `${fainted} fainted`, low && `${low} low on HP`].filter(Boolean).join(" · ");
  }
  if (notice.kind === "objective" && notice.message.startsWith("Objective updated.")) return "Objective updated";
}

export function useExplorationNotice(snap: Snapshot, mapId: string, pwa: PwaStatus, playable: boolean, showHealth: boolean) {
  const visible = useSyncExternalStore(subscribeVisibility, documentVisible, () => true);
  const eligible = playable && visible;
  const state = useRef<NoticeState | null>(null);
  const [selected, setSelected] = useState<Notice>();

  useLayoutEffect(() => {
    if (snap.mode === "title" || snap.mode === "boot") {
      state.current = null;
      setSelected(undefined);
      return;
    }
    const arrival = snap.locationArrival;
    const starting = arrival?.initial && state.current?.arrivalSequence !== arrival.sequence;
    const current = starting || !state.current ? initialize(snap, pwa) : state.current;
    state.current = current;
    collectHealth(current, snap);
    collectProgress(current, snap, pwa);
    collectLocations(current, snap, eligible, mapId);
    collectActivity(current, snap, eligible);
    setSelected(eligible ? nextNotice(current, showHealth, mapId) : undefined);
  }, [snap, mapId, pwa, eligible, showHealth]);

  useLayoutEffect(() => {
    const current = state.current;
    if (!eligible || !selected || !current) return;
    const startedAt = performance.now();
    selected.started = true;
    if ("arrival" in selected && selected.arrival.mapId === mapId) {
      current.arrivalsShown.set(selected.arrival.mapId, startedAt);
    }
    const expire = window.setTimeout(() => {
      remove(current, selected);
      setSelected(nextNotice(current, showHealth, mapId));
    }, selected.remainingMs);
    return () => {
      window.clearTimeout(expire);
      selected.remainingMs = Math.max(0, selected.remainingMs - (performance.now() - startedAt));
    };
  }, [selected, eligible, showHealth, mapId]);

  if (!eligible || (!showHealth && selected?.kind === "health")) return undefined;
  if (selected?.kind === "objective") {
    return { ...selected, message: objectiveNotice(snap.objective, snap.flags, mapId) };
  }
  return selected;
}
