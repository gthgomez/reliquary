// Run against any privately generated cast. Release clearance is checked independently.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { studies } from "../src/game/render/pose-art.generated.ts";
import { MAPS } from "../src/game/maps.ts";
import { fieldCastKeys } from "../src/game/render/field-cast.ts";
import { PORTRAITS } from "../src/game/portraits.ts";
const read = file => readFileSync(new URL("../" + file, import.meta.url));
const hash = data => createHash("sha256").update(data).digest("hex");
const ledger = JSON.parse(read("assets/living-world/pose-digests.json"));
assert.equal(hash(read("src/game/render/pose-art.generated.ts")), ledger.catalog);
const roster = new Set(Object.values(MAPS).flatMap(m => fieldCastKeys(m).map(k => k.slice(5))));
assert.deepEqual(Object.keys(studies.castFaces.clips).sort(), [...roster].map(sheet => {
  const key = Object.keys(PORTRAITS).find(k => {
    if (sheet === "rowanJ") return k === "rowan";
    const ids = PORTRAITS[k].npcIds;
    return ids.length && ids.every(id => fieldCastKeys({npcs: [{id}]}).includes("pose_" + sheet));
  });
  assert(key, "Missing portrait binding for " + sheet);
  return key;
}).sort());
let total = 0, compressed = 0, pixels = 0;
for (const id of [...roster, "castFaces"]) {
  const { size: [width, height], cell: [w, h], clips } = studies[id];
  const entry = ledger.files[id];
  const encoded = read("public/game/poses/" + id + ".webp");
  assert.equal(hash(encoded), entry.sha256);
  assert.equal(encoded.length, entry.bytes);
  assert.deepEqual(entry.size, [width,height]);
  const face = id === "castFaces", player = id === "rowanJ";
  assert.deepEqual([w, h], face ? [112,118] : [player ? 27 : 32,40]);
  const actions = player ? {idle:[12,1500],walk:[24,320],run:[16,320],reach:[20,800]}
    : {idle:[12,1500],greet:[20,1000]};
  const headings = player ? ["down","left","right","up"] : ["down","west","east","up"];
  const expected = face ? Object.keys(clips) : Object.keys(actions).flatMap(a => headings.map(h => a + "_" + h));
  assert.deepEqual(Object.keys(clips).sort(), expected.sort());
  const used = new Set();
  for (const [key, frames] of Object.entries(clips)) {
    const [n, duration] = face ? [1,1000] : actions[key.split("_")[0]];
    assert.equal(frames.length, n, id + "/" + key);
    assert.equal(frames.reduce((ms, f) => ms + f[2], 0), duration, id + "/" + key);
    for (const [x, y, dt] of frames) {
      assert(Number.isInteger(x) && x >= 0 && x + w <= width && x % w === 0);
      assert(Number.isInteger(y) && y >= 0 && y + h <= height && y % h === 0);
      assert(Number.isInteger(dt) && dt > 0 && Math.abs(dt - duration / n) < 1);
      assert(!used.has(y * width + x), "Unexpected cell reuse in " + id);
      used.add(y * width + x);
    }
  }
  assert.equal(used.size * w * h, width * height);
  if (!face) total += used.size;
  compressed += encoded.length;
  pixels += width * height;
}
console.log(JSON.stringify({ sheets: [...roster, "castFaces"], frames: total,
  portraits: Object.keys(studies.castFaces.clips).length, compressed, decodedRGBA: pixels * 4 }));
