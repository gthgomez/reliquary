import { drawings } from "./scene-art.generated.ts";
import { paintActorBehindPost, paintPropWithLocalFade, shouldFadePropForPlayer, type resolvePlayerDrawFootprint } from "./world-actors.ts";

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
    replaces: new Set(record.replaces), size: record.size, sheet: record.sheet, objects, under, front, lights };
}

for (const [id, record] of Object.entries(drawings)) inventory.set(id, registerDrawing(id, record));

export function drawingKeys(id: string): string[] {
  const drawing = inventory.get(id);
  return drawing ? drawing.atlas ? [drawing.floor, drawing.atlas] : [drawing.floor] : [];
}

export function registerSceneImages(add: (key: string, url: string) => void): void {
  const edges = [
    "eaves", "depths", "canopy", "oak", "maple", "karst", "terrace", "basalt", "conduit",
    "shoal", "cistern", "geode", "hostelry", "redoubt", "undercellar",
    "moon", "flask", "standard", "hart", "copper", "orchard", "willow", "needles",
  ];
  for (const key of edges) add("surround_" + key, "/game/surround/" + key + ".webp");
  for (const id of inventory.keys()) {
    for (const key of drawingKeys(id)) add(key, "/game/art/" + key.slice(4) + ".webp");
  }
}

function matches(image: HTMLImageElement | undefined, size: Pair): boolean {
  return !!image && image.naturalWidth === size[0] && image.naturalHeight === size[1];
}

/** The scheduler checks integrity before decode. Switch all layers in one frame. */
export function readyDrawing(id: string, images: Record<string, HTMLImageElement>, width: number, height: number) {
  const plan = inventory.get(id);
  if (!plan || width !== plan.size[0] || height !== plan.size[1] || !matches(images[plan.floor], plan.size)) return;
  if (plan.sheet && (!plan.atlas || !matches(images[plan.atlas], plan.sheet))) return;
  return plan;
}

export function paintPlaced(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, placement: Placed,
  cameraX = 0, cameraY = 0, actor?: Foot, image?: CanvasImageSource): void {
  const { source, visual } = placement;
  const dx = visual.x - cameraX, dy = visual.y - cameraY;
  if (actor && shouldFadePropForPlayer({ ...visual, baseline: Infinity }, actor)) {
    const destination = { ...visual, x: dx, y: dy };
    const player = { ...actor, x: actor.x - cameraX, y: actor.y - cameraY };
    // Keep the lower body behind the roof or root. A full-height outline
    // would put the boots on the tiles above the door. Follow the face and
    // shoulder line, including when a whole tree conceals the sprite.
    const limit = overhangRevealBottom(dy + visual.height, player, placement.roof);
    // A roof retains its continuous tile lines across the face. A small
    // translucent glimpse underneath is enough to follow the player.
    paintPropWithLocalFade(ctx, sheet, destination, player, placement.roof ? .79 : .37, limit, source);
    if (image) paintActorBehindPost(ctx, image, sheet, destination, player, limit, source, placement.roof ? "roof" : "canopy");
  } else {
    ctx.drawImage(sheet, source.x, source.y, source.width, source.height, dx, dy, visual.width, visual.height);
  }
}

export function overhangRevealBottom(bottom: number, player: Pick<Foot, "y" | "height">, roof = false) {
  return Math.min(bottom, Math.round(player.y + player.height * (roof ? .6 : .68)));
}

/** Keep the oak and sign together on short screens. Keep camera travel
 * one-for-one and independent of asynchronous asset arrival or pact status. */
export function groveLookAhead(height: number, tile: number): number {
  return Math.max(0, Math.min(2 * tile, height / 2 - 2.5 * tile));
}

/** The approach begins two tiles from the east edge. Let the player travel
 * across the gathering before tracking the last steps to either side.
 * Keep half a tile ahead of the player until the map itself ends. */
export function groveCameraX(playerX: number, width: number, mapWidth: number, tile: number): number {
  const center = 8.5 * tile - width / 2;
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

/** The catalog names light passes. Only the game can bind them to story state.
 * Reading a layer must never advance a switch or satisfy a gate. */
export function sceneLight(map: string, effect: string | undefined,
  flags: Readonly<Record<string, boolean>>, night: number): number {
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

/** Preserve the local values of the traveler's cloak, hair and ground contact.
 * Wash the distant scenery more heavily than the party. */
export function shadeDistance(ctx: CanvasRenderingContext2D, actor: Foot, cameraX: number,
  cameraY: number, night: number, width: number, height: number): void {
  const x = actor.x - cameraX + actor.width / 2;
  const y = actor.y - cameraY + actor.height * .58;
  const shade = ctx.createRadialGradient(x, y, 14, x, y, 92);
  shade.addColorStop(0, "rgb(218,203,196)");
  shade.addColorStop(.44, "rgb(107,123,178)");
  shade.addColorStop(1, "rgb(60,89,169)");
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha *= Math.min(.92, night * 2.2);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

const setting = {
  eaves: new Set(["home", "inn_in", "shop_in", "guild_in", "warden_hall", "keep_shop", "keep_inn", "ashvale_manor", "elderhall_cellar"]),
  depths: new Set(["ashenbarrow", "hollowmere_underway", "westroad_heart", "cairn_vault",
    "meridian_well", "reedcrypt_intake", "reedcrypt_reservoir"]),
};

export function surroundFor(id: string) {
  return setting.eaves.has(id) ? "eaves" : setting.depths.has(id) ? "depths" : "canopy";
}
