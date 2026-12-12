import type { MapDef } from "../types.ts";
import { chooseTileAccent, type TileAccentKind } from "../render/tile-surface.ts";
import { encounterAt } from "./encounters.ts";
import { GROUND_TILE } from "./tiles.ts";

/** Stable decorative variant index; never uses gameplay RNG. */
export function chooseTileVariant(mapId: string, x: number, y: number, layer: string, count: number): number {
  if (count <= 1) return 0;
  let h = (mapId.charCodeAt(0) ?? 0) + x * 374761393 + y * 668265263 + layer.length * 982451653;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return Math.abs(h) % count;
}

function tileName(symbol: string): string {
  return GROUND_TILE[symbol] ?? "grass";
}

function isWalkable(symbol: string | undefined): boolean {
  if (!symbol) return false;
  return symbol !== "#" && symbol !== "w" && symbol !== "x";
}

/** Four-neighbor edge mask: N=1, E=2, S=4, W=8 for walkable neighbors. */
export function walkableEdgeMask(ground: string[], x: number, y: number): number {
  const h = ground.length;
  const w = ground[0]?.length ?? 0;
  let mask = 0;
  const here = ground[y]?.[x];
  if (!isWalkable(here)) return 0;
  if (y > 0 && isWalkable(ground[y - 1]?.[x])) mask |= 1;
  if (x + 1 < w && isWalkable(ground[y]?.[x + 1])) mask |= 2;
  if (y + 1 < h && isWalkable(ground[y + 1]?.[x])) mask |= 4;
  if (x > 0 && isWalkable(ground[y]?.[x - 1])) mask |= 8;
  return mask;
}

export type TerrainBakeContext = {
  map: MapDef;
  tileSize: number;
  drawTile: (name: string, dx: number, dy: number, variant: number, pathMask?: number, stoneMask?: number) => void;
  drawOverlay: (style: "edge" | "shadow" | "variation", dx: number, dy: number, strength: number) => void;
  drawDecoration: (sprite: string, dx: number, dy: number, w: number, h: number) => void;
  drawAccent?: (kind: TileAccentKind, dx: number, dy: number) => void;
  drawJunctions?: () => void;
  /** Registered opaque map and its underlays cover every base tile. */
  drawOpaqueFloor?: () => void;
  candidateTerrain?: boolean;
  chapterRouteTerrain?: boolean;
  woodlandTerrain?: { drawEncounter: (dx: number, dy: number) => void };
};

/** Neighboring path tiles (or map edges): cardinal bits 1–8 and NE/SE/SW/NW bits 16–128. */
function pathNeighborMask(ground: string[], x: number, y: number, overgrown: Set<string>): number {
  const width = ground[0]?.length ?? 0;
  const isPath = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= width || ty >= ground.length || ground[ty]?.[tx] === "p" || ground[ty]?.[tx] === "c" ||
      ground[ty]?.[tx] === "=" || overgrown.has(`${tx},${ty}`);
  return (isPath(x, y - 1) ? 1 : 0) | (isPath(x + 1, y) ? 2 : 0) |
    (isPath(x, y + 1) ? 4 : 0) | (isPath(x - 1, y) ? 8 : 0) |
    (isPath(x + 1, y - 1) ? 16 : 0) | (isPath(x + 1, y + 1) ? 32 : 0) |
    (isPath(x - 1, y + 1) ? 64 : 0) | (isPath(x - 1, y - 1) ? 128 : 0);
}

/** Dirt blends into neighboring stone on the dirt side, without changing the map. */
function stoneNeighborMask(ground: string[], x: number, y: number): number {
  const isStone = (tx: number, ty: number) => ground[ty]?.[tx] === "c";
  return (isStone(x, y - 1) ? 1 : 0) | (isStone(x + 1, y) ? 2 : 0) |
    (isStone(x, y + 1) ? 4 : 0) | (isStone(x - 1, y) ? 8 : 0);
}

/** Bake static ground, edge accents, ground-layer décor, and canopy shadows. */
export function bakeMapTerrain(ctx: TerrainBakeContext): void {
  const { map, tileSize: TILE } = ctx;
  if (ctx.drawOpaqueFloor) ctx.drawOpaqueFloor();
  else drawBaseTiles(ctx);
  for (const deco of map.decorations ?? []) {
    if (deco.layer !== "ground") continue;
    ctx.drawDecoration(deco.sprite, deco.x * TILE, deco.y * TILE, deco.w, deco.h);
  }
}

function drawBaseTiles(ctx: TerrainBakeContext): void {
  const { map, tileSize: TILE } = ctx;
  const mh = map.ground.length;
  const mw = map.ground[0]?.length ?? 0;
  const grove = map.id === "grove";
  const woodland = ctx.woodlandTerrain;
  const authoredTerrain = woodland !== undefined || ctx.chapterRouteTerrain === true;
  const softPath = map.terrainPathStyle === "soft" || authoredTerrain;
  const cottage = map.id === "home";
  const candidatePalette = !!ctx.candidateTerrain && (map.id === "elderhall" || map.id === "grove");
  const overgrown = new Set((map.overgrownPaths ?? []).map(({ x, y }) => `${x},${y}`));
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const symbol = map.ground[y]![x]!;
      const name = tileName(symbol);
      const variant = grove ? 0 : chooseTileVariant(map.id, x, y, name, 3);
      const dx = x * TILE;
      const dy = y * TILE;
      const overgrownPath = symbol === "," && overgrown.has(`${x},${y}`);
      if (((symbol === "p" || symbol === "c") && softPath) || overgrownPath) {
        ctx.drawTile("grass", dx, dy, grove ? 0 : chooseTileVariant(map.id, x, y, "grass", 3));
        ctx.drawTile(overgrownPath ? "dirt" : name, dx, dy, variant, pathNeighborMask(map.ground, x, y, overgrown),
          symbol === "p" ? stoneNeighborMask(map.ground, x, y) : 0);
      } else {
        ctx.drawTile(name, dx, dy, variant);
      }
      const accent = authoredTerrain ? null : chooseTileAccent(map.id, x, y, symbol);
      if (accent && ctx.drawAccent) ctx.drawAccent(accent, dx, dy);
      // Break atlas repetition with sparse, low-contrast dapple patches. The
      // selection is fixed to world coordinates, so the terrain bake is stable.
      const dappleCell = (x * 17 + y * 31 + (x ^ y) * 7) % 11 === 0;
      const wornPathCell = symbol === "p" && (x * 13 + y * 19 + (x ^ y) * 5) % 7 === 0;
      if (candidatePalette && ((symbol === "." && dappleCell) || wornPathCell)) {
        ctx.drawOverlay("variation", dx, dy, ((x * 3 + y * 5) % 4) / 3);
      }
      if (symbol === ",") {
        if (woodland) {
          const encounter = encounterAt(map, x, y);
          if (encounter && encounter.rate > 0 && encounter.encounters.length > 0) woodland.drawEncounter(dx, dy);
        } else ctx.drawDecoration("tallgrass", dx, dy, 1, 1);
      }
      const mask = walkableEdgeMask(map.ground, x, y);
      // The village's stone edge replaces the rectangular boundary tint, which
      // otherwise makes isolated dark squares along the outdoor map boundary.
      if (mask !== 0 && mask !== 15 && !cottage && !grove && !authoredTerrain && map.roadBorder !== "stone") {
        ctx.drawOverlay("edge", dx, dy, (15 - mask) / 15);
      }
      if ((symbol === "p" || symbol === "c") && !softPath) {
        ctx.drawOverlay("shadow", dx, dy, 0.35);
      }
    }
  }
  ctx.drawJunctions?.();
}
