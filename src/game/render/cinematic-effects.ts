import type { PublicCombatEvent } from "../systems/combat-events.ts";
import type { BattleActorAnchors, BattleEffectRenderInput } from "./battle-creature-anim.ts";
import type { ContextAnimationProfile, TechniqueAnimationProfile } from "./technique-animation-profiles.ts";

type Canvas = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Timing = Pick<ContextAnimationProfile, "impactMs" | "endMs" | "pulseTimesMs"> & { releaseMs?: number };

const TAU = Math.PI * 2;
const unit = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const feet = (a: BattleActorAnchors) => ({ x: a.x + a.w / 2, y: a.y + a.h });
const scale = (a: BattleActorAnchors) => Math.max(3, Math.min(24, a.h * .074));

/** The controller rounds each Fast marker separately. Sampling its local
 * clock avoids a one-frame early flash, even at the last half-millisecond.
 * Standalone previews instead supply a normalized profile clock. */
function beat(input: BattleEffectRenderInput, profile: Timing) {
  const state = input.presentation?.activeAction?.profileId === input.cue.skillId
    ? input.presentation : undefined;
  const timing = state?.activeTiming ?? profile;
  const time = state?.localMs ?? input.elapsedMs / Math.max(input.durationMs, 1) * profile.endMs;
  const release = timing.releaseMs ?? 0;
  const landed = time >= timing.impactMs;
  const events: readonly PublicCombatEvent[] = landed ? state?.activeAction?.impact ?? [] : [];
  return {
    time,
    release,
    landed,
    events,
    progress: unit(time / Math.max(1, timing.endMs)),
    charge: unit(time / Math.max(1, release)),
    travel: unit((time - release) / Math.max(1, timing.impactMs - release)),
    decay: unit((time - timing.impactMs) / Math.max(1, timing.endMs - timing.impactMs)),
    pulses: state?.pulsesEmitted ?? (timing.pulseTimesMs ?? [])
      .slice(0, input.cue.bindPulses ?? 1).filter(marker => marker <= time).length,
  };
}

function stroke(ctx: Canvas, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Small, local pool of reflected light. Never tint the entire stage. */
function flare(ctx: Canvas, at: Point, radius: number, tint: string) {
  if (!ctx.createRadialGradient || radius <= 0) return;
  const light = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
  light.addColorStop(0, "#fffcdfed");
  light.addColorStop(.25, tint + "b0");
  light.addColorStop(1, tint + "00");
  ctx.fillStyle = light;
  ctx.fillRect(at.x - radius, at.y - radius, radius * 2, radius * 2);
}

function sparks(ctx: Canvas, at: Point, radius: number, tint: string, decay: number, ricochet: number) {
  const r = radius * (1 - decay);
  ctx.globalAlpha = 1 - decay;
  flare(ctx, at, r * 4, tint);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .22;
    const size = r * (i % 2 ? .28 : 1.1);
    const x = at.x + Math.cos(a) * size;
    const y = at.y + Math.sin(a) * size;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  stroke(ctx, tint, r * .22 + .5);
  ctx.fillStyle = "#ffffdc";
  ctx.fill();

  // Cinder throws hot fragments back against its flight. Physical hits
  // burst radially. Neither pattern draws from the combat RNG.
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = ricochet ? (.18 * i - .85) : i * 2.4;
    const dx = Math.cos(a) * (ricochet || 1);
    const dy = Math.sin(a);
    const distance = radius * (.3 + Math.sqrt(decay) * (1 + (i * 3) % 5) * (ricochet ? 2.6 : 1));
    const length = r * (1 + .54 * (i % 3));
    const x = at.x + dx * distance;
    const y = at.y + dy * distance + radius * decay * decay * 4;
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * length, y + dy * length);
  }
  if (ricochet) {
    // Short isolated embers on the same ballistic paths as the hot cores.
    ctx.setLineDash?.([.04, .35, .16, .18, 1, .31, .08, .28].map(v => v * radius));
    stroke(ctx, "#ff400f83", r * .32 + .6);
    stroke(ctx, "#ffae08", r * .15 + .4);
    stroke(ctx, "#fffada", r * .068 + .25);
  } else {
    stroke(ctx, "#fff8cb", r * .16 + .45);
    stroke(ctx, tint, r * .08 + .28);
  }
}

function coal(ctx: Canvas, from: Point, to: Point, q: number, r: number) {
  // A shallow parabola. Sample the tail on the same path as the live coal.
  const lift = Math.min(r * 3.8, Math.abs(to.x - from.x) * .12);
  const at = (t: number) => ({
    x: mix(from.x, to.x, t),
    y: mix(from.y, to.y, t) - lift * 4 * t * (1 - t),
  });
  const head = at(q);
  for (let i = -1; i <= 1; i++) {
    const tail = at(Math.max(0, q - (i ? .25 : .58)));
    const mid = at(Math.max(0, q - (i ? .11 : .26)));
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y + i * r * .82);
    ctx.quadraticCurveTo(mid.x, mid.y - lift * .12 + i * r * Math.sin(14 * q), head.x, head.y);
    stroke(ctx, "#ff45005e", r * (i ? .34 : .72));
    ctx.setLineDash?.([r * .16, r * .29, r * 1.15, r * .09]);
    ctx.lineDashOffset = (q * 7 + i * .14) * r;
    stroke(ctx, i ? "#ff7716" : "#ff5c00", r * (i ? .13 : .38));
    stroke(ctx, i ? "#ffd05c" : "#ffef87", r * (i ? .07 : .14));
    ctx.setLineDash?.([]);
  }
  for (let i = 0; i < 16; i++) {
    const t = (i * .381 + q) % 1;
    if (q < t * .62) continue;
    const mo = at(q - t * .62);
    const size = Math.max(1, (1 - t) * r * .28);
    ctx.fillStyle = i % 3 ? "#ffc339" : "#ff7028";
    ctx.fillRect(Math.round(mo.x), Math.round(mo.y + Math.sin(i * 11) * t * r * 2.1), size * 1.65, size);
  }
  flare(ctx, head, 3.6 * r, "#ff691b");
  ctx.beginPath();
  ctx.arc(head.x, head.y, r * .74, 0, TAU);
  stroke(ctx, "#ff5616", r * .6);
  stroke(ctx, "#ffda35", r * .37);
  ctx.fillStyle = "#ff6b06";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(head.x, head.y + r * .18, r * .54, 0, TAU);
  ctx.fillStyle = "#8b2514";
  ctx.fill();
  ctx.setLineDash?.([r * .12, r * .16, r * .2, r * .08]);
  stroke(ctx, "#ff9115", .22 * r);
  ctx.fillStyle = "#ffed69";
  ctx.fillRect(head.x - r * .52, head.y - r * .43, r * .56, r * .34);
}

function jet(ctx: Canvas, from: Point, to: Point, q: number, decay: number, r: number, floor: Point) {
  // The stream shuts off at the mouth first, then the last twist of water
  // breaks against the target. Do not stretch it back towards the caster.
  const tail = unit(decay * 3);
  if (tail < 1) {
    const x = (v: number) => mix(from.x, to.x, mix(tail, q, v));
    const y = (v: number) => mix(from.y, to.y, mix(tail, q, v)) - Math.sin(v * Math.PI) * r * .7;
    const twist = Math.sin((q + decay) * 11) * r;
    const width = r * (1 - tail ** 2);
    for (const edge of [0, 1, -1]) {
      ctx.beginPath();
      ctx.moveTo(x(0), y(0) - edge * r * .22);
      ctx.quadraticCurveTo(x(.25), y(.25) + edge * twist * 2, x(.5), y(.5));
      ctx.quadraticCurveTo(x(.75), y(.75) - edge * twist * 2, x(1), y(1) - edge * r * .36);
      if (!edge) {
        stroke(ctx, "#13558a8e", width * 1.86);
        stroke(ctx, "#23abf6ce", width * 1.56);
        stroke(ctx, "#a8eeffe5", width * .85);
      }
      ctx.setLineDash?.([r * 2, r * .21, r * .23, r * .73]);
      ctx.lineDashOffset = -(q * 13 + edge * .72) * r;
      stroke(ctx, edge ? "#e4fdff" : "#f2ffff", width * (edge ? .15 : .33));
      ctx.setLineDash?.([]);
    }
    if (q < 1) {
      // The spray travels with the stream and stays behind its leading edge.
      for (let i = 0; i < 8; i++) {
        const u = (q * 1.8 + i * .62) % 1;
        const size = r * (.13 + .06 * (i % 3));
        const rise = r * Math.sin(i * 9.1) * (1 + u);
        ctx.fillStyle = i % 2 ? "#98e1ff" : "#edffff";
        ctx.fillRect(x(u), y(u) + rise, size * 1.7, size);
      }
    }
  }
  flare(ctx, { x: mix(from.x, to.x, q), y: mix(from.y, to.y, q) }, r * 3 * (1 - decay), "#63d9ff");
  if (q < 1) return;
  ctx.globalAlpha = (1 - decay) * unit(decay * 5);
  ctx.beginPath();
  ctx.ellipse(floor.x, floor.y - 2, r * (1 + decay * 4), r * (.3 + decay * .7), 0, 0, TAU);
  ctx.fillStyle = "#559cc499";
  ctx.fill();
  stroke(ctx, "#a8e8ff", r * .16);
  ctx.globalAlpha = 1 - decay;
  const back = Math.sign(from.x - to.x);
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = .65 - i * .46;
    const d = (.7 + Math.sqrt(decay) * (2 + i % 3) * 1.8) * r;
    const dx = Math.cos(a) * back, dy = Math.sin(a);
    const x = to.x + dx * d;
    const y = to.y + dy * d + decay * decay * (floor.y - to.y);
    const width = r * (.19 + (i % 3) * .39) * (1 - decay);
    ctx.moveTo(x, y);
    ctx.lineTo(x + width * dx, y + width * (dy + decay));
  }
  stroke(ctx, "#1f95d798", r * .47);
  stroke(ctx, "#97ddff", r * .29);
  stroke(ctx, "#e4fdff", r * .16);
}

function thorn(ctx: Canvas, x: number, y: number, width: number, height: number, bend: number) {
  ctx.beginPath();
  ctx.moveTo(x - width, y);
  ctx.quadraticCurveTo(x - width, y - height * .65, x + bend, y - height);
  ctx.quadraticCurveTo(x + width, y - height * .42, x + width, y);
  ctx.fillStyle = "#534624";
  ctx.fill();
  stroke(ctx, "#362410", width * .52);
  stroke(ctx, "#928534", width * .32);
  stroke(ctx, "#f6ff82", width * .09);
}

function briars(ctx: Canvas, actor: BattleActorAnchors, target: BattleActorAnchors, b: ReturnType<typeof beat>, reduced: boolean) {
  const dir = actor.side === "player" ? 1 : -1;
  const r = scale(target);
  const to = feet(target);
  const half = target.w * .5;
  if (!reduced) {
    const from = feet(actor);
    from.x += dir * actor.w * .35;
    if (b.time < b.release) {
      const bud = { x: from.x, y: actor.y + actor.h * .32 };
      flare(ctx, bud, scale(actor) * b.charge * 3, "#c0d959");
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + b.charge * 2;
        const d = r * (1.9 - b.charge) * (1 + i % 3);
        ctx.fillStyle = i % 2 ? "#acda49" : "#fffa93";
        ctx.fillRect(bud.x + Math.cos(a) * d, bud.y + Math.sin(a) * d, r * .24, r * .15);
      }
      return;
    }
    // Stay short of the defending feet until the actual impact marker.
    const reach = b.landed ? to.x : to.x - dir * (half + r);
    const at = (q: number) => ({ x: mix(from.x, reach, q), y: mix(from.y, to.y, q) - 2 });
    const lead = at(b.travel);
    ctx.globalAlpha = 1 - b.decay;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    for (let i = 1; i <= 5; i++) {
      const p = at(i / 5 * b.travel);
      const knot = at((i - .3 - (i % 3) * .25) / 5 * b.travel);
      ctx.quadraticCurveTo(knot.x, knot.y - r * Math.sin(i * 2.4), p.x, p.y);
    }
    stroke(ctx, "#361f0fc4", r * 1.17);
    stroke(ctx, "#754c26", r * .88);
    stroke(ctx, "#462a0c", r * .44);
    ctx.setLineDash?.([r * .24, r * .13, r * .75, r * .28]);
    stroke(ctx, "#b8ca48", r * .28);
    ctx.setLineDash?.([]);
    for (const k of [.2, .6]) {
      const p = at(k);
      if (k < b.travel) thorn(ctx, p.x, p.y, .82 * r, Math.min(1, (b.travel - k) * 8) * r * (1.3 + k), -dir * r);
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#674025" : "#e8bb65";
      const t = (i * .38 + b.travel * 3) % 1;
      ctx.fillRect(lead.x - t * r * dir * 4, lead.y - Math.sin(t * Math.PI) * r * (1 + i * .43), r * .45, r * .32);
    }
    flare(ctx, lead, r * (1 + b.charge), "#c0d959");
    if (!b.landed) return;
  }
  const caught = b.events.some(e => e.kind === "condition" && e.target.side === target.side && e.to === "bind" &&
    (e.reason === "applied" || e.reason === "changed"));
  const height = r * (reduced ? 2.3 : 4.7 * unit(.4 + b.decay * 5));
  ctx.globalAlpha = reduced || caught ? 1 : 1 - b.decay;
  for (const side of [-1, 1]) {
    thorn(ctx, to.x + side * half * .55, to.y - 1, r, height, side * r * (caught ? -1.7 : 1.2));
  }
  if (caught) {
    ctx.beginPath();
    ctx.ellipse(to.x, to.y - height * .48, half * .87, r * .8, -.16, 0, TAU);
    stroke(ctx, "#26371c", r * .58);
    stroke(ctx, "#85b042", r * .34);
    stroke(ctx, "#edffa9", r * .12);
  }
}

/** Return true when this action completely owns the VFX pass. Creature
 * poses, camera cuts, numbers and gameplay stay with the engine. */
export function paintTechnique(
  ctx: Canvas, input: BattleEffectRenderInput, profile: TechniqueAnimationProfile, tint: string,
) {
  const { cue, playerAnchor, foeAnchor, reducedMotion } = input;
  const contact = profile.family === "contact" || profile.family === "charge";
  const id = profile.id;
  if (!contact && id !== "cinder" && id !== "torrent" && id !== "rootgrasp") return false;
  const b = beat(input, profile.timing);
  if (b.decay >= 1 || (reducedMotion && !b.landed)) return true;
  const dir = cue.attacker === "player" ? 1 : -1;
  const [actor, target] = dir > 0 ? [playerAnchor, foeAnchor] : [foeAnchor, playerAnchor];
  const from = actor.mouth ?? { x: actor.x + actor.w * (.5 + dir * .4), y: actor.y + actor.h * .42 };
  const r = scale(target);
  const shoulder = contact ? .34 : b.landed ? .17 : .38;
  const to = cue.hit
    ? target.chest ?? { x: target.x + target.w * (.5 - dir * shoulder), y: target.y + target.h * .45 }
    : { x: target.x + (dir > 0 ? 0 : target.w) - dir * r * 2, y: target.y + target.h * (contact ? .45 : id === "rootgrasp" ? .96 : .17) };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (b.landed && !cue.hit) {
    // A miss never paints an explosion, pool or binding roots over the target.
    ctx.globalAlpha = reducedMotion ? 1 : 1 - b.decay;
    ctx.beginPath();
    ctx.arc(to.x, to.y, r * 1.2, -2.7, -.5);
    stroke(ctx, "#fbebc0", r * .26);
    return true;
  }
  if (id === "rootgrasp") {
    briars(ctx, actor, target, b, reducedMotion);
    return true;
  }
  const water = id === "torrent";
  const color = water ? "#59c9ff" : id === "cinder" ? "#ff7414" : tint;
  if (reducedMotion) {
    ctx.beginPath();
    ctx.arc(to.x, to.y, r, 0, TAU);
    stroke(ctx, color, r * .47);
    return true;
  }
  if (contact && id === "strike" && actor.chest && cue.hit && b.travel > .38 && b.decay < .42) {
    // The leading paw sweeps down in front of the defender. Keep the
    // trailing edge through impact so the arc survives short frame budgets.
    const cut = unit((b.travel - .38) / .62);
    const fade = unit(b.decay / .42);
    const a = cut * (1 - fade);
    const cx = to.x - dir * r * (1 - cut) * 3.4;
    const cy = to.y + r * (cut - 1 + fade) * 1.2;
    ctx.globalAlpha = a;
    for (const lane of [-1, 1]) {
      const x = cx + dir * lane * r * .56;
      const y = cy + lane * r * .44;
      ctx.beginPath();
      ctx.moveTo(x - dir*r*2, y - r*3.4);
      ctx.quadraticCurveTo(x + dir*r*3.1, y, x - dir*r*1.6, y + r*3);
      ctx.quadraticCurveTo(x + dir*r*1.8, y, x - dir*r*2, y - r*3.4);
      ctx.fillStyle = "#ff9d24";
      ctx.fill();
      stroke(ctx, "#ff500c", .18*r);
      stroke(ctx, "#fff4b6", .09*r);
    }
    if (!b.landed) return true;
  }
  if (b.landed && !water) {
    const critical = b.events.some(e => e.kind === "critical");
    const force = id === "cinder" && target.chest ? 1.38 : 1;
    sparks(ctx, to, r * force * (critical ? 1.65 : 1.2), color, b.decay, id === "cinder" ? -dir : 0);
    return true;
  }
  if (contact) {
    if (b.time < b.release) return true;
    // Jaw contacts close from opposite directions. Other physical strikes
    // sweep inward, short of the defender on an evasion.
    const jaws = id === "nip" || id === "ironbite";
    const x = to.x - dir * (1 - b.travel) * r * 3;
    const y = to.y;
    ctx.globalAlpha = b.travel;
    if (id === "ram" || id === "stonefist") {
      const ground = feet(actor);
      for (let i = 0; i < 9; i++) {
        const lift = Math.sin(b.travel * Math.PI) * r * (1 + i % 4);
        const d = r * (.18 + .11 * (i % 3));
        ctx.fillStyle = i % 2 ? color : "#ffdb8c";
        ctx.fillRect(ground.x - dir * r * i * .9, ground.y - lift, d, d);
      }
      return true;
    }
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (jaws) {
        const edge = y + side * r * (4 - b.travel * 2.3);
        ctx.moveTo(x - dir * r * 1.4, edge);
        ctx.quadraticCurveTo(x + dir * r * .44, edge, x + dir * r, edge - side * r * 1.72);
        ctx.quadraticCurveTo(x + dir * r * .47, edge - side * r * .6, x - dir * r * 1.4, edge);
        ctx.fillStyle = "#fff8db";
        ctx.fill();
        stroke(ctx, color, r * .16);
      } else {
        ctx.moveTo(x - dir * r * 3, y - r * 2 + side * r * .6);
        ctx.quadraticCurveTo(x + dir * r * 1.25, y - r * .4, x - dir * r * .2, y + r * 2 + side * r * .6);
        stroke(ctx, "#7d3219a8", r * .61);
        stroke(ctx, color, r * .38);
        stroke(ctx, "#fff6da", r * .14);
      }
    }
    return true;
  }
  const size = Math.min(scale(actor), r * 1.4);
  if (b.time < b.release) {
    const energy = (.15 + b.charge * .85) * size;
    flare(ctx, from, energy * 3.5, color);
    ctx.fillStyle = color;
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + b.charge * 2;
      const d = (1.7 - b.charge) * size * (1 + i % 3);
      ctx.fillRect(from.x + Math.cos(a) * d, from.y + Math.sin(a) * d, energy * .17, energy * .17);
    }
    ctx.beginPath();
    ctx.arc(from.x, from.y, energy * .38, 0, TAU);
    ctx.fillStyle = "#fffdde";
    ctx.fill();
    stroke(ctx, color, energy * .16);
  } else {
    if (water) jet(ctx, from, to, b.travel, b.decay, size, feet(target));
    else coal(ctx, from, to, b.travel, size * (actor.chest ? 1.28 : 1));
  }
  return true;
}

function pact(ctx: Canvas, input: BattleEffectRenderInput, b: ReturnType<typeof beat>) {
  const { foeAnchor: foe, playerAnchor: player, cue, reducedMotion } = input;
  const start = input.pactOrigin ?? { x: player.x + player.w * .74, y: player.y + player.h * .51 };
  const target = { x: foe.x + foe.w * .5, y: foe.y + foe.h * .6 };
  const progress = reducedMotion ? 1 : 1 - (1 - unit(b.travel * 2.8)) ** 2;
  const x = mix(start.x, target.x, progress);
  const y = mix(start.y, target.y, progress) - Math.sin(Math.PI * progress) * foe.h * .36;
  const r = scale(foe);
  const settle = reducedMotion ? 0 : b.decay;
  // Until the controller fires impact, a rejected pact and an accepted
  // pact have identical pixels, including the path and the pulse cadence.
  const broken = b.landed && !cue.bindSuccess;
  if (!reducedMotion && !broken) {
    ctx.globalAlpha = (1 - settle) * .88;
    // Arch over the nearer companion, leaving a clear line back to the hand.
    const loft = progress * foe.h * .51;
    for (let i = -1; i <= 1; i++) {
      const bow = r * (1 + Math.sin(b.travel * 9) * .75) * i;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(mix(start.x, x, .25), mix(start.y, y, .25) - bow - loft, mix(start.x, x, .5), mix(start.y, y, .5) - loft);
      ctx.quadraticCurveTo(mix(start.x, x, .75), mix(start.y, y, .75) + bow - loft, x, y);
      stroke(ctx, "#92612e", r * .25);
      if (i) {
        ctx.setLineDash?.([r * 1.2, r * .22, r * .2, r * .24]);
        ctx.lineDashOffset = -b.travel * r * 12;
      }
      stroke(ctx, i ? "#fada85" : "#fcfff4", r * .14);
      ctx.setLineDash?.([]);
    }
  }
  ctx.globalAlpha = broken ? 1 - settle : 1;
  flare(ctx, { x, y }, r * (2 + b.pulses), broken ? "#ff6c35" : "#ffcb58");
  ctx.beginPath();
  ctx.arc(x, y, r * .53, 0, TAU);
  ctx.fillStyle = broken ? "#fd966e" : "#fff7cf";
  ctx.fill();
  for (let i = 0; i < b.pulses; i++) {
    const radius = r * (broken ? 2 + i * 1.2 + settle * 4 : (2.2 + i * 1.3) * (1 - settle * .7));
    ctx.beginPath();
    if (broken) {
      const gap = r * (1 + 2 * settle);
      ctx.arc(x - gap, y, radius, 2.15, 4.18);
      ctx.moveTo(x + gap + radius * Math.cos(-1), y + radius * Math.sin(-1));
      ctx.arc(x + gap, y, radius, -1, 1);
    } else {
      ctx.arc(x, y, radius, 0, TAU);
    }
    stroke(ctx, broken ? "#a83e1e" : "#a06824", r * .32);
    stroke(ctx, i % 2 ? "#fffdee" : "#ffd066", r * .17);
  }
  if (b.landed && !broken) {
    ctx.beginPath();
    const size = r * (1.6 - settle * .4);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * .7, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size * .7, y);
    ctx.lineTo(x, y - size);
    stroke(ctx, "#ffffed", r * .29);
  }
}

export function paintTransition(ctx: Canvas, input: BattleEffectRenderInput, profile: ContextAnimationProfile) {
  const id = profile.id;
  if (id !== "bind" && id !== "knockout" && id !== "switch-in" && id !== "switch-out") return false;
  const b = beat(input, profile);
  if (b.progress >= 1) return true;
  if (id === "bind") {
    pact(ctx, input, b);
    return true;
  }
  const ko = id === "knockout";
  const arriving = id === "switch-in";
  if ((ko || arriving || input.reducedMotion) && !b.landed) return true;
  const subject = input.cue.attacker === "player" ? input.playerAnchor : input.foeAnchor;
  const { x, y } = feet(subject);
  const t = input.reducedMotion ? .48 : arriving || ko ? b.decay : b.progress;
  const r = scale(subject);
  ctx.globalAlpha = 1 - t * .83;
  ctx.beginPath();
  ctx.ellipse(x, y - 2, r * (arriving ? 2 + 4 * t : 6 - t * 4), r, 0, 0, TAU);
  stroke(ctx, ko ? "#907f71" : "#5b926f", r * .35);
  stroke(ctx, ko ? "#ffdfaf" : "#e1ffdb", r * .17);
  for (let i = 0; i < 9; i++) {
    const d = r * (.19 + .12 * (i % 3));
    const q = arriving ? 1 - t : t;
    ctx.fillStyle = i % 2 ? "#fff1bb" : ko ? "#ffc875" : "#c6f9cd";
    ctx.fillRect(x + Math.sin(i * 2.4) * subject.w * .44, y - q * subject.h * (.55 + i * .08), d, d);
  }
  return true;
}

/** Victory is a settled outcome, never inferred from damage or a KO.
 * The camera only returns to the winner once the KO cut has finished. */
export function paintVictory(ctx: Canvas, hero: BattleActorAnchors, elapsedMs: number, reducedMotion: boolean) {
  if (elapsedMs < 0 || elapsedMs >= 1050) return;
  const t = reducedMotion ? .5 : elapsedMs / 1050;
  const source = feet(hero);
  const gold = scale(hero);
  ctx.save();
  ctx.globalAlpha = reducedMotion ? .8 : Math.sin(t * Math.PI);
  for (let i = -1; i <= 1; i++) {
    const px = source.x + i * hero.w * .23;
    const py = hero.y + gold * (2.3 + Math.abs(i) * 1.4 - t * 2);
    flare(ctx, { x: px, y: py }, gold * 1.9, "#ffaf3b");
    ctx.fillStyle = "#fffbc9";
    ctx.fillRect(px - gold * .6, py - gold * .12, gold * 1.2, gold * .24);
    ctx.fillRect(px - gold * .12, py - gold * .8, gold * .24, gold * 1.6);
  }
  ctx.restore();
}
