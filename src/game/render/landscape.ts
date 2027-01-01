import type { BattleBg } from "../types.ts";

// [painting, point above the action, ground line]. Marks are in pixels in
// each 768 x 512 painting, independent of the battle viewport and hit boxes.
type View = readonly [string, number, number];
const views: Readonly<Record<string, View>> = {
  briar_road: ["briar", 369, 337],
  wildwood: ["wildwood", 384, 380],
  autumn_sanctuary: ["autumn", 395, 369],
  mirefen: ["mirefen", 402, 377],
  crownpool: ["crownpool", 396, 357],
  ashenbarrow: ["ashen", 396, 350],
  cairn_vault: ["cairn", 384, 332],
  meridian_well: ["meridian", 434, 382],
  reedcrypt_reservoir: ["reservoir", 394, 353],
  ashvale_manor: ["manor", 384, 404],
  warden_hall: ["warden", 458, 369],
  elderhall: ["elderhall", 332, 363],
  elderhall_cellar: ["cellar", 438, 358],
  briar_camp: ["camp", 417, 349],
  westroad_heart: ["heart", 384, 347],
};
function viewOf(mapId: string, bg: BattleBg): View | undefined {
  if (mapId === "thornkeep" && bg === "keep") return views.warden_hall;
  return Object.hasOwn(views, mapId) ? views[mapId] : undefined;
}

export function registerLandscapes(add: (key: string, url: string) => void) {
  const paintings = new Set(Object.values(views).map(([id]) => id));
  for (const id of paintings) add("plate_" + id, "/game/landscapes/" + id + ".webp");
}

export function landscapeKeys(mapId: string, bg: BattleBg): string[] {
  const view = viewOf(mapId, bg);
  return view ? ["plate_" + view[0]] : [];
}

/** Keep the ground mark at the feet even on a tall device. A wide crop may
 * use the back of the verge to leave the horizon in view. The dock can extend
 * past the foreground as long as no exposed plate ends in a hard seam. */
export function stageRect(cw: number, ch: number, groundY: number, view: View) {
  const [, cx, mark] = view;
  const y = mark - (cw / ch >= 1.9 ? 28 : 0);
  const low = Math.min(ch, groundY + Math.ceil(ch * .147));
  const scale = Math.max(cw / 768, groundY / y, (low - groundY) / (512 - y));
  const w = Math.ceil(768 * scale), h = Math.ceil(512 * scale);
  const x = Math.max(cw - w, Math.min(0, Math.round(cw/2 - cx * scale)));
  const top = groundY - Math.round(y * scale);
  return { x, top, w, h };
}

export function paintLandscape(
  ctx: CanvasRenderingContext2D, images: Readonly<Record<string, HTMLImageElement>>,
  mapId: string, bg: BattleBg, cw: number, ch: number, groundY: number, entryMs?: number,
) {
  const view = viewOf(mapId, bg);
  if (!view) return false;
  const image = images["plate_" + view[0]];
  if (!image || image.naturalWidth !== 768 || image.naturalHeight !== 512) return false;
  const { x, top, w, h } = stageRect(cw, ch, groundY, view);
  ctx.save();
  ctx.fillStyle = "#0c1115";
  ctx.fillRect(0, 0, cw, ch);
  // Ease out of the road close-up within the existing entry cue. Only
  // the distant plate moves. Keep the horizon, feet and action targets fixed.
  if (entryMs !== undefined && entryMs < 340 && (mapId === "briar_road" || mapId === "elderhall")) {
    const zoom = 1 + .078 * (1 - Math.max(0, entryMs) / 340) ** 2;
    ctx.save();
    ctx.translate(cw / 2, groundY);
    ctx.scale(zoom, zoom);
    ctx.translate(-cw / 2, -groundY);
    ctx.drawImage(image, x, top, w, h);
    ctx.restore();
  } else ctx.drawImage(image, x, top, w, h);
  const end = Math.min(ch, top+h);
  const fade = ctx.createLinearGradient(0, 0, 0, end);
  fade.addColorStop(0, "rgba(17, 17, 29, .34)");
  fade.addColorStop(.23, "rgba(19, 26, 33, .06)");
  fade.addColorStop(Math.min(1, (groundY+2)/end), "rgba(18, 24, 32, .1)");
  fade.addColorStop(1, "#0c1115");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, cw, end);
  ctx.restore();
  return true;
}
