import { chosenStarter } from "../world/object-state.ts";
import { ROPE_POST } from "../world/road-sites.ts";
import { isNight } from "../world/world-time.ts";

export function hasRoadLandmarks(map: string) {
  return map === "elderhall" || map === "grove" || map === "briar_road";
}

export function waymarkSheet(image: HTMLImageElement | undefined) {
  return image?.naturalWidth === 384 && image.naturalHeight === 96 ? image : undefined;
}

const lights: Record<string, [number, number, string]> = {
  emberkit: [209, 95, "#ff9f51"], mirewhelp: [253, 87, "#7feaff"], briarling: [294, 80, "#d6ff71"],
};

/** The bell sits behind the gate ridge. The hanging pendant is composited
 * over the bough after the tree, with a local reveal near the player. Nothing painted here owns a tile or an input target. */
export function paintWaymarks(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement,
  map: string, flags: Record<string, boolean>, left: number, top: number, tile: number,
  minutes: number, clock: number, still: boolean, px: number, py: number) {
  const night = isNight(minutes);
  const t = still ? 0 : clock / 1000;
  ctx.save();
  ctx.translate(-left, -top);
  const stamp = (index: number, x: number, foot: number, size: number) => {
    ctx.drawImage(sheet, index * 96, 0, 96, 96, x - size / 2, foot - size, size, size);
  };
  const light = (x: number, y: number, radius: number, tint = "#ffa52b") => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, tint + (night ? "b8" : "72"));
    fill.addColorStop(1, tint + "00");
    ctx.fillStyle = fill;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  };
  const breath = Math.sin(2 * t) + .5 * Math.cos(4.7 * t);
  if (map === "elderhall") {
    const x = 11 * tile;
    stamp(0, x, 125, 86);
    for (const d of [-1, 1]) light(x + d * 30, 99, (night ? 23 : 11) + breath);
    // The inn borrows the light of the player's new lamp.
    if (flags.road_waymark || flags.ending_seen) {
      light(x, 97, 27 + breath);
      ctx.fillStyle = "#fff9af";
      ctx.fillRect(x - 1, 94, 2, 7);
      ctx.fillRect(x - 3, 96, 6, 2);
    }
  } else if (map === "grove") {
    if (Math.abs(px + tile / 2 - 253) < 48 && py < 120) ctx.globalAlpha = .16;
    const selected = lights[chosenStarter(flags) ?? ""];
    const tint = selected?.[2] ?? "#a4ffd0";
    stamp(1, 253, 81, 58);
    light(253, 52, 22 + breath, tint);
    if (selected) {
      const [x, y] = selected;
      light(x, y + 15, 26, tint);
      ctx.fillStyle = tint;
      for (let i = 0; i < 5; ++i) {
        const f = (i / 5 + t / 3) % 1;
        ctx.fillRect(Math.round(253 + (x - 253) * f + Math.sin(f * Math.PI * 2) * 4),
          Math.round(53 + (y - 53) * f), 2, 2);
      }
    }
  } else if (map === "briar_road") {
    // Retain the footprints of the sign and the blue lashing.
    stamp(3, 12.5 * tile, 25 * tile, 52);
    light(12.5 * tile - 14, 25 * tile - 28, 10 + breath);
    if (flags.road_waymark && flags.road_rescue) {
      const x = (ROPE_POST.x + .5) * tile, y = (ROPE_POST.y + 1) * tile;
      stamp(2, x, y, 62);
      light(x, y - 36, (night ? 43 : 25) + breath);
    }
  }
  ctx.restore();
}
