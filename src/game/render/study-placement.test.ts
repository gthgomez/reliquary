import assert from "node:assert/strict";
import test from "node:test";
import { studyPlacement, studyGateRegions } from "./study-walk.ts";
import { drawings } from "./scene-art.generated.ts";
import { registerDrawing } from "./scene-art.ts";
import { elderhallCandidateGate, elderhallGateRenderRegions } from "./elderhall-visual.ts";

const town = registerDrawing("elderhall", drawings.elderhall!);
const home = town.objects.get("h_home")!;
const gate = town.objects.get("north_gate_candidate")!;
const tile = 32;

// Record the transforms used to bake the verified private sprites. The
// source pixels themselves stay out of the repository and the hosted run.
function fixture() {
  const calls: number[][] = [];
  const transforms: number[][] = [];
  const createElement = () => ({
    width: 0, height: 0,
    getContext() {
      return {
        setTransform(...args: number[]) { transforms.push(args); },
        drawImage(_image: unknown, ...args: number[]) { calls.push(args); },
        clearRect() {},
      };
    },
  });
  const image = { ownerDocument: { createElement } } as unknown as HTMLImageElement;
  return { marks: { cottage_lit: [image], gate_lod: [{ ...image }] }, calls, transforms };
}

test("the mirrored cottage lands on the return tile without blocking the eastern lane", () => {
  const { marks, transforms, calls } = fixture();
  const placed = studyPlacement(marks, "h_home")!;
  const [mirror, , , , x, y] = transforms[0]!;
  const [, , w, h] = calls[0]!;
  const doorX = home.visual.x + x + mirror * 64.5 / 160 * w;
  assert.ok(Math.abs(doorX - 5.5 * tile) < .5);
  assert.ok(Math.abs(home.visual.y + y + 156 / 160 * h - home.visual.baseline) < .5);
  assert.ok(home.visual.x + x + mirror * 9 / 160 * w < 7 * tile);
  assert.equal(studyPlacement(marks, "h_home"), placed);
  assert.equal(calls.length, 1);
  assert.equal(studyPlacement(marks, "h_guild"), undefined);
  assert.equal(studyPlacement({}, "h_home"), undefined);
});

test("arch posts protect the original colliders and the stairs sit underneath both walk lanes", () => {
  const { marks, calls } = fixture();
  const placed = studyPlacement(marks, "north_gate_candidate")!;
  const obj = elderhallCandidateGate();
  const [left, right] = obj.collision!;
  const laneStart = (obj.x + left.x + left.w) * tile;
  const laneEnd = (obj.x + right.x) * tile;
  const [west, arch, east] = studyGateRegions(gate.visual.baseline);
  assert.equal(west.right, arch.left);
  assert.equal(east.left, arch.right);
  assert.equal(gate.visual.x + arch.left * placed.image.width, laneStart);
  assert.equal(gate.visual.x + arch.right * placed.image.width, laneEnd);
  assert.equal(laneEnd - laneStart, 2 * tile);
  assert.ok(placed.steps);
  assert.equal(placed.steps.width, laneEnd - laneStart);
  const [westCut, middleCut, eastCut] = calls;
  assert.equal(westCut[0] + westCut[2], middleCut[0]);
  assert.equal(middleCut[0] + middleCut[2], eastCut[0]);
  assert.equal(westCut[4] + westCut[6], middleCut[4]);
  assert.equal(middleCut[4] + middleCut[6], eastCut[4]);
  assert.equal(placed, studyPlacement(marks, "north_gate_candidate"));
  assert.deepEqual(elderhallGateRenderRegions(gate.visual).map(p => [p.left, p.right]),
    [[0, 38 / 160], [38 / 160, 122 / 160], [122 / 160, 1]]);
});
