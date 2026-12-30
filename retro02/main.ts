import { ReliquaryGame, TILE } from "../src/game/engine.ts";
import { MAPS } from "../src/game/maps.ts";
import { readyDrawing } from "../src/game/render/scene-art.ts";
import { registeredAtlas } from "../src/game/render/pose-art.ts";
import { retroSettings } from "../src/game/retro-profile.ts";

const settings = retroSettings(location.search);
const profile = settings.profile;
const labels = {
  baseline: ["Baseline", "Existing map prefetch and actor frame cache."],
  ds: ["DS", "Keep just two recent animation clips per featured actor."],
  psp: ["PSP", "Release distant optional art as the active map changes."],
  mobile: ["Mobile", "Sample distant idle poses less often and adapt effects to frame time."],
  hybrid: ["Hybrid", "Combine bounded clips, scene eviction and adaptive effects."],
};
const el = (id: string) => document.getElementById(id)!;
const canvas = el("field") as HTMLCanvasElement;
const stage = el("stage"), status = el("wait"), dialog = el("dialog");
const village = MAPS.elderhall!;
const { x, y } = village.spawn;
const game = new ReliquaryGame({ readOnlySaveSource: { getItem: () => null } });
const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
let playable = false, fps = 0, draws = 0, last = performance.now(), error = "";

document.querySelector('a[href="?retro=' + profile + '"]')?.setAttribute("aria-current", "page");
el("profile").textContent = labels[profile][0];
el("summary").textContent = labels[profile][1];
document.title = "Elderhall · " + labels[profile][0];

function painted() {
  return Boolean(readyDrawing("elderhall", game.images, village.ground[0]!.length * TILE, village.ground.length * TILE));
}
function actor() {
  return Boolean(registeredAtlas(game.images.pose_rowanJ, "rowanJ"));
}
function state() {
  return {
    ...settings, playable, error, fps, map: game.mapId, x: game.tx, y: game.ty, moving: game.moving,
    mode: game.mode, dialog: game.getSnapshot().dialog, canWriteSave: game.canWriteSave,
    painted: painted(), rowan: actor(), memory: window.__controlsTest?.assetMemory?.(),
    canvas: [canvas.width, canvas.height],
  };
}
function fit() {
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return;
  game.layout(width, height, height > width, true, true);
  const scale = Math.min(width / canvas.width, height / canvas.height);
  canvas.style.width = Math.floor(scale * canvas.width) + "px";
  canvas.style.height = Math.floor(scale * canvas.height) + "px";
}
function update() {
  if (!playable) return;
  const snap = game.getSnapshot();
  const d = snap.dialog;
  dialog.hidden = !d;
  dialog.textContent = d ? [d.speaker, d.text, d.last ? "Close  ✦" : "Continue  →"].filter(Boolean).join("\n") : "";
  el("action").textContent = d ? (d.last ? "Close" : "Continue") : snap.interaction?.verb || "Interact";
  const msg = snap.transitionArt?.failed ? "Scene unavailable. Reset walk to return."
    : snap.transitionArt ? "Loading " + snap.transitionArt.label + "…"
    : snap.menu || snap.mode === "shop" ? "Field trial only. Press Escape or reset the walk."
    : snap.mapName !== village.name ? "Outside Elderhall. Reset walk to return." : "";
  status.hidden = !msg;
  status.textContent = msg;
}
function measure(now: number) {
  draws++;
  if (now - last >= 600) {
    fps = Math.round(draws * 1000 / (now - last));
    last = now;
    draws = 0;
    const memory = window.__controlsTest?.assetMemory?.();
    el("memory").textContent = memory ? (memory.estimatedBytes / 1048576).toFixed(1) + " MiB" : "—";
    el("fps").textContent = String(fps);
  }
  const tile = game.tx + ", " + game.ty;
  if (el("tile").textContent !== tile) el("tile").textContent = tile;
  requestAnimationFrame(measure);
}
const directions = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
function keys(codes: string[]) {
  for (const code of directions) game.holdKey(code, playable && codes.includes(code));
}
async function reset() {
  keys([]);
  if (!playable || !game.canMoveInWorld()) {
    location.reload();
    return;
  }
  await window.__controlsTest!.warp!("elderhall", x, y);
  fit();
  await frame();
}
async function step(code: string) {
  if (!directions.includes(code) || !playable || !game.canMoveInWorld() || game.moving) throw Error("Step unavailable");
  keys([code]);
  try { await frame(); } finally { keys([]); }
  const end = performance.now() + 3000;
  while (game.moving && performance.now() < end) await frame();
  if (game.moving) throw Error("Step timed out");
  return state();
}
function fail(reason: unknown) {
  error = String(reason);
  status.hidden = false;
  status.textContent = error + " · Reload to retry";
  console.error(reason);
}
async function start() {
  await game.boot(canvas);
  const qa = window.__controlsTest;
  if (!qa?.warp || !qa.assetMemory) throw Error("This page requires the browser-test build");
  if (game.getSnapshot().titleArt?.failed) throw Error("Cottage art unavailable");
  game.startNew();
  for (let i = 0; i < 3 && game.getSnapshot().dialog; i++) game.confirm();
  if (!game.canMoveInWorld() || game.canWriteSave) throw Error("Cannot start isolated field session");
  status.textContent = "Loading the village and Rowan…";
  await qa.warp("elderhall", x, y);
  if (game.mapId !== "elderhall" || !game.canMoveInWorld()) throw Error("Elderhall scene failed to load");
  fit();
  const deadline = performance.now() + 25000;
  while (!painted() || !actor()) {
    if (performance.now() >= deadline) throw Error("Village painting or Rowan atlas missing");
    await frame();
  }
  await frame();
  await frame();
  playable = true;
  game.subscribe(update);
  new ResizeObserver(fit).observe(stage);
  canvas.focus({ preventScroll: true });
  update();
  last = performance.now();
  requestAnimationFrame(measure);
  return state();
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-dir]")) {
  const code = "Arrow" + button.dataset.dir;
  button.addEventListener("pointerdown", event => {
    if (!playable) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add("held");
    game.holdKey(code, true);
  });
  for (const type of ["pointercancel", "pointerup", "lostpointercapture"]) {
    button.addEventListener(type, () => {
      game.holdKey(code, false);
      button.classList.remove("held");
    });
  }
  button.addEventListener("click", event => {
    if (!event.detail && playable && game.canMoveInWorld() && !game.moving) void step(code);
  });
}
for (const button of [dialog, el("action")]) {
  button.addEventListener("click", () => {
    if (playable) game.confirm();
    canvas.focus({ preventScroll: true });
  });
}
el("reset").addEventListener("click", () => { void reset().catch(fail); });
window.addEventListener("pagehide", e => { if (!e.persisted) game.destroy(); });
const ready = start();
Object.assign(window, { retro02: { ready, state, keys, step, reset } });
void ready.catch(fail);
