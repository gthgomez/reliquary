import type { BattleState, Beast } from "../types.ts";
import type { BattleGate, FramePlan, Movement } from "./battle-director.ts";

type Canvas = CanvasRenderingContext2D;
type Scene = {
  map: string;
  gate: BattleGate;
  clock: number;
  battle: BattleState;
  player: Beast;
  foe: Beast;
};

// Cosmetic state belongs to the encounter, never to either combatant's save.
// Only an observed impact can leave a burn. Keep it through cuts and resizes.
const burns = new WeakMap<BattleState, number>();

function light(ctx: Canvas, x: number, y: number, r: number, power: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.32);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha *= power;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, "#ff9625");
  glow.addColorStop(0.48, "#f14a095e");
  glow.addColorStop(1, "#bd350000");
  ctx.fillStyle = glow;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}

// A single wind field drives rising flakes and the downwind trail. Track age
// in encounter time so hiding the tab or changing cameras cannot restart it.
function aftermath(ctx: Canvas, x: number, y: number, r: number, age: number) {
  if (age >= 9) return;
  const heat = Math.max(0, 1 - age / 9);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 23; i++) {
    const angle = i * 2.39996,
      seed = (i * 0.397) % 1;
    const u = Math.cos(angle) * (0.38 + 0.58 * seed),
      v = Math.sin(angle) * 0.19;
    ctx.globalAlpha = heat * (0.55 + 0.36 * Math.sin(age * (5 + seed) + i));
    ctx.fillStyle = i % 3 ? "#ff821e" : "#ffcf70";
    ctx.beginPath();
    ctx.ellipse(u, v, 0.034 + seed * 0.04, 0.011, 0.07, 0, 2 * Math.PI);
    ctx.fill();
    const q = (age * (0.66 + seed * 0.51) + i * 0.71) % 1;
    ctx.globalAlpha = heat * (1 - q) * 0.8;
    ctx.beginPath();
    ctx.arc(
      u + 0.34 * q + 0.047 * Math.sin(age * 5 + i),
      v - q * (0.45 + seed),
      0.012 * (1 - q * 0.8),
      0,
      2 * Math.PI,
    );
    ctx.fill();
  }
  ctx.restore();
}

function scorch(ctx: Canvas, x: number, y: number, r: number, age: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r * 0.215);
  const ash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  ash.addColorStop(0, "#231921bb");
  ash.addColorStop(0.6, "#5b24258a");
  ash.addColorStop(1, "#6d351f00");
  ctx.fillStyle = ash;
  ctx.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 24; ++i) {
    const angle = i * 2.4,
      d = 0.44 + 0.53 * ((i * 0.729) % 1);
    const hot = age < 1.6 && i % 3 === 0;
    ctx.fillStyle = hot ? "#ff962b" : "#421d17a8";
    ctx.beginPath();
    ctx.ellipse(d * Math.cos(angle), d * Math.sin(angle), 0.12, 0.046, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Spawn in ground space so the dirt stays at launch as the camera tracks.
// Puffs expand and dissipate while the larger chips fall back under gravity.
function scatter(ctx: Canvas, x: number, y: number, r: number, phase: number, dir: number) {
  if (phase <= 0 || phase >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * r, r);
  for (let i = 0; i < 15; ++i) {
    const t = Math.max(0, (phase - 0.037 * (i % 4)) * 1.16);
    if (t <= 0 || t >= 1) continue;
    const puff = i < 6;
    const size = puff ? 0.07 + t * 0.21 : 0.022 + 0.01 * (i % 3);
    const dx = (((i * 0.771) % 1) - 0.24) * (t * 1.68 + 0.19);
    const dy = puff ? -t * (0.13 + 0.074 * (i % 4)) : -t * (1 - t) * (1.1 + 0.34 * (i % 5));
    ctx.globalAlpha = (1 - t) * (puff ? 0.51 : 0.95);
    ctx.fillStyle = puff ? "#f7d498" : i % 3 ? "#63371e" : "#d8b03e";
    ctx.beginPath();
    ctx.ellipse(dx, dy, size, size * 0.64, puff ? -0.21 : i + t * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function paintDuelGround(
  ctx: Canvas,
  scene: Scene,
  plan: FramePlan,
  pm: Movement,
  fm: Movement,
) {
  const { battle, clock, gate } = scene;
  if (
    scene.map !== "briar_road" ||
    scene.player.speciesId !== "emberkit" ||
    scene.foe.speciesId !== "gutterrat" ||
    gate.reduce
  )
    return;
  const { player, foe, time, release, actor } = plan;
  const ally = actor === "player";
  const source = ally ? player : foe,
    target = ally ? foe : player;
  const sign = ally ? 1 : -1;
  const r = Math.max(1, Math.min(gate.w * 0.16, target.height * 0.56));
  const fire = plan.id === "cinder" && ally;
  if (fire && plan.hurt) burns.set(battle, clock - (time - plan.hit) / 1000);
  const then = burns.get(battle);
  if (then != null && plan.hero !== "player") {
    const age = Math.max(0, clock - then);
    const radius = Math.max(1, Math.min(gate.w * 0.19, foe.height * 0.71));
    scorch(ctx, foe.x, foe.y, radius, age);
    aftermath(ctx, foe.x, foe.y, radius, age);
    if (age < 1) light(ctx, foe.x, foe.y, radius * 1.6, (1 - age) ** 3 * 0.94);
  }
  if (fire && !plan.hurt && time < plan.hit) {
    const charge = time / Math.max(1, release);
    const u = Math.max(0, (time - release) / Math.max(1, plan.hit - release));
    const x = player.x + player.height * 0.38;
    light(
      ctx,
      x + (foe.x - x) * u,
      player.y + (foe.y - player.y) * u,
      r * 1.8,
      Math.min(1, charge) * 0.54,
    );
  }
  if (plan.entering) scatter(ctx, foe.x + fm.dx, foe.y, r * 0.67, (plan.progress - 0.39) / 0.61, 1);
  if (plan.striking && !plan.hero) {
    scatter(ctx, source.x, source.y, r, (time - release) / 310, -sign);
    scatter(ctx, source.x, source.y, r * 0.83, (plan.recovery - 0.68) / 0.32, sign);
  }
  if (plan.hurt && (plan.striking || fire))
    scatter(ctx, target.x + (ally ? fm.dx : pm.dx), target.y, r * 1.35, plan.recovery, sign);
  if (plan.id === "knockout")
    scatter(ctx, source.x, source.y, r * 1.25, (plan.progress - 0.5) * 2, -sign);
}

// Debris is tied to the presentation impact. It cannot change battle rolls,
// duplicate damage, or survive a skipped or cancelled action.
export function impactWake(
  ctx: Canvas,
  scene: Scene,
  plan: FramePlan,
  target: { x: number; y: number; w: number; h: number },
) {
  if (
    scene.gate.reduce ||
    scene.map !== "briar_road" ||
    !plan.hurt ||
    (!plan.striking && plan.id !== "cinder")
  )
    return;
  const elapsed = plan.time - plan.hit;
  if (elapsed < 0 || elapsed >= 400) return;
  const fire = plan.id === "cinder";
  const t = elapsed / (fire ? 400 : 255);
  if (t >= 1) return;
  const d = plan.actor === "foe" ? -1 : 1;
  const x = target.x + target.w * (d === 1 ? 0.28 : 0.72);
  const y = target.y + target.h * 0.51;
  const r = Math.min(scene.gate.h * 0.29, target.w * 0.65);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.78 * (1 - t) ** 2;
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  g.addColorStop(0, fire ? "#ffad4d" : "#ffe2ad");
  g.addColorStop(1, "#ff693000");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.lineCap = "round";
  for (let j = 0; j < (fire ? 31 : 12); j++) {
    const angle = j * 2.4,
      f = (0.14 + 0.8 * Math.sqrt(t)) * (0.35 + (j % 7) * 0.13);
    const dx = Math.cos(angle) * r,
      dy = Math.sin(angle) * r * 0.9;
    const ax = x + dx * f + d * r * 0.31 * t,
      ay = y + dy * f - r * (fire ? 0.67 * t : 0.08 * t);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + dx * 0.087, ay + dy * 0.087);
    ctx.lineWidth = Math.max(1, r * 0.018 * (1 + (j % 3)));
    ctx.strokeStyle = fire ? (j % 2 ? "#ffad43" : "#fff692") : "#ffefc5";
    ctx.stroke();
  }
  ctx.restore();
}
