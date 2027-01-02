import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { camera, orbit } from "./camera33.ts";
import { partitionRoad, submitCells, visibleCell } from "./scenery34.ts";
import { verifySurface34 } from "./road-pack33.ts";
import { briarManifest } from "./briar33.generated.ts";

const read = (file: string) =>
  new Uint8Array(readFileSync(new URL("../../../public/game/cinema/" + file, import.meta.url)));
const input = new Uint8Array(gunzipSync(read("briar33.mesh")));
const { bytes, cells, fixed } = partitionRoad(input);
test("the stage keeps each triangle intact, including blades pinned to fixed roots", () => {
  assert.throws(() => partitionRoad(input.slice(1)), /Invalid/);
  assert.ok(fixed > 0 && fixed < input.length / 24);
  function records(buffer: Uint8Array) {
    const all = Buffer.from(buffer);
    const entries = [];
    for (let i = 0; i < all.length; i += 72) entries.push(all.toString("base64", i, i + 72));
    return entries.sort();
  }
  assert.deepEqual(records(bytes), records(input));
  for (let i = 0; i < bytes.length; i += 72) {
    assert.equal(!!((bytes[i + 23] | bytes[i + 47] | bytes[i + 71]) & 4), i >= fixed * 24);
  }
});
test("all 31 camera keys keep every potentially visible triangle and cull some background cells", () => {
  const view = new DataView(bytes.buffer);
  for (let i = 0; i <= 30; i++) {
    const { matrix: m } = camera(orbit(i / 30), 960, 540);
    const sent = new Uint8Array(bytes.length / 72);
    const gl = {
      TRIANGLES: 4,
      drawArrays(_: number, start: number, length: number) {
        sent.fill(1, start / 3, (start + length) / 3);
      },
    } as unknown as WebGL2RenderingContext;
    const n = submitCells(gl, cells, m, 0, bytes.length / 24);
    assert.ok(n > 0 && n < bytes.length / 24);
    for (const cell of cells) {
      const shown = visibleCell(m, cell);
      for (let j = cell.start; j < cell.start + cell.size; j += 3) {
        assert.equal(!!sent[j / 3], shown);
        if (shown) continue;
        // Independent six-plane test. A rejected triangle must be entirely
        // outside at least one clip plane, not merely have all corners offscreen.
        let mask = 63;
        for (let k = 0; k < 3; k++) {
          const p = (j + k) * 24,
            x = view.getFloat32(p, true),
            y = view.getFloat32(p + 4, true),
            z = view.getFloat32(p + 8, true);
          const row = (a: number) => m[a] * x + m[a + 4] * y + m[a + 8] * z + m[a + 12];
          const w = row(3);
          let out = 0;
          for (let a = 0; a < 3; a++) {
            if (row(a) < -w) out |= 1 << (2 * a);
            if (row(a) > w) out |= 2 << (2 * a);
          }
          mask &= out;
        }
        assert.notEqual(mask, 0);
      }
    }
  }
});
test("the game rejects a mismatched surface even when the geometry matches", async () => {
  const bytes = read("briar-surface.webp");
  const expected = briarManifest.materials.find((m) => m.kind === 3)!.sha256;
  await verifySurface34(bytes.buffer, expected);
  bytes[31] ^= 1;
  await assert.rejects(verifySurface34(bytes.buffer, expected), /revision mismatch/);
});

test("distance detail drops only complete grass blades outside the near bank", () => {
  const m = camera(orbit(1), 960, 540);
  const detail = cells.filter(c => c.fine);
  assert.ok(detail.length > 0);
  for (const cell of detail) {
    assert.equal(cell.size % 6, 0);
    for (let i = cell.start; i < cell.start + cell.size; i+=6) {
      const bits = (j:number) => bytes[(i+j)*24+23];
      assert.equal(bits(0) & 4, 0);
      for (let j=1;j<6;j++) assert.equal(bits(j) & 4, 4);
    }
  }
  const gl = { TRIANGLES: 4, drawArrays(){} } as unknown as WebGL2RenderingContext;
  const original = submitCells(gl, cells, m.matrix, 0, bytes.length/24);
  const reduced = submitCells(gl, cells, m.matrix, 0, bytes.length/24, m.eye);
  assert.ok(reduced < original && reduced > original*.85);
  const near = detail.find(c=>visibleCell(m.matrix,c))!;
  assert.equal(submitCells(gl,[near],m.matrix,near.start,near.size,[near.x,near.y,near.z]),near.size);
});
