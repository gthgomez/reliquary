import { isNight, nightWashAlpha } from "../world/world-time.ts";

type LightMark = { x: number; y: number; w: number; h: number };

/** Window panes and door centers in each authored village house's 160px source art. */
const HOUSE_LIGHT_MARKS: Record<string, { windows: LightMark[]; doorX: number }> = {
  h_inn: {
    windows: [
      { x: 48, y: 94, w: 14, h: 19 },
      { x: 111, y: 94, w: 14, h: 19 },
    ],
    doorX: 0.2,
  },
  h_shop: {
    windows: [
      { x: 40, y: 82, w: 18, h: 18 },
      { x: 104, y: 82, w: 18, h: 18 },
    ],
    doorX: 0.52,
  },
  h_guild: {
    windows: [
      { x: 43, y: 86, w: 13, h: 15 },
      { x: 105, y: 86, w: 13, h: 15 },
    ],
    doorX: 0.52,
  },
  h_home: {
    windows: [
      { x: 35, y: 96, w: 19, h: 20 },
      { x: 107, y: 86, w: 16, h: 20 },
    ],
    doorX: 0.51,
  },
};

/** Light is drawn over the glazed openings in the approved revision 5 art. */
const VILLAGE_FACADE_LIGHTS: typeof HOUSE_LIGHT_MARKS = {
  "elderhall-cottage-reference": {
    windows: [{ x: 26, y: 111, w: 18, h: 17 }, { x: 80, y: 113, w: 10, h: 14 }],
    doorX: 0.4,
  },
  "elderhall-inn": {
    windows: [{ x: 34, y: 62, w: 8, h: 10 }, { x: 60, y: 96, w: 9, h: 18 },
      { x: 83, y: 96, w: 9, h: 18 }, { x: 112, y: 99, w: 9, h: 17 }],
    doorX: 0.24,
  },
  "elderhall-shop-reference": {
    windows: [{ x: 40, y: 69, w: 9, h: 9 }, { x: 31, y: 113, w: 41, h: 23 }],
    doorX: 0.59,
  },
  "elderhall-guild-reference": {
    windows: [{ x: 20, y: 73, w: 10, h: 11 }, { x: 48, y: 73, w: 9, h: 11 },
      { x: 76, y: 73, w: 9, h: 11 }, { x: 112, y: 73, w: 9, h: 11 }],
    doorX: 0.43,
  },
};

const NIGHT_MOTES: readonly [number, number, "amber" | "blue"][] = [
  [6, 5, "amber"],
  [3, 8, "blue"],
  [8, 13, "amber"],
  [15, 6, "blue"],
  [18, 14, "amber"],
  [21, 15, "blue"],
  [3, 13, "amber"],
  [20, 16, "blue"],
];

/**
 * Add small warm glows to the existing village house artwork.
 * x/y/width/height are the sprite's screen-space destination rect, before camera-local clipping.
 */
export function drawHollowmereBuildingLights(
  ctx: CanvasRenderingContext2D,
  objectId: string,
  sprite: string,
  x: number,
  y: number,
  width: number,
  height: number,
  worldMinutes: number,
): void {
  const marks = VILLAGE_FACADE_LIGHTS[sprite] ?? HOUSE_LIGHT_MARKS[objectId];
  const wash = nightWashAlpha(worldMinutes);
  if (!marks || wash <= 0 || width <= 0 || height <= 0) return;

  const strength = Math.min(1, wash * 2.5);
  const sx = width / 160;
  const sy = height / 160;
  ctx.save();
  ctx.globalAlpha = strength;
  for (const window of marks.windows) {
    const left = x + window.x * sx;
    const top = y + window.y * sy;
    const winW = window.w * sx;
    const winH = window.h * sy;
    const cx = left + winW / 2;
    const cy = top + winH / 2;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.16);
    glow.addColorStop(0, "rgba(255, 197, 99, 0.44)");
    glow.addColorStop(0.42, "rgba(246, 151, 65, 0.17)");
    glow.addColorStop(1, "rgba(227, 119, 48, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, width * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 195, 104, 0.52)";
    ctx.fillRect(left + winW * 0.2, top + winH * 0.16, winW * 0.6, winH * 0.72);
    ctx.fillStyle = "rgba(255, 227, 157, 0.45)";
    ctx.fillRect(
      cx - Math.max(1, winW * 0.08),
      top + winH * 0.18,
      Math.max(1, winW * 0.16),
      winH * 0.68,
    );
  }

  // Pool a little light just outside the threshold without washing the whole path.
  const doorX = x + marks.doorX * width;
  const doorY = y + height * 0.97;
  const radius = width * 0.34;
  ctx.translate(doorX, doorY);
  ctx.scale(1, 0.53);
  const stepGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  stepGlow.addColorStop(0, "rgba(255, 205, 125, 0.40)");
  stepGlow.addColorStop(0.52, "rgba(233, 151, 75, 0.17)");
  stepGlow.addColorStop(1, "rgba(218, 122, 54, 0)");
  ctx.fillStyle = stepGlow;
  ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}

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
    // A compact pool starts exactly at the post's ground contact, so the lamp
    // reads as a source on the path instead of a floating beacon.
    const radius = tileSize * 1.55;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.52);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    pool.addColorStop(0, "rgba(255, 202, 109, 0.38)");
    pool.addColorStop(0.42, "rgba(246, 165, 81, 0.15)");
    pool.addColorStop(1, "rgba(226, 127, 58, 0)");
    ctx.fillStyle = pool;
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    ctx.restore();

    const halo = ctx.createRadialGradient(
      x,
      y - tileSize * 0.72,
      1,
      x,
      y - tileSize * 0.72,
      tileSize * 0.78,
    );
    halo.addColorStop(0, "rgba(255, 207, 105, 0.23)");
    halo.addColorStop(1, "rgba(255, 181, 78, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y - tileSize * 0.72, tileSize * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }
  // The whole fixture is 25 coarse pixels tall (1.56 tiles) and all pieces
  // overlap at their joins, keeping the iron frame visibly attached to the post.
  ctx.fillStyle = "#30251f";
  ctx.fillRect(x - 3 * u, y - 16 * u, 6 * u, 15 * u);
  ctx.fillStyle = "#765039";
  ctx.fillRect(x - 2 * u, y - 15 * u, 2 * u, 13 * u);
  ctx.fillStyle = "#3b2a21";
  ctx.fillRect(x - 7 * u, y - 3 * u, 14 * u, 3 * u);
  // Iron bracket is socketed into the top of the oak post.
  ctx.fillStyle = "#554333";
  ctx.fillRect(x - 8 * u, y - 18 * u, 16 * u, 2 * u);
  ctx.fillRect(x + 5 * u, y - 22 * u, 2 * u, 5 * u);
  // Compact glass chamber, roof and lower rail form one connected fixture.
  ctx.fillStyle = "#241f20";
  ctx.fillRect(x - 5 * u, y - 24 * u, 10 * u, 9 * u);
  ctx.fillRect(x - 7 * u, y - 25 * u, 14 * u, 2 * u);
  ctx.fillRect(x - 6 * u, y - 15 * u, 12 * u, 2 * u);
  ctx.fillStyle = lit ? "#ffdc87" : "#70604b";
  ctx.fillRect(x - 3 * u, y - 22 * u, 6 * u, 5 * u);
  ctx.fillStyle = lit ? "#fff0b1" : "#8b795d";
  ctx.fillRect(x - 1 * u, y - 21 * u, 2 * u, 3 * u);
  ctx.fillStyle = "#433128";
  ctx.fillRect(x - 4 * u, y - 26 * u, 8 * u, 1.5 * u);
  ctx.restore();
}

/** Give the named lamplighter an original hand-held light without replacing the shipped traveler sprite. */
export function drawTallowHandLantern(
  ctx: CanvasRenderingContext2D,
  actorX: number,
  actorY: number,
  actorWidth: number,
  actorHeight: number,
  worldMinutes: number,
): void {
  if (!isNight(worldMinutes)) return;
  const unit = Math.max(1, actorWidth / 16);
  const x = actorX + actorWidth * 0.68;
  const y = actorY + actorHeight * 0.58;
  ctx.save();
  const glow = ctx.createRadialGradient(
    x + 3 * unit,
    y + 4 * unit,
    0,
    x + 3 * unit,
    y + 4 * unit,
    9 * unit,
  );
  glow.addColorStop(0, "rgba(255, 206, 116, 0.4)");
  glow.addColorStop(1, "rgba(255, 177, 78, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x + 3 * unit, y + 4 * unit, 9 * unit, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#382a22";
  ctx.fillRect(x, y, 6 * unit, 8 * unit);
  ctx.fillStyle = "#b47b3e";
  ctx.fillRect(x + unit, y + unit, 4 * unit, 6 * unit);
  ctx.fillStyle = "#ffe49a";
  ctx.fillRect(x + 2 * unit, y + 2 * unit, 2 * unit, 3 * unit);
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
  ctx.fillStyle = `rgba(12, 28, 43, ${Math.min(0.5, alpha)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** A few low-contrast firefly pixels in the grass add depth without obscuring routes. */
export function drawHollowmereNightMotes(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  cameraY: number,
  tileSize: number,
  worldMinutes: number,
): void {
  const wash = nightWashAlpha(worldMinutes);
  if (wash <= 0) return;
  const dot = Math.max(1, Math.round(tileSize / 16));
  ctx.save();
  ctx.globalAlpha = Math.min(0.62, wash * 1.4);
  for (const [tileX, tileY, hue] of NIGHT_MOTES) {
    const x = (tileX + 0.5) * tileSize - cameraX;
    const y = (tileY + 0.5) * tileSize - cameraY;
    const color = hue === "amber" ? "#f8c66e" : "#9ad6d2";
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot);
    ctx.fillRect(Math.round(x), Math.round(y - dot * 1.5), 1, 1);
  }
  ctx.restore();
}
