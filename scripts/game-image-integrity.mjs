import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { CANDIDATE_IDS } from "./elderhall-pack.mjs";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".avif"]);
export const isGameImage = (path) => IMAGE_EXTENSIONS.has(extname(path));

export function contentIntegrity(bytes) {
  return `sha256-${createHash("sha256").update(bytes).digest("base64")}`;
}

/** Integrity uses the input bytes copied by Vite and the Elderhall pack exporter. */
export function gameImageIntegrity(root, candidate) {
  const entries = [];
  function add(path, url) {
    if (/^\/game\/bg\/.*\.jpg$/.test(url) || url === "/game/ui/panel.png") return;
    entries.push([url, contentIntegrity(readFileSync(path))]);
  }
  function visit(directory, prefix) {
    for (const file of readdirSync(directory, { withFileTypes: true })) {
      const url = `${prefix}/${file.name}`;
      const path = join(directory, file.name);
      if (file.isDirectory()) visit(path, url);
      else if (isGameImage(file.name)) add(path, url);
    }
  }
  visit(join(root, "public/game"), "/game");
  if (candidate) {
    for (const id of CANDIDATE_IDS) {
      const name = `elderhall.${id}.png`;
      add(join(root, "assets/elderhall-candidate/assets", name), `/game/elderhall/assets/${name}`);
    }
    visit(join(root, "assets/elderhall-portraits"), "/game/elderhall/portraits");
  }
  return Object.fromEntries(entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
}
