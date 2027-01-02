import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActionResult } from "../systems/battle-session.ts";
import { directBattle, type BattleGate } from "./battle-director.ts";
import { BattlePresentationController } from "./battle-presentation.ts";
import { performancePose, registerDuel, type DuelActor } from "./duel-actor.ts";

const wide: BattleGate = {
  w: 1280,
  h: 720,
  status: 128,
  dock: 425,
  dockLeft: 0.71,
  portrait: false,
  trial: false,
  reduce: false,
  fast: false,
};

function frame(id: string, time: number, gate = wide, miss = false, entrance?: "first" | "repeat") {
  const p = { side: "player", speciesId: "emberkit", uid: "p" } as const;
  const f = { side: "foe", speciesId: "gutterrat", uid: "f" } as const;
  const ally = id === "strike";
  const [actor, target] = ally ? [p, f] : [f, p];
  const action: ActionResult = {
    id: "approach",
    actor,
    target,
    profileId: id,
    result: miss ? "miss" : "hit",
    action: id === "entry" ? "entry" : "technique",
    before: {} as ActionResult["before"],
    after: {} as ActionResult["after"],
    announce: [],
    observations: [],
    impact: miss
      ? []
      : [
          {
            kind: "damage",
            amount: 2,
            target: { ...target, name: target.uid, title: target.uid },
            stage: "impact",
            source: id,
            actionId: "approach",
            turn: 1,
            ordinal: 0,
          },
        ],
  };
  const controller = new BattlePresentationController(
    {
      onAnnounce() {},
      onImpact() {},
      onComplete() {},
    },
    { cinematic: true, road: entrance !== undefined, entrance, speed: gate.fast ? "fast" : "normal", reducedMotion: gate.reduce },
  );
  controller.start({ decision: { battleId: "test", revision: 1 }, actions: [action], next: "command" });
  for (let i = 0; i < time; i += 50) controller.advance(Math.min(time - i, 50));
  return directBattle(gate, controller.state());
}

test("the camera follows a lunge with both marks attached, then returns", () => {
  for (const id of ["strike", "nip"]) {
    const start = frame(id, 0),
      hit = frame(id, start.hit);
    const mid = frame(id, (start.hit + start.release) / 2);
    assert.ok(Math.abs(mid.track) > 0 && Math.abs(mid.track) < Math.abs(hit.track));
    assert.equal(Math.sign(hit.track), id === "strike" ? -1 : 1);
    assert.ok(Math.abs(hit.foe.x - hit.player.x - (start.foe.x - start.player.x)) < 0.001);
    assert.ok(Math.abs(frame(id, start.end - 1).track) < 0.0001);
    for (const gate of [
      { ...wide, portrait: true },
      { ...wide, fast: true },
      { ...wide, reduce: true },
    ])
      assert.equal(frame(id, frame(id, 0, gate).hit, gate).tracking, false);
  }
});

test("jaw registration reaches the shoulder on the hit marker and stops short on misses", () => {
  const striker = { clip: "strike", mouth: { x: 165, y: -91 }, x: -173, y: -227, h: 215 } as DuelActor;
  const defender = { guard: { x: 178, y: -142 } } as DuelActor;
  for (const id of ["strike", "nip"])
    for (const miss of [false, true]) {
      const plan = frame(id, frame(id, 0).hit, wide, miss);
      const dir = id === "strike" ? 1 : -1;
      const motion = plan.moveActor(plan.actor, 325, 293);
      registerDuel(plan, wide, motion, striker, defender);
      const distance = plan.foe.x - plan.player.x - dir * motion.dx - striker.mouth.x - defender.guard.x;
      assert.ok(miss ? distance > 100 : Math.abs(distance) < 0.01);
      assert.equal(striker.mouth.y - motion.lift, defender.guard.y);
      assert.equal(!!plan.hurt, !miss);
    }
});

test("Gutterrat scurries into the opening, with no motion on reduced", () => {
  const plan = frame("entry", 110);
  assert.equal(performancePose(plan, "foe", 110, false).clip, "run");
  assert.ok(plan.moveActor("foe", 120, 200).dx > frame("entry", 300).moveActor("foe", 120, 200).dx);
  assert.equal(frame("entry", 110, { ...wide, reduce: true }).moveActor("foe", 120, 200).dx, 0);
});

test("long and repeat entries give the two creatures separate performances", () => {
  const entry = frame("entry", 110);
  const long = { ...entry, end: 5200, time: 2400 };
  assert.equal(performancePose(long, "player", 0, false).clip, "landing");
  assert.deepEqual(performancePose({ ...long, time: 3330 }, "foe", 0, false),
    { clip: "brake", phase: .5 });
  assert.deepEqual(performancePose({ ...long, time: 3510 }, "foe", 0, false),
    { clip: "challenge", phase: 0 });
  assert.equal(performancePose({ ...long, time: 3740 }, "foe", 0, false).clip, "challenge");
  assert.equal(performancePose(long, "player", 0, true).clip, "idle");
  assert.equal(performancePose(long, "player", 0, false, undefined, true).clip, "idle");
  const repeat = (ms: number) => frame("entry", ms, wide, false, "repeat");
  assert.equal(repeat(0).end, 1200);
  assert.equal(performancePose(repeat(210), "player", 0, false).clip, "landing");
  assert.deepEqual(performancePose(repeat(195), "foe", 0, false), { clip: "brake", phase: .5 });
  assert.deepEqual(performancePose(repeat(390), "foe", 0, false), { clip: "challenge", phase: 0 });
  assert.equal(performancePose(repeat(605), "foe", 0, false).clip, "challenge");
  assert.ok(repeat(0).moveActor("foe", 120, 200).dx > repeat(210).moveActor("foe", 120, 200).dx);
  assert.equal(repeat(390).moveActor("foe", 120, 200).dx, 0);
});

test("bind reactions branch at the outcome marker", () => {
  const before = { ...frame("entry", 110), binding: true, entering: false, id: "bind", time: 2199, hit: 2200, recovery: 0 };
  assert.equal(performancePose({ ...before, bindResult: "accepted" }, "foe", 0, false).clip, "bind");
  const after = { ...before, time: 2431, recovery: .42 };
  assert.deepEqual(performancePose({ ...after, bindResult: "accepted" }, "foe", 0, false),
    { clip: "accept", phase: .42 });
  assert.deepEqual(performancePose({ ...after, bindResult: "rejected" }, "foe", 0, false),
    { clip: "reject", phase: .42 });
});

test("Briar's seal resolves once, after the charge and pulses, even if skipped", () => {
  for (const skip of [false, true]) {
    const events: string[] = [];
    const controller = new BattlePresentationController({
      onAnnounce() {}, onPulse() { events.push("pulse"); },
      onImpact() { events.push("commit"); }, onComplete() { events.push("done"); },
    }, { cinematic: true, road: true });
    const action: ActionResult = {
      id: "ritual", actor: null, target: null, profileId: "bind", result: "success",
      action: "bind", bindChance: .83, before: {} as ActionResult["before"], after: {} as ActionResult["after"],
      announce: [], observations: [], impact: [],
    };
    controller.start({ decision: { battleId: "ritual", revision: 1 }, actions: [action], next: "command" });
    assert.equal(controller.state().activeTiming?.endMs, 2750);
    for (let i=0;i<21;i++) controller.advance(100);
    assert.deepEqual(events, ["pulse","pulse","pulse"]);
    if (skip) controller.requestSkip();
    for (let i=0;i<12;i++) controller.advance(100);
    assert.deepEqual(events, ["pulse","pulse","pulse","commit","done"]);
  }
});
