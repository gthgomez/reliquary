import { ROPE_POST, RAIN_ROOST } from "../world/road-sites.ts";
import { isNight, rainfall } from "../world/world-time.ts";

/** Small details follow the same world-pixel grid as their parent objects.
 * Everything important remains visible with motion disabled or at night. */
export function paintRoadLife(
  ctx: CanvasRenderingContext2D, map: string, flags: Readonly<Record<string, boolean>>,
  left: number, top: number, width: number, height: number, minutes: number,
  ms: number, still: boolean, tile: number, playerX?: number, playerY?: number, hasBeacon = false,
) {
  const cottage = map === "home";
  const town = map === "elderhall";
  if (!cottage && !town && map !== "briar_road") return;
  if (town && !flags.road_shelter && !flags.ending_seen) return;
  const night = isNight(minutes);
  const phase = still ? 0 : ms;
  const blue = "#32829a", pale = "#a7e0d5", ink = "#3b2630", gold = "#f1ba57", glow = "#fff1a2";
  // The native player sprite extends about ten pixels above the tile.
  const sx = playerX === undefined ? Infinity : playerX - left + tile / 2;
  const sy = playerY === undefined ? Infinity : playerY - top + tile / 2;
  const paint = (x: number, y: number, color: string, w = 1, h = 1) => {
    if (x >= width || y >= height || y + h <= 0 || x + w <= 0) return;
    if (x < sx + 14 && x + w > sx - 14 && y + h > sy - 25 && y < sy + 16) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const X = (x: number) => Math.round((x + .5) * tile - left);
  const Y = (y: number) => Math.round((y + 1) * tile - top);
  const moth = (x: number, y: number, flying = false) => {
    const open = !flying || still || Math.sin(phase / 95) > -.25;
    const span = open ? 6 : 3;
    if (flying && !still) {
      x += Math.round(Math.sin(phase / 470) * 4);
      y += Math.round(Math.cos(phase / 280) * 2);
    }
    for (const d of [-1, 1]) {
      const edge = d === 1 ? x + 1 : x - span;
      paint(edge, y - 4, ink, span, 4);
      paint(edge + 1, y - 4, "#ebcba0", span - 1, 3);
      paint(x + d * 2 - 1, y, "#c98d64", 3, 2);
      paint(x + d * 2, y - 5, glow);
    }
    paint(x - 1, y - 3, "#6d4940", 3, 5);
    paint(x, y - 2, glow, 1, 5);
    paint(x - 1, y + 1, glow, 3, 1);
  };
  const pennant = (x: number, y: number) => {
    paint(x - 6, y - 2, ink, 2, 24);
    paint(x - 6, y - 2, gold, 2, 2);
    paint(x - 5, y, ink, 11, 2);
    paint(x - 4, y + 1, gold, 9, 10);
    paint(x - 3, y + 1, "#882f44", 7, 9);
    paint(x - 2, y + 5, gold, 5, 1);
    paint(x, y + 3, glow, 1, 5);
    paint(x - 2, y + 11, gold, 5, 1);
    paint(x, y + 12, gold);
  };
  ctx.save();
  if (cottage) {
    const x = X(5), y = Y(3) - 30;
    paint(x - 7, y, ink, 14, 9);
    paint(x - 6, y, "#f1d6a0", 12, 7);
    paint(x - 5, y + 2, "#b77f48", 10);
    paint(x - 5, y + 4, "#b77f48", 7);
    if (!flags.road_letter) {
      paint(x - 1, y + 3, "#9e342b", 4, 4);
      paint(x, y + 3, gold, 2);
    }
    if (flags.road_rescue) moth(x + 2, y + 4);
  } else if (town) {
    if (flags.ending_seen) {
      // At the posts of the two-tile passage, clear of the sign farther north.
      pennant(X(9), Y(4) - 21);
      pennant(X(12), Y(4) - 21);
    }
    if (flags.road_shelter) {
      // Reuse the barrel beside Lise's shop as the base, keeping the path clear.
      const x = X(19), y = Y(9) - 29;
      paint(x - 7, y - 11, ink, 15, 13);
      paint(x - 6, y - 10, "#90542e", 13, 11);
      paint(x - 4, y - 8, ink, 9, 8);
      paint(x - 8, y - 12, blue, 17, 4);
      paint(x - 5, y - 14, pale, 11, 2);
      paint(x - 5, y - 2, gold, 11, 2);
      moth(x, y - 3, night);
      if (night) moth(x - 13, y - 12, true);
    }
  } else {
    const x = X(ROPE_POST.x), y = Y(ROPE_POST.y);
    // Blue lashings identify the human route even before speaking with Lise.
    paint(x - 5, y - 15, ink, 10, 6);
    paint(x - 4, y - 14, blue, 8, 4);
    paint(x - 3, y - 13, pale, 6);
    paint(x + 3, y - 11, blue, 2, 7);
    if (!flags.road_rescue) {
      moth(X(15) - 4, Y(11) - 6);
      const tap = still ? 1 : Math.floor(phase / 360) % 6;
      if (tap < 2) for (let i = -1; i <= 1; i++) {
        paint(X(15) + i * (5 + tap), Y(11) - 44 + Math.abs(i) * 3 - tap, glow, 2, 4);
      }
    } else if (flags.road_waymark && hasBeacon) {
      // Re-light the glass after the night wash. Respect the player mask.
      paint(x - 3, y - 42, "#ffad34", 6, 11);
      paint(x - 2, y - 41, glow, 4, 9);
      paint(x, y - 40, "#fffbd9", 1, 6);
      moth(x + 14, y - 35, night);
    } else if (flags.road_waymark) {
      if (night) {
        paint(x - 12, y - 48, "#f2b84622", 24, 26);
        paint(x - 9, y - 51, "#ffb7401a", 18, 31);
      }
      paint(x - 2, y - 31, ink, 4, 14);
      paint(x - 1, y - 31, blue, 2, 14);
      paint(x - 6, y - 43, ink, 12, 14);
      paint(x - 3, y - 45, "#996237", 6, 2);
      paint(x - 4, y - 41, gold, 8, 10);
      paint(x - 2, y - 40, glow, 4, 8);
      moth(x + 9, y - 35, night);
    }
    if (rainfall(minutes) > 0) {
      paint(X(RAIN_ROOST.x) - 3, Y(RAIN_ROOST.y) - 32, pale, 7, 2);
      paint(X(RAIN_ROOST.x) - 1, Y(RAIN_ROOST.y) - 35, glow, 3, 8);
    }
    if (flags.road_rescue || flags.road_rainwing || flags.road_drain) {
      for (const [x, y] of [[X(5), Y(8) - 28], [X(14), Y(6) - 15]]) {
        paint(x - 6, y - 2, ink, 2, 24);
    paint(x - 6, y - 2, gold, 2, 2);
    paint(x - 5, y, ink, 11, 2);
        paint(x - 4, y - 1, flags.road_drain ? pale : gold, 9);
        paint(x, y - 4, glow, 1, 8);
      }
    }
  }
  ctx.restore();
}
