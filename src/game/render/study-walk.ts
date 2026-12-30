// Study 14's packed atlas. Keep the engine's existing displacement clock.
const rows = [0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 12, 13, 13, 14, 15, 16, 17];
const rows19 = [0, 0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 9, 10, 11, 12, 12, 13, 13, 14, 15, 16, 17];
const columns = new Map([["down", 0], ["right", 2], ["up", 4], ["left", 6]]);
const digest = "e2d3f8431a450a1aef8e458d56ed329a9658c8486195e92f1e48b9c676375bfe";

export function studyCell(direction: string, slot: number, variant19 = false) {
  const column = columns.get(direction);
  const row = (variant19 ? rows19 : rows)[slot];
  if (column === undefined || row === undefined) return;
  return { x: column * 144, y: row * 192 };
}

declare const __RELIQUARY_BROWSER_TEST__: boolean;
type Pack = Record<string, HTMLImageElement[]>;
let installed = false;
let marks: Pack | undefined;
let enabled = false;
let selected = false;
let variant19 = false;
let atlas: ImageBitmap | undefined;
const crops = new Map<number, HTMLCanvasElement>();

export async function checkStudyFile(file: Blob, kind: "marks" | "walk" | "walk19") {
  const [size, expected] = {
    walk: [1458369, digest],
    walk19: [1373331, "1dd7b68986923846bf60b4b47007711df36bb7af017200fac3c5721ad87113f9"],
    marks: [4485615, "eb197bdc8c474b2b60ca7efca28dc055c1d77c09604dd7f2484bc93003215b0f"],
  }[kind];
  if (file.size !== size) throw new Error("size");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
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
  variant19 = new URLSearchParams(location.search).get("walk") === "19";
  const label = variant19 ? "V19" : "V16";
  const bar = document.createElement("div");
  // The title owns the center, the Lantern owns the right and movement
  // controls sit below. Keep the local comparison tools in the upper left.
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Local artwork");
  bar.style.cssText = "position:fixed;top:max(4px,env(safe-area-inset-top));left:max(4px,env(safe-area-inset-left));z-index:99999;display:grid;gap:3px";
  for (const kind of ["walk", "marks"] as const) {
    const walk = kind === "walk";
    const button = document.createElement("button");
    button.style.cssText = "background:#241d30;color:white;font:600 12px system-ui;width:86px;height:42px;border:1px solid #b29468;border-radius:5px";
    button.textContent = walk ? (variant19 ? "Load V19" : "Load V16") : "Load Marks";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = walk ? "image/png" : ".json";
    function toggle() {
      if (walk) selected = !selected;
      else enabled = !enabled;
      button.textContent = walk ? label + (selected ? " ✓" : " off") : (enabled ? "Marks ✓" : "Marks off");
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
        await checkStudyFile(file, walk && variant19 ? "walk19" : kind);
        if (walk) atlas = await createImageBitmap(file);
        else marks = await decodePack(file);
        toggle();
      } catch {
        button.textContent = walk ? "Retry " + label : "Retry Marks";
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

// Only the verified local pack uses these registrations. Bake once at map
// resolution so drawing, culling and the traveler masks sample the same cut.
type StudyPlacement = { image: HTMLCanvasElement; steps?: HTMLCanvasElement };
const placements = new WeakMap<HTMLImageElement, StudyPlacement>();
const post = 48, opening = 64, gateWidth = 2 * post + opening;
export const studySteps = { x: post, y: 76 };

export function studyPlacement(pack: Pack, id: string): StudyPlacement | undefined {
  const cottage = id === "h_home";
  const source = cottage ? pack.cottage_lit?.[0] : id === "north_gate_candidate" ? pack.gate_lod?.[0] : undefined;
  if (!source) return;
  const existing = placements.get(source);
  if (existing) return existing;
  const image = source.ownerDocument.createElement("canvas");
  image.width = cottage ? 139 : gateWidth;
  image.height = cottage ? 139 : 124;
  const ctx = image.getContext("2d");
  if (!ctx) return;
  const result: StudyPlacement = { image };
  if (cottage) {
    // Put the side wall over the blocked woodpile to the west. The lamp
    // cottage's (64.5,156) threshold maps to the painted (80,136) anchor.
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(-1, 0, 0, 1, 134, 5);
    ctx.drawImage(source, 0, 0, 134, 134);
  } else {
    // Fit the opening to columns 10 and 11, keeping the shafts in the
    // solid post slices. The stone steps belong below the moving actor.
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 56, 28, 150, 324, 0, 0, post, image.height);
    ctx.drawImage(source, 206, 28, 100, 324, post, 0, opening, image.height);
    ctx.drawImage(source, 306, 28, 150, 324, post + opening, 0, post, image.height);
    const steps = source.ownerDocument.createElement("canvas");
    steps.width = opening;
    steps.height = image.height - studySteps.y;
    const floor = steps.getContext("2d");
    if (!floor) return;
    floor.drawImage(image, post, studySteps.y, opening, steps.height, 0, 0, opening, steps.height);
    ctx.clearRect(post, studySteps.y, opening, steps.height);
    result.steps = steps;
  }
  placements.set(source, result);
  return result;
}

export function studyGateRegions(baseline: number) {
  const left = post / gateWidth, right = (post + opening) / gateWidth;
  return [
    { kind: "left-post", left: 0, right: left, baseline, revealBottom: .75 },
    { kind: "overhang", left, right, baseline, revealBottom: 1 },
    { kind: "right-post", left: right, right: 1, baseline, revealBottom: .75 },
  ] as const;
}

/** Toggling artwork off leaves the decoded images available until reload.
 * Estimate RGBA storage just like the scheduler, including the prepared cuts. */
export function studyBytes(): number {
  let pixels = atlas ? atlas.width * atlas.height : 0;
  if (marks) for (const clip of Object.values(marks)) {
    for (const image of clip) {
      pixels += image.naturalWidth * image.naturalHeight;
      const placed = placements.get(image);
      if (!placed) continue;
      pixels += placed.image.width * placed.image.height;
      if (placed.steps) pixels += placed.steps.width * placed.steps.height;
    }
  }
  for (const crop of crops.values()) pixels += crop.width * crop.height;
  return pixels * 4;
}

export function drawStudyFlags(ctx: CanvasRenderingContext2D, frames: HTMLImageElement[],
  time: number, cameraX: number, cameraY: number) {
  const frame = frames[Math.floor(time * 12 / 1000) % frames.length];
  for (const [i, x, y] of [[0, 209, 95], [1, 253, 87], [2, 294, 80]]) {
    ctx.drawImage(frame, i * 128, 0, 128, 192, x - 16 - cameraX, y - 9 - cameraY, 32, 48);
  }
}

export function studyWalk(direction: string, slot: number) {
  const cell = studyCell(direction, slot, selected && variant19);
  if (!cell) return;
  const useAtlas = selected && atlas;
  const image = useAtlas || activeMarks()?.["walk_frames_" + columns.get(direction)]?.[slot];
  if (!image) return;
  const key = useAtlas ? cell.y * image.width + cell.x : -1 - slot * 8 - cell.x / 144;
  let crop = crops.get(key);
  if (!crop) {
    crop = document.createElement("canvas");
    crop.width = 27;
    crop.height = 40;
    const ctx = crop.getContext("2d");
    if (!ctx) return;
    // Preserve J's ground contact and scale. The study feet end at y=179.
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (useAtlas ? cell.x : 0) + 12, useAtlas ? cell.y : 0, 120, useAtlas ? 179 : 180, 0, 0, 27, 40);
    crops.set(key, crop);
  }
  return crop;
}
