import assert from "node:assert/strict";
import test from "node:test";
import { studyCell, checkStudyFile, drawStudyFlags } from "./study-walk.ts";

test("V16 keeps 24 displacement slots per heading and reuses 18 packed poses", () => {
  for (const [column, name] of ["down", "right", "up", "left"].entries()) {
    const ys = Array.from({ length: 24 }, (_, slot) => {
      const cell = studyCell(name, slot)!;
      assert.equal(cell.x, column * 288);
      return cell.y;
    });
    assert.deepEqual([...new Set(ys)], Array.from({ length: 18 }, (_, i) => i * 192));
    assert.equal(ys[12], 9 * 192);
  }
  assert.equal(studyCell("other", 0), undefined);
  assert.equal(studyCell("down", 24), undefined);
});

test("unrecognized local artwork fails before decode", async () => {
  for (const kind of ["walk", "marks", "walk19"] as const) {
    await assert.rejects(checkStudyFile(new Blob(["other"]), kind), /size/);
  }
});

test("Grove animation follows the camera and loops at 12 fps", () => {
  const samples: unknown[][] = [];
  const ctx = { drawImage(...args: unknown[]) { samples.push(args); } } as CanvasRenderingContext2D;
  const frames = Array.from({ length: 16 }, () => ({} as HTMLImageElement));
  for (const t of [0, 1250, 1334]) drawStudyFlags(ctx, frames, t, 10, 20);
  assert.equal(samples.length, 9);
  assert.deepEqual(samples[0], [frames[0], 0, 0, 128, 192, 183, 66, 32, 48]);
  assert.equal(samples[5][0], frames[15]);
  assert.equal(samples[6][0], frames[0]);
});

test("V19 follows the authored 24-slot cycle and rejects an impostor of equal size", async () => {
  for (const direction of ["down", "right", "up", "left"]) {
    assert.deepEqual(Array.from({ length: 24 }, (_, i) => studyCell(direction, i, true)!.y / 192),
      [0,0,1,2,3,3,4,4,5,6,7,8,9,9,10,11,12,12,13,13,14,15,16,17]);
  }
  await assert.rejects(checkStudyFile(new Blob([new Uint8Array(1373331)]), "walk19"), /digest/);
});
