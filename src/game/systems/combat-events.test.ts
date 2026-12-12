import assert from "node:assert/strict";
import { test } from "node:test";
import { combatEventMessage, publicCombatEventMessage } from "./combat-events.ts";

test("the log records the duration at application, separately from the live countdown", () => {
  const actor = { side: "player", uid: "test", speciesId: "emberkit", title: "Your", name: "Coal" } as const;
  for (const [turns, duration] of [[1, "1 turn"], [3, "3 turns"]] as const) {
    const expected = `Your Coal gained Daze for ${duration}.`;
    assert.equal(combatEventMessage({
      kind: "status", target: { ...actor, nickname: actor.name }, status: "daze", turns, changed: "applied",
    }), expected);
    assert.equal(publicCombatEventMessage({
      actionId: "a", ordinal: 1, turn: 1, stage: "impact",
      kind: "condition", target: actor, from: null, to: "daze", turns, reason: "applied",
    }), expected);
  }
});
