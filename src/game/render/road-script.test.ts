import test from "node:test";
import assert from "node:assert/strict";
import { makeBeast } from "../content.ts";
import { BattleSession } from "../systems/battle-session.ts";
import { createChronicleState } from "../systems/chronicle.ts";
import { BattlePresentationController } from "./battle-presentation.ts";
import { cues, crossed, roadShot } from "./road-script.ts";

function start(
  entrance: "first" | "repeat",
  speed: "normal" | "fast" | "instant" = "normal",
  reducedMotion = false,
) {
  const beast = (id: string) => makeBeast(id, 5, { random: () => 0.5 });
  const session = new BattleSession({
    battleId: "road",
    kind: "wild",
    bg: "grass",
    wildMapName: "Briar Road",
    canBind: true,
    canFlee: true,
    party: [beast("emberkit")],
    box: [],
    foes: [beast("gutterrat")],
    playerIndex: 0,
    inventory: { common_sigil: 3 },
    gold: 100,
    flags: {},
    seen: {},
    caught: {},
    habitats: {},
    records: {},
    milestones: {},
    chronicle: createChronicleState(),
    random: () => 0.5,
  });
  const calls: string[] = [];
  const controller = new BattlePresentationController(
    {
      onAnnounce(a) {
        calls.push("announce");
        session.announceOnce(a.id, a.announce);
      },
      onImpact(a) {
        calls.push("impact");
        session.presentOnce(a.id, a.after, a.impact, a.observations);
      },
      onComplete(n) {
        calls.push("done");
        session.releaseNextDecisionOrFinalize(n);
      },
    },
    { entrance, cinematic: true, road: true, speed, reducedMotion },
  );
  controller.start(session.createEntryBatch());
  return { controller, calls, session };
}
test("all entrance tracks share one clock and one release of the command phase", () => {
  assert.deepEqual([0, 1100, 2150, 3150, 4500].map(roadShot), [
    "valley",
    "call",
    "spring",
    "challenge",
    "wide",
  ]);
  for (const entrance of ["first", "repeat"] as const) {
    const { controller, calls, session } = start(entrance);
    const duration = entrance === "first" ? 5200 : 1200;
    assert.equal(controller.state().activeTiming?.endMs, duration);
    controller.setVisible(false);
    controller.advance(70);
    assert.equal(controller.state().localMs, 0);
    controller.setVisible(true);
    for (let i = 0; i < duration; i += 50) controller.advance(50);
    assert.deepEqual(calls, ["announce", "impact", "done"]);
    assert.equal(session.view().phase, "command");
  }
});
test("skip before and after impact never spends a turn or commits twice", () => {
  for (const t of [0, 750, 1100, 1500, 2150, 2500, 2550, 3000, 3150, 3900, 4500, 5150]) {
    const { controller, calls, session } = start("first");
    for (let i = 0; i < t; i += 50) controller.advance(50);
    controller.requestSkip();
    controller.requestSkip();
    controller.advance(50);
    assert.deepEqual(calls, ["announce", "impact", "done"]);
    assert.equal(session.view().phase, "command");
  }
});
test("instant, fast and reduced motion avoid the long performance", () => {
  for (const { controller } of [
    start("first", "instant"),
    start("first", "fast"),
    start("first", "normal", true),
  ])
    assert.ok((controller.state().activeTiming?.endMs ?? 0) < 1000);
});
test("uneven frame intervals never double trigger a sound", () => {
  const heard = [];
  for (let t = 0; t < 5200; t += 83) heard.push(...crossed(t, t + 83));
  assert.deepEqual(heard, cues);
});
