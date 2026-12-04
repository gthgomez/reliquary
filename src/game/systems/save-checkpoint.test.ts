import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBeast } from "../content.ts";
import { parseSave, SAVE_BACKUP, SAVE_FORWARD_KEY, SAVE_KEY, SAVE_VERSION, WORLD_REVISION, writeSave, type SaveStorage } from "../save.ts";
import { createChronicleState } from "./chronicle.ts";
import { currentMatchupToken, emptyCombatResearch, type CombatResearchV1 } from "./combat-knowledge.ts";
import {
  buildRecoveryExport,
  commitFinalizedCheckpoint,
  continueCheckpointSessionOnly,
  prepareFinalizedCheckpoint,
} from "./save-checkpoint.ts";
import type { GameSave } from "../types.ts";

class MemoryStorage implements SaveStorage {
  data = new Map<string, string>();
  failSetOn: string | null = null;
  silentDropOn: string | null = null;
  throwGetOn: string | null = null;

  getItem(key: string): string | null {
    if (this.throwGetOn === key) throw new Error(`read fail on ${key}`);
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failSetOn === key) throw new Error(`write fail on ${key}`);
    if (this.silentDropOn === key) return;
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function makeSampleSave(gold = 180): GameSave {
  const b = makeBeast("emberkit", 6, { random: () => 0.5 });
  const tok = currentMatchupToken("briarling", "flare", "ember")!;
  const combatResearch: CombatResearchV1 = {
    schema: 1,
    matchups: [{
      defender: "briarling",
      technique: "flare",
      affinity: "ember",
      revision: tok,
      n: 7,
      d: 4,
    }],
    reactions: [],
  };
  return {
    version: SAVE_VERSION,
    worldRevision: WORLD_REVISION,
    playerName: "Rowan",
    mapId: "elderhall",
    x: 12,
    y: 14,
    dir: 0,
    gold,
    playTime: 100,
    party: [b],
    box: [],
    inventory: { tonic: 2 },
    flags: {},
    seen: { emberkit: true, briarling: true },
    caught: { emberkit: true },
    chronicle: createChronicleState(),
    combatResearch,
  };
}

test("SV-03 writeSave primary readback failure leaves backup and legacy slots intact", () => {
  const store = new MemoryStorage();
  const s1 = makeSampleSave(100);
  const s2 = makeSampleSave(200);
  assert.equal(writeSave(s1, store), true);
  assert.equal(writeSave(s2, store), true);
  const backupBefore = store.data.get(SAVE_BACKUP);
  const primaryBefore = store.data.get(SAVE_KEY);

  // Silent drop on SAVE_KEY -> readback mismatch -> return false without rotating SAVE_BACKUP
  store.silentDropOn = SAVE_KEY;
  assert.equal(writeSave(makeSampleSave(300), store), false);
  assert.equal(store.data.get(SAVE_BACKUP), backupBefore);
  assert.equal(store.data.get(SAVE_KEY), primaryBefore);

  // Readback throw after write -> return false without touching backup
  store.silentDropOn = null;
  let gets = 0;
  const throwingReadback: SaveStorage = {
    getItem(k) {
      if (k === SAVE_KEY && ++gets > 1) throw new Error("readback fail");
      return store.getItem(k);
    },
    setItem: (k, v) => store.setItem(k, v),
    removeItem: (k) => store.removeItem(k),
  };
  assert.equal(writeSave(makeSampleSave(400), throwingReadback), false);
  assert.equal(store.data.get(SAVE_BACKUP), backupBefore);
});

test("SV-03 FinalizedCheckpoint freezes bytes, detects conflicts, and handles read-only without storage calls", () => {
  const store = new MemoryStorage();
  assert.equal(writeSave(makeSampleSave(150), store), true);
  const next = makeSampleSave(250);
  const cp = prepareFinalizedCheckpoint({
    battleId: "b-1",
    outcome: "victory",
    nextSave: next,
    predecessorRaw: store.getItem(SAVE_KEY),
  });

  // Read-only tab makes ZERO storage calls
  const calls: string[] = [];
  const spyStorage: SaveStorage = {
    getItem(k) { calls.push(`get:${k}`); return store.getItem(k); },
    setItem(k, v) { calls.push(`set:${k}`); store.setItem(k, v); },
    removeItem(k) { calls.push(`rm:${k}`); store.removeItem(k); },
  };
  const roRes = commitFinalizedCheckpoint(cp, { writeAllowed: false, storage: spyStorage });
  assert.equal(roRes.ok, false);
  assert.equal(roRes.state, "read-only");
  assert.deepEqual(calls, []);

  // Failed write preserves exact frozen payload for Retry without mutation
  store.failSetOn = SAVE_KEY;
  const failRes = commitFinalizedCheckpoint(cp, { writeAllowed: true, storage: store });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.state, "failed");

  // Retry succeeds cleanly with identical nextRaw
  store.failSetOn = null;
  const okRes = commitFinalizedCheckpoint(cp, { writeAllowed: true, storage: store });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.state, "verified");
  assert.equal(store.data.get(SAVE_KEY), cp.nextRaw);

  const backup = store.getItem(SAVE_BACKUP);
  assert.equal(commitFinalizedCheckpoint(cp, { writeAllowed: true, storage: store }).ok, true);
  assert.equal(store.getItem(SAVE_BACKUP), backup);

  // Stale session conflict detection: external journey wrote SAVE_KEY
  const staleCp = prepareFinalizedCheckpoint({
    battleId: "b-2",
    outcome: "victory",
    nextSave: makeSampleSave(260),
    predecessorRaw: store.getItem(SAVE_KEY),
  });
  store.data.set(SAVE_KEY, JSON.stringify(makeSampleSave(999)));
  const conflictRes = commitFinalizedCheckpoint(staleCp, { writeAllowed: true, storage: store });
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.state, "conflict");

  // Export artifact preserves "Unsaved session" metadata
  continueCheckpointSessionOnly(staleCp);
  assert.equal(staleCp.state, "session-only");
  const exported = buildRecoveryExport(staleCp, "Rowan", { unsavedSession: true });
  assert.ok(exported);
  assert.equal(exported.label, "Unsaved session");
  assert.equal(parseSave(exported.text)?.gold, 260);
});

test("SV-01 v12 preserves combatResearch and rejects malformed research cleanly", () => {
  const store = new MemoryStorage();
  const s = makeSampleSave(180);
  assert.equal(writeSave(s, store), true);
  const reloaded = parseSave(store.getItem(SAVE_KEY)!);
  assert.ok(reloaded);
  assert.equal(reloaded.version, 12);
  assert.deepEqual(reloaded.combatResearch, s.combatResearch);

  // Malformed v12 research rejected without altering stored save
  const bad = { ...s, combatResearch: { schema: 2, matchups: [], reactions: [] } };
  assert.equal(parseSave(JSON.stringify(bad)), null);

  // Legacy v11 migrates with empty combatResearch (no backfilled species)
  const v11 = { ...makeSampleSave(180), version: 11 };
  delete (v11 as Record<string, unknown>).combatResearch;
  const migrated = parseSave(JSON.stringify(v11));
  assert.ok(migrated);
  assert.equal(migrated.version, 12);
  assert.deepEqual(migrated.combatResearch, emptyCombatResearch());

  // Unused forward symbol check
  assert.ok(SAVE_FORWARD_KEY);
});
