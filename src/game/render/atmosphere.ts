import { worldMinuteOfDay } from "../world/world-time.ts";
import { drawings } from "./scene-art.generated.ts";
import { poseAt, registeredAtlas, type Atlas } from "./pose-art.ts";

type Clip = "spring" | "brim" | "reeds" | "mist" | "rut" | "shale" | "bark" | "coppice" | "saffron" | "seam" | "kiln" | "kindle"
  | "cataract" | "beech" | "chutes" | "sill" | "lotus" | "bracken" | "millrace" | "lock" | "sapphire"
  | "indigo" | "sluice" | "screen" | "sump" | "pipe" | "sluiceway" | "inlet";
type Patch = readonly [clip: Clip, left: number, top: number, offsetMs: number];
type Passage = {
  ground?: readonly Patch[];
  rain?: { shade: string; sites: readonly Patch[] };
  fire?: { object: string; patch: Patch };
};

// Register impacts to the painted ground, before actors and overhangs.
// Leave the spaces between the patches dry under the larger branches.
const passages = new Map<string, Passage>([
  ["grove", { ground: [["coppice", 142, 73, 0], ["coppice", 322, 256, 833]] }],
  ["autumn_sanctuary", { ground: [
    ["saffron", 170, 84, 0], ["saffron", 373, 100, 825], ["saffron", 55, 237, 337],
    ["saffron", 401, 317, 1442], ["saffron", 191, 358, 1732],
  ] }],
  ["briar_camp", { fire: { object: "camp_fire", patch: ["kindle", 240, 159, 0] } }],
  ["ashenbarrow", {
    ground: [["seam", 299, 338, 43]],
    fire: { object: "cairn_vault_entry", patch: ["kiln", 368, 342, 0] },
  }],
  ["crownpool", { rain: { shade: "#729cd1", sites: [
    ["spring", 248, 152, 0], ["spring", 191, 157, 255], ["spring", 65, 57, 579],
    ["brim", 448, 59, 0], ["mist", 251, 5, 434], ["mist", 368, 5, 86],
    ["shale", 158, 257, 141], ["rut", 223, 251, 356], ["mist", 352, 213, 535],
    ["mist", 48, 269, 690], ["shale", 117, 354, 611], ["mist", 194, 399, 223],
    ["mist", 471, 209, 303], ["mist", 274, 361, 265], ["mist", 429, 374, 128],
    ["mist", 325, 104, 576], ["mist", 132, 96, 493], ["mist", 522, 306, 571],
    ["mist", 195, 82, 240], ["mist", 241, 186, 480], ["mist", 51, 155, 375],
    ["mist", 454, 246, 77], ["mist", 303, 220, 409], ["mist", 384, 308, 218],
  ] } }],
  ["mirefen", { rain: { shade: "#7da9d1", sites: [
    ["reeds", 276, 146, 0], ["reeds", 321, 154, 310], ["reeds", 264, 29, 679],
    ["reeds", 316, 19, 192], ["reeds", 267, 346, 521], ["reeds", 311, 373, 78],
    ["mist", 185, 201, 306], ["shale", 397, 202, 312], ["mist", 489, 194, 562],
    ["shale", 102, 197, 473], ["mist", 340, 246, 74], ["mist", 204, 303, 413],
    ["mist", 199, 113, 104], ["mist", 288, 208, 81], ["mist", 426, 281, 540],
    ["mist", 470, 116, 462], ["mist", 143, 266, 150], ["mist", 365, 106, 146],
  ] } }],
  ["wildwood", {
    ground: [["bark", 296, 148, 0], ["bark", 154, 224, 874], ["bark", 333, 461, 1590]],
    rain: { shade: "#6388bd", sites: [
      ["mist", 331, 235, 0], ["shale", 245, 259, 288], ["mist", 385, 272, 356],
      ["mist", 328, 75, 674], ["mist", 319, 159, 386], ["mist", 208, 254, 591],
      ["mist", 484, 247, 143], ["shale", 306, 349, 606], ["mist", 309, 496, 517],
      ["mist", 306, 571, 240], ["mist", 565, 287, 577],
      ["mist", 247, 174, 278], ["mist", 284, 300, 424], ["rut", 307, 393, 97],
      ["mist", 398, 215, 125], ["mist", 440, 317, 579], ["mist", 150, 279, 224],
      ["mist", 389, 367, 305], ["mist", 272, 102, 590],
    ] },
  }],
  ["briar_road", { rain: { shade: "#7795c4", sites: [
    ["mist", 280, 54, 487], ["shale", 308, 154, 59], ["mist", 226, 187, 298],
    ["mist", 322, 228, 191], ["shale", 293, 295, 384], ["mist", 385, 293, 601],
    ["mist", 511, 281, 72], ["mist", 289, 392, 429], ["shale", 326, 500, 244],
    ["mist", 248, 561, 301], ["mist", 284, 618, 741], ["mist", 340, 688, 539],
    ["rut", 285, 739, 107], ["shale", 300, 821, 451],
    ["rut", 269, 365, 103], ["mist", 207, 297, 208], ["mist", 124, 237, 688],
    ["mist", 241, 437, 252], ["mist", 367, 366, 340], ["mist", 410, 224, 579],
  ] } }],
]);

// Each current is tied to a 64px painted patch. Keep these separately
// loadable from the weather, including in the underground waterworks.
const channels = new Map<string, readonly Patch[]>([
  ["crownpool", [
    ["cataract", 205, 157, 0], ["beech", 69, 43, 0], ["chutes", 448, 39, 0], ["sill", 183, 20, 0],
  ]],
  ["mirefen", [["lotus", 284, 36, 0], ["bracken", 282, 360, 0]]],
  ["westroad", [["millrace", 370, 67, 0]]],
  ["hollowmere_underway", [["lock", 286, 94, 0]]],
  ["meridian_well", [["sapphire", 62, 38, 0], ["indigo", 354, 81, 0]]],
  ["reedcrypt_intake", [
    ["sluice", 92, 110, 0], ["screen", 318, 101, 0], ["sump", 277, 232, 0],
  ]],
  ["reedcrypt_reservoir", [
    ["pipe", 85, 35, 0], ["sluiceway", 285, 6, 0], ["inlet", 357, 84, 0],
  ]],
]);

export function hasCurrents(mapId: string): boolean {
  return channels.has(mapId);
}

export function hasAtmosphere(mapId: string): boolean {
  return passages.has(mapId);
}

// The shower gathers and eases across twelve ordinary steps.
// This is a reading of the world clock. It adds no state to a journey.
function rainfall(minutes: number): number {
  const t = worldMinuteOfDay(minutes);
  return Math.max(0, Math.min(1, (t - 795) / 12, (915 - t) / 12));
}

type Images = Readonly<Record<string, HTMLImageElement>>;

/** The camera and the stamps are already at integer native resolution.
 * Read the original sheet directly instead of caching a canvas per frame. */
function stamp(ctx: CanvasRenderingContext2D, image: HTMLImageElement, sheet: Atlas,
  cameraX: number, cameraY: number, now: number, [clip, left, top, offset]: Patch): void {
  const x = left - cameraX, y = top - cameraY;
  const [width, height] = sheet.cell;
  if (x >= ctx.canvas.width || y >= ctx.canvas.height || x + width <= 0 || y + height <= 0) return;
  const frames = sheet.clips[clip];
  if (!frames?.length) return;
  const frame = frames[poseAt(frames, now + offset)];
  if (frame) ctx.drawImage(image, frame[0], frame[1], width, height, x, y, width, height);
}

export function paintAtmosphere(ctx: CanvasRenderingContext2D, images: Images, id: string,
  cameraX: number, cameraY: number, now: number, minutes: number, object?: string): void {
  if (object === undefined && images.pose_currents) {
    const sites = channels.get(id);
    const water = sites && registeredAtlas(images.pose_currents, "currents");
    if (sites && water) for (const patch of sites) {
      stamp(ctx, images.pose_currents, water, cameraX, cameraY, now, patch);
    }
  }
  const scene = passages.get(id);
  const image = images.pose_seasons;
  if (!scene || !image) return;
  const sheet = registeredAtlas(image, "seasons");
  if (!sheet) return;
  if (object !== undefined) {
    if (scene.fire?.object === object) stamp(ctx, image, sheet, cameraX, cameraY, now, scene.fire.patch);
    return;
  }
  if (scene.ground) for (const patch of scene.ground) stamp(ctx, image, sheet, cameraX, cameraY, now, patch);
  if (!scene.rain) return;
  const strength = rainfall(minutes);
  const floor = drawings[id];
  if (strength === 0 || !floor) return;
  // Darken the exposed floor before the reflections, props and figures.
  // Keep the transparent camera margins clear at the sides of the map.
  ctx.save();
  const opacity = ctx.globalAlpha * strength;
  ctx.globalAlpha = opacity * .67;
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = scene.rain.shade;
  ctx.fillRect(-cameraX, -cameraY, floor.size[0], floor.size[1]);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = opacity;
  for (const patch of scene.rain.sites) stamp(ctx, image, sheet, cameraX, cameraY, now, patch);
  ctx.restore();
}
