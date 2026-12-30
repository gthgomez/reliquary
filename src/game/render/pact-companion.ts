import { SPECIES } from "../content.ts";
import type { Beast, Dir, MapDef } from "../types.ts";
import { objectInteractTile } from "../world/interaction.ts";
import { objectHidden } from "../world/object-state.ts";
import { DIRS, isOccupied } from "../world/movement.ts";
import { fieldCreature } from "./pose-art.ts";
import { paintWorldActorShadow } from "./world-actors.ts";

type Point = { x: number; y: number };
type Position = {
  map: MapDef; flags: Record<string, boolean>; dir: Dir;
  tx: number; ty: number; px: number; py: number; moving: boolean; tile: number;
};
type Mark = { mapId: string; source?: Point; from: Point; to?: Point };
const same = (p: Point | undefined, x: number, y: number) => p?.x === x && p.y === y;

// A companion has no collision box of its own. It can only occupy the tile
// the player just left, or an unobstructed neighbor on entry. Re-check timed
// residents and entrances on the current map, including when stationary.
function safe(p: Point, map: MapDef, flags: Record<string, boolean>) {
  return !isOccupied(map, flags, p.x, p.y)
    && !map.warps.some(w => same(w, p.x, p.y))
    && !map.objects.some(o => o.interact && objectInteractTile(o, p.x, p.y) && !objectHidden(o, flags));
}

/** The trail lives for a single scene. A representation of one accepted
 * movement edge is enough to turn corners without cutting across the inside. */
export class PactTrail {
  private last?: Mark;

  clear() { this.last = undefined; }

  begin(mapId: string, x: number, y: number, nx: number, ny: number) {
    if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) { this.clear(); return; }
    const last = this.last;
    const source = last?.mapId !== mapId ? undefined
      : same(last.to, x, y) ? last.from
      : !last.to && same(last.from, x, y) ? last.source : undefined;
    this.last = { mapId, source, from: { x, y }, to: { x: nx, y: ny } };
  }

  sample({ map, flags, dir, tx, ty, px, py, moving, tile }: Position) {
    let last = this.last;
    if (last?.mapId !== map.id) this.clear();
    if (!moving && last?.mapId === map.id && same(last.to, tx, ty)) {
      this.last = last = { mapId: map.id, from: { x: tx, y: ty }, source: last.from };
    }
    if (!last || last.mapId !== map.id || !same(last.from, tx, ty)) {
      this.last = last = { mapId: map.id, from: { x: tx, y: ty } };
    }
    let source = last.source;
    if (!source || !safe(source, map, flags)) {
      // A doorway or warp can be exactly behind Rowan on arrival.
      const d = DIRS[dir];
      const candidates = [
        { x: tx - d.x, y: ty - d.y },
        { x: tx + d.y, y: ty - d.x },
        { x: tx - d.y, y: ty + d.x },
      ];
      source = last.source = candidates.find(p => safe(p, map, flags) && !same(last.to, p.x, p.y));
    }
    if (!source) return;
    const destination = last.from;
    const stride = moving && last.to ? Math.min(1, (Math.abs(px - tx * tile) + Math.abs(py - ty * tile)) / tile) : 0;
    if (stride && !safe(destination, map, flags)) return;
    const x = (source.x + (destination.x - source.x) * stride) * tile;
    const y = (source.y + (destination.y - source.y) * stride) * tile;
    // When Rowan reverses in a one-tile corridor, pass behind their cloak.
    // Never route sideways through an untested neighboring tile.
    const gap = Math.hypot(px - x, py - y) / tile;
    const opacity = Math.min(1, Math.max(0, (gap - .26) / .46));
    if (!opacity) return;
    return { x, y, stride, opacity, right: destination.x > source.x || (destination.x === source.x && dir === 2) };
  }
}

type FollowerFrame = Position & {
  trail: PactTrail; partner: Beast; camX: number; camY: number;
  images: Record<string, HTMLImageElement>; ctx: CanvasRenderingContext2D;
  time: number; reduced: boolean; light: "sun" | "diffuse";
  list: { y: number; priority: number; id: string; draw: () => void }[];
  figures?: ((surface: CanvasRenderingContext2D) => void)[];
};

export function queuePactFollower(frame: FollowerFrame): void {
  const { partner, images, ctx, camX, camY, tile, time, reduced, light, figures } = frame;
  const point = frame.trail.sample(frame);
  if (!point) return;
  const id = partner.speciesId;
  const sheet = fieldCreature(images, id, false, time, reduced);
  const art = sheet ?? images["sprite_" + id];
  if (!art) return;
  const left = Math.round(point.x - camX);
  const baseline = Math.round(point.y + tile);
  const ground = baseline - camY - 2;
  const affinity = SPECIES[id]?.elements[0];
  const gliding = affinity === "gale" || affinity === "spirit" || id === "mothwisp";
  const flight = gliding ? (reduced ? 2 : 2 + Math.round(Math.sin(time / 250))) : 0;
  const spring = partner.temperament === "wild" || partner.temperament === "keen" ? 3 : 2;
  const step = reduced || gliding ? 0 : Math.round(Math.sin(point.stride * Math.PI) * spring);
  const top = ground - tile + 1 - flight - step;
  const paint = (surface: CanvasRenderingContext2D) => {
    surface.save();
    surface.globalAlpha *= point.opacity;
    if (point.right) {
      surface.translate(left + tile, top);
      surface.scale(-1, 1);
      surface.drawImage(art, 0, 0, tile, tile);
    } else surface.drawImage(art, left, top, tile, tile);
    surface.restore();
  };
  frame.list.push({
    id: "pact-follower", y: baseline, priority: 1,
    draw: () => {
      ctx.save();
      ctx.globalAlpha *= point.opacity;
      paintWorldActorShadow(ctx, left + tile * .2, ground, tile * .6, light);
      ctx.restore();
      paint(ctx);
      figures?.push(paint);
    },
  });
}
