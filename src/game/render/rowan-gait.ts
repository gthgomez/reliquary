import { drawRowanStride } from "./rowan-stride.ts";

// Two tiles per cycle. Position, rather than the number of rendered frames,
// controls the pose so haste and irregular refresh rates cannot desync it.
export function stridePhase(progress: number, leadFoot: 1 | 3): number {
  return ((leadFoot === 1 ? 0 : 4) + Math.round(4 * progress)) % 8;
}

const strides = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>();

/** Keep the lit actor, occlusion silhouette and contact mask on the same cel. */
export function strideCel(sheet: HTMLImageElement, direction: string, phase: number) {
  let cache = strides.get(sheet);
  if (!cache) strides.set(sheet, cache = new Map());
  const key = direction + phase;
  const hit = cache.get(key);
  if (hit) return hit;
  const cel = sheet.ownerDocument.createElement("canvas");
  cel.width = 27;
  cel.height = 40;
  const ctx = cel.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  drawRowanStride(ctx, sheet, direction, phase);
  cache.set(key, cel);
  return cel;
}
