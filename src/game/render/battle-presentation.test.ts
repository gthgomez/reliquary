import assert from "node:assert/strict";
import { test } from "node:test";
import { ELEMENT_LIST, SKILLS, makeBeast } from "../content.ts";
import { validateContent } from "../content-validation.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { ITEMS, ELEMENTS, SPECIES } from "../content.ts";
import { buildBattleVoiceSpec, MAX_BATTLE_GAIN, MAX_BATTLE_VOICES } from "../audio.ts";
import { createChronicleState } from "../systems/chronicle.ts";
import { selectMatchup } from "../systems/combat-knowledge.ts";
import { BattleSession, type ActionResult } from "../systems/battle-session.ts";
import { paintBattleProfileVisual, sampleBattleAnim } from "./battle-creature-anim.ts";
import { BattlePresentationController, computeScaledTiming } from "./battle-presentation.ts";
import { CONTEXT_ANIMATION_PROFILES, TECHNIQUE_ANIMATION_PROFILES } from "./technique-animation-profiles.ts";

class RecordingCanvas {
  ops = 0;
  clipped = false;
  lastStrokeStyle = "";
  lastFillStyle = "";

  save() {}
  restore() {}
  beginPath() { this.ops += 1; }
  closePath() {}
  rect() {}
  clip() { this.clipped = true; }
  moveTo(x: number, y: number) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); this.ops += 1; }
  lineTo(x: number, y: number) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); this.ops += 1; }
  quadraticCurveTo(a: number, b: number, c: number, d: number) {
    assert.ok(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d));
    this.ops += 1;
  }
  arc(x: number, y: number, r: number) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r >= 0);
    this.ops += 1;
  }
  ellipse(x: number, y: number, rx: number, ry: number) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(rx) && Number.isFinite(ry));
    this.ops += 1;
  }
  fillRect(x: number, y: number, w: number, h: number) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h));
    this.ops += 1;
  }
  stroke() { this.lastStrokeStyle = String(this.strokeStyle ?? ""); }
  fill() { this.lastFillStyle = String(this.fillStyle ?? ""); }
  setLineDash() {}
  strokeStyle = "";
  fillStyle = "";
  lineWidth = 1;
  globalAlpha = 1;
}

test("AN-01 content gate rejects missing or orphan technique animation profiles and renders all 56 profiles across branches", () => {
  assert.equal(Object.keys(TECHNIQUE_ANIMATION_PROFILES).length, Object.keys(SKILLS).length + 1);
  assert.equal(Object.keys(CONTEXT_ANIMATION_PROFILES).length, 12);

  // Missing profile fails gate
  const { thornlash: _omitted, ...missingOne } = TECHNIQUE_ANIMATION_PROFILES;
  const missingErrors = validateContent({
    ELEMENTS, SPECIES, SKILLS, ITEMS, MAPS, FIXED_ENCOUNTERS,
    ANIMATION_PROFILES: missingOne,
  });
  assert.ok(missingErrors.some((e) => e.includes("animation-profile thornlash")));

  // Orphan profile fails gate
  const orphanErrors = validateContent({
    ELEMENTS, SPECIES, SKILLS, ITEMS, MAPS, FIXED_ENCOUNTERS,
    ANIMATION_PROFILES: {
      ...TECHNIQUE_ANIMATION_PROFILES,
      ghost_skill: { ...TECHNIQUE_ANIMATION_PROFILES.strike!, id: "ghost_skill" },
    },
  });
  assert.ok(orphanErrors.some((e) => e.includes("orphan")));

  // Cross-product rendering check: all 56 x 4 phases x 2 sides x hit/miss x normal/reduced
  const corridor = { x: 20, y: 20, w: 280, h: 160 };
  const playerAnchor = { x: 40, y: 95, w: 64, h: 64, side: "player" as const };
  const foeAnchor = { x: 200, y: 40, w: 64, h: 64, side: "foe" as const };
  const spriteAnchors = { player: { cx: 72, cy: 127 }, foe: { cx: 232, cy: 72 } };

  for (const id of Object.keys(TECHNIQUE_ANIMATION_PROFILES)) {
    const p = TECHNIQUE_ANIMATION_PROFILES[id]!;
    const phases = [p.timing.announceMs, p.timing.releaseMs, p.timing.impactMs, p.timing.recoveryStartMs];
    for (const side of ["player", "foe"] as const) {
      for (const hit of [true, false]) {
        for (const reducedMotion of [false, true]) {
          const element = p.affinity === "active-primary" ? "ember" : (p.affinity as keyof typeof ELEMENTS);
          const cue = { skillId: id, attacker: side, hit, element };
          for (const t of phases) {
            const motion = sampleBattleAnim(cue, t, corridor, spriteAnchors, { reducedMotion });
            if (reducedMotion) {
              assert.equal(motion.dx, 0);
              assert.equal(motion.dy, 0);
              assert.equal(motion.defenderShakeX, 0);
              assert.equal(motion.projectile, undefined);
            }
            const recorder = new RecordingCanvas();
            paintBattleProfileVisual(recorder as unknown as CanvasRenderingContext2D, {
              cue,
              elapsedMs: t,
              durationMs: p.timing.endMs,
              corridor,
              playerAnchor,
              foeAnchor,
              reducedMotion,
            });
            assert.equal(recorder.clipped, true, `${id} must clip to corridor`);
            assert.ok(recorder.ops > 0 && recorder.ops <= 32, `${id} ops=${recorder.ops} exceeded cap`);
          }
        }
      }
    }
  }

  // Dynamic Strike resolves distinct colors across every registered element
  const strikeColors = new Set<string>();
  for (const el of ELEMENT_LIST) {
    const recorder = new RecordingCanvas();
    paintBattleProfileVisual(recorder as unknown as CanvasRenderingContext2D, {
      cue: { skillId: "strike", attacker: "player", hit: true, element: el },
      elapsedMs: 175,
      durationMs: 390,
      corridor,
      playerAnchor,
      foeAnchor,
      reducedMotion: false,
    });
    strikeColors.add(recorder.lastStrokeStyle || recorder.lastFillStyle);
  }
  assert.equal(strikeColors.size, new Set(ELEMENT_LIST.map((e) => ELEMENTS[e].color)).size);
});

function createOracleSession(
  draws: number[],
  override?: { foeHp?: number; foe2?: boolean },
): BattleSession {
  const briar = makeBeast("briarling", 8, { random: () => 0.5 });
  const dew = makeBeast("dewslime", 8, { random: () => 0.5 });
  dew.skills = []; // Guarantees generated Strike per impact-oracles.json
  if (override?.foeHp !== undefined) dew.hp = override.foeHp;
  const foes = override?.foe2 ? [dew, makeBeast("bogslime", 8, { random: () => 0.5 })] : [dew];
  const session = new BattleSession({
    battleId: "oracle-1",
    kind: "wild",
    bg: "grass",
    wildMapName: "Briar Road",
    canFlee: true,
    canBind: true,
    party: [briar],
    box: [],
    foes,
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
    random: () => draws.shift() ?? 0.5,
  });
  session.finishEntryImmediate();
  return session;
}

test("AN-02 reproduces exact contracts/impact-oracles.json tapes for Briarling first, Dewslime first, and KO+switch", () => {
  // Tape 1: Briarling first, both hit (0, 314, 315, 610, 784, 785, 1000)
  {
    const session = createOracleSession([0.5, 0.5, 0.1, 0.9, 0.5, 0.9, 0.5]);
    const sub = session.submit({ decision: session.decision(), command: { kind: "skill", techniqueId: "thornlash" } });
    assert.ok(sub.ok);
    const { batch } = sub;
    let completed = false;
    const ctrl = new BattlePresentationController({
      onAnnounce: (a) => session.announceOnce(a.id, a.announce),
      onImpact: (a) => session.presentOnce(a.id, a.after, a.impact, a.observations),
      onComplete: (next) => { completed = true; session.releaseNextDecisionOrFinalize(next); },
    });
    const revBefore = session.decision().revision;
    ctrl.start(batch);
    const step = (ms: number) => {
      let rem = ms;
      while (rem > 0) {
        const chunk = Math.min(100, rem);
        ctrl.advance(chunk);
        rem -= chunk;
      }
    };
    assert.deepEqual([session.view().actors.player.hp, session.view().actors.player.mp, session.view().actors.foe.hp], [38, 23, 39]);
    assert.equal(selectMatchup(session.getDraftSnapshot().chronicle ? { schema: 1, matchups: [], reactions: [] } : { schema: 1, matchups: [], reactions: [] }, session.getPendingResearch(), session.view().actors.foe, SKILLS.thornlash!).kind, "unknown");

    step(314);
    assert.equal(session.view().actors.foe.hp, 39);
    assert.equal(selectMatchup({ schema: 1, matchups: [], reactions: [] }, session.getPendingResearch(), session.view().actors.foe, SKILLS.thornlash!).kind, "unknown");

    step(1); // 315ms impact!
    assert.deepEqual([session.view().actors.player.hp, session.view().actors.player.mp, session.view().actors.foe.hp], [38, 15, 21]);
    const mView = selectMatchup({ schema: 1, matchups: [], reactions: [] }, session.getPendingResearch(), session.view().actors.foe, SKILLS.thornlash!);
    assert.equal(mView.kind, "observed");

    step(295); // 610ms dew-1 announce
    assert.equal(session.view().actors.player.hp, 38);
    assert.equal(ctrl.state().activeAction?.actor?.side, "foe");

    step(174); // 784ms
    assert.equal(session.view().actors.player.hp, 38);

    step(1); // 785ms dew-1 impact
    assert.equal(session.view().actors.player.hp, 35);

    step(215); // 1000ms command
    assert.equal(completed, true);
    assert.equal(session.view().phase, "command");
    assert.equal(session.decision().revision > revBefore, true);
  }

  // Tape 2: Dewslime first, both hit (0, 175, 390, 704, 705, 1000)
  {
    const session = createOracleSession([0, 0.99, 0.9, 0.5, 0.1, 0.9, 0.5]);
    const sub = session.submit({ decision: session.decision(), command: { kind: "skill", techniqueId: "thornlash" } });
    assert.ok(sub.ok);
    const { batch } = sub;
    let completed = false;
    const ctrl = new BattlePresentationController({
      onAnnounce: (a) => session.announceOnce(a.id, a.announce),
      onImpact: (a) => session.presentOnce(a.id, a.after, a.impact, a.observations),
      onComplete: (next) => { completed = true; session.releaseNextDecisionOrFinalize(next); },
    });
    ctrl.start(batch);
    const step = (ms: number) => { for (let rem = ms; rem > 0; rem -= 100) ctrl.advance(Math.min(100, rem)); };

    step(174);
    assert.equal(session.view().actors.player.hp, 38);
    step(1); // 175ms dew-1 impact
    assert.equal(session.view().actors.player.hp, 35);
    assert.equal(session.view().actors.foe.hp, 39);
    step(215); // 390ms bri-1 announce
    assert.equal(ctrl.state().activeAction?.actor?.side, "player");
    step(314); // 704ms
    assert.equal(session.view().actors.foe.hp, 39);
    step(1); // 705ms bri-1 impact
    assert.equal(session.view().actors.foe.hp, 21);
    assert.equal(session.view().actors.player.mp, 15);
    step(295); // 1000ms command
    assert.equal(completed, true);
  }

  // Tape 3: Terminal KO + replacement switch-in (314, 315, 720, 1115, 1235)
  {
    const session = createOracleSession([0.5, 0.5, 0.1, 0.9, 0.5], { foeHp: 1, foe2: true });
    const foe1Uid = session.view().actors.foe.uid;
    const sub = session.submit({ decision: session.decision(), command: { kind: "skill", techniqueId: "thornlash" } });
    assert.ok(sub.ok);
    const { batch } = sub;
    const impacts: number[] = [];
    let completedAt = -1;
    const ctrl = new BattlePresentationController({
      onAnnounce: (a) => session.announceOnce(a.id, a.announce),
      onImpact: (a) => { impacts.push(ctrl.state().elapsedBatchMs); session.presentOnce(a.id, a.after, a.impact, a.observations); },
      onComplete: (next) => { completedAt = ctrl.state().elapsedBatchMs; session.releaseNextDecisionOrFinalize(next); },
    });
    ctrl.start(batch);
    const step = (ms: number) => {
      for (let rem = ms; rem > 0;) {
        const chunk = Math.min(100, rem);
        ctrl.advance(chunk);
        rem -= chunk;
      }
    };
    step(314);
    assert.equal(session.view().actors.foe.hp, 1);
    step(1); // 315ms hit
    assert.equal(session.view().actors.foe.hp, 0);
    assert.equal(session.view().actors.foe.uid, foe1Uid);

    step(405); // 315 -> 720ms (knockout at 610 + 110 = 720)
    assert.equal(impacts[1], 720);
    assert.equal(session.view().actors.foe.uid, foe1Uid);

    step(395); // 720 -> 1115ms (ko end 1015 + switch-in 100 = 1115)
    assert.equal(impacts[2], 1115);
    assert.equal(session.view().actors.foe.speciesId, "bogslime");

    step(120); // 1115 -> 1235ms command
    assert.equal(completedAt, 1235);
    assert.equal(session.view().actors.player.hp, 38);
  }
});

test("AN-04/05/06 speed parity, single-delta deferral, bind pulses, hide pause, skip, and audio limits", () => {
  // Single-delta deferral test: switch-in has impact 45ms, end 99ms in Fast mode.
  // A 100ms delta must emit impact first and NOT finish in the same advance() call.
  const fastTiming = computeScaledTiming("switch-in", "fast", false);
  assert.deepEqual([fastTiming.impactMs, fastTiming.endMs], [45, 99]);

  const fakeAction = {
    id: "b/1/0",
    actor: { side: "foe" as const, uid: "f1", speciesId: "briarling" },
    target: null,
    action: "switch-in" as const,
    result: "success" as const,
    before: {} as ActionResult["before"],
    after: {} as ActionResult["after"],
    announce: [],
    impact: [],
    observations: [],
    profileId: "switch-in",
  };
  let impacts = 0;
  let completed = false;
  const deferCtrl = new BattlePresentationController({
    onAnnounce: () => {},
    onImpact: () => { impacts += 1; },
    onComplete: () => { completed = true; },
  }, { speed: "fast" });
  deferCtrl.start({ decision: { battleId: "b", revision: 1 }, actions: [fakeAction], next: "command" });
  deferCtrl.advance(100);
  assert.equal(impacts, 1);
  assert.equal(completed, false, "single delta crossing impact & end must defer completion to render impact frame");
  deferCtrl.advance(16);
  assert.equal(completed, true);

  // Bind pulse counts: <=0.4 -> 1, 0.4<p<=0.7 -> 2, >0.7 -> 3
  for (const [chance, expected] of [[0.3, 1], [0.55, 2], [0.85, 3]] as const) {
    const pulses: number[] = [];
    const bindCtrl = new BattlePresentationController({
      onAnnounce: () => {},
      onImpact: () => {},
      onPulse: (_a, idx) => { pulses.push(idx); },
      onComplete: () => {},
    });
    bindCtrl.start({
      decision: { battleId: "b", revision: 1 },
      actions: [{ ...fakeAction, action: "bind", profileId: "bind", bindChance: chance }],
      next: "command",
    });
    for (let t = 0; t < 1000; t += 50) bindCtrl.advance(50);
    assert.equal(pulses.length, expected);
  }

  // Reduced motion clamp >=100ms & travel=false
  const rmTiming = computeScaledTiming("switch-in", "fast", true);
  assert.equal(rmTiming.travel, false);
  assert.equal(rmTiming.screenShake, false);
  assert.ok(rmTiming.endMs >= 100);

  // Hidden pause & zero catch-up + skip with no new audio + dispose safety
  let voicesStopped = 0;
  let audioAfterSkip = 0;
  let completeCalls = 0;
  const ctrl = new BattlePresentationController({
    onAnnounce: () => {},
    onImpact: () => { impacts += 1; },
    onImpactCue: () => { audioAfterSkip += 1; },
    onStopVoices: () => { voicesStopped += 1; },
    onComplete: () => { completeCalls += 1; },
  });
  ctrl.start({ decision: { battleId: "b", revision: 1 }, actions: [fakeAction], next: "command" });
  ctrl.setVisible(false);
  assert.equal(voicesStopped, 1);
  ctrl.advance(500);
  assert.equal(ctrl.state().elapsedBatchMs, 0, "hidden document does not advance timeline");
  ctrl.setVisible(true);
  ctrl.requestSkip();
  assert.equal(completeCalls, 1);
  assert.equal(audioAfterSkip, 0, "skip emits zero audio cues");
  ctrl.dispose();
  ctrl.requestSkip();
  assert.equal(completeCalls, 1, "disposed controller never re-fires complete");

  // Audio gain and concurrent cap invariants
  assert.equal(MAX_BATTLE_VOICES, 4);
  assert.equal(MAX_BATTLE_GAIN, 0.12);
  const spec = buildBattleVoiceSpec({
    family: "contact",
    frequencyHz: 260,
    durationMs: 142,
    gain: 0.9, // over-limit input must clamp to MAX_BATTLE_GAIN
    phase: "impact",
  });
  assert.ok(spec.gain <= MAX_BATTLE_GAIN);
});
