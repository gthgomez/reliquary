import { roadShot, step } from "./road-script.ts";
import { drawOpeningStage } from "./opening-stage.ts";
import { battleArt, drawActor } from "./battle-art.ts";
import { drawRoad, nearVerge } from "./road-stage.ts";
import { drawSignal } from "./rowan-pact.ts";
import type { FramePlan } from "./battle-director.ts";
import type { paintCinematicStage } from "./cinematic-stage.ts";

type Scene = Parameters<typeof paintCinematicStage>[1];
type Canvas = CanvasRenderingContext2D;
const tau = Math.PI * 2;

function scatter(c: Canvas, x: number, y: number, r: number, t: number, dir: number) {
  if (t <= 0 || t >= 1) return;
  c.save();
  for (let j = 0; j < 27; j++) {
    const v = t * (0.5 + ((j * 17) % 13) / 14),
      d = r * v * (j % 2 === 0 ? 1 : -1);
    c.fillStyle = j % 3 ? "#f4d09f" : "#83512e";
    c.globalAlpha = (1 - t) ** 2;
    c.beginPath();
    c.ellipse(
      x + d + dir * r * t * 0.5,
      y - r * Math.sin(t * Math.PI) * (0.05 + (j % 8) * 0.042),
      r * (0.012 + v * 0.07),
      r * (0.01 + v * 0.045),
      -v,
      0,
      tau,
    );
    c.fill();
  }
  c.restore();
}

export function opening(c: Canvas, s: Scene, plan: FramePlan) {
  const { images, clock, gate: g, battle: b } = s;
  const { w, h, portrait: tall } = g;
  const t = plan.time,
    shot = roadShot(t),
    unit = Math.min(w, h);
  const plate = images["cinema_briar-road"] || images.cinema_crossing;
  if (!plate?.naturalWidth) return false;
  const valley = shot === "valley",
    call = shot === "call",
    spring = shot === "spring",
    challenge = shot === "challenge";
  const push = step(t, 1100, 2150);
  const focus = challenge ? 0.71 : call ? 0.21 : spring ? 0.36 : 0.53;
  const zoom = valley
    ? 1.16 - 0.16 * step(t, 0, 1100)
    : call
      ? 1.61 + push * 0.19
      : challenge
        ? 1.53 + 0.13 * step(t, 3160, 4240)
        : 1.19;
  const scale = Math.max(w / plate.naturalWidth, h / plate.naturalHeight) * zoom;
  const dw = plate.naturalWidth * scale,
    dh = plate.naturalHeight * scale;
  c.save();
  if (!valley || !drawOpeningStage(c, w, h, t / 1100, clock * 1000, plate)) {
    const x = (w - dw) * focus,
      y = (h - dh) * 0.69;
    drawRoad(
      c,
      plate,
      g,
      { ...plan, id: undefined, hero: valley ? null : challenge ? "foe" : "player", active: false },
      clock,
      x,
      y,
      dw,
      dh,
    );
  }
  if (valley) {
    nearVerge(c, g, plan, clock);
  } else if (call) {
    drawSignal(c, s, plan);
  } else {
    const side = spring ? "player" : "foe";
    const x = w * (spring ? 0.52 : 0.51),
      y = h * (tall ? 0.62 : 0.83);
    const mark = {
      x,
      y,
      height: Math.min(h * 0.65, w * (spring ? 0.73 : 0.62)),
      maxW: w * (tall ? 0.86 : 0.67),
    };
    const p = { ...plan, hero: side as "player" | "foe", safeTop: h * 0.06, [side]: mark };
    const art = battleArt(
      images,
      spring ? s.player : s.foe,
      side,
      g,
      p,
      clock * 1000,
      b.animElapsedMs,
    );
    const arrive = step(t, spring ? 2150 : 3150, spring ? 2550 : 3500);
    const dx = (1 - arrive) * w * (tall ? (spring ? -0.13 : 0.16) : spring ? -0.33 : 0.42);
    const lift = spring ? unit * 0.18 * Math.sin(Math.PI * arrive) : 0;
    const fade = spring ? step(t, 2150, 2320) : 1;
    const landed = (t - (spring ? 2550 : 3500)) / 515;
    if (spring) {
      const a = 1 - step(t, 2510, 2930);
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = a;
      const halo = c.createRadialGradient(x + dx, y, 0, x + dx, y, unit * 0.54);
      halo.addColorStop(0, "#ffae32");
      halo.addColorStop(1, "#ff530000");
      c.fillStyle = halo;
      c.fillRect(0, 0, w, h);
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.ellipse(
          x + dx,
          y,
          unit * (0.15 + 0.28 * arrive),
          unit * (0.036 + 0.04 * arrive),
          0,
          j * 2 + t * 0.008,
          j * 2 + t * 0.008 + 1.85,
        );
        c.strokeStyle = "#fff2ac";
        c.lineWidth = unit * 0.006;
        c.stroke();
      }
      c.restore();
    }
    drawActor(c, art, p, { dx, lift, pose: "watch", opacity: fade }, 1, clock, false);
    scatter(c, x, y, unit * 0.35, landed, spring ? -1 : 1);
    if (challenge) scatter(c, x + art.w * 0.35, y, unit * 0.16, (t - 4170) / 315, 1);
    if (spring) {
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let j = 0; j < 42; j++) {
        const v = (j * 0.618 + t * 0.0017) % 1;
        c.globalAlpha = (1 - v) * (1 - step(t, 2600, 3100));
        c.fillStyle = "#ffc465";
        c.beginPath();
        c.arc(
          x + dx + unit * 0.34 * Math.cos(11 * j + v * 2),
          y - unit * 0.74 * v,
          unit * 0.004 * ((j % 3) + 1),
          0,
          tau,
        );
        c.fill();
      }
      c.restore();
    }
  }
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "#10171569");
  shade.addColorStop(0.17, "#12181500");
  shade.addColorStop(0.73, "#12181500");
  shade.addColorStop(1, "#0c100da6");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  c.restore();
  return true;
}
