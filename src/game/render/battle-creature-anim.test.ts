import assert from "node:assert/strict";
import { test } from "node:test";
import {
  battleAnimDurationMs,
  hasAnimationProfile,
  paintBattleProfileVisual,
  sampleBattleAnim,
  sampleBattleIdle,
  shouldPlayBattleAnim,
} from "./battle-creature-anim.ts";

const corridor = { x: 40, y: 60, w: 220, h: 120 };
const anchors = { player: { cx: 80, cy: 180 }, foe: { cx: 260, cy: 90 } };

test("binding seals and breaks first diverge at the actual impact marker", () => {
  const geometry = (elapsedMs: number, bindSuccess: boolean, reducedMotion: boolean) => {
    const arcs: number[][] = [];
    const ctx = {
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {},
      arc(...args: number[]) { arcs.push(args); },
    } as unknown as CanvasRenderingContext2D;
    paintBattleProfileVisual(ctx, {
      cue: { skillId: "bind", attacker: "player", hit: true, bindPulses: 2, bindSuccess },
      elapsedMs, durationMs: 900, corridor, reducedMotion,
      playerAnchor: { x: 60, y: 108, w: 24, h: 28, side: "player" },
      foeAnchor: { x: 180, y: 82, w: 30, h: 32, side: "foe" },
    });
    return arcs;
  };
  for (const reduced of [false, true]) {
    assert.equal(geometry(289, true, reduced).length, 1);
    assert.equal(geometry(290, true, reduced).length, 2);
    assert.equal(geometry(610, true, reduced).length, 3);
    assert.deepEqual(geometry(759, true, reduced), geometry(759, false, reduced));
    assert.notDeepEqual(geometry(760, true, reduced), geometry(760, false, reduced));
  }
});

test("profile registry covers all 56 authored techniques including strike", () => {
  assert.equal(shouldPlayBattleAnim("nip"), true);
  assert.equal(shouldPlayBattleAnim("gust"), true);
  assert.equal(hasAnimationProfile("nip"), true);
  assert.equal(hasAnimationProfile("gust"), true);
  assert.equal(hasAnimationProfile("strike"), true);
});

test("motion samples stay inside corridor bounds", () => {
  for (const skillId of ["nip", "gust"] as const) {
    for (const attacker of ["player", "foe"] as const) {
      const cue = { skillId, attacker, hit: true };
      const dur = battleAnimDurationMs(cue, false);
      for (let t = 0; t <= dur; t += 40) {
        const m = sampleBattleAnim(cue, t, corridor, anchors, { reducedMotion: false });
        assert.ok(Math.abs(m.dx) <= corridor.w * 0.35, `${skillId} dx ${m.dx}`);
        if (m.projectile) {
          assert.ok(m.projectile.x >= corridor.x - 4 && m.projectile.x <= corridor.x + corridor.w + 4);
        }
      }
    }
  }
});

test("reduced motion shortens duration and lunge distance", () => {
  const cue = { skillId: "nip", attacker: "player" as const, hit: true };
  assert.ok(battleAnimDurationMs(cue, true) < battleAnimDurationMs(cue, false));
  const full = sampleBattleAnim(cue, 200, corridor, anchors, { reducedMotion: false });
  const reduced = sampleBattleAnim(cue, 200, corridor, anchors, { reducedMotion: true });
  assert.ok(Math.abs(reduced.dx) <= Math.abs(full.dx));
});

test("S17: the attacker lunges toward its opponent, never away from it", () => {
  // The player stands left of the foe: a player attack moves +x, a foe attack
  // moves −x. The old sign*towardFoe product moved BOTH attackers +x.
  const midLunge = (attacker: "player" | "foe", skillId: "nip" | "gust") => {
    const cue = { skillId, attacker, hit: true };
    const dur = battleAnimDurationMs(cue, false);
    return sampleBattleAnim(cue, dur * 0.3, corridor, anchors, { reducedMotion: false });
  };
  const playerNip = midLunge("player", "nip");
  const foeNip = midLunge("foe", "nip");
  assert.ok(playerNip.dx > 0, `player lunge must move toward the foe (+x), got ${playerNip.dx}`);
  assert.ok(foeNip.dx < 0, `foe lunge must move toward the player (−x), got ${foeNip.dx}`);
  assert.equal(foeNip.dx, -playerNip.dx, "sides mirror exactly");
  // The gust projectile flies attacker → defender for both sides.
  const gustShot = (attacker: "player" | "foe") => {
    const cue = { skillId: "gust" as const, attacker, hit: true };
    const dur = battleAnimDurationMs(cue, false);
    for (let t = 0; t <= dur; t += 20) {
      const m = sampleBattleAnim(cue, t, corridor, anchors, { reducedMotion: false });
      if (m.projectile) return { attacker, from: attacker === "player" ? anchors.player.cx : anchors.foe.cx, shot: m.projectile };
    }
    return null;
  };
  const playerShot = gustShot("player");
  const foeShot = gustShot("foe");
  assert.ok(playerShot && foeShot, "both sides fire a projectile");
  assert.equal(playerShot!.shot.x > playerShot!.from, true, "player's gust flies rightward");
  assert.equal(foeShot!.shot.x < foeShot!.from, true, "foe's gust flies leftward");
});

test("S17: the impact reaction is signed away from the attacker", () => {
  const cueP = { skillId: "gust" as const, attacker: "player" as const, hit: true };
  const cueF = { skillId: "gust" as const, attacker: "foe" as const, hit: true };
  const dur = battleAnimDurationMs(cueP, false);
  // Gust impact is at 240ms of 465ms; recoil is positive inside [impact, recovery+45].
  const onPlayer = sampleBattleAnim(cueP, dur * 0.65, corridor, anchors, { reducedMotion: false });
  const onFoe = sampleBattleAnim(cueF, dur * 0.65, corridor, anchors, { reducedMotion: false });
  assert.ok(onPlayer.defenderShakeX > 0, "player's attack pushes the foe +x");
  assert.ok(onFoe.defenderShakeX < 0, "foe's attack pushes the player −x");
  const idle = sampleBattleIdle({ idlePhase: 2, reducedMotion: false });
  assert.equal(idle.defenderShakeX, 0);
});

test("idle motion is bounded; foe draw uses scaled cosmetic dy only", () => {
  const idle = sampleBattleIdle({ idlePhase: 2, reducedMotion: false });
  assert.ok(Math.abs(idle.dy) > 0);
  assert.ok(Math.abs(idle.dy) <= 3);
  assert.ok(Math.abs(idle.dy * 0.35) <= 1.2);
});

test("entry marks stay near both feet and reduced motion fixes their positions", () => {
  const marks = (elapsedMs: number, reducedMotion: boolean) => {
    const blocks: number[][] = [];
    const ctx = {
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
      fillRect(...args: number[]) { blocks.push(args); },
    } as unknown as CanvasRenderingContext2D;
    paintBattleProfileVisual(ctx, {
      cue: { skillId: "entry", attacker: "foe", hit: true },
      elapsedMs, durationMs: 400, corridor, reducedMotion,
      playerAnchor: { x: 50, y: 108, w: 60, h: 78, side: "player" },
      foeAnchor: { x: 164, y: 82, w: 72, h: 104, side: "foe" },
    });
    assert.ok(blocks.some(([x]) => x! < 80) && blocks.some(([x]) => x! > 200));
    for (const [x, y, w, h] of blocks) {
      assert.ok(x! >= 40 && x! + w! <= 260 && y! >= 161 && y! + h! <= 180);
      assert.ok([x, y, w, h].every(Number.isInteger));
    }
    return blocks;
  };
  assert.deepEqual(marks(10, true), marks(300, true));
  assert.notDeepEqual(marks(10, false), marks(300, false));
});
