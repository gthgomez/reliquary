// Study 14's packed atlas. Keep the engine's existing displacement clock.
const rows = [0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 12, 13, 13, 14, 15, 16, 17];
const columns = new Map([["down", 0], ["right", 2], ["up", 4], ["left", 6]]);
const digest = "e2d3f8431a450a1aef8e458d56ed329a9658c8486195e92f1e48b9c676375bfe";

export function studyCell(direction: string, slot: number) {
  const column = columns.get(direction);
  const row = rows[slot];
  if (column === undefined || row === undefined) return;
  return { x: column * 144, y: row * 192 };
}

declare const __RELIQUARY_BROWSER_TEST__: boolean;
type Pack = Record<string, HTMLImageElement[]>;
let installed = false;
let marks: Pack | undefined;
let enabled = false;
let selected = false;
let atlas: ImageBitmap | undefined;
const crops = new Map<number, HTMLCanvasElement>();

export async function checkStudyFile(file: Blob, kind: "marks" | "walk") {
  const walk = kind === "walk";
  if (file.size !== (walk ? 1458369 : 4485615)) throw new Error("size");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  const expected = walk ? digest : "eb197bdc8c474b2b60ca7efca28dc055c1d77c09604dd7f2484bc93003215b0f";
  if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== expected) throw new Error("digest");
}

async function decodePack(file: File) {
  const clips: Record<string, string[]> = JSON.parse(await file.text());
  const pack: Pack = {};
  for (const [name, frames] of Object.entries(clips)) {
    pack[name] = await Promise.all(frames.map(async data => {
      const image = new Image();
      image.src = "data:image/png;base64," + data;
      await image.decode();
      return image;
    }));
  }
  return pack;
}

function install() {
  installed = true;
  if (new URLSearchParams(location.search).get("rowan") !== "compare") return;
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;top:env(safe-area-inset-top,0px);left:50%;transform:translateX(-50%);z-index:99999;display:flex";
  for (const kind of ["walk", "marks"] as const) {
    const walk = kind === "walk";
    const button = document.createElement("button");
    button.style.cssText = "background:#241d30;color:white;padding:8px;border:1px solid #b29468";
    button.textContent = walk ? "Load V16" : "Load Marks";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = walk ? "image/png" : ".json";
    function toggle() {
      if (walk) selected = !selected;
      else enabled = !enabled;
      button.textContent = walk ? (selected ? "V16 ✓" : "V16 off") : (enabled ? "Marks ✓" : "Marks off");
      button.setAttribute("aria-pressed", String(walk ? selected : enabled));
      button.blur();
    }
    button.type = "button";
    button.onclick = () => {
      if (walk ? atlas : marks) toggle();
      else input.click();
    };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      input.value = "";
      button.disabled = true;
      try {
        await checkStudyFile(file, kind);
        if (walk) atlas = await createImageBitmap(file);
        else marks = await decodePack(file);
        toggle();
      } catch {
        button.textContent = walk ? "Retry V16" : "Retry Marks";
      } finally {
        button.disabled = false;
      }
    };
    bar.append(button);
  }
  document.body.append(bar);
}

export function activeMarks() {
  if (typeof __RELIQUARY_BROWSER_TEST__ === "undefined" || !__RELIQUARY_BROWSER_TEST__) return;
  if (!installed && typeof location !== "undefined" && typeof document !== "undefined") install();
  return enabled ? marks : undefined;
}

export function drawStudyFlags(ctx: CanvasRenderingContext2D, frames: HTMLImageElement[],
  time: number, cameraX: number, cameraY: number) {
  const frame = frames[Math.floor(time * 12 / 1000) % frames.length];
  for (const [i, x, y] of [[0, 209, 95], [1, 253, 87], [2, 294, 80]]) {
    ctx.drawImage(frame, i * 128, 0, 128, 192, x - 16 - cameraX, y - 9 - cameraY, 32, 48);
  }
}

export function studyWalk(direction: string, slot: number) {
  const cell = studyCell(direction, slot);
  if (!cell) return;
  const useV16 = selected && atlas;
  const image = useV16 || activeMarks()?.["walk_frames_" + columns.get(direction)]?.[slot];
  if (!image) return;
  const key = useV16 ? cell.y * image.width + cell.x : -1 - slot * 8 - cell.x / 144;
  let crop = crops.get(key);
  if (!crop) {
    crop = document.createElement("canvas");
    crop.width = 27;
    crop.height = 40;
    const ctx = crop.getContext("2d");
    if (!ctx) return;
    // Preserve J's ground contact and scale. The study feet end at y=179.
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (useV16 ? cell.x : 0) + 12, useV16 ? cell.y : 0, 120, useV16 ? 179 : 180, 0, 0, 27, 40);
    crops.set(key, crop);
  }
  return crop;
}
