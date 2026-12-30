import { paintGroveEvening } from "./grove-lighting.ts";
import { drawings } from "./scene-art.generated.ts";
import { paintOccludedTraveler, shouldFadePropForPlayer, type resolvePlayerDrawFootprint } from "./world-actors.ts";

type Pair = readonly [number, number];
type Strip = readonly [number, number, number, number];
type Layer = {
  kind: "underlay" | "object" | "foreground" | "canopy" | "lighting";
  object?: string;
  effect?: string;
  at: Pair;        // tile-space contact, from the exported map
  anchor: Pair;    // source pixels, within this cut
  source: Strip;   // native pixels, at the game's 32px scale
};
export type SceneDrawing = {
  size: Pair;
  sheet?: Pair;
  lightSheet?: Pair;
  replaces: readonly string[];
  layers: readonly Layer[];
};

type Foot = ReturnType<typeof resolvePlayerDrawFootprint>;
type Source = Omit<Foot, "baseline">;
type Placed = { kind: Layer["kind"]; effect?: string; roof?: boolean; visual: Foot; source: Source };
const roofs = new Set(["elderhall/h_home", "elderhall/h_guild", "elderhall/h_inn", "elderhall/h_shop",
  "thornkeep/k_inn", "thornkeep/k_hall", "thornkeep/k_shop"]);
type Prepared = {
  floor: string;
  atlas?: string;
  lamp?: { key: string; size: Pair };
  size: Pair;
  sheet?: Pair;
  replaces: ReadonlySet<string>;
  objects: ReadonlyMap<string, Placed>;
  under: Placed[];
  front: Placed[];
  lights: Placed[];
};
const inventory = new Map<string, Prepared>();

export function registerDrawing(id: string, record: SceneDrawing): Prepared {
  const objects = new Map<string, Placed>();
  const under: Placed[] = [], front: Placed[] = [], lights: Placed[] = [];
  for (const layer of record.layers) {
    const [x, y, width, height] = layer.source;
    const baseline = layer.at[1] * 32;
    const placed = {
      kind: layer.kind, ...(layer.effect ? { effect: layer.effect } : {}),
      visual: { x: layer.at[0] * 32 - layer.anchor[0], y: baseline - layer.anchor[1], width, height, baseline },
      source: { x, y, width, height },
    };
    if (layer.kind === "object") {
      if (!layer.object || objects.has(layer.object)) throw new Error("Missing or duplicate object claim");
      objects.set(layer.object, roofs.has(id + "/" + layer.object) ? { ...placed, roof: true } : placed);
    } else if (layer.kind === "underlay") under.push(placed);
    else if (layer.kind === "lighting") lights.push(placed);
    else front.push(placed);
  }
  return { floor: "art_" + id, atlas: record.sheet && "art_" + id + "-layers",
    lamp: record.lightSheet && { key: "art_" + id + "-lights", size: record.lightSheet },
    replaces: new Set(record.replaces), size: record.size, sheet: record.sheet, objects, under, front, lights };
}

for (const [id, record] of Object.entries(drawings)) inventory.set(id, registerDrawing(id, record));

export function drawingKeys(id: string, includeLights = true): string[] {
  const drawing = inventory.get(id);
  if (!drawing) return [];
  const keys = [drawing.floor];
  if (drawing.atlas) keys.push(drawing.atlas);
  if (includeLights && drawing.lamp) keys.push(drawing.lamp.key);
  return keys;
}

export function registerSceneImages(add: (key: string, url: string) => void): void {
  const edges = [
    "eaves", "depths", "canopy", "oak", "maple", "karst", "terrace", "basalt", "conduit",
    "shoal", "cistern", "geode", "hostelry", "redoubt", "undercellar",
    "moon", "flask", "standard", "hart", "copper", "orchard", "willow", "needles",
    "russet", "river", "fir",
  ];
  for (const key of edges) add("surround_" + key, "/game/surround/" + key + ".webp");
  for (const id of inventory.keys()) {
    for (const key of drawingKeys(id)) add(key, "/game/art/" + key.slice(4) + ".webp");
  }
}

function matches(image: HTMLImageElement | undefined, size: Pair): boolean {
  return !!image && image.naturalWidth === size[0] && image.naturalHeight === size[1];
}

/** The original warm panes remain visible under the ambient wash while
 * the reflections load. A missing lamp must never crop a piece of roof. */
export function sceneLightSheet(plan: Prepared, images: Record<string, HTMLImageElement>) {
  if (!plan.lamp) return plan.atlas ? images[plan.atlas] : undefined;
  const image = images[plan.lamp.key];
  return matches(image, plan.lamp.size) ? image : undefined;
}

/** The scheduler checks integrity before decode. Switch ground, objects
 * and occlusion together. The light pass has no interaction geometry. */
export function readyDrawing(id: string, images: Record<string, HTMLImageElement>, width: number, height: number) {
  const plan = inventory.get(id);
  if (!plan || width !== plan.size[0] || height !== plan.size[1] || !matches(images[plan.floor], plan.size)) return;
  if (plan.sheet && (!plan.atlas || !matches(images[plan.atlas], plan.sheet))) return;
  return plan;
}

export function paintPlaced(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, placement: Placed,
  cameraX = 0, cameraY = 0, actor?: Foot, reveal: "painting" | "branches" | "verge" = "painting",
  traveler?: CanvasImageSource): void {
  const { source, visual } = placement;
  const dx = visual.x - cameraX, dy = visual.y - cameraY;
  ctx.drawImage(sheet, source.x, source.y, source.width, source.height, dx, dy, visual.width, visual.height);
  // Depth sorting has already decided which cuts stand in front of Rowan.
  // Leave the actual layer intact, including branches over solid trunks.
  if (!actor || !traveler || !shouldFadePropForPlayer({ ...visual, baseline: Infinity }, actor)) return;
  const player = { ...actor, x: actor.x - cameraX, y: actor.y - cameraY };
  // Along the cottage verge only leaves overlap the path, never solid wood.
  const limit = reveal === "verge" ? player.y + player.height : overhangRevealBottom(dy + visual.height, player, placement.roof);
  paintOccludedTraveler(ctx, traveler, sheet, { ...visual, x: dx, y: dy }, player, limit, source,
    !placement.roof && reveal !== "painting", reveal === "verge" ? .84 : .53);
}

/** Bake a narrow, broken strip of sunlit grass through the one-tile gap.
 * Pixel positions belong to the 768 × 576 Elderhall painting. */
export function paintCottagePath(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  for (let i = 0; i <= 14; i++) {
    const x = i < 11 ? 79 + Math.round(3 * Math.sin(i)) : 84 + (i - 11) * 12;
    const y = i < 11 ? 355 + i * 13 : 492 + Math.round(3 * Math.sin(i));
    const light = ctx.createRadialGradient(x, y, 0, x, y, 21);
    light.addColorStop(0, "rgba(235,198,104,.33)");
    light.addColorStop(1, "rgba(235,198,104,0)");
    ctx.fillStyle = light;
    ctx.fillRect(x - 21, y - 21, 42, 42);
    for (let j = 0; j < 14; j++) {
      ctx.fillStyle = j % 3 ? "rgba(240,207,115,.50)" : "rgba(114,71,39,.40)";
      ctx.fillRect(x + ((j * 13 + i * 7) % 23) - 11, y + ((j * j + i) % 15) - 7, 2 + j % 4, 1 + j % 2);
    }
  }
  ctx.restore();
}

/** The roof is baked into the 640 × 896 floor. Put its eaves and two posts
 * back in front of a traveler on the north tile, leaving the sides open. */
export function paintBriarWell(ctx: CanvasRenderingContext2D, floor: CanvasImageSource,
  cameraX: number, cameraY: number, actor: Foot): void {
  if (actor.x >= 133 || actor.x + actor.width <= 91 || actor.y >= 354 || actor.y + actor.height <= 326) return;
  const strip = (x: number, y: number, w: number, h: number) =>
    ctx.drawImage(floor, x, y, w, h, x - cameraX, y - cameraY, w, h);
  strip(96, 326, 34, 6);
  strip(94, 332, 37, 5);
  strip(91, 337, 42, 5);
  strip(97, 342, 4, 12);
  strip(122, 342, 4, 12);
}

export function overhangRevealBottom(bottom: number, player: Pick<Foot, "y" | "height">, roof = false) {
  return Math.min(bottom, Math.round(player.y + player.height * (roof ? .69 : .73)));
}

/** Keep the oak and sign together on short screens. Keep camera travel
 * one-for-one and independent of asynchronous asset arrival or pact status. */
export function groveLookAhead(height: number, tile: number, width = 0): number {
  if (width > height && height > 9 * tile) return Math.min(3 * tile, height / 2 - 2.25 * tile);
  return Math.max(0, Math.min(2 * tile, height / 2 - 2.5 * tile));
}

/** Let the north terrace sit three quarters of a tile below the edge.
 * Ease out at the ordinary camera speed before leaving the top bank. */
export function springHeadroom(playerY: number, height: number, tile: number): number {
  return Math.max(0, Math.min(.75 * tile, height / 2 - playerY - tile / 2));
}

/** At the square a centered nine-row view cuts the roof off the north
 * gate. Keep space for the path ahead of the traveler. */
export function elderhallLookAhead(width: number, height: number, tile: number, playerY = 9 * tile): number {
  if (width <= height) return 0;
  // The desktop view spans the cottage return tile and the gate ridge.
  // Across the six-tile approach the camera travels just one tile. Keep
  // a full tile below Rowan and above the roof without zooming mid-step.
  if (height === 15 * tile) {
    const south = Math.max(0, Math.min(6 * tile, playerY - 9 * tile));
    return .75 * tile + south * 5 / 6;
  }
  return Math.max(0, Math.min(height / 2 - 2.25 * tile, 6.75 * tile - height / 2));
}

/** The camp road runs below the tent and the hearth. Keep the tent in
 * sight from the west and leave one more tile below the player's feet. */
export function campLookAhead(width: number, height: number, tile: number): number {
  if (width <= height) return 0;
  return Math.max(0, Math.min(height / 2 - 1.5 * tile, 8 * tile - height / 2));
}

/** Let the player travel across a gathering before tracking the last steps
 * to either side. Keep half a tile ahead until the map itself ends. */
export function clearingCameraX(playerX: number, width: number, mapWidth: number, tile: number, focusTile: number): number {
  const center = focusTile * tile - width / 2;
  const follow = Math.max(playerX + tile * 1.5 - width, Math.min(center, playerX - tile / 2));
  return Math.max(0, Math.min(follow, mapWidth - width));
}

/** The return encounter at the spring replaces the interaction in-place.
 * Visibility, actions and collision continue to use the live object. */
export function sceneObject(id: string, plan: Prepared | undefined, object: { id: string; x: number; y: number; w: number; h: number }) {
  if (id === "crownpool" && object.id === "crownpool_echo" &&
      object.x === 13 && object.y === 5 && object.w === 2 && object.h === 2) {
    return plan?.objects.get("slime_king_statue");
  }
  return plan?.objects.get(object.id);
}

/** Broken highlights inside water tiles only. The wet silhouette, mud,
 * spray and lilies stay fixed. The static painting includes quieter ripples. */
export function paintWaterLight(ctx: CanvasRenderingContext2D, rows: readonly string[],
  cameraX: number, cameraY: number, ms: number): void {
  const frame = Math.floor(ms / 160);
  const bottom = Math.min(rows.length, Math.ceil((cameraY + ctx.canvas.height) / 32));
  const right = Math.ceil((cameraX + ctx.canvas.width) / 32);
  ctx.save();
  for (let y = Math.max(0, Math.floor(cameraY / 32)); y < bottom; y++) {
    const row = rows[y]!;
    for (let x = Math.max(0, Math.floor(cameraX / 32)); x < right; x++) {
      if (row[x] !== "w") continue;
      const offset = x * 23 + y * 29 + x * y * 7;
      const phase = (frame + offset) % 27;
      if (phase >= 11) continue;
      const dx = x * 32 + 11 + offset % 5 + Math.floor(phase / 3) - cameraX;
      const dy = y * 32 + 10 + offset % 13 - cameraY;
      const length = 6 - Math.abs(phase - 5);
      ctx.fillStyle = length > 3 ? "rgba(186,247,255,.72)" : "rgba(145,231,237,.4)";
      ctx.fillRect(dx, dy, length, 1);
      if (length > 3) ctx.fillRect(dx + 4, dy - 2, length - 2, 1);
    }
  }
  ctx.restore();
}

// The road, Elderhall and the well already respond to the world clock
// without the optional art. Leave the other fallback scenes as drawn.
const vesperStrength = new Map([
  ["grove", .86], ["crownpool", .94], ["wildwood", .83], ["briar_camp", .76],
  ["thornkeep", .95], ["westroad", .86], ["autumn_sanctuary", .83],
  ["briar_road", .65],
]);

export function sceneNight(map: string, ambient: number, painted: boolean): number {
  if (map === "elderhall" || map === "meridian_well") return ambient;
  if (!painted && map !== "briar_road") return 0;
  if (map === "mirefen") return ambient * .88;
  return ambient * (vesperStrength.get(map) ?? 0);
}

/** The catalog names light passes. Only the game can bind them to story state.
 * Reading a layer must never advance a switch or satisfy a gate. */
export function sceneLight(map: string, effect: string | undefined,
  flags: Readonly<Record<string, boolean>>, night: number): number {
  if (effect === "vesper" && vesperStrength.has(map)) return Math.min(1, night * 2.5);
  switch (`${map}/${effect}`) {
    case "elderhall/hearthlight":
    case "mirefen/lamp": return Math.min(1, night * 2.5);
    case "autumn_sanctuary/awaken": return flags.sela_pledged ? 1 : 0;
    case "ashvale_manor/mirror": return flags.manor_truth_revealed ? 1 : 0;
    case "hollowmere_underway/keeper": return flags.westroad_keeper_answered ? 1 : 0;
    case "hollowmere_underway/traveler": return flags.westroad_traveler_answered ? 1 : 0;
    case "hollowmere_underway/stayer": return flags.westroad_bell_answered ? 1 : 0;
    case "reedcrypt_intake/sluice": return flags.reedcrypt_sluice_open ? 1 : 0;
    case "cairn_vault/cairn": return flags.cairn_inscription_read ? 1 : 0;
    case "meridian_well/star": return flags.meridian_inscription_read ? Math.max(.52, Math.min(1, night * 3)) : 0;
    default: return 0;
  }
}

type Stamp = (ctx: CanvasRenderingContext2D) => void;
const lightBuffers = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

/** Reuse one viewport for both the night grade and the local highlights.
 * Painting the silhouettes into these layers keeps the original depth order
 * intact. Repainting characters over the lights would put boots on roofs. */
function lightSurface(target: HTMLCanvasElement) {
  let light = lightBuffers.get(target);
  if (!light) {
    const canvas = document.createElement("canvas");
    light = canvas.getContext("2d") ?? undefined;
    if (!light) return;
    lightBuffers.set(target, light);
  }
  const buffer = light.canvas;
  if (buffer.width !== target.width) buffer.width = target.width;
  if (buffer.height !== target.height) buffer.height = target.height;
  light.globalCompositeOperation = "source-over";
  light.globalAlpha = 1;
  light.imageSmoothingEnabled = false;
  light.clearRect(0, 0, buffer.width, buffer.height);
  return light;
}

function protectActors(surface: CanvasRenderingContext2D, figures: readonly Stamp[], strength: number) {
  surface.globalCompositeOperation = "destination-out";
  surface.globalAlpha = strength;
  for (const stamp of figures) stamp(surface);
}

/** The light is painted for stationary surfaces. Otherwise the highlights
 * on a road or standing stone can replace a face as it crosses the beam. */
export function paintSceneLights(ctx: CanvasRenderingContext2D, map: string,
  plan: Prepared, sheet: HTMLImageElement, flags: Readonly<Record<string, boolean>>,
  night: number, cameraX: number, cameraY: number, figures: readonly Stamp[]): void {
  let light: CanvasRenderingContext2D | undefined;
  for (const layer of plan.lights) {
    const amount = sceneLight(map, layer.effect, flags, night);
    if (!amount) continue;
    const { x, y, width, height } = layer.visual;
    if (x + width <= cameraX || y + height <= cameraY ||
        x >= cameraX + ctx.canvas.width || y >= cameraY + ctx.canvas.height) continue;
    light ??= lightSurface(ctx.canvas);
    if (!light) return;
    light.globalAlpha = amount;
    paintPlaced(light, sheet, layer, cameraX, cameraY);
  }
  if (light) {
    protectActors(light, figures, 1);
    ctx.drawImage(light.canvas, 0, 0);
  }
  if (map === "grove" && night > 0) {
    const surface = lightSurface(ctx.canvas);
    if (surface) paintGroveEvening(ctx, surface, map, true, cameraX, cameraY, night, figures);
  }
}

/** The traveler's lantern illuminates the nearest ground. Retain enough
 * of the other characters' own colors to read them in the distant shade. */
export function shadeDistance(ctx: CanvasRenderingContext2D, actor: Foot, cameraX: number,
  cameraY: number, night: number, others: readonly Stamp[], village = false): void {
  const { width, height } = ctx.canvas;
  const surface = others.length ? lightSurface(ctx.canvas) : undefined;
  const x = actor.x - cameraX + actor.width / 2;
  const y = actor.y - cameraY + actor.height * .58;
  const shade = (surface ?? ctx).createRadialGradient(x, y, 14, x, y, 92);
  shade.addColorStop(0, village ? "rgb(220,211,204)" : "rgb(218,203,196)");
  shade.addColorStop(.44, village ? "rgb(118,137,205)" : "rgb(107,123,178)");
  shade.addColorStop(1, village ? "rgb(62,83,206)" : "rgb(60,89,169)");
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha *= Math.min(.92, night * 2.2);
  if (surface) {
    surface.fillStyle = shade;
    surface.fillRect(0, 0, width, height);
    // Keep a fifth of the distance shade on people and creatures. A full
    // wash hides the small russet faces under the Grove's night canopy.
    protectActors(surface, others, .8);
    ctx.drawImage(surface.canvas, 0, 0);
  } else {
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/** Center the reveal on the same snapped footprint as the moving sprite.
 * Express vertical distances in canvas heights so the border follows a
 * resize without measuring the document or disturbing the camera. */
export function partBoughs(canvas: HTMLCanvasElement, player: Foot, edge: "north" | "south"): void {
  const style = canvas.parentElement?.style;
  if (!style || !canvas.width || !canvas.height) return;
  const center = ((player.x + player.width / 2) / canvas.width) * 100 + "%";
  const y = (player.y + player.height / 2) / canvas.height;
  const inset = String(edge === "north" ? y : 1 - y);
  const radius = String(player.height / canvas.height);
  if (style.getPropertyValue("--actor-center") !== center) style.setProperty("--actor-center", center);
  if (style.getPropertyValue("--actor-inset") !== inset) style.setProperty("--actor-inset", inset);
  if (style.getPropertyValue("--actor-radius") !== radius) style.setProperty("--actor-radius", radius);
}

/** The foreground steps are centered in each painting. Extend the band
 * symmetrically about the real exit, then translate it by the same snapped
 * pixels as the terrain. In the cellar the exit is half a tile off center. */
export function alignRoomExterior(canvas: HTMLCanvasElement, mapId: string, cameraX: number, tile: number): void {
  const span = mapId === "warden_hall" ? 14
    : mapId === "elderhall_cellar" || mapId === "ashvale_manor" ? 15 : 0;
  if (!span) return;
  const style = canvas.parentElement?.style;
  if (!style || !canvas.width) return;
  const strip = span * tile;
  const width = (strip / canvas.width) * 100 + "%";
  const pan = (-cameraX / strip) * 100 + "%";
  // Reading the inline values avoids a layout measurement. A stationary
  // camera makes no writes, including during idle animations.
  if (style.getPropertyValue("--facade-width") !== width) style.setProperty("--facade-width", width);
  if (style.getPropertyValue("--facade-pan") !== pan) style.setProperty("--facade-pan", pan);
}

const setting = {
  eaves: new Set(["home", "inn_in", "shop_in", "guild_in", "warden_hall", "keep_shop", "keep_inn", "ashvale_manor", "elderhall_cellar"]),
  depths: new Set(["ashenbarrow", "hollowmere_underway", "westroad_heart", "cairn_vault",
    "meridian_well", "reedcrypt_intake", "reedcrypt_reservoir"]),
};

export function surroundFor(id: string) {
  return setting.eaves.has(id) ? "eaves" : setting.depths.has(id) ? "depths" : "canopy";
}

/** The same distant plane continues from the margins behind the map
 * when the camera moves down to clear the HUD. */
export function panoramaFor(id: string): string {
  switch (id) {
    case "crownpool": case "mirefen": return "river";
    case "briar_camp": return "fir";
    case "thornkeep": case "autumn_sanctuary": case "westroad": return "russet";
    default: return surroundFor(id);
  }
}

const edgeWeights = [.85, .69, .51, .35, .22, .1];

/** Fill only the exposed band above a painting. A few rows of the
 * adjoining material turn into shade before meeting the distance.
 * Keep both planes anchored to the world as the camera pans. */
export function paintNorthEdge(ctx: CanvasRenderingContext2D, terrain: HTMLCanvasElement,
  panorama: HTMLImageElement | undefined, left: number, gap: number): void {
  if (gap <= 0) return;
  const width = ctx.canvas.width;
  ctx.save();
  ctx.fillStyle = "#07141b";
  ctx.fillRect(0, 0, width, gap);
  if (panorama?.naturalWidth && panorama.naturalHeight) {
    const scale = Math.max(1, terrain.width / panorama.naturalWidth, ctx.canvas.height * .4 / panorama.naturalHeight);
    const w = Math.ceil(panorama.naturalWidth * scale), h = Math.ceil(panorama.naturalHeight * scale);
    ctx.globalAlpha = .76;
    ctx.drawImage(panorama, Math.round((terrain.width - w) / 2) - left, gap - h, w, h);
  }
  ctx.translate(0, gap);
  ctx.scale(1, -1);
  for (let i = 0; i < edgeWeights.length && i * 4 < gap; ++i) {
    const y = 4 * i, h = Math.min(4, gap - y);
    ctx.globalAlpha = edgeWeights[i]!;
    ctx.drawImage(terrain, left, y, width, h, 0, y, width, h);
  }
  ctx.restore();
}
