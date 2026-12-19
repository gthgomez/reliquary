import assert from "node:assert/strict";
import { makeBeast } from "../content.ts";
import { test } from "node:test";
import { combatEventMessage, publicCombatEventMessage, dazeDecisionMessage, type PublicCombatEvent } from "./combat-events.ts";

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

test("a decision only retains Daze failures for this turn and the current companion", () => {
  const active = makeBeast("emberkit", 5, { random: () => 0.42 });
  const actor = { side: "player", uid: active.uid, speciesId: active.speciesId, name: "Emberkit", title: "Your" } as const;
  const interrupt = {
    turn: 3, actionId: "3/1", ordinal: 1, stage: "impact", kind: "interrupt",
    action: "Cinder", actor, reason: "daze", text: "Cinder falters",
  } as const satisfies PublicCombatEvent;
  const laterHit = { turn: 3, actionId: "3/2", ordinal: 2, stage: "impact", kind: "critical", actor: { ...actor, side: "foe", uid: "foe" } } as const satisfies PublicCombatEvent;
  assert.equal(dazeDecisionMessage([interrupt, laterHit], active), "Your Cinder faltered. Daze ended.");
  assert.equal(dazeDecisionMessage([interrupt, { ...laterHit, turn: 4 }], active), null);
  assert.equal(dazeDecisionMessage([{ ...interrupt, actor: { ...actor, side: "foe" } }], active), null);
  assert.equal(dazeDecisionMessage([{ ...interrupt, actor: { ...actor, uid: "reserve" } }], active), null);
  assert.equal(dazeDecisionMessage([{ ...interrupt, reason: "mana" }], active), null);
  assert.equal(dazeDecisionMessage([], active), null);
});
