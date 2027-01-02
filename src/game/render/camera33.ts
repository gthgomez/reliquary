import type { BattleGate, FramePlan } from "./battle-director.ts";
import { step } from "./road-script.ts";

export type XYZ = readonly [number, number, number];
export const marks = {
  player: [-1.08, -2.25, 0],
  foe: [1.8, 1.4, 0],
  rowan: [-3.6, 2.8, 0],
} as const;
export type Lens = { eye: XYZ; angle: number; pitch: number; fov: number; shift?: number };
export function camera(lens: Lens, w: number, h: number) {
  const { eye, angle, pitch, fov } = lens;
  const a = Math.sin(angle),
    b = Math.cos(angle),
    c = Math.cos(pitch),
    d = Math.sin(pitch);
  const right: XYZ = [b, a, 0],
    up: XYZ = [-a * d, b * d, c],
    forward: XYZ = [-a * c, b * c, -d];
  const ky = 1 / Math.tan((fov * Math.PI) / 360),
    kx = (ky * h) / w;
  const n = 0.08,
    f = 85,
    z = (f + n) / (f - n);
  const matrix = new Float32Array(16);
  const dot = (p: XYZ) => p[0] * eye[0] + p[1] * eye[1] + p[2] * eye[2];
  for (let j = 0; j < 4; j++) {
    const depth = j === 3 ? -dot(forward) : forward[j];
    matrix[4 * j] = kx * (j === 3 ? -dot(right) : right[j]);
    matrix[4 * j + 1] = ky * (j === 3 ? -dot(up) : up[j]) + (lens.shift ?? 0) * depth;
    matrix[4 * j + 2] = z * depth - (j === 3 ? (2 * f * n) / (f - n) : 0);
    matrix[4 * j + 3] = depth;
  }
  function project([x, y, z]: XYZ) {
    const row = (i: number) =>
      matrix[i] * x + matrix[i + 4] * y + matrix[i + 8] * z + matrix[i + 12];
    const depth = row(3);
    return { x: w * (1 + row(0) / depth) * 0.5, y: h * (1 - row(1) / depth) * 0.5, depth };
  }
  return { matrix, project, eye, angle, right, up, forward, kx, ky, shift: lens.shift ?? 0 };
}
export type Camera33 = ReturnType<typeof camera>;
export function orbit(progress: number): Lens {
  const angle = ((1 - step(progress, 0, 1)) * Math.PI) / 3;
  return {
    eye: [6 * Math.sin(angle), -6 * Math.cos(angle), 1.55],
    angle,
    pitch: Math.PI / 24,
    fov: 38,
  };
}
// Aim at a world point from a moving rail. A cut changes the camera only.
export function look(
  target: XYZ,
  range: number,
  angle: number,
  z: number,
  fov: number,
  shift = 0,
): Lens {
  return {
    eye: [target[0] + range * Math.sin(angle), target[1] - range * Math.cos(angle), z],
    angle,
    pitch: Math.atan2(z - target[2], range),
    fov,
    shift,
  };
}
export function roadCamera(g: BattleGate, p: FramePlan, joined: boolean, seconds: number): Lens {
  const wide = g.w / g.h,
    tall = g.portrait;
  const breathe = g.reduce ? 0 : Math.sin(seconds * 0.53) * 0.012;
  const intro = p.id === "entry" && p.end === 5200 && !g.fast && !g.reduce;
  const t = p.time;
  const command: Lens = tall
    ? look(
        [-0.53, -0.3, 0.67],
        7.8,
        -0.029,
        3.2,
        Math.max(54, (2 * Math.atan(0.426 / wide) * 180) / Math.PI),
        -0.081,
      )
    : {
        ...orbit(1),
        eye: [-0.19, -6.54, 1.55],
        angle: 0,
        fov: Math.max(38, (2 * Math.atan(0.56 / wide) * 180) / Math.PI),
        shift: g.dockLeft > 0.5 ? -0.063 : Math.max(0, 1 - g.dock / g.h) * 0.84,
      };
  if (intro && t < 1100) return { ...orbit(t / 1100), fov: tall ? 62 : 38 };
  if (intro && t < 2150) {
    const f = step(t, 1100, 2150);
    return look(
      [tall ? -3.36 : -3.28, 2.8, 1.05],
      (tall ? 4.32 : 2.95) - 0.35 * f,
      0.1 - 0.16 * f,
      tall ? 1.85 : 1.13,
      tall ? 57 : 38,
    );
  }
  if (intro && t < 3150)
    return look(
      [-1.11, -2.25, 0.77],
      3.15 + 0.45 * step(t, 2150, 3150),
      0.29 - 0.18 * step(t, 2150, 3150),
      0.85,
      tall ? 84 : 38,
    );
  if (intro && t < 4500)
    return look(
      [1.72, 1.4, 0.77],
      3.58 - 0.5 * step(t, 3150, 4100),
      0.18 - 0.21 * step(t, 3150, 4500),
      0.83,
      tall ? 85 : 37,
    );
  if (joined && wide > 1.55) return look([-1.29, 2.65, 0.94], 5.18, -0.12, 1.2, 38, 0.095);
  if (joined)
    return look(
      [tall ? -2.49 : -2.57, 2.65, 0.87],
      tall ? 5.86 : 3.65,
      -0.12,
      tall ? 2.23 : 1.15,
      tall ? 70 : 38,
      tall ? 0.27 : 0.04,
    );
  if (g.reduce || !p.active || intro) return command;
  if (p.binding)
    return look(
      [-0.71, 2.1, 0.91],
      tall ? 8.5 : 6.29,
      -0.04 + breathe,
      tall ? 3.6 : 2.1,
      tall
        ? Math.max(72, (2 * Math.atan(0.49 / wide) * 180) / Math.PI)
        : Math.max(42, (2 * Math.atan(0.655 / wide) * 180) / Math.PI),
      0.015,
    );
  if (p.hero)
    return look(
      [marks[p.hero][0], marks[p.hero][1], 0.72],
      4.1 - 0.29 * p.progress,
      (p.hero === "player" ? 0.4 : 0.1) + 0.12 * p.progress,
      1.03,
      tall ? 84 : 38,
    );
  const travel = p.striking ? p.travel : 0,
    sign = p.actor === "player" ? 1 : -1;
  return look(
    [0.34 + sign * travel * 0.96, -0.42 + sign * travel * 1.1, 0.76],
    (tall ? 8.6 : p.striking ? 5.86 : 6.52) - travel * 0.55,
    0.6 + 0.12 * travel * sign,
    1.15,
    tall
      ? Math.max(70, (2 * Math.atan(0.41 / wide) * 180) / Math.PI)
      : Math.max(38, (2 * Math.atan(0.622 / wide) * 180) / Math.PI),
  );
}
