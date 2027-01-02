import { roadPass } from "./road-gl.ts";
import { drawRoadVegetation } from "./opening-stage.ts";
import { stillPlants, type PlantPulse } from "./road-plants.ts";
import type { BattleGate, FramePlan } from "./battle-director.ts";

type Canvas = CanvasRenderingContext2D;
const distance = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
const { sin, cos, PI } = Math;
const fract = (n: number) => n - Math.floor(n);
const seed = (i: number) => fract(43758.5453 * sin(i * 78.233 + 5.2));

// Project a painted ground plane from a camera one unit above the road.
// The bottom of the distant masonry hides the join to the scenic painting.
// Keep the principal point fixed between cuts. Subdivide in inverse depth
// so even the nearest strip moves less than one pixel at phone resolution.
export function drawRoad(
  c: Canvas,
  plate: HTMLImageElement,
  g: BattleGate,
  p: FramePlan,
  clock: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (!plate.naturalWidth || !plate.naturalHeight) return false;
  const t = g.reduce ? 0 : clock;
  const entry = !g.reduce && p.id === "entry" ? (1 - p.progress) ** 2 : 0;
  const truck = g.w * (p.track * 0.36 + entry * 0.028);
  const farX = x - truck;
  const horizon = 0.29,
    seam = p.active ? 0.645 : 0.56;
  const iw = plate.naturalWidth,
    ih = plate.naturalHeight;
  const scene =
    (truck || p.hero) && roadPass(plate, p.active, !!p.hero, g.w, g.h, farX, y, w, h, truck);
  if (scene) {
    c.drawImage(scene, 0, 0, g.w, g.h);
  } else if (p.hero && typeof document !== "undefined") {
    // On software devices downsample the distant plate once per image.
    let soft = distance.get(plate);
    if (!soft) {
      soft = document.createElement("canvas");
      soft.width = 480;
      soft.height = Math.round((480 * ih) / iw);
      const out = soft.getContext("2d");
      if (!out) return false;
      out.imageSmoothingQuality = "high";
      out.filter = "blur(1.25px)";
      out.drawImage(plate, 0, 0, soft.width, soft.height);
      distance.set(plate, soft);
    }
    c.drawImage(soft, farX, y, w, h);
  } else {
    c.drawImage(plate, farX, y, w, h);
  }
  if (truck && !scene) {
    const n = Math.ceil(Math.abs(truck) * 1.35);
    for (let i = 0; i < n; i++) {
      const v = seam + ((1 - seam) * i) / n;
      const depth = (0.81 - horizon) / (v - horizon);
      const sx = farX + truck * (1 / depth - (seam - horizon) / (0.81 - horizon));
      const row = Math.floor(y + h * v);
      const rows = Math.ceil(y + h * (seam + ((1 - seam) * (i + 1)) / n)) - row;
      c.drawImage(plate, 0, ((row - y) * ih) / h, iw, (rows * ih) / h, sx, row, w, rows);
    }
  }
  if (!g.reduce) paintCanopyShade(c, t, p.active, farX, y, w, h);
  const pulse = g.reduce ? stillPlants : stagePulse(g, p);
  drawRoadVegetation(c, g.w, g.h, t, p.active, farX, y, w, h, truck, pulse);
  if (g.reduce) return true;
  c.save();
  // Dappled shafts, drifting petals and two small insects. Never sample
  // encounter RNG or advance an independent wall clock during pause.
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 4; i++) {
    const u = farX + w * (0.16 + i * 0.039 + 0.009 * sin(t * 0.35 + i));
    const v = y + h * 0.12;
    const end = u + w * 0.28,
      ground = y + h * (0.7 + 0.07 * sin(i + t * 0.3));
    const ray = c.createLinearGradient(u, v, end, ground);
    ray.addColorStop(0, "#ffd17d00");
    ray.addColorStop(0.32, "#ffd88320");
    ray.addColorStop(1, "#ffcd6200");
    c.fillStyle = ray;
    c.beginPath();
    c.moveTo(u, v);
    c.lineTo(u + w * 0.012, v);
    c.lineTo(end + w * 0.052, ground);
    c.lineTo(end - w * 0.032, ground);
    c.fill();
  }
  c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 15; i++) {
    const a = fract(seed(i) + t * (0.053 + 0.03 * seed(i + 22)));
    const z = 1.8 + seed(i + 54) * 3;
    const u = farX + w * (seed(i + 97) + (0.24 * a + 0.071 * sin(a * 11 + i)) / z);
    const v = y + h * (0.018 + 0.69 * a);
    c.globalAlpha = Math.min(1, a * 9, (1 - a) * 6);
    c.fillStyle = i % 3 ? "#ffda78" : "#ed8972";
    c.beginPath();
    c.ellipse(u, v, (0.012 * h) / z, (0.005 * h) / z, t * 2 + i, 0, PI * 2);
    c.fill();
  }
  for (let i = 0; i < 2; i++) {
    const phase = t * 0.91 + i * 3;
    const u = farX + w * (0.44 + i * 0.39 + 0.061 * sin(phase)),
      v = y + h * (0.44 + 0.04 * cos(phase * 1.8) + 0.009 * sin(phase * 5));
    const r = h * 0.007;
    c.globalAlpha = 0.87;
    for (const sign of [-1, 1]) {
      c.fillStyle = i ? "#ffb847" : "#fff6bf";
      c.beginPath();
      c.ellipse(
        u + sign * r * 0.58,
        v,
        r * 0.65,
        r * (0.62 + 0.38 * sin(27 * t)),
        sign * 0.55,
        0,
        2 * PI,
      );
      c.fill();
    }
  }
  c.restore();
  return true;
}

// Study the shade on the road as a receiver under the existing painted oak.
// Paint only low-contrast, feathered patches so it adds to the dapple in art.
function paintCanopyShade(
  c: Canvas,
  clock: number,
  side: boolean,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  c.save();
  c.globalCompositeOperation = "multiply";
  for (let index = 0; index < 6; index++) {
    const u = side ? 0.085 + index * 0.137 : 0.445 + index * 0.06;
    const v = (side ? 0.71 : 0.52) + index * 0.038;
    c.save();
    c.translate(
      x + w * (u + 0.013 * sin(1.27 * clock + index)),
      y + h * (v + 0.012 * cos(0.83 * clock + index * 0.5)),
    );
    c.rotate(-0.18 - index * 0.08);
    c.scale(w * (0.055 + 0.012 * index), h * (0.021 + 0.0043 * index));
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, "#3f4e4290");
    shade.addColorStop(0.36, "#40594657");
    shade.addColorStop(1, "#48594900");
    c.globalAlpha = 0.18 + 0.047 * sin(clock * 1.8 + index * 0.93);
    c.fillStyle = shade;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  c.restore();
}

/** Wind follows the existing battle clock. Interaction comes from the directed
 * contact pose, never from hit flashes, wall time or combat randomness. */
export function stagePulse(g: BattleGate, p: FramePlan): PlantPulse {
  const target = p.actor === "player" ? p.foe : p.player;
  if (p.binding || p.hurt) {
    const raised = p.binding
      ? Math.sin(Math.PI * p.progress) * 0.73
      : Math.max(0, 1 - p.recovery) ** 2;
    return [target.x / g.w, target.y / g.h, 0.39, raised];
  }
  if (p.entering) return [p.foe.x / g.w, p.foe.y / g.h, 0.32, Math.sin(Math.PI * p.progress) * 0.4];
  return stillPlants;
}

// A small 3D verge on either side of the camera. Reuse the same geometry
// at both quality levels. The front blades occlude the actors' ground pass.
const verge = Array.from({ length: 230 }, (_, i) => {
  const z = 0.76 + seed(i + 19) * 0.39;
  const x = (i % 2 ? 1 : -1) * (0.33 + 0.3 * seed(i + 51)) * z;
  return { x, z, h: 0.018 + seed(i + 150) * 0.074, lean: seed(i + 123) - 0.5, i };
}).sort((a, b) => b.z - a.z);
export function nearVerge(c: Canvas, g: BattleGate, p: FramePlan, clock: number) {
  const t = g.reduce ? 0 : clock,
    w = g.w,
    h = g.h;
  if (g.portrait || (!p.active && g.dockLeft <= 0.5)) return;
  c.save();
  const offset = p.track * 1.24;
  const [pulseX, pulseY, radius, force] = g.reduce ? stillPlants : stagePulse(g, p);
  for (const blade of verge) {
    const { x, z, h: size, lean, i } = blade;
    const u = w * (0.5 + (x + offset) / z),
      v = h * (0.29 + 0.686 / z);
    if (u < -0.04 * w || u > 1.04 * w || v - (h * size) / z > h || (w < 850 && i % 3 === 0))
      continue;
    const r = (h * size) / z;
    const dx = u / w - pulseX,
      dy = v / h - pulseY;
    const impulse = Math.max(0, 1 - Math.hypot(dx, dy) / radius) * force;
    const a =
      u +
      r *
        (lean +
          0.15 * sin(t * 2 + 8 * x) +
          0.055 * sin(37 * x + 3 * t) +
          impulse * 1.6 * Math.sign(dx));
    c.fillStyle = ["#222e1c", "#344319", "#5d621e", "#7c802c", "#465024"][i % 5];
    c.beginPath();
    c.moveTo(u - 0.055 * r, v);
    c.quadraticCurveTo(u - 0.12 * r, v - r * 0.73, a, v - r);
    c.quadraticCurveTo(u + 0.061 * r, v - r * 0.42, u + 0.08 * r, v);
    c.fill();
    if (i % 8 === 0) {
      for (let j = 0; j < 5; j++) {
        c.fillStyle = j === 4 ? "#ffb945" : i % 3 ? "#fff4c3" : "#cd8ab9";
        c.beginPath();
        c.arc(
          a + (j === 4 ? 0 : cos((j * PI) / 2) * r * 0.066),
          v - r + (j === 4 ? 0 : sin((j * PI) / 2) * r * 0.066),
          r * 0.052,
          0,
          2 * PI,
        );
        c.fill();
      }
    }
  }
  c.restore();
}
