import {
  serializeSave,
  writeSerializedSave,
  type SaveStorage,
  type SaveWriteHistory,
  type SerializedSave,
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
  readonly predecessorRaw: string | null | undefined;
  readonly nextRaw: SerializedSave | null;
  readonly writeHistory: SaveWriteHistory;
  state: FinalizedCheckpointState;
}

export interface CheckpointCommitResult {
  readonly ok: boolean;
  readonly state: FinalizedCheckpointState;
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
  predecessorRaw: string | null | undefined;
}): FinalizedCheckpoint {
  const nextRaw = serializeSave(input.nextSave);
  return {
    battleId: input.battleId,
    outcome: input.outcome,
    predecessorRaw: input.predecessorRaw,
    nextRaw,
    writeHistory: {},
    state: nextRaw === null ? "failed" : "pending",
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
    storage?: SaveStorage | null;
    history?: SaveWriteHistory;
  },
): CheckpointCommitResult {
  if (checkpoint.state === "verified") return { ok: true, state: "verified" };
  if (checkpoint.state === "session-only") return { ok: false, state: "session-only" };
  if (!options.writeAllowed) {
    checkpoint.state = "read-only";
    return { ok: false, state: "read-only" };
  }
  const { storage } = options;
  if (checkpoint.nextRaw === null || checkpoint.predecessorRaw === undefined) {
    checkpoint.state = "failed";
    return { ok: false, state: "failed" };
  }
  const result = writeSerializedSave(checkpoint.nextRaw, storage, checkpoint.predecessorRaw, options.history ?? checkpoint.writeHistory);
  checkpoint.state = result === "already-written" ? "verified" : result;
  return { ok: checkpoint.state === "verified", state: checkpoint.state };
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
