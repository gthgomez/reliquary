import assert from "node:assert/strict";
import test from "node:test";
import type { ActionResult } from "../systems/battle-session.ts";
import type { PublicCombatEvent } from "../systems/combat-events.ts";
import { paintBattleProfileVisual, sampleBattleAnim, type BattleEffectRenderInput } from "./battle-creature-anim.ts";
import { BattlePresentationController } from "./battle-presentation.ts";
import { paintVictory } from "./cinematic-effects.ts";
import { CONTEXT_ANIMATION_PROFILES, TECHNIQUE_ANIMATION_PROFILES } from "./technique-animation-profiles.ts";

const field = {
  playerAnchor: { x: 40, y: 80, w: 130, h: 120, side: "player", mouth: { x: 155, y: 120 } },
  foeAnchor: { x: 340, y: 70, w: 110, h: 100, side: "foe", mouth: { x: 355, y: 100 } },
  corridor: { x: 0, y: 40, w: 500, h: 200 },
  reducedMotion: false,
} as const;

function draw(skillId: string, elapsedMs: number, options: Partial<BattleEffectRenderInput> = {}) {
  const paths: Record<string, number[][]> = {};
  let ops = 0;
  const canvas = {
    save() {}, restore() {}, rect() {}, clip() {}, closePath() {}, fill() {}, stroke() {},
    createRadialGradient() { return { addColorStop() {} }; },
  };
  for (const op of ["beginPath", "moveTo", "lineTo", "quadraticCurveTo", "fillRect", "arc", "ellipse"]) {
    Object.assign(canvas, { [op](...coords: number[]) {
      assert.ok(coords.every(Number.isFinite), op);
      (paths[op] ??= []).push(coords);
      ops++;
    } });
  }
  const durationMs = TECHNIQUE_ANIMATION_PROFILES[skillId]?.timing.endMs ??
    CONTEXT_ANIMATION_PROFILES[skillId as keyof typeof CONTEXT_ANIMATION_PROFILES].endMs;
  paintBattleProfileVisual(canvas as unknown as CanvasRenderingContext2D, {
    ...field, cue: { skillId, attacker: "player", hit: true }, durationMs, elapsedMs, ...options,
  });
  assert.ok(ops <= 32, skillId + " at " + elapsedMs + " uses " + ops + " operations");
  return paths;
}

test("signature attacks launch at the moving jaw, hit the near shoulder and never draw a spare orb", () => {
  for (const skillId of ["cinder", "torrent"]) {
    const { releaseMs, impactMs } = TECHNIQUE_ANIMATION_PROFILES[skillId].timing;
    for (const attacker of ["player", "foe"] as const) {
      const cue = { skillId, attacker, hit: true };
      const origin = attacker === "player" ? field.playerAnchor.mouth : field.foeAnchor.mouth;
      const target = attacker === "player" ? field.foeAnchor : field.playerAnchor;
      assert.deepEqual(draw(skillId, releaseMs - 1, { cue }).arc[0].slice(0, 2), [origin.x, origin.y]);
      assert.equal(draw(skillId, releaseMs, { cue }).moveTo[0][0], origin.x);
      const at = (impactMs + releaseMs) * .5;
      const motion = sampleBattleAnim(cue, at, field.corridor, { player: { cx: 95, cy: 140 }, foe: { cx: 395, cy: 120 } });
      assert.equal(motion.projectile, undefined);
      const hit = draw(skillId, impactMs, { cue });
      const miss = draw(skillId, impactMs, { cue: { ...cue, hit: false } });
      assert.notDeepEqual(hit, miss);
      assert.equal(miss.lineTo, undefined);
      assert.equal(miss.ellipse, undefined);
      const [cx, , radius] = miss.arc[0];
      assert.ok(attacker === "player" ? cx + radius < target.x : cx - radius > target.x + target.w);
      if (skillId === "torrent") assert.equal(hit.ellipse[0][1], target.y + target.h - 2);
      else {
        const x = hit.moveTo[0][0];
        assert.ok(x > target.x && x < target.x + target.w);
      }
    }
  }
});

test("Fast uses the rounded presentation marker. A failed bind looks identical until resolution", () => {
  const frame = (skillId: "bind" | "knockout" | "rootgrasp", time: number, success: boolean, impact: PublicCombatEvent[] = []) => {
    const ctl = new BattlePresentationController({
      onAnnounce() {}, onImpact() {}, onComplete() {},
    }, { speed: "fast" });
    const action: ActionResult = {
      id: "marker", actor: null, target: null, announce: [], observations: [],
      before: {} as ActionResult["before"], after: {} as ActionResult["after"],
      action: skillId === "rootgrasp" ? "technique" : skillId, profileId: skillId, bindChance: .85, impact,
      result: success ? "success" : "failure",
    };
    ctl.start({decision: { battleId: "test", revision: 0 }, actions: [action], next: "command"});
    for (let i = 0; i < time; i += 50) ctl.advance(Math.min(50, time - i));
    return draw(skillId, time, {
      cue: { skillId, attacker: "player", hit: success, bindPulses: 3, bindSuccess: success },
      presentation: ctl.state(),
    });
  };
  assert.equal(frame("bind", 130, true).arc.length, 1);
  assert.equal(frame("bind", 131, true).arc.length, 2);
  assert.deepEqual(frame("bind", 341, true), frame("bind", 341, false));
  assert.notDeepEqual(frame("bind", 342, true), frame("bind", 342, false));
  const victory = [{ kind: "completed", outcome: "victory" } as PublicCombatEvent];
  assert.deepEqual(frame("knockout", 49, true), frame("knockout", 49, true, victory));
  assert.deepEqual(frame("knockout", 50, true), frame("knockout", 50, true, victory));
  assert.equal(frame("knockout", 49, true).ellipse, undefined);
  assert.equal(frame("knockout", 50, true).ellipse.length, 1);
  const caught = [{ kind: "condition", target: { side: "foe" }, to: "bind", reason: "applied" } as PublicCombatEvent];
  assert.equal(frame("rootgrasp", 231, true, caught).ellipse, undefined);
  assert.equal(frame("rootgrasp", 232, true).ellipse, undefined);
  assert.equal(frame("rootgrasp", 232, false, caught).ellipse, undefined);
  assert.equal(frame("rootgrasp", 232, true, caught).ellipse.length, 1);
});

test("pact threads start at the caster, travel over the ally and stay local in reduced motion", () => {
  const pactOrigin = { x: 5, y: 135 };
  const cue = { skillId: "bind", attacker: "player", hit: true, bindSuccess: true, bindPulses: 3 } as const;
  const threads = draw("bind", 650, { cue, pactOrigin });
  assert.deepEqual(threads.moveTo[0], [5, 135]);
  assert.ok(threads.quadraticCurveTo[0][3] < pactOrigin.y);
  assert.equal(threads.arc.length, 4);
  const frozen = draw("bind", 650, { cue, pactOrigin, reducedMotion: true });
  assert.equal(frozen.moveTo, undefined);
  assert.deepEqual(frozen, draw("bind", 755, { cue, pactOrigin, reducedMotion: true }));
});

test("switching stays continuous at impact and the victory flourish ends", () => {
  const { impactMs } = CONTEXT_ANIMATION_PROFILES["switch-out"];
  const before = draw("switch-out", impactMs - 1).ellipse[0];
  const after = draw("switch-out", impactMs).ellipse[0];
  assert.ok(before[2] > after[2] && before[2] - after[2] < 1);
  const arrive = CONTEXT_ANIMATION_PROFILES["switch-in"].impactMs;
  assert.equal(draw("switch-in", arrive - 1).ellipse, undefined);
  assert.equal(draw("switch-in", arrive).ellipse.length, 1);
  const marks = (elapsed: number, reduced: boolean) => {
    const pixels: number[][] = [];
    const canvas = { save() {}, restore() {}, fillRect(...args: number[]) { pixels.push(args); } };
    paintVictory(canvas as unknown as CanvasRenderingContext2D, field.playerAnchor, elapsed, reduced);
    return pixels;
  };
  assert.equal(marks(-1, false).length, 0);
  assert.ok(marks(400, false).length);
  assert.notDeepEqual(marks(400, false), marks(600, false));
  assert.deepEqual(marks(400, true), marks(600, true));
  assert.equal(marks(1050, false).length, 0);
});

test("cinematic effects stay within budget throughout travel. Instant is silent, reduced is local and still", () => {
  for (const skillId of ["cinder", "torrent", "rootgrasp", "strike", "nip", "ram"]) {
    const { impactMs, endMs } = TECHNIQUE_ANIMATION_PROFILES[skillId].timing;
    for (let t = 0; t < endMs; t += 11) draw(skillId, t);
    assert.deepEqual(draw(skillId, impactMs, { durationMs: 0 }), {});
    assert.deepEqual(draw(skillId, impactMs - 1, { reducedMotion: true }), { beginPath: [[]] });
    assert.deepEqual(draw(skillId, impactMs, { reducedMotion: true }), draw(skillId, endMs - 1, { reducedMotion: true }));
  }
});
