import { paintTechnique, paintTransition } from "./cinematic-effects.ts";
import type { BattlePresentationState } from "./battle-presentation.ts";
import { ELEMENTS } from "../content.ts";
import type { ElementId } from "../types.ts";
import {
  resolveAnimationProfile,
  TECHNIQUE_ANIMATION_PROFILES,
  type AnimationFamily,
} from "./technique-animation-profiles.ts";

export type BattleAnimSide = "player" | "foe";

export type BattleAnimCue = {
  skillId: string;
  attacker: BattleAnimSide;
  hit: boolean;
  element?: ElementId;
  bindPulses?: number;
  bindSuccess?: boolean;
};

export type BattleSpriteMotion = {
  dx: number;
  dy: number;
  defenderShakeX: number;
  projectile?: {
    x: number;
    y: number;
    r: number;
    alpha: number;
  };
};

export type BattleAnimSampleOptions = {
  reducedMotion?: boolean;
  idlePhase?: number;
  speed?: "normal" | "fast" | "instant";
};

export interface BattleActorAnchors {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly side: BattleAnimSide;
  readonly mouth?: { x: number; y: number };
  readonly chest?: { x: number; y: number };
}

export interface BattleEffectRenderInput {
  readonly cue: BattleAnimCue;
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly corridor: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly playerAnchor: BattleActorAnchors;
  readonly foeAnchor: BattleActorAnchors;
  readonly reducedMotion: boolean;
  readonly environment?: "briar-road";
  readonly presentation?: BattlePresentationState;
  readonly pactOrigin?: { x: number; y: number };
}

const IDLE_AMP = 2.1;
const MAX_MOTES = 32;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOut(t: number): number {
  const u = 1 - t;
  return 1 - u * u;
}

function easeIn(t: number): number {
  return t * t;
}

export function battleAnimDurationMs(cue: BattleAnimCue, reducedMotion?: boolean): number {
  const resolved = resolveAnimationProfile(cue.skillId);
  if (resolved?.kind === "technique") {
    const rawEnd = resolved.profile.timing.endMs;
    if (!cue.hit) {
      return reducedMotion ? Math.max(100, Math.round(rawEnd * 0.6)) : rawEnd;
    }
    return reducedMotion ? Math.max(100, Math.round(rawEnd * 0.6)) : rawEnd;
  }
  if (resolved?.kind === "context") {
    const rawEnd = resolved.profile.endMs;
    if (rawEnd <= 0) return 0;
    return reducedMotion ? Math.max(100, Math.round(rawEnd * 0.6)) : rawEnd;
  }
  return reducedMotion ? 100 : 200;
}

export function hasAnimationProfile(skillId: string): boolean {
  return resolveAnimationProfile(skillId) !== null;
}

export function shouldPlayBattleAnim(skillId: string): boolean {
  return skillId === "nip" || skillId === "gust";
}

/** Sample cosmetic motion; does not affect combat numbers. */
export function sampleBattleIdle(options: BattleAnimSampleOptions = {}): BattleSpriteMotion {
  if (options.reducedMotion) {
    return { dx: 0, dy: 0, defenderShakeX: 0 };
  }
  const idle =
    (options.idlePhase ?? 0) > 0
      ? Math.sin((options.idlePhase ?? 0) * 2.1) * IDLE_AMP
      : 0;
  return { dx: 0, dy: idle, defenderShakeX: 0 };
}

export function sampleBattleAnim(
  cue: BattleAnimCue,
  elapsedMs: number,
  corridor: { x: number; y: number; w: number; h: number },
  anchors: { player: { cx: number; cy: number }; foe: { cx: number; cy: number } },
  options: BattleAnimSampleOptions = {},
): BattleSpriteMotion {
  const reduced = options.reducedMotion === true;
  if (reduced) {
    // Reduced motion: zero translational attacker/projectile movement and zero screen/target shake.
    return { dx: 0, dy: 0, defenderShakeX: 0 };
  }

  const dur = Math.max(1, battleAnimDurationMs(cue, false));
  const t = clamp(elapsedMs / dur, 0, 1);
  const attackDir = cue.attacker === "player" ? 1 : -1;
  const idle =
    (options.idlePhase ?? 0) > 0
      ? Math.sin((options.idlePhase ?? 0) * 2.1) * IDLE_AMP
      : 0;

  const base: BattleSpriteMotion = { dx: 0, dy: idle, defenderShakeX: 0 };
  const resolved = resolveAnimationProfile(cue.skillId);
  if (!resolved || resolved.kind !== "technique") {
    if (t < 0.5) base.dx = attackDir * easeOut(t / 0.5) * 6;
    else base.dx = attackDir * (1 - easeOut((t - 0.5) / 0.5)) * 6;
    return base;
  }

  const p = resolved.profile;
  const relT = p.timing.releaseMs / dur;
  const impT = Math.max(relT + 0.01, p.timing.impactMs / dur);
  const recT = clamp((p.timing.recoveryStartMs + 45) / dur, impT + 0.05, 0.92);
  const amp = clamp(corridor.w * p.visual.amplitudeCorridor, 4, corridor.w * 0.25);
  const recoil = Math.min(p.visual.recoilCapCssPx, Math.max(2, corridor.w * p.visual.recoilCorridor));

  if (p.family === "contact" || p.family === "charge") {
    if (t < relT) {
      base.dx = -attackDir * easeIn(t / Math.max(0.01, relT)) * Math.min(8, amp * 0.25);
    } else if (t < impT) {
      const q = (t - relT) / Math.max(0.01, impT - relT);
      base.dx = attackDir * easeOut(q) * amp * (cue.hit ? 1 : 0.72);
    } else if (t < recT) {
      const q = (t - impT) / Math.max(0.01, recT - impT);
      base.dx = attackDir * amp * (1 - easeOut(q)) * (cue.hit ? 1 : 0.72);
      if (cue.hit) {
        base.defenderShakeX = attackDir * Math.sin(q * Math.PI * 1.5) * recoil;
      }
    }
    return base;
  }

  if (p.family === "projectile" || p.family === "stream") {
    if (t < relT) {
      base.dy = idle - easeIn(t / Math.max(0.01, relT)) * 4;
    } else if (t < recT) {
      const travelWindow = Math.max(0.01, impT - relT);
      const q = clamp((t - relT) / travelWindow, 0, 1);
      const fromX = cue.attacker === "player" ? anchors.player.cx : anchors.foe.cx;
      const toX = cue.attacker === "player" ? anchors.foe.cx : anchors.player.cx;
      const midY = (anchors.player.cy + anchors.foe.cy) / 2 - corridor.h * 0.14;
      const missOffsetY = cue.hit ? 0 : -corridor.h * 0.16 * q;
      const x = fromX + (toX - fromX) * easeOut(q);
      // Cinder and Torrent paint their own head and tail from the moving jaw.
      if (p.id !== "cinder" && p.id !== "torrent") base.projectile = {
        x: clamp(x, corridor.x, corridor.x + corridor.w),
        y: clamp(midY + missOffsetY, corridor.y, corridor.y + corridor.h),
        r: p.family === "stream" ? 6 + q * 3 : 5 + q * 2.5,
        alpha: t <= impT ? 0.4 + q * 0.5 : Math.max(0, 1 - (t - impT) / Math.max(0.01, recT - impT)),
      };
      if (cue.hit && t >= impT) {
        const shakeQ = (t - impT) / Math.max(0.01, recT - impT);
        base.defenderShakeX = attackDir * Math.sin(shakeQ * Math.PI) * recoil;
      }
    }
    return base;
  }

  // tether / ground / vertical / hex / aura
  if (t < relT) {
    base.dy = idle - easeIn(t / Math.max(0.01, relT)) * 3;
  } else if (t < impT) {
    base.dx = p.family === "aura" ? 0 : attackDir * easeOut((t - relT) / Math.max(0.01, impT - relT)) * Math.min(10, amp);
  } else if (t < recT) {
    const q = (t - impT) / Math.max(0.01, recT - impT);
    base.dx = p.family === "aura" ? 0 : attackDir * (1 - easeOut(q)) * Math.min(10, amp);
    if (cue.hit && p.family !== "aura") {
      base.defenderShakeX = attackDir * Math.sin(q * Math.PI) * recoil;
    }
  }
  return base;
}

export function paintGustProjectile(
  ctx: CanvasRenderingContext2D,
  projectile: NonNullable<BattleSpriteMotion["projectile"]>,
): void {
  if (typeof ctx.arc !== "function") return;
  ctx.save();
  ctx.globalAlpha = projectile.alpha;
  ctx.fillStyle = "rgba(210,230,255,0.85)";
  ctx.beginPath();
  ctx.arc(projectile.x, projectile.y, projectile.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export type PrimitiveShapeKind =
  | "arcs"
  | "jaws"
  | "tether"
  | "faceted-bolt"
  | "zig-bolt"
  | "stream-jet"
  | "ground-fracture"
  | "puddle-rings"
  | "rune-seal"
  | "vertical-bars"
  | "crown-spikes"
  | "star-dome";

export interface PrimitiveGeometrySpec {
  readonly primitive: string;
  readonly shapeKind: PrimitiveShapeKind;
  readonly lobes: number;
}

export function describePrimitiveGeometry(primitive: string): PrimitiveGeometrySpec {
  if (primitive.includes("fang") || primitive.includes("jaw") || primitive.includes("bracket") || primitive.includes("lids")) {
    return { primitive, shapeKind: "jaws", lobes: 2 };
  }
  if (primitive.includes("vine") || primitive.includes("root") || primitive.includes("thread") || primitive.includes("chain") || primitive.includes("braid")) {
    return { primitive, shapeKind: "tether", lobes: 5 };
  }
  if (primitive.includes("lightning") || primitive.includes("spark")) {
    return { primitive, shapeKind: "zig-bolt", lobes: 4 };
  }
  if (primitive.includes("jet") || primitive.includes("cone") || primitive.includes("coil") || primitive.includes("ripples") || primitive.includes("wake")) {
    return { primitive, shapeKind: "stream-jet", lobes: 3 };
  }
  if (primitive.includes("quake") || primitive.includes("grit") || primitive.includes("wedge") || primitive.includes("cobble")) {
    return { primitive, shapeKind: "ground-fracture", lobes: 4 };
  }
  if (primitive.includes("puddle") || primitive.includes("ring") || primitive.includes("drop")) {
    return { primitive, shapeKind: "puddle-rings", lobes: 3 };
  }
  if (primitive.includes("rune") || primitive.includes("square") || primitive.includes("diamond") || primitive.includes("shutter") || primitive.includes("burial") || primitive.includes("globule")) {
    return { primitive, shapeKind: "rune-seal", lobes: 4 };
  }
  if (primitive.includes("curtain") || primitive.includes("chapel") || primitive.includes("bar") || primitive.includes("stitch") || primitive.includes("outline")) {
    return { primitive, shapeKind: "vertical-bars", lobes: 3 };
  }
  if (primitive.includes("crown") || primitive.includes("needle") || primitive.includes("lance") || primitive.includes("spear")) {
    return { primitive, shapeKind: "crown-spikes", lobes: 3 };
  }
  if (primitive.includes("star") || primitive.includes("canopy") || primitive.includes("disc")) {
    return { primitive, shapeKind: "star-dome", lobes: 5 };
  }
  if (primitive.includes("pebble") || primitive.includes("facet") || primitive.includes("tail") || primitive.includes("petal") || primitive.includes("serration") || primitive.includes("chevron")) {
    return { primitive, shapeKind: "faceted-bolt", lobes: 4 };
  }
  return { primitive, shapeKind: "arcs", lobes: 3 };
}

function normalizedSpritePoints(a: BattleActorAnchors, dirToTarget: number) {
  const feetX = a.x + a.w * 0.5;
  const feetY = a.y + a.h;
  const bodyX = a.x + a.w * 0.5;
  const bodyY = a.y + a.h * 0.45; // 55% height from feet -> 0.45 from top
  const frontX = feetX + dirToTarget * (a.w * 0.36);
  const frontY = bodyY;
  const topX = a.x + a.w * 0.5;
  const topY = a.y + a.h * 0.1; // 90% height from feet -> 0.10 from top
  return { feetX, feetY, bodyX, bodyY, frontX, frontY, topX, topY };
}

function anchorPoint(
  anchor: BattleActorAnchors,
  spec: string,
  dirTowardTarget: number,
): { x: number; y: number } {
  const pts = normalizedSpritePoints(anchor, dirTowardTarget);
  if (spec.endsWith(".feet")) return { x: pts.feetX, y: pts.feetY };
  if (spec.endsWith(".front")) return { x: pts.frontX, y: pts.frontY };
  if (spec.endsWith(".top")) return { x: pts.topX, y: pts.topY };
  return { x: pts.bodyX, y: pts.bodyY };
}

function affinityColor(elementId: ElementId | string | undefined): string {
  if (elementId && Object.hasOwn(ELEMENTS, elementId)) {
    return ELEMENTS[elementId as ElementId].color;
  }
  return ELEMENTS.neutral.color;
}

/**
 * Paint one unified family Canvas primitive / contextual effect anchored to
 * canonical sprite bounds and clipped inside the active battle corridor.
 */
export function paintBattleProfileVisual(
  ctx: CanvasRenderingContext2D,
  input: BattleEffectRenderInput,
): void {
  const { cue, elapsedMs, corridor, playerAnchor, foeAnchor, reducedMotion } = input;
  const resolved = resolveAnimationProfile(cue.skillId);
  if (!resolved || input.durationMs <= 0 || input.presentation?.activeTiming?.endMs === 0) return;

  const actor = cue.attacker === "player" ? playerAnchor : foeAnchor;
  const foeTarget = cue.attacker === "player" ? foeAnchor : playerAnchor;
  const attackDir = cue.attacker === "player" ? 1 : -1;
  const dur = Math.max(1, input.durationMs || battleAnimDurationMs(cue, reducedMotion));
  const t = clamp(elapsedMs / dur, 0, 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(corridor.x, corridor.y, corridor.w, corridor.h);
  ctx.clip();

  if (resolved.kind === "context") {
    const ctxProfile = resolved.profile;
    if (paintTransition(ctx, input, ctxProfile)) {
      ctx.restore();
      return;
    }
    const selfPt = anchorPoint(actor, "actor.body", attackDir);
    const color = affinityColor(cue.element ?? "light");
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = clamp(1 - Math.abs(t - 0.5) * 1.4, 0.2, 0.9);

    if (ctxProfile.id === "entry") {
      // An arrival scatters grit at the contact line. Keep faces and bodies
      // clear, even when the painted animal is shorter than its layout box.
      const spread = reducedMotion ? 0.55 : easeOut(t);
      ctx.globalAlpha = reducedMotion ? 0.7 : 0.95 * (1 - t * t);
      for (const subject of [actor, foeTarget]) {
        const foot = anchorPoint(subject, "subject.feet", attackDir);
        const reach = Math.min(46, subject.w * 0.32);
        for (const side of [-1, 1]) {
          const x = Math.round(foot.x + side * reach * (0.56 + 0.44 * spread));
          const y = Math.round(foot.y - 10 - spread * (side > 0 ? 5 : 3));
          ctx.fillStyle = "#5c3829";
          ctx.fillRect(x - 5, y + 1, 10, 2);
          ctx.fillStyle = "#dfa357";
          ctx.fillRect(x - 4, y, 8, 2);
          ctx.fillRect(x + side * 6, y - 3, 3, 2);
          ctx.fillStyle = "#ffe69a";
          ctx.fillRect(x - 1, y - 1, 3, 2);
          ctx.fillRect(x + side * 4, y - 3 - Math.round(spread * 5), 2, 2);
        }
        if (input.environment === "briar-road") {
          // Briar Road's loose gravel and thorn leaves carry into the arena
          // on the same entry beat. Keep these low and outside the silhouettes.
          const foot = anchorPoint(subject, "subject.feet", attackDir);
          const reach = Math.min(54, subject.w * 0.38) * (0.52 + spread * 0.48);
          ctx.globalAlpha = (reducedMotion ? 0.58 : 0.76 * (1 - t * t));
          ctx.fillStyle = "#c2a36a";
          for (const side of [-1, 1]) {
            const x = Math.round(foot.x + side * reach);
            const y = Math.round(foot.y - 3);
            ctx.fillRect(x - 5, y, 5, 2);
            ctx.fillStyle = "#78834a";
            ctx.fillRect(x + side * 3 - 2, y - 4, 5, 2);
            ctx.fillStyle = "#c2a36a";
          }
        }
      }
    } else if (ctxProfile.id === "interrupt") {
      // Static frost lattice or daze markers above actor
      const top = anchorPoint(actor, "actor.top", attackDir);
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(top.x + i * 10, top.y - 6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Items, condition ticks and flight keep a quiet ring at the subject.
      const r = reducedMotion ? 16 : 12 + easeOut(t) * 14;
      ctx.beginPath();
      ctx.arc(selfPt.x, selfPt.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const profile = resolved.profile;
  const resolvedElement =
    profile.affinity === "active-primary" ? (cue.element ?? "neutral") : (profile.affinity as ElementId);
  const color = affinityColor(resolvedElement);
  if (paintTechnique(ctx, input, profile, color)) {
    ctx.restore();
    return;
  }
  const effectiveTarget = profile.family === "aura" ? actor : foeTarget;
  const origin = anchorPoint(actor, profile.anchors.origin, attackDir);
  const target = anchorPoint(effectiveTarget, profile.anchors.target, -attackDir);
  const spec = describePrimitiveGeometry(profile.visual.primitive);
  const count = Math.min(MAX_MOTES, Math.max(1, profile.visual.count));
  const hitScale = cue.hit ? 1 : 0.72;
  const focus = reducedMotion
    ? target
    : {
        x: origin.x + (target.x - origin.x) * easeOut(clamp(t * 1.25, 0, 1)) * hitScale,
        y: origin.y + (target.y - origin.y) * easeOut(clamp(t * 1.25, 0, 1)) + (cue.hit ? 0 : -corridor.h * 0.14),
      };

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = clamp(1 - Math.abs(t - 0.5) * 1.35, 0.22, 0.92);

  drawFamilyShape(ctx, spec, profile.family, origin, target, focus, count, attackDir, cue.hit, reducedMotion, t);
  if (cue.hit && profile.kind !== "heal" && profile.kind !== "ward") {
    const impact = profile.timing.impactMs / Math.max(1, profile.timing.endMs);
    const hurtProgress = reducedMotion ? 1 : clamp((t - impact) / 0.22, 0, 1);
    if (t >= impact && hurtProgress < 1) {
      const body = anchorPoint(foeTarget, "target.body", -attackDir);
      const radius = Math.min(foeTarget.w, foeTarget.h) * 0.38;
      // Keep the outer corridor and technique draw budget intact.
      ctx.fillStyle = "#ffdeb0";
      ctx.globalAlpha = (1 - hurtProgress) * .9;
      for (const side of [-1, 1]) {
        const offset = side * radius * (.62 + .28 * hurtProgress);
        ctx.fillRect(Math.round(body.x + offset) - 2, Math.round(body.y + offset) - 2, 4, 4);
      }
    }
  }
  ctx.restore();
}

function drawFamilyShape(
  ctx: CanvasRenderingContext2D,
  spec: PrimitiveGeometrySpec,
  family: AnimationFamily,
  origin: { x: number; y: number },
  target: { x: number; y: number },
  focus: { x: number; y: number },
  count: number,
  attackDir: number,
  hit: boolean,
  reducedMotion: boolean,
  t: number,
): void {
  const spread = hit ? 14 : 9;
  switch (spec.shapeKind) {
    case "jaws": {
      for (let s = -1; s <= 1; s += 2) {
        const yOff = s * (hit ? 8 * (1 - clamp(t, 0, 1)) + 3 : 11);
        ctx.beginPath();
        ctx.moveTo(focus.x - 14, focus.y + yOff);
        ctx.lineTo(focus.x, focus.y + yOff * 0.25);
        ctx.lineTo(focus.x + 14, focus.y + yOff);
        ctx.stroke();
      }
      break;
    }
    case "tether": {
      const endX = reducedMotion ? target.x : origin.x + (target.x - origin.x) * (hit ? clamp(t * 1.4, 0, 1) : 0.65);
      const endY = reducedMotion ? target.y : origin.y + (target.y - origin.y) * (hit ? clamp(t * 1.4, 0, 1) : 0.65) + (hit ? 0 : -18);
      if (!reducedMotion) {
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.quadraticCurveTo((origin.x + endX) / 2, (origin.y + endY) / 2 - 16, endX, endY);
        ctx.stroke();
      }
      const n = Math.min(8, count);
      for (let i = 0; i < n; i += 1) {
        const f = n === 1 ? 1 : i / (n - 1);
        const mx = reducedMotion ? target.x + (i - n / 2) * 5 : origin.x + (endX - origin.x) * f;
        const my = reducedMotion ? target.y + Math.sin(i) * 6 : origin.y + (endY - origin.y) * f;
        ctx.beginPath();
        ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "zig-bolt": {
      const sx = reducedMotion ? target.x : origin.x;
      const sy = reducedMotion ? target.y - 26 : origin.y;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      for (let i = 1; i <= 4; i += 1) {
        const q = i / 4;
        const px = sx + (focus.x - sx) * q + (i % 2 === 0 ? 7 : -7);
        const py = sy + (focus.y - sy) * q;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case "stream-jet": {
      for (let i = 0; i < Math.min(5, count); i += 1) {
        const offset = (i - 1) * 5;
        ctx.beginPath();
        ctx.moveTo(reducedMotion ? target.x - attackDir * 14 : origin.x, (reducedMotion ? target.y : origin.y) + offset);
        ctx.lineTo(focus.x, focus.y + offset * 0.5);
        ctx.stroke();
      }
      break;
    }
    case "ground-fracture": {
      const n = Math.min(6, count);
      ctx.beginPath();
      ctx.moveTo(focus.x - n * 4, target.y);
      for (let i = 0; i < n; i += 1) {
        ctx.lineTo(focus.x - n * 4 + (i + 0.5) * 8, target.y - (i % 2 === 0 ? 8 : 3));
      }
      ctx.lineTo(focus.x + n * 4, target.y);
      ctx.stroke();
      break;
    }
    case "puddle-rings": {
      const rings = Math.min(4, count);
      for (let i = 0; i < rings; i += 1) {
        ctx.beginPath();
        ctx.ellipse(focus.x, target.y - 2, 8 + i * 6, 3 + i * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "rune-seal": {
      const r = spread;
      ctx.beginPath();
      ctx.moveTo(focus.x, focus.y - r);
      ctx.lineTo(focus.x + r, focus.y);
      ctx.lineTo(focus.x, focus.y + r);
      ctx.lineTo(focus.x - r, focus.y);
      ctx.closePath();
      if (hit) ctx.stroke();
      else {
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      break;
    }
    case "vertical-bars": {
      const bars = Math.min(4, count);
      for (let i = 0; i < bars; i += 1) {
        const bx = focus.x + (i - (bars - 1) / 2) * 8;
        ctx.beginPath();
        ctx.moveTo(bx, focus.y - 16);
        ctx.lineTo(bx, focus.y + 16);
        ctx.stroke();
      }
      break;
    }
    case "crown-spikes": {
      const n = Math.min(5, count);
      for (let i = 0; i < n; i += 1) {
        const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.45;
        ctx.beginPath();
        ctx.moveTo(focus.x, focus.y);
        ctx.lineTo(focus.x + Math.cos(ang) * 18, focus.y + Math.sin(ang) * 18);
        ctx.stroke();
      }
      break;
    }
    case "star-dome": {
      ctx.beginPath();
      ctx.arc(focus.x, focus.y, spread + 4, 0, Math.PI * 2);
      ctx.stroke();
      const n = Math.min(6, count);
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(focus.x + Math.cos(a) * spread, focus.y + Math.sin(a) * spread, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "faceted-bolt": {
      const n = Math.min(6, count);
      for (let i = 0; i < n; i += 1) {
        const bx = focus.x + (i - n / 2) * 6;
        const by = focus.y + ((i % 2) * 2 - 1) * 5;
        ctx.fillRect(bx - 2.5, by - 2.5, 5, 5);
      }
      break;
    }
    case "arcs":
    default: {
      const strokes = Math.min(4, count);
      for (let i = 0; i < strokes; i += 1) {
        const offset = (i - (strokes - 1) / 2) * 5;
        ctx.beginPath();
        const startAng = attackDir > 0 ? -0.9 : Math.PI - 0.9;
        ctx.arc(focus.x + offset, focus.y, family === "charge" ? 16 : 12, startAng, startAng + 1.8);
        ctx.stroke();
      }
      break;
    }
  }
}

export function allRegisteredProfileIds(): string[] {
  return Object.keys(TECHNIQUE_ANIMATION_PROFILES);
}
