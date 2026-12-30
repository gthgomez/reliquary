// Keep cropped frames for the current and last clip of each animated actor.
// Retained cells stay immutable for masks, URLs and deferred renderers.
// Only a synchronous player draw can use the separate single-frame surface.
type Frames = Map<number, HTMLCanvasElement>;
const cells = new WeakMap<HTMLImageElement, Map<string, Frames>>();
const bounded = new WeakSet<HTMLImageElement>();
const scratch = new WeakMap<HTMLImageElement, { canvas: HTMLCanvasElement; key: number }>();

/** Borrowed until the next player draw. Never return this via the retained cache. */
export function frameSurface(source: HTMLImageElement, key: number, x: number, y: number, w: number, h: number) {
  let entry = scratch.get(source);
  if (!entry || entry.canvas.width !== w || entry.canvas.height !== h) {
    const canvas = source.ownerDocument.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    entry = { canvas, key: -1 };
    scratch.set(source, entry);
  }
  if (key !== entry.key) {
    const context = entry.canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, w, h);
    context.drawImage(source, x, y, w, h, 0, 0, w, h);
    entry.key = key;
  }
  return entry.canvas;
}

// Each decoded source belongs to its own game's scheduler, even when two
// profiles run in adjacent previews. Clip policy never depends on global state.
export function configureCrops(source: HTMLImageElement, compact: boolean) {
  if (compact === bounded.has(source)) return;
  cells.delete(source);
  scratch.delete(source);
  if (compact) bounded.add(source);
  else bounded.delete(source);
}

const actors = new Set(["rowanJ", "elderMaren", "wardenCael"]);

export function clipFrames(source: HTMLImageElement, sheet: string, state: string): Frames {
  let clips = cells.get(source);
  if (!clips) cells.set(source, (clips = new Map()));
  if (!bounded.has(source) || !actors.has(sheet)) {
    let frames = clips.get("");
    if (!frames) clips.set("", (frames = new Map()));
    return frames;
  }
  const key = state;
  const frames = clips.get(key) ?? new Map<number, HTMLCanvasElement>();
  // Refresh recency even when a frame was already cached.
  clips.delete(key);
  clips.set(key, frames);
  if (clips.size > 2) clips.delete(clips.keys().next().value!);
  return frames;
}

export function poseCropBytes(source: HTMLImageElement): number {
  const frame = scratch.get(source)?.canvas;
  let bytes = frame ? frame.width * frame.height * 4 : 0;
  for (const frames of cells.get(source)?.values() ?? []) {
    for (const canvas of frames.values()) bytes += canvas.width * canvas.height * 4;
  }
  return bytes;
}
