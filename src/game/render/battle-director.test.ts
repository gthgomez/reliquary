import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBeast } from "../content.ts";
import { battleArtKeys } from "../assets.ts";
import type { ActionResult } from "../systems/battle-session.ts";
import { battleArt } from "./battle-art.ts";
import { performancePose } from "./duel-actor.ts";
import { directBattle, type BattleGate } from "./battle-director.ts";
import { computeScaledTiming, BattlePresentationController } from "./battle-presentation.ts";

const wide: BattleGate = { w: 1280, h: 720, status: 128, dock: 425, dockLeft: .71,
  portrait: false, trial: false, reduce: false, fast: false };

function cut(profileId: string, localMs: number, result: ActionResult["result"] = "hit",
  actor: "player" | "foe" = "player", gate = wide, cinematic = false) {
  const ref = (side: "player" | "foe") => ({
    side, uid: side, speciesId: side === "player" ? "emberkit" : "gutterrat", name: side, title: side,
  });
  const target = ref(actor === "player" ? "foe" : "player");
  const action: ActionResult = {
    id: "test", profileId, result, actor: ref(actor), target,
    action: profileId === "bind" || profileId === "knockout" || profileId === "switch-out" ? profileId : "technique",
    before: {} as ActionResult["before"], after: {} as ActionResult["after"], announce: [], observations: [],
    impact: result === "hit" ? [{ kind: "damage", amount: 7, target, stage: "impact", source: profileId,
      actionId: "test", turn: 1, ordinal: 0 }] : [],
  };
  const presentation = new BattlePresentationController({
    onAnnounce() {}, onImpact() {}, onComplete() {},
  }, { speed: gate.fast ? "fast" : "normal", reducedMotion: gate.reduce, cinematic });
  presentation.start({ decision: { battleId: "test", revision: 1 }, actions: [action], next: "command" });
  for (let i = 0; i < localMs; i += 50) presentation.advance(Math.min(50, localMs - i));
  return directBattle(gate, presentation.state());
}

test("the Cinder cut follows release and contact, reverses for the enemy and respects a miss", () => {
  const { releaseMs, impactMs } = computeScaledTiming("cinder", "normal", false);
  assert.equal(cut("cinder", releaseMs - 1).shot, "allyClose");
  assert.equal(cut("cinder", releaseMs).shot, "side");
  assert.equal(cut("cinder", impactMs - 1).moveActor("foe", 125, 155).pose, "watch");
  assert.equal(cut("cinder", impactMs).shot, "foeClose");
  assert.equal(cut("cinder", impactMs).moveActor("foe", 125, 155).pose, "recoil");
  assert.equal(cut("cinder", impactMs, "hit", "foe").shot, "allyClose");
  assert.equal(cut("cinder", impactMs, "miss").shot, "side");
  assert.equal(cut("cinder", impactMs, "miss").moveActor("foe", 125, 155).pose, "watch");
  assert.equal(cut("cinder", 100, "hit", "player", { ...wide, fast: true }).shot, "side");
  assert.equal(cut("rootgrasp", 560).shot, "side");
});

test("Nip advances towards the companion and stops short on misses", () => {
  const { impactMs, releaseMs } = computeScaledTiming("nip", "normal", false);
  const move = (t: number, miss = false) =>
    cut("nip", t, miss ? "miss" : "hit", "foe").moveActor("foe", 182, 295);
  assert.equal(Math.abs(move(releaseMs).dx), 0);
  assert.ok(move((releaseMs + impactMs) / 2).lift > 0);
  assert.ok(move(impactMs).dx < move(impactMs, true).dx);
  assert.ok(move(impactMs, true).dx < 0);
});

test("outcomes never leak during Bind and reduced motion stays on the same camera", () => {
  const { impactMs } = computeScaledTiming("bind", "normal", false);
  const bind = (t: number, result: ActionResult["result"]) => cut("bind", t, result).moveActor("foe", 132, 327);
  assert.deepEqual(bind(impactMs - 1, "success"), bind(impactMs - 1, "failure"));
  assert.ok(bind(impactMs + 100, "success").opacity < bind(impactMs + 100, "failure").opacity);
  for (const id of ["knockout", "bind", "switch-out", "torrent", "nip"]) {
    const reduced = cut(id, 150, "hit", "player", { ...wide, trial: true, reduce: true });
    assert.equal(reduced.shot, "trial");
    assert.deepEqual(reduced.moveActor("player", 110, 120), { pose: "watch", dx: 0, lift: 0, opacity: 1 });
  }
});

test("all starter silhouettes clear the HUD and each other, including large text on small viewports", () => {
  const poses = {naturalWidth: 1024, naturalHeight: 1024} as HTMLImageElement;
  for (const gate of [wide,
    { ...wide, w: 390, h: 844, status: 146, dock: 540, dockLeft: 0, portrait: true },
    { ...wide, w: 320, h: 568, status: 219, dock: 282, dockLeft: 0, portrait: true },
    { ...wide, w: 568, h: 320, status: 111, dock: 160, dockLeft: 0 }]) {
    const plan = directBattle(gate);
    for (const id of ["emberkit", "mirewhelp", "briarling"]) {
      const art = (name: string, side: "player" | "foe") => battleArt({["cinema_" + name]: poses},
        makeBeast(name, 5, {random: () => .5}), side, gate, plan, 0, 0);
      const p = art(id, "player"), f = art("gutterrat", "foe");
      assert.ok(plan.foe.y < plan.player.y && plan.foe.y + 2 <= gate.dock);
      assert.ok(plan.player.y - p.h > gate.status && plan.foe.y - f.h > gate.status);
      assert.ok(plan.player.x + p.w / 2 + 2 < plan.foe.x - f.w / 2);
      assert.ok(Math.min(p.h, f.h) >= 32, id + " at " + gate.w);
      assert.ok(p.image && f.image && p.pose === "watch" && f.pose === "watch");
    }
  }
});

test("optional casts stay local to each encounter", () => {
  const road = battleArtKeys("briar_road", "grass", ["emberkit", "gutterrat"]);
  for (const name of ["emberkit", "gutterrat", "briar-road", "crossing", "heralds", "rowan_commands", "rowan_pact"])
    assert.ok(road.includes("cinema_" + name));
  assert.ok(!road.includes("cinema_thornkeep") && !road.includes("cinema_briarling"));
  const keep = battleArtKeys("thornkeep", "keep", ["ironnewt"]);
  assert.ok(keep.includes("cinema_thornkeep") && !keep.includes("cinema_crossing"));
});

test("Blender jaws meet the controller markers without announcing hits on misses", () => {
  const normal = (t: number, result: ActionResult["result"] = "hit") =>
    cut("nip", t, result, "foe", wide, true);
  const hit = normal(300);
  assert.equal(hit.hit, 300);
  assert.equal(hit.end, 580);
  assert.deepEqual(performancePose(hit, "foe", 0, false), {clip: "strike", phase: .6});
  assert.equal(performancePose(normal(299), "player", 0, false).clip, "idle");
  assert.equal(performancePose(hit, "player", 0, false).clip, "recoil");
  assert.equal(performancePose(normal(301, "miss"), "player", 0, false).clip, "idle");
  assert.deepEqual(performancePose(hit, "foe", 200, true), {clip: "idle", phase: 0});
  const cast = cut("cinder", 240, "hit", "player", wide, true);
  assert.deepEqual(performancePose(cast, "player", 0, false), {clip: "cast", phase: .29});
  const ko = cut("knockout", 551, "hit", "foe", wide, true);
  assert.deepEqual(performancePose(ko, "foe", 0, false), {clip: "defeat", phase: 1});
  for (const gate of [{...wide, fast: true}, {...wide, reduce: true}]) {
    const before = cut("nip", 50, "hit", "foe", gate);
    const after = cut("nip", 50, "hit", "foe", gate, true);
    assert.equal(after.hit, before.hit);
    assert.equal(after.end, before.end);
  }
});
