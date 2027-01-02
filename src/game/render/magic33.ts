import type { battle33 } from "./stage33.ts";
import type { FramePlan } from "./battle-director.ts";
import type { Scene } from "./cinematic-stage.ts";
import { step } from "./road-script.ts";

type Frame = NonNullable<ReturnType<typeof battle33>>;
export function trailLight(
  c: CanvasRenderingContext2D,
  scene: Scene,
  plan: FramePlan,
  frame: Frame,
) {
  const { w, h, reduce } = scene.gate;
  if (reduce) return;
  const { palm, call, tail, playerAlpha, a, landing } = frame;
  const t = plan.time;
  function glow(x: number, y: number, r: number, color: string) {
    if (!Number.isFinite(x + y + r) || r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "#fb930000");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.save();
  c.globalCompositeOperation = "screen";
  if (playerAlpha > 0 && tail.depth > 0.1) {
    const r = Math.min(h * 0.19, a.w * 0.22);
    c.globalAlpha = playerAlpha * 0.78;
    glow(tail.x, tail.y, r, "#ffcd52ce");
    for (let i = 0; i < 12; i++) {
      const q = (i * 0.223 + scene.clock * (0.71 + i * 0.033)) % 1;
      c.globalAlpha = (1 - q) * playerAlpha;
      c.fillStyle = i % 2 ? "#ffac28" : "#ffe981";
      c.fillRect(tail.x + r * (0.21 * Math.sin(i + q * 5) - q * 0.31), tail.y - q * r * 1.6, 2, 2);
    }
  }
  if (call && t > 1380) {
    const u = step(t, 1380, 1910),
      release = step(t, 1910, 2150);
    const size = Math.min(w, h) * 0.083 * (0.25 + u);
    c.translate(palm.x, palm.y);
    glow(0, 0, size * 2.4, "#ffb72e");
    c.lineCap = "round";
    c.strokeStyle = "#fff2a9";
    c.lineWidth = Math.max(1, size * 0.045);
    for (let i = 0; i < 3; i++) {
      const angle = t * 0.004 + i * 2.094;
      c.beginPath();
      c.arc(0, 0, size * 0.59, angle, angle + 1.83);
      c.stroke();
      c.beginPath();
      for (let j = 0; j < 45; j++) {
        const q = j / 45,
          r = q * size * (3.8 - u * 1.5);
        c.lineTo(r * Math.cos(angle - q * 4.7), r * Math.sin(angle - q * 4.7) * 0.8);
      }
      c.globalAlpha = 0.68;
      c.stroke();
      c.globalAlpha = 1;
    }
    c.beginPath();
    c.moveTo(0, -size * 0.39);
    c.lineTo(size * 0.25, 0);
    c.lineTo(0, size * 0.39);
    c.lineTo(-size * 0.25, 0);
    c.closePath();
    c.stroke();
    if (release > 0) {
      c.lineWidth = size * (0.07 + 0.14 * release);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(w * 0.16, -h * 0.28, w * 0.73 * release, h * 0.17 * release);
      c.stroke();
      glow(0, 0, size * 3.8 * release, "#ffecb8");
    }
  }
  if (landing) {
    const q = step(t, 2150, 2720),
      r = Math.min(w, h) * 0.36;
    const x = a.x + a.w * 0.5,
      y = a.y + a.h * 0.68;
    c.globalAlpha = 1 - q;
    glow(x, y, r, "#ffab2b");
    for (let i = 0; i < 21; i++) {
      const theta = i * 2.4;
      const d = r * q * (0.76 + 0.2 * Math.sin(i));
      c.fillStyle = "#ffd157";
      c.fillRect(x + Math.cos(theta) * d, y + Math.sin(theta) * d, 3, 3);
    }
  }
  c.restore();
}
