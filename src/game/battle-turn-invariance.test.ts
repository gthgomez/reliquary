import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, makeBeast, SKILLS } from "./content.ts";
import { ReliquaryGame } from "./engine.ts";
import { SAVE_KEY } from "./save.ts";
import type { BattleSession } from "./systems/battle-session.ts";
import type { BattleSpeed, Beast } from "./types.ts";

function encounter(speed: BattleSpeed, reducedMotion: boolean) {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const writes = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => writes.get(key) ?? null,
    setItem: (key: string, value: string) => writes.set(key, value),
    removeItem: (key: string) => writes.delete(key),
  } });
  try {
    let draws = 0;
    const fixed = () => 0.42;
    const game = new ReliquaryGame({ random: () => { draws++; return fixed(); } });
    const adapter = game as unknown as {
      beginWild(foe: Beast): void;
      battleSession: BattleSession;
      advanceBattlePresentation(ms: number): void;
      onMotionPreference(event: { matches: boolean }): void;
    };
    game.mode = "world";
    game.mapId = "briar_road";
    game.tx = 4;
    game.ty = 22;
    const lead = makeBeast("mothwisp", 28, { random: fixed });
    const foe = makeBeast("gutterrat", 16, { random: fixed });
    lead.uid = "invariance-lead";
    foe.uid = "invariance-foe";
    lead.skills = ["gust"];
    lead.status = "burn";
    lead.statusTurns = 3;
    game.party = [lead];
    game.setBattleSpeed(speed);
    adapter.onMotionPreference({ matches: reducedMotion });
    adapter.beginWild(foe);
    const session = adapter.battleSession;
    const entry = writes.get(SAVE_KEY);
    assert.ok(entry);
    game.chooseBattleCommand("Skill");
    game.chooseBattle(0);
    if (speed !== "instant") {
      assert.equal(game.party[0]!.mp, lead.mp);
      assert.equal(game.battle!.foes[0]!.hp, foe.hp);
      game.confirm();
      assert.equal(game.battle!.phase, "anim", "repeated confirm cannot start a second turn");
    }
    let frames = 0;
    const settle = () => {
      while (game.battle!.phase === "anim" && frames++ < 1200) adapter.advanceBattlePresentation(16);
      assert.notEqual(game.battle!.phase, "anim");
    };
    settle();
    assert.equal(game.party[0]!.mp, lead.mp - SKILLS.gust!.mp);
    assert.equal(game.party[0]!.statusTurns, 2, "one survivor tick per decision");
    assert.equal(game.party[0]!.hp <= currentStats(game.party[0]!).hp, true);
    for (let turn = 0; game.battle!.phase === "command" && turn < 8; turn++) {
      assert.equal(writes.get(SAVE_KEY), entry, "pending research and actions stay out of storage");
      game.chooseBattleCommand("Strike");
      settle();
    }
    assert.equal(game.battle!.reward?.outcome, "victory");
    const final = writes.get(SAVE_KEY);
    assert.ok(final && final !== entry);
    const saved = JSON.parse(final);
    assert.equal(saved.progressionReward.outcome, "victory");
    const history = session.view().history;
    assert.ok(history.some(e => e.kind === "action" && e.techniqueId === "gust"));
    assert.ok(history.some(e => e.kind === "experience"));
    return { draws, history, saved };
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
}

test("production turns debit once, tick once and save identical rewards and discoveries at every pace", () => {
  const normal = encounter("normal", false);
  for (const speed of ["normal", "fast", "instant"] as const) {
    for (const reduced of [false, true]) assert.deepEqual(encounter(speed, reduced), normal);
  }
});
