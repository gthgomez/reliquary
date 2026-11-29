import { isNight } from "../world/world-time.ts";

/** Small hand-drawn pixel lamp. x/y are its ground point in canvas pixels. */
export function drawHollowmereLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tileSize: number,
  worldMinutes: number,
): void {
  const u = tileSize / 16;
  const lit = isNight(worldMinutes);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (lit) {
    const halo = ctx.createRadialGradient(
      x,
      y - tileSize * 1.35,
      1,
      x,
      y - tileSize * 1.35,
      tileSize * 1.18,
    );
    halo.addColorStop(0, "rgba(255, 207, 105, 0.3)");
    halo.addColorStop(1, "rgba(255, 181, 78, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y - tileSize * 1.35, tileSize * 1.18, 0, Math.PI * 2);
    ctx.fill();
  }
  // Weathered oak post and foot, aligned to the same coarse pixels as the world sprites.
  ctx.fillStyle = "#30251f";
  ctx.fillRect(x - 4 * u, y - 20 * u, 8 * u, 19 * u);
  ctx.fillStyle = "#765039";
  ctx.fillRect(x - 3 * u, y - 19 * u, 3 * u, 17 * u);
  ctx.fillStyle = "#3b2a21";
  ctx.fillRect(x - 7 * u, y - 3 * u, 14 * u, 3 * u);
  // Iron bracket and a faceted glass chamber.
  ctx.fillStyle = "#554333";
  ctx.fillRect(x - 6 * u, y - 27 * u, 12 * u, 2 * u);
  ctx.fillRect(x + 4 * u, y - 30 * u, 2 * u, 4 * u);
  ctx.fillStyle = "#241f20";
  ctx.fillRect(x - 5 * u, y - 37 * u, 10 * u, 9 * u);
  ctx.fillRect(x - 7 * u, y - 38 * u, 14 * u, 2 * u);
  ctx.fillRect(x - 6 * u, y - 28 * u, 12 * u, 2 * u);
  ctx.fillStyle = lit ? "#ffdc87" : "#70604b";
  ctx.fillRect(x - 3 * u, y - 35 * u, 6 * u, 5 * u);
  ctx.fillStyle = lit ? "#fff0b1" : "#8b795d";
  ctx.fillRect(x - 1 * u, y - 34 * u, 2 * u, 3 * u);
  ctx.fillStyle = "#433128";
  ctx.fillRect(x - 4 * u, y - 39 * u, 8 * u, 1.5 * u);
  ctx.restore();
}

/** Blue hour tint intended for the playfield only; call before drawing actors. */
export function paintHollowmereNightWash(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(16, 23, 47, ${Math.min(0.55, alpha)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
