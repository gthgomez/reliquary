import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBeast, SKILLS, SPECIES, typeMod } from "../content.ts";
import { wardenPages } from "../world/interactions.ts";
import { selectFoePlan } from "./battle-ai.ts";
import { BattleSession, type BattleCommand } from "./battle-session.ts";
import { passWard, sharedWardTurns } from "./battle-ward.ts";
import { createChronicleState } from "./chronicle.ts";
import { applyStatus } from "./status.ts";

const random = () => .5;
const beast = (id: string, level = 12) => makeBeast(id, level, { random });

function trial(foe = beast("ironnewt", 9), reserve = beast("mothwisp"), lead = beast("emberkit", 18)) {
  const session = new BattleSession({
    battleId: "ward", kind: "trial", bg: "keep", trainerName: "Warden Cael",
    canBind: false, canFlee: false, party: [lead, reserve],
    box: [], foes: [foe], playerIndex: 0, inventory: {}, gold: 0, flags: { starter: true },
    seen: {}, caught: {}, habitats: {}, records: {}, milestones: {}, chronicle: createChronicleState(), random,
  });
  session.finishEntryImmediate();
  return session;
}

function act(session: BattleSession, command: BattleCommand) {
  const result = session.submitAndDrainInstant({ decision: session.decision(), command });
  assert.ok(result.ok);
  return result;
}

const brace = { kind: "skill", techniqueId: "brace" } as const;

test("P1 · pass the existing Ward on entry, pay the switch turn, mirror only once", () => {
  const reserve = beast("mothwisp");
  const session = trial(undefined, reserve);
  assert.equal(session.view().intent?.skillId, "ram");
  const before = act(session, brace).view;
  assert.equal(before.actors.player.condition?.turns, 2);
  assert.equal(before.intent?.skillId, "brace");
  const decision = session.decision();
  const command = { kind: "switch", uid: reserve.uid } as const;
  const { batch, view } = act(session, command);
  const entry = batch.actions.find(a => a.action === "switch-in")!;
  assert.equal(entry.after.reserves[0]!.condition, null);
  assert.equal(entry.after.player.condition?.id, "ward");
  assert.equal(entry.after.player.condition?.turns, 2);
  assert.deepEqual(entry.impact.filter(e => e.kind === "condition").map(e => e.reason), ["consumed", "applied"]);
  assert.equal(view.actors.player.condition?.turns, 1);
  assert.equal(view.actors.foe.condition?.id, "ward");
  assert.notEqual(view.intent?.skillId, "brace");
  assert.equal(session.submit({ decision, command }).ok, false);
  assert.deepEqual(session.view(), view);
});

test("P1 · no transfer to a fallen, self or conditioned target and no transfer from a fallen ally", () => {
  const a = beast("emberkit"), b = beast("briarling");
  applyStatus(a, "ward", 2);
  assert.equal(passWard(a, a), 0);
  assert.equal(passWard(a, { ...b, hp: 0 }), 0);
  assert.equal(passWard({ ...a, hp: 0 }, b), 0);
  assert.equal(passWard({ ...a, statusTurns: 0 }, b), 0);
  assert.equal(sharedWardTurns(a, b), 2);
  applyStatus(b, "poison", 3);
  assert.equal(passWard(a, b), 0);
  assert.equal(a.status, "ward");
  assert.equal(b.status, "poison");
  const session = trial(undefined, b);
  assert.equal(act(session, brace).view.intent?.skillId, "brace");
  const switchIn = act(session, { kind: "switch", uid: b.uid });
  assert.equal(switchIn.view.actors.player.condition?.id, "poison");
  assert.ok(switchIn.batch.actions.some(action => action.announce.some(e => e.kind === "intent-retracted")));
});

test("P1 · Chapelite changes attack type once, Keepdrake reserves mana, wild plans stay independent", () => {
  const target = beast("mirewhelp"), chapel = beast("chapelite", 9), drake = beast("keepdrake");
  const intent = (foe: typeof target, round: number, trial = true) =>
    selectFoePlan({ foe, target, round, trial }).intent?.skillId;
  assert.equal(intent(chapel, 1), "gleam");
  assert.equal(intent(chapel, 3), "ram");
  assert.notEqual(intent(chapel, 3, false), "ram");
  assert.notEqual(intent(chapel, 6), "ram");
  assert.equal(intent(drake, 1), "cinder");
  assert.equal(intent(drake, 2), "ironbite");
  assert.notEqual(intent(drake, 1, false), "cinder");
  assert.notEqual(intent({ ...drake, mp: SKILLS.ironbite.mp + SKILLS.cinder.mp - 1 }, 1), "cinder");
  assert.notEqual(intent({ ...drake, skills: ["ironbite"] }, 1), "cinder");
  applyStatus(drake, "freeze", 2);
  assert.notEqual(intent(drake, 1), "cinder");
});

test("P1 · a projected Cinder is followed by Ironbite and an on-time Brace reduces its damage", () => {
  function incoming(guard: boolean) {
    const session = trial(beast("keepdrake"));
    assert.equal(session.view().intent?.skillId, "cinder");
    const first = act(session, { kind: "strike" }).view;
    assert.equal(first.intent?.skillId, "ironbite");
    const second = act(session, guard ? brace : { kind: "strike" }).view;
    return first.actors.player.hp - second.actors.player.hp;
  }
  const warded = incoming(true);
  assert.ok(warded > 0 && warded < incoming(false));
});

test("P1 · Cael gives advice for the actual party, equipped moves and available mana", () => {
  const a = beast("emberkit"), b = beast("pebblet");
  const advice = (c: typeof a) => wardenPages({ strongestLevel: 12, flags: {} }, "square", [a, b, c])[0]!;
  const moth = beast("mothwisp");
  assert.match(advice(moth), /Lumen/);
  assert.doesNotMatch(advice({ ...moth, mp: 0 }), /Lumen/);
  assert.doesNotMatch(advice({ ...moth, skills: ["gleam"] }), /Lumen/);
  assert.match(advice(beast("galeskip")), /Metal hits Galeskip hard/);
  assert.match(advice({ ...moth, hp: 0 }), /Rest first/);
  assert.match(advice(beast("mirewhelp")), /Conduct/);
  assert.doesNotMatch(advice({ ...beast("mirewhelp"), mp: SKILLS.soak.mp }), /Conduct/);
});

test("P1 · guard and Cael advice matches learned levels and both directions of the live chart", () => {
  assert.ok(!beast("galeskip", 6).skills.includes("flickerspark"));
  assert.ok(beast("galeskip", 7).skills.includes("flickerspark"));
  assert.ok(!beast("mothwisp", 8).skills.includes("lumen"));
  assert.ok(beast("mothwisp", 9).skills.includes("lumen"));
  assert.equal(typeMod("steel", SPECIES.mothwisp.elements), .5);
  assert.equal(typeMod("steel", SPECIES.galeskip.elements), 1.75);
  for (const id of ["ironnewt", "chapelite", "keepdrake"]) {
    for (const element of ["light", "lightning", "ember"] as const) {
      assert.ok(typeMod(element, SPECIES[id]!.elements) > 1, id + " vs " + element);
    }
  }
});

test("P1 · even a single remaining Ward turn protects the incoming ally before expiring", () => {
  const enter = (ward: boolean) => {
    const reserve = beast("mothwisp");
    const foe = beast("keepdrake");
    const lead = beast("emberkit");
    if (ward) applyStatus(lead, "ward", 1);
    const session = trial(foe, reserve, lead);
    const { view } = act(session, { kind: "switch", uid: reserve.uid });
    assert.equal(view.actors.player.uid, reserve.uid);
    assert.equal(view.actors.player.condition, null);
    return reserve.hp - view.actors.player.hp;
  };
  const guarded = enter(true);
  assert.ok(guarded > 0 && guarded < enter(false));
});
