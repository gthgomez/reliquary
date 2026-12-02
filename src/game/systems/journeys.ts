import {
  LEGACY_SAVE_BACKUP,
  LEGACY_SAVE_KEY,
  LEGACY_V1_BACKUP,
  LEGACY_V1_KEY,
  SAVE_BACKUP,
  SAVE_FORWARD_KEY,
  SAVE_KEY,
  type SaveStorage,
  findArchivedSave,
  findNewerSave,
  loadSave,
} from "../save.ts";
import { MAPS } from "../maps.ts";

export const JOURNEY_SLOT_IDS = ["main", "journey-2", "journey-3"] as const;
export type JourneySlotId = (typeof JOURNEY_SLOT_IDS)[number];
const JOURNEY_KEYS = [SAVE_KEY, SAVE_BACKUP, SAVE_FORWARD_KEY, LEGACY_SAVE_KEY, LEGACY_SAVE_BACKUP, LEGACY_V1_KEY, LEGACY_V1_BACKUP] as const;
const NAME_DRAFT_KEY = /^reliquary\.name-draft\.[a-z0-9-]+$/;

export function isJourneySlotId(value: string): value is JourneySlotId {
  return (JOURNEY_SLOT_IDS as readonly string[]).includes(value);
}

/** Map the save engine's existing key names into one isolated journey namespace. */
export function journeyStorageKey(slotId: JourneySlotId, key: string): string {
  if (!isJourneySlotId(slotId)) throw new Error("Unknown journey slot");
  if (!(JOURNEY_KEYS as readonly string[]).includes(key) && !NAME_DRAFT_KEY.test(key)) {
    throw new Error("Unsupported journey storage key");
  }
  // The existing unprefixed save remains the user's main journey in place.
  // This keeps old saves available without copying them into a second keyspace.
  return slotId === "main" ? key : `reliquary.journey.${slotId}.${key.replace(/^reliquary\./, "")}`;
}

/** Storage adapter accepted by the existing save reader/writer. */
export function journeySlotStorage(base: SaveStorage, slotId: JourneySlotId): SaveStorage {
  if (!isJourneySlotId(slotId)) throw new Error("Unknown journey slot");
  return {
    getItem: (key) => base.getItem(journeyStorageKey(slotId, key)),
    setItem: (key, value) => base.setItem(journeyStorageKey(slotId, key), value),
    removeItem: (key) => base.removeItem(journeyStorageKey(slotId, key)),
  };
}

export interface JourneySlotSummary {
  id: JourneySlotId;
  label: string;
  state: "empty" | "occupied" | "unreadable" | "forward" | "locked";
  playerName?: string;
  mapName?: string;
  playTime?: number;
  partyNames?: string[];
  newerSave?: boolean;
  archivedSave?: boolean;
}

/** Read each slot without mutating it; optional locked IDs come from the shell's writer-session state. */
export function listJourneySlots(source: SaveStorage, lockedIds: readonly JourneySlotId[] = []): JourneySlotSummary[] {
  return JOURNEY_SLOT_IDS.map((id, index) => {
    const storage = journeySlotStorage(source, id);
    const label = index === 0 ? "Main journey" : `Journey ${index + 1}`;
    if (lockedIds.includes(id)) return { id, label, state: "locked" };
    let hasRecord = false;
    for (const key of JOURNEY_KEYS) {
      try { if (storage.getItem(key) !== null) { hasRecord = true; break; } } catch { hasRecord = true; break; }
    }
    if (!hasRecord) return { id, label, state: "empty" };
    const save = loadSave(storage);
    const newerSave = findNewerSave(storage) !== null;
    const archivedSave = findArchivedSave(storage) !== null;
    if (!save) return { id, label, state: newerSave ? "forward" : "unreadable", newerSave, archivedSave };
    return {
      id, label, state: "occupied", playerName: save.playerName,
      mapName: MAPS[save.mapId]?.name ?? save.mapId,
      playTime: save.playTime, newerSave, archivedSave,
      partyNames: save.party.map((beast) => beast.nickname),
    };
  });
}
