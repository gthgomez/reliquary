import { createHash } from "node:crypto";
import { readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const recordPath = join(root, "assets/sprites/reliquary-creatures/manifest.json");
const record = JSON.parse(readFileSync(recordPath, "utf8"));
const required = ["gutterrat", "gravegnaw", "dewslime", "bogslime", "slime_king"];
if (record.generator !== "reliquary-creature-art/1.0" || record.generation !== 2 ||
    record.rights !== "Original-ImageGen-Art" || record.deterministic !== true) {
  throw new Error("creature artwork provenance/generation guard failed");
}

function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function pngDimensions(bytes) {
  if (bytes.length < 24 || bytes.toString("ascii", 1, 4) !== "PNG" || bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("not a PNG");
  }
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}
const sourceAtlas = join(root, record.source_atlas ?? "");
if (!existsSync(sourceAtlas) || sha256(readFileSync(sourceAtlas)) !== record.source_sha256) {
  throw new Error("generated source atlas is missing or drifted");
}
for (const id of required) {
  const item = record.assets?.[id];
  if (!item?.path || !/^[0-9a-f]{64}$/.test(item.sha256)) throw new Error(`invalid provenance entry: ${id}`);
  const path = join(root, item.path);
  if (!existsSync(path)) throw new Error(`missing creature artwork: ${item.path}`);
  const bytes = readFileSync(path);
  if (sha256(bytes) !== item.sha256) throw new Error(`hash drift in creature artwork: ${id}`);
  if (bytes.length !== item.bytes || statSync(path).size !== item.bytes) throw new Error(`size drift in creature artwork: ${id}`);
  if (pngDimensions(bytes).join(",") !== "256,256") throw new Error(`dimension drift in creature artwork: ${id}`);
}
const exalted = JSON.parse(readFileSync(join(root, "assets/sprites/reliquary-exalted/manifest.json"), "utf8"));
const exaltedSizes = {
  cairnmaw: [256, 256],
  vesperion: [256, 256],
  "affinity-crests": [216, 12],
  "cairn-hearth": [96, 96],
  "meridian-basin": [96, 96],
};
if (exalted.generation !== 1 || exalted.artwork?.creatures?.rights !== "Original-ImageGen-Art" ||
    exalted.artwork?.crests?.rights !== "Original-Project-Art" ||
    exalted.artwork?.landmarks?.rights !== "Original-Project-Art") {
  throw new Error("exalted artwork provenance/generation guard failed");
}
for (const [id, dimensions] of Object.entries(exaltedSizes)) {
  const item = exalted.assets?.[id];
  if (!item?.path || !/^[0-9a-f]{64}$/.test(item.sha256)) throw new Error(`invalid provenance entry: ${id}`);
  const bytes = readFileSync(join(root, item.path));
  if (sha256(bytes) !== item.sha256 || bytes.length !== item.bytes) throw new Error(`exalted artwork drift: ${id}`);
  if (pngDimensions(bytes).join(",") !== dimensions.join(",") || bytes[24] !== 8 || bytes[25] !== 6) {
    throw new Error(`invalid exalted RGBA dimensions: ${id}`);
  }
}
console.log(JSON.stringify({
  status: "PASS", generator: record.generator, generation: record.generation, assets: [...required, ...Object.keys(exaltedSizes)],
}));
