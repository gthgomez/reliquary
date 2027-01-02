import { CINE_RIG, cineLunge } from "./cine-rig.ts";
import type { BattleLayout } from "./battle-scene.ts";
import type { BattlePresentationState } from "./battle-presentation.ts";
import type { BattleAnimSide as Side } from "./battle-creature-anim.ts";
import { TECHNIQUE_ANIMATION_PROFILES } from "./technique-animation-profiles.ts";

export type Shot = keyof typeof CINE_RIG;
export type Pose = "watch" | "prepare" | "release" | "recoil";
export type BattleGate = {
  w: number; h: number; status: number; dock: number; dockLeft: number;
  pixelRatio?: number; portrait: boolean; trial: boolean; reduce: boolean; fast: boolean;
};
export type Movement = { pose: Pose; dx: number; lift: number; opacity: number };

/** Read-only sampling. The same batch markers drive both damage and the cuts.
 * On short attacks the two-shot runs continuously through contact. */
export function directBattle(g: BattleGate, state?: BattlePresentationState) {
  const action = state?.playing ? state.activeAction : null;
  const timing = state?.activeTiming;
  const id = action?.profileId;
  const move = id ? TECHNIQUE_ANIMATION_PROFILES[id] : undefined;
  const actor: Side = action?.actor?.side === "foe" ? "foe" : "player";
  const target = actor === "player" ? "foe" : "player";
  const t = state?.localMs ?? 0;
  const release = timing?.releaseMs ?? 0;
  const hit = timing?.impactMs ?? 0;
  const end = timing?.endMs ?? 1;
  const landed = t >= hit;
  const progress = Math.min(1, t / Math.max(1, end));
  const recovery = Math.max(0, (t - hit) / Math.max(1, end - hit));
  const striking = move?.family === "contact" || move?.family === "charge";
  const binding = id === "bind";
  const hurt = landed && action?.impact.some(e => e.kind === "damage" && e.amount > 0 && e.target.side === target);
  const close = (side: Side) => side === "player" ? "allyClose" : "foeClose";
  let shot: Shot = g.trial ? "trial" : "idle";
  if (!g.reduce) {
    if (move && move.family !== "aura") {
      shot = "side";
      if (!g.fast && !striking && end >= 680 && release >= 190 && t < release) shot = close(actor);
      else if (!g.fast && end >= 650 && hurt && id !== "rootgrasp") shot = close(target);
    } else if (id === "knockout") shot = close(actor);
    else if (binding) shot = "side";
  }
  const hero: Side | null = shot === "allyClose" ? "player" : shot === "foeClose" ? "foe" : null;
  const active = shot === "side" || !!hero;
  const open = g.dockLeft > .50;
  const ratio = g.pixelRatio ?? 1;
  const safeTop = g.status + Math.min(3 * ratio, .01 * g.h);
  const near = Math.max(safeTop + 1, (open ? g.h : g.dock) - Math.min(.021 * g.h, 4 * ratio));
  const room = Math.max(1, near - safeTop);
  const view = CINE_RIG[shot];

  // Track a pounce in the *same* coordinate system as the foot marks,
  // shadows, backdrop and hit sockets. At the apex the launch pad can
  // leave the shot, but both creatures must stay within the gate.
  const pair = actor === "player"
    ? action?.actor?.speciesId === "emberkit" && action.target?.speciesId === "gutterrat"
    : action?.actor?.speciesId === "gutterrat" && action.target?.speciesId === "emberkit";
  const tracking = pair && striking && shot === "side" && !g.fast && !g.portrait && !g.trial;
  const approach = Math.max(0, Math.min(1, (t - release) / Math.max(1, hit - release)));
  const retreat = Math.max(0, Math.min(1, (recovery - .15) / .85));
  const ease = (u: number) => u * u * (3 - 2 * u);
  const travel = ease(approach) * (1 - ease(retreat));
  const track = tracking ? (actor === "player" ? -.085 : .085) * travel : 0;
  const entering = id === "entry" && action?.actor?.speciesId === "gutterrat" && !g.reduce && !g.fast;
  function mark(side: Side) {
    const ally = side === "player";
    const src = view[side];
    if (hero) return { x: (g.portrait && hero === side ? .5 : src.x) * g.w, y: .86 * g.h,
      height: Math.min(src.h * g.h, .86 * g.h - safeTop), maxW: g.w * (g.portrait ? .94 : .66) };
    if (active) {
      const floor = g.portrait ? g.h * .686 : src.y * g.h;
      return { x: (binding && ally ? .35 : g.portrait ? (ally ? .25 : pair && striking ? .715 : .75) : src.x + track) * g.w,
        y: floor, height: Math.min(floor - safeTop, src.h * g.h * (binding && ally ? .54 : 1)),
        maxW: g.w * (binding && ally ? .275 : g.portrait ? .46 : .398) };
    }
    const x = g.w * (g.portrait ? (ally ? .28 : .746) : src.x);
    // The near actor can sit beside a right-aligned dock. Never count the
    // space underneath a full-width command menu, even at large text sizes.
    const minRead = Math.min(room * .84, 36 * ratio);
    const y = ally ? Math.min(near, src.y * g.h)
      : open ? Math.min(src.y * g.h, g.dock - .024 * g.h)
      : near - Math.min(room * (g.portrait ? .405 : .24), room - minRead);
    const height = ally ? Math.min(src.h * g.h, room * (open ? .91 : .90))
      : Math.min(y - safeTop, Math.max(minRead, open ? src.h * g.h : room * (g.portrait ? .475 : .62)));
    const maxW = Math.min(2 * Math.min(x, g.w - x) - 6, g.w * (ally ? (g.portrait ? .52 : .474) : g.portrait ? .338 : .35));
    return { x, y, height: Math.max(1, height), maxW };
  }
  const player = mark("player"), foe = mark("foe");
  function moveActor(side: Side, selfWidth: number, otherWidth: number): Movement {
    const m: Movement = { pose: "watch", dx: 0, lift: 0, opacity: 1 };
    const facing = side === "player" ? 1 : -1;
    if (g.reduce) return m;
    if (entering && side === "foe") {
      // A scurry from the hedge, with a short braking skid at the pad.
      const approach = end === 1200 ? ease(Math.min(1, t / 390)) : progress;
      m.dx = g.w * (g.portrait ? .12 : .29) * (1 - approach) ** 1.35;
    } else if (id === "knockout" && actor === side) {
      m.pose = "recoil";
      m.opacity = 1 - recovery * recovery;
      m.lift = -recovery * .045 * g.h;
    } else if (id === "switch-in" && actor === side) {
      m.opacity = landed ? Math.min(1, 2 * recovery) : 0;
      m.dx = -facing * .09 * g.w * (1 - recovery) ** 2;
    } else if (id === "switch-out" && actor === side) {
      m.opacity = 1 - progress;
      m.dx = -facing * .10 * g.w * progress ** 2;
    } else if (binding && side === "foe") {
      if (landed && action?.result === "success") {
        m.dx = -.20 * g.w * recovery ** 2;
        m.opacity = 1 - recovery ** 2;
      }
      else if (state?.pulsesEmitted) m.dx = .004 * g.w * Math.sin(t * .08);
    } else if (move && side === actor) {
      const back = timing?.recoveryStartMs ?? hit;
      const retreat = Math.max(0, (t - back) / Math.max(1, end - back));
      m.pose = t < release || retreat > .52 || move.family === "aura" ? "prepare" : "release";
      if (striking) {
        const jump = cineLunge(t < hit ? (t - release) / Math.max(1, hit - release) : 1 - retreat);
        const gap = action?.result === "miss" ? .085 * g.w : -.038 * g.w;
        m.dx = facing * jump.advance * Math.max(0, foe.x - player.x - (selfWidth + otherWidth) / 2 - gap);
        m.lift = jump.lift * (side === "player" ? player.height : foe.height);
      }
    } else if (side === target && hurt) {
      m.pose = recovery < .88 ? "recoil" : "watch";
      // Rapid displacement then a longer planted recovery. Keep the target
      // inside the image even with a large near-side tail in portrait.
      const kick = Math.sin(Math.PI * (1 - (1 - recovery) ** 2));
      const x = side === "player" ? player.x : foe.x;
      const margin = (side === "player" ? x : g.w - x) - selfWidth * (pair ? .625 : .5);
      const reach = pair ? (action?.critical ? .067 : .043) : .014;
      m.dx = -facing * kick * Math.min(Math.max(0, margin - 2), (hero ? .054 : reach) * g.w);
      m.lift = Math.min(g.h * .022, Math.max(0, (side === "player" ? player : foe).y - safeTop
        - (side === "player" ? player : foe).height)) * Math.sin(Math.PI * Math.min(1, recovery * 1.8));
    }
    return m;
  }
  return { shot, hero, binding, bindResult: !binding ? undefined : action?.result === "success" ? "accepted" as const : "rejected" as const, active, player, foe, moveActor, progress, id, safeTop,
    entering, tracking, track, travel, pair,
    actor, striking, casting: !!move && !striking && move.family !== "aura", recovery,
    hit, end, release, time: t, hurt, miss: action?.result === "miss" };
}

export type FramePlan = ReturnType<typeof directBattle> & { sigil?: string };

/** Keep DOM clearance probes in the same camera space as the drawing code. */
export function shotLayout(base: BattleLayout, plan: FramePlan, g: BattleGate,
  player: { w: number; h: number }, foe: { w: number; h: number }): BattleLayout {
  const p = plan.player, f = plan.foe;
  return {
    ...base, groundY: p.y, uiReserveTop: g.dock,
    player: { cx: p.x, cy: p.y - player.h / 2, feetY: p.y, size: player.h, scale: 1, targetHeight: player.h },
    foe: { cx: f.x, cy: f.y - foe.h / 2, feetY: f.y, x: f.x - foe.w / 2, y: f.y - foe.h,
      targetHeight: foe.h, w: foe.w, h: foe.h },
  };
}
