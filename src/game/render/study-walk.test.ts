import assert from "node:assert/strict";
import test from "node:test";
import { studyCell } from "./study-walk.ts";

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
