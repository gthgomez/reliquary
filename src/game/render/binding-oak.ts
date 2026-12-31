import { chosenStarter } from "../world/object-state.ts";
import { isNight } from "../world/world-time.ts";
import type { queuePactFollower } from "./pact-companion.ts";

export function bindingOakSheet(image: HTMLImageElement | undefined) {
  return image?.naturalWidth === 576 && image.naturalHeight === 264 ? image : undefined;
}

/** The painted oak keeps its original roots. The sign retains its interaction
 * tile and uses the Blender camera's ground marker, including the inset sill. */
export function bindingCut(id: string, baseline: number, flags: Record<string, boolean>, minutes: number) {
  if (id === "green_tree") {
    const starter = chosenStarter(flags);
    const cell = starter === "emberkit" ? 1 : starter === "mirewhelp" ? 2 : starter === "briarling" ? 3 : 0;
    return {
      source: { x: cell * 144, y: 0, width: 144, height: 168 },
      visual: { x: 272 - 72, y: baseline - 159, width: 144, height: 168, baseline },
    };
  }
  if (id === "sign_w") {
    return {
      source: { x: isNight(minutes) ? 96 : 0, y: 168, width: 96, height: 96 },
      visual: { x: 80 - 32, y: baseline - 59, width: 64, height: 64, baseline },
    };
  }
}

/** Petals and metalwork are part of the lane, behind every traveler. */
export function paintGroveLane(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, left: number, top: number) {
  ctx.drawImage(sheet, 192, 168, 352, 96, -left, 285 - top, 352, 96);
  ctx.save();
  ctx.fillStyle = "#24132477";
  ctx.beginPath();
  ctx.ellipse(81 - left, 287 - top, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The illuminated crest and hanging lanterns live on the still cel.
 * Only the small glints that rise toward the branches need a clock. */
export function paintPactSparks(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number) {
  ctx.save();
  ctx.fillStyle = "#fff8bc";
  for (let i = 0; i < 15; i++) {
    const t = (clock / 4100 + i * .618) % 1;
    const sx = Math.round(x + 72 + (i % 2 ? 1 : -1) * (17 + 3 * i) + 4 * Math.sin(i + t * 6));
    const sy = Math.round(y + 155 - 88 * t);
    ctx.globalAlpha = Math.sin(t * Math.PI) ** 2;
    ctx.fillRect(sx, sy, 2, 2);
    if (i % 4 === 0) {
      ctx.fillRect(sx - 1, sy, 4, 1);
      ctx.fillRect(sx, sy - 2, 1, 5);
    }
  }
  ctx.restore();
}

type Stamp = (surface: CanvasRenderingContext2D) => void;
const glazes = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

function oakBuffer(ctx: CanvasRenderingContext2D) {
  let glaze = glazes.get(ctx.canvas);
  if (!glaze) {
    const canvas = ctx.canvas.ownerDocument.createElement("canvas");
    canvas.width = 144;
    canvas.height = 168;
    const surface = canvas.getContext("2d");
    if (!surface) return;
    glaze = surface;
    glazes.set(ctx.canvas, glaze);
  }
  glaze.clearRect(0, 0, 144, 168);
  return glaze;
}

/** The companion can still be petted under the canopy. Reveal only the part
 * behind opaque paint, retaining the pose, facing and mid-turn opacity. */
export function revealBindingFollower(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource,
  cut: NonNullable<ReturnType<typeof bindingCut>>, x: number, y: number,
  follower: ReturnType<typeof queuePactFollower>, playerBaseline: number, traveler?: Stamp) {
  const { source, visual } = cut;
  if (!follower || follower.baseline >= visual.baseline ||
    follower.left + follower.tile <= x || follower.left >= x + visual.width ||
    follower.top + follower.tile <= y || follower.top >= y + visual.height) return;
  const mask = oakBuffer(ctx);
  if (!mask) return;
  mask.save();
  mask.imageSmoothingEnabled = false;
  mask.translate(-x, -y);
  // A matching crest and companion can have almost identical colors.
  mask.shadowColor = "#ffe69c";
  mask.shadowBlur = 2;
  follower.paint(mask);
  mask.shadowBlur = 0;
  mask.shadowColor = "transparent";
  mask.globalCompositeOperation = "destination-in";
  mask.drawImage(sheet, source.x, source.y, source.width, source.height, x, y, visual.width, visual.height);
  if (traveler && follower.baseline <= playerBaseline) {
    mask.globalCompositeOperation = "destination-out";
    traveler(mask);
  }
  mask.restore();
  ctx.save();
  ctx.globalAlpha = .9;
  ctx.drawImage(mask.canvas, x, y);
  ctx.restore();
}

/** Restore the brass and enamel after the village wash. Mask the light with
 * both walking poses so passing under one bough never dims the whole tree. */
export function paintOakLights(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, x: number, y: number,
  id: string, sourceX: number, night: number, traveler?: Stamp, companion?: Stamp) {
  const glaze = oakBuffer(ctx);
  if (!glaze) return;
  glaze.save();
  glaze.imageSmoothingEnabled = false;
  const pool = (dx: number, dy: number, size: number, tint: string) => {
    const gradient = glaze.createRadialGradient(dx, dy, 0, dx, dy, size);
    gradient.addColorStop(0, "#fffacf");
    gradient.addColorStop(.3, tint + "91");
    gradient.addColorStop(1, tint + "00");
    glaze.fillStyle = gradient;
    glaze.fillRect(dx - size, dy - size, size * 2, size * 2);
  };
  if (id === "sign_w") {
    // Projected lamp center (29, 69.66) on the 96px cel, drawn at two thirds.
    glaze.globalAlpha = .64;
    glaze.drawImage(sheet, sourceX, 168, 96, 96, 0, 0, 64, 64);
    glaze.globalAlpha = 1;
    pool(19, 46, 19, "#ff9e29");
  } else {
    // Use the original inlay for the light so holes in the crest stay dark.
    glaze.globalAlpha = .84;
    glaze.drawImage(sheet, sourceX, 0, 144, 46, 0, 0, 144, 46);
    glaze.globalAlpha = sourceX ? .52 : .39;
    glaze.drawImage(sheet, sourceX, 46, 144, 91, 0, 46, 144, 91);
    glaze.globalAlpha = 1;
    const tint = sourceX === 288 ? "#57dfff" : sourceX === 432 ? "#bcff53" : "#ff971f";
    for (const [dx, dy] of [[31, 124], [46, 119], [100, 123], [115, 116]]) {
      pool(dx, dy, sourceX ? 16 : 10, tint);
    }
  }
  if (traveler || companion) {
    glaze.translate(-x, -y);
    glaze.globalCompositeOperation = "destination-out";
    traveler?.(glaze);
    companion?.(glaze);
  }
  glaze.restore();
  ctx.save();
  ctx.globalAlpha = Math.min(1, night * 3);
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(glaze.canvas, x, y);
  ctx.restore();
}
