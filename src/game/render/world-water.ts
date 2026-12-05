import type { MapDef } from "../types.ts";

const WATER_GLINT: Readonly<Record<string, string>> = {
  crownpool: "#8dccc1",
  mirefen: "#94bc9e",
  reedcrypt_intake: "#7fabb7",
  reedcrypt_reservoir: "#8cafc3",
  meridian_well: "#a3a8d3",
};

/** Small glints stay inside blocked water and behind actors and bridge props. */
export function paintWorldWater(
  ctx: CanvasRenderingContext2D, map: MapDef, tile: number, cameraX: number, cameraY: number,
  top: number, bottom: number, timeMs: number, reducedMotion: boolean,
): void {
  const color = WATER_GLINT[map.id];
  if (!color || reducedMotion) return;
  const firstColumn = Math.max(0, Math.floor(cameraX / tile));
  const lastColumn = Math.ceil((cameraX + ctx.canvas.width) / tile);
  const firstRow = Math.floor(top / tile);
  const lastRow = Math.ceil(bottom / tile);
  const beat = Math.floor(timeMs / 180);
  ctx.save();
  ctx.fillStyle = color;
  for (let y = firstRow; y < lastRow; y++) {
    const row = map.ground[y];
    if (!row) continue;
    for (let x = firstColumn; x < Math.min(row.length, lastColumn); x++) {
      if (row[x] !== "w") continue;
      const seed = (x * 131 + y * 67) ^ (x * y * 19);
      if (seed % 3 === 0) continue;
      const phase = (beat + seed) % 18;
      if (phase >= 10) continue;
      const swell = Math.min(phase, 10 - phase);
      const px = x * tile - cameraX + 5 + seed % 11;
      const py = y * tile - cameraY + 7 + seed % 18;
      ctx.globalAlpha = 0.045 + swell * 0.024;
      ctx.fillRect(px, py, 3 + swell * 2, 2);
    }
  }
  ctx.restore();
}
