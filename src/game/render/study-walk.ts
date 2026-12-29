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

let installed = false;
let selected = false;
let atlas: ImageBitmap | undefined;
const crops = new Map<number, HTMLCanvasElement>();

function install() {
  installed = true;
  if (new URLSearchParams(location.search).get("rowan") !== "compare") return;
  const button = document.createElement("button");
  button.style.cssText = "position:fixed;top:env(safe-area-inset-top,0px);right:0;z-index:99999;background:#241d30;color:white;padding:8px";
  button.textContent = "J · Load V16";
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png";
  button.onclick = () => {
    if (!atlas) return input.click();
    selected = !selected;
    button.textContent = selected ? "V16 → J" : "J → V16";
    button.blur();
  };
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    button.disabled = true;
    try {
      if (file.size !== 1458369) throw new Error("size");
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
      if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== digest) throw new Error("digest");
      atlas = await createImageBitmap(file);
      selected = true;
      button.textContent = "V16 → J";
    } catch {
      button.textContent = "J · Retry v16.png";
    } finally {
      button.disabled = false;
      button.blur();
    }
  };
  document.body.append(button);
}

export function studyWalk(direction: string, slot: number) {
  if (!installed && typeof location !== "undefined" && typeof document !== "undefined") install();
  if (!selected || !atlas) return;
  const cell = studyCell(direction, slot);
  if (!cell) return;
  const key = cell.y * atlas.width + cell.x;
  let crop = crops.get(key);
  if (!crop) {
    crop = document.createElement("canvas");
    crop.width = 27;
    crop.height = 40;
    const ctx = crop.getContext("2d");
    if (!ctx) return;
    // Preserve J's ground contact and scale. The study feet end at y=179.
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(atlas, cell.x + 12, cell.y, 120, 179, 0, 0, 27, 40);
    crops.set(key, crop);
  }
  return crop;
}
