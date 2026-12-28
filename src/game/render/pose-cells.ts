// Keep cropped frames for the current and last clip of each animated actor.
// The original sheet stays intact. Never resize/reuse a canvas still held by
// a mask or a renderer. Other sheets key by coordinate across all their clips.
type Frames = Map<number, HTMLCanvasElement>;
const cells = new WeakMap<HTMLImageElement, Map<string, Frames>>();
const bounded = new WeakSet<HTMLImageElement>();

// Each decoded source belongs to its own game's scheduler, even when two
// profiles run in adjacent previews. Clip policy never depends on global state.
export function configureCrops(source: HTMLImageElement, compact: boolean) {
  if (compact === bounded.has(source)) return;
  cells.delete(source);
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
  let bytes = 0;
  for (const frames of cells.get(source)?.values() ?? []) {
    for (const canvas of frames.values()) bytes += canvas.width * canvas.height * 4;
  }
  return bytes;
}
