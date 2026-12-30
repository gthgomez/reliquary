import assert from "node:assert/strict";
import { test } from "node:test";
import { hallEntry, hallOrder, navigateHall, type HallMove } from "./stone-hall.ts";
import { hallKit } from "../render/hall-kit.generated.ts";

test("each starter has one complete path through the wicks, without a colour or timing requirement", () => {
  for (const [index, starter] of ["emberkit", "mirewhelp", "briarling"].entries()) {
    const order = hallOrder(starter);
    assert.equal(order[0], index);
    assert.equal(new Set(order).size, 3);
    let s = hallEntry(false);
    function act(cmd: HallMove) { s = navigateHall(s, cmd, order); }
    function aim(i: number) {
      for (let n = 0; n < 2 && s.lane !== i; n++) act(s.lane < i ? "right" : "left");
      assert.equal(s.lane, i);
    }
    act("light");
    act("back");
    assert.deepEqual(s, hallEntry(false));
    act("forward"); act("forward"); act("forward");
    assert.equal(s.depth, 0);
    for (let i = 0; i < 3; i++) {
      if (i < 2) {
        aim(order[i + 1]); act("light");
        assert.equal(s.missed, true);
        assert.equal(s.lit, i);
      }
      aim(order[i]); act("light"); act("light");
      assert.equal(s.lit, i + 1);
      assert.equal(s.missed, false);
    }
    aim(0); act("left"); assert.equal(s.lane, 0);
    aim(2); act("right"); assert.equal(s.lane, 2);
    const done = hallEntry(true);
    assert.equal(navigateHall(done, "light", order), done);
    assert.equal(hallEntry(false).lit, 0);
  }
});

test("all exported Blender faces can be projected at the nearest camera stop", () => {
  assert.ok(hallKit.length > 0);
  for (const [material, vertices, faces] of hallKit) {
    assert.ok(material >= 0 && material < 5);
    for (const [x, y, z] of vertices) {
      assert.ok([x,y,z].every(Number.isFinite) && z < 3.95);
    }
    for (const face of faces) {
      assert.ok(new Set(face).size >= 3);
      for (const i of face) assert.ok(i >= 0 && i < vertices.length);
    }
  }
});
