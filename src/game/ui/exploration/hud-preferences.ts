import { CLASSIC_TOUCH_KEY } from "../ui-chrome.ts";

export type ExplorationHudMode = "immersive" | "compact" | "classic";

export type ExplorationHudPreferences = Readonly<{
  mode: ExplorationHudMode;
  trackObjective: boolean;
  classicController: boolean;
}>;

export const EXPLORATION_HUD_KEY = "reliquary-exploration-hud";
export const DEFAULT_EXPLORATION_HUD: ExplorationHudPreferences = Object.freeze({
  mode: "immersive",
  trackObjective: false,
  classicController: false,
});

export const EXPLORATION_HUD_MODES = {
  immersive: { label: "Immersive", description: "Menu and brief location titles." },
  compact: { label: "Compact", description: "Keep the location and urgent companion health visible." },
  classic: { label: "Classic", description: "Keep the location, Crowns, and lead companion visible." },
} satisfies Record<ExplorationHudMode, { label: string; description: string }>;

function browserStorage(): Storage | undefined {
  try {
    return typeof window !== "undefined" ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function readExplorationHudPreferences(storage: Pick<Storage, "getItem"> | undefined = browserStorage()): ExplorationHudPreferences {
  let classicController = false;
  try {
    classicController = storage?.getItem(CLASSIC_TOUCH_KEY) === "1";
    const raw = storage?.getItem(EXPLORATION_HUD_KEY);
    if (!raw) return classicController ? { ...DEFAULT_EXPLORATION_HUD, classicController } : DEFAULT_EXPLORATION_HUD;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return { ...DEFAULT_EXPLORATION_HUD, classicController };
    const mode = "mode" in saved ? saved.mode : null;
    return {
      mode: mode === "compact" || mode === "classic" ? mode : "immersive",
      trackObjective: "trackObjective" in saved && saved.trackObjective === true,
      classicController,
    };
  } catch {
    return classicController ? { ...DEFAULT_EXPLORATION_HUD, classicController } : DEFAULT_EXPLORATION_HUD;
  }
}

let preferences: ExplorationHudPreferences | undefined;
const listeners = new Set<() => void>();

export function getExplorationHudPreferences(): ExplorationHudPreferences {
  return preferences ??= readExplorationHudPreferences();
}

export function subscribeExplorationHudPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setExplorationHudPreferences(next: ExplorationHudPreferences): void {
  const current = getExplorationHudPreferences();
  if (next.mode === current.mode && next.trackObjective === current.trackObjective &&
      next.classicController === current.classicController) return;
  preferences = next;
  try {
    const storage = browserStorage();
    if (next.mode !== current.mode || next.trackObjective !== current.trackObjective) {
      storage?.setItem(EXPLORATION_HUD_KEY, JSON.stringify({ mode: next.mode, trackObjective: next.trackObjective }));
    }
    if (next.classicController !== current.classicController) {
      if (next.classicController) storage?.setItem(CLASSIC_TOUCH_KEY, "1");
      else storage?.removeItem(CLASSIC_TOUCH_KEY);
    }
  } catch { /* Keep the session preference when storage is unavailable. */ }
  for (const listener of listeners) listener();
}
