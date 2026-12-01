import {
  cloneSave,
  SAVE_KEY,
  serializeSave,
  writeSave,
  type SaveStorage,
} from "../save.ts";
import type { GameSave } from "../types.ts";

export type FinalizedCheckpointOutcome = "victory" | "bound" | "fled" | "defeat";

export type FinalizedCheckpointState =
  | "pending"
  | "verified"
  | "failed"
  | "read-only"
  | "conflict"
  | "session-only";

export interface FinalizedCheckpoint {
  readonly battleId: string;
  readonly outcome: FinalizedCheckpointOutcome;
  readonly predecessorRaw: string | null;
  readonly nextSave: Readonly<GameSave>;
  readonly nextRaw: string;
  state: FinalizedCheckpointState;
  published: boolean;
}

export interface CheckpointCommitResult {
  readonly ok: boolean;
  readonly state: FinalizedCheckpointState;
}

function deepFreezeSave(save: GameSave): Readonly<GameSave> {
  const copy = cloneSave(save);
  Object.freeze(copy.party);
  Object.freeze(copy.box);
  Object.freeze(copy.inventory);
  Object.freeze(copy.flags);
  Object.freeze(copy.seen);
  Object.freeze(copy.caught);
  if (copy.combatResearch) {
    Object.freeze(copy.combatResearch.matchups);
    Object.freeze(copy.combatResearch.reactions);
    Object.freeze(copy.combatResearch);
  }
  return Object.freeze(copy);
}

function readPrimaryRaw(source: Pick<SaveStorage, "getItem"> | null | undefined): { ok: true; value: string | null } | { ok: false } {
  if (!source) return { ok: false };
  try {
    return { ok: true, value: source.getItem(SAVE_KEY) };
  } catch {
    return { ok: false };
  }
}

/**
 * Freeze one deterministic world settlement checkpoint per battle ID.
 * The serialized payload and predecessor snapshot remain fixed across retries
 * so storage recovery never re-runs rewards, Chronicle deltas, or RNG.
 */
export function prepareFinalizedCheckpoint(input: {
  battleId: string;
  outcome: FinalizedCheckpointOutcome;
  nextSave: GameSave;
  storage: Pick<SaveStorage, "getItem"> | null;
}): FinalizedCheckpoint {
  const nextRaw = serializeSave(input.nextSave);
  if (nextRaw === null) {
    throw new Error(`Invalid finalized checkpoint save for battle ${input.battleId} (${input.outcome})`);
  }
  const pred = readPrimaryRaw(input.storage);
  const frozenSave = deepFreezeSave(input.nextSave);
  return {
    battleId: input.battleId,
    outcome: input.outcome,
    predecessorRaw: pred.ok ? pred.value : null,
    nextSave: frozenSave,
    nextRaw,
    state: "pending",
    published: false,
  };
}

/**
 * Commit the frozen checkpoint under writer authorization.
 * - Read-only tabs make zero storage calls.
 * - Primary readback confirmation marks verified without duplicating backup rotation.
 * - Mismatched primary vs predecessor aborts cleanly as "conflict" so a stale session never overwrites a different journey.
 */
export function commitFinalizedCheckpoint(
  checkpoint: FinalizedCheckpoint,
  options: {
    writeAllowed: boolean;
    storage: SaveStorage | null;
  },
): CheckpointCommitResult {
  if (!options.writeAllowed) {
    checkpoint.state = "read-only";
    return { ok: false, state: "read-only" };
  }
  if (checkpoint.state === "verified") {
    return { ok: true, state: "verified" };
  }
  const { storage } = options;
  if (!storage) {
    checkpoint.state = "failed";
    return { ok: false, state: "failed" };
  }
  const before = readPrimaryRaw(storage);
  if (!before.ok) {
    checkpoint.state = "failed";
    return { ok: false, state: "failed" };
  }
  if (before.value === checkpoint.nextRaw) {
    checkpoint.state = "verified";
    return { ok: true, state: "verified" };
  }
  if (before.value !== checkpoint.predecessorRaw) {
    checkpoint.state = "conflict";
    return { ok: false, state: "conflict" };
  }
  const ok = writeSave(cloneSave(checkpoint.nextSave as GameSave), storage);
  if (ok) {
    checkpoint.state = "verified";
    return { ok: true, state: "verified" };
  }
  // Secondary check: if primary bytes actually landed despite backup/cleanup failure
  // or throwing after primary write, confirm verified without re-running settlement.
  const after = readPrimaryRaw(storage);
  if (after.ok && after.value === checkpoint.nextRaw) {
    checkpoint.state = "verified";
    return { ok: true, state: "verified" };
  }
  checkpoint.state = "failed";
  return { ok: false, state: "failed" };
}

/** Publish to live world at most once per battleId. */
export function claimCheckpointPublication(checkpoint: FinalizedCheckpoint): boolean {
  if (checkpoint.published) return false;
  checkpoint.published = true;
  return true;
}

export function continueCheckpointSessionOnly(checkpoint: FinalizedCheckpoint): void {
  if (checkpoint.state !== "verified") {
    checkpoint.state = "session-only";
  }
}

export interface RecoveryExportArtifact {
  readonly filename: string;
  readonly text: string;
  readonly label: string;
}

export function buildRecoveryExport(
  saveOrCheckpoint: FinalizedCheckpoint | GameSave,
  playerName: string,
  options?: { unsavedSession?: boolean },
): RecoveryExportArtifact | null {
  const isCheckpoint = "nextRaw" in saveOrCheckpoint;
  const text = isCheckpoint ? saveOrCheckpoint.nextRaw : serializeSave(saveOrCheckpoint);
  if (!text) return null;
  const slug = playerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wanderer";
  const unsaved = options?.unsavedSession ?? isCheckpoint;
  return {
    filename: unsaved ? `reliquary-${slug}-unsaved-session.json` : `reliquary-${slug}-recovery.json`,
    text,
    label: unsaved ? "Unsaved session" : "Recovery save",
  };
}
