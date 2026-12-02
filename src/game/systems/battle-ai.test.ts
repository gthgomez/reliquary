import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, makeBeast } from "../content.ts";
import { applyStatus } from "./status.ts";
import { chooseFoeSkill } from "./battle-engine.ts";
import { isPureSupport, selectFoePlan } from "./battle-ai.ts";

const target = () => makeBeast("ironnewt", 21, { random: () => 0.5 });

test("unprofiled foes keep the legacy selector and show no invented intent", () => {
  const foe = makeBeast("pebblet", 12, { random: () => 0.5 });
  const me = target();
  const plan = selectFoePlan({ foe, target: me, round: 3 });
  assert.equal(plan.intent, null);
  assert.equal(plan.skill.id, chooseFoeSkill(foe, me).id);
});

test("Cairnmaw telegraphs its authored breath, then spends one defensive Brace stance", () => {
  const foe = makeBeast("cairnmaw", 21, { random: () => 0.5 });
  const me = target();
  const signature = selectFoePlan({ foe, target: me, round: 1, encounterId: "cairnmaw_trial" });
  assert.equal(signature.intent?.kind, "signature");
  assert.equal(signature.skill.id, "cairn-breath");

  foe.hp = Math.floor(currentStats(foe).hp * 0.4);
  const stance = selectFoePlan({ foe, target: me, round: 2, encounterId: "cairnmaw_trial" });
  assert.equal(stance.stance, true);
  assert.equal(stance.skill.id, "brace");
  assert.equal(stance.intent?.kind, "stance");

  const spent = selectFoePlan({
    foe,
    target: me,
    round: 2,
    encounterId: "cairnmaw_trial",
    stanceUsed: true,
  });
  assert.equal(spent.stance, false);
});

test("Vesperion cleanses an adverse condition with its once-per-appearance stance", () => {
  const foe = makeBeast("vesperion", 25, { random: () => 0.5 });
  const me = target();
  foe.hp = Math.floor(currentStats(foe).hp * 0.8);
  applyStatus(foe, "burn", 3);
  const plan = selectFoePlan({ foe, target: me, round: 1, encounterId: "vesperion_trial" });
  assert.equal(plan.stance, true);
  assert.equal(plan.skill.id, "star_shelter");
  assert.equal(plan.intent?.kind, "stance");
});

test("profiled support budgets and pure-support classification stay explicit", () => {
  const bog = makeBeast("bogslime", 15, { random: () => 0.5 });
  const me = target();
  const first = selectFoePlan({ foe: bog, target: me, round: 2, encounterId: "crownpool_rematch" });
  assert.equal(first.support, isPureSupport(first.skill));
  const capped = selectFoePlan({
    foe: bog,
    target: me,
    round: 2,
    encounterId: "crownpool_rematch",
    supportUsed: 2,
  });
  assert.equal(capped.support, false);
});
