import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clips, decodeRig, samplePose, skin } from "./duel-rig.ts";
import { createSurface, frameRig, rasterize } from "./duel-raster.ts";

function asset(id: string) {
  const data = readFileSync(new URL("../../../public/game/cinema/" + id + ".rig", import.meta.url));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

for (const id of ["emberkit", "gutterrat"]) {
  test(id + " has moving weighted geometry, distinct poses, closed loops and a grounded defeat", () => {
    const rig = decodeRig(asset(id));
    const s = createSurface(rig);
    assert.ok(rig.joints > 10 && rig.indices.length > 3000);
    assert.ok(rig.data.some((v,i) => i % 20 === 17 && v > 0), "blended weights");
    const signatures = new Set<string>();
    for (const clip of clips) {
      const samples = new Set<string>();
      for (let frame = 0; frame <= 24; ++frame) {
        samplePose(rig, clip, frame/24, s.pose);
        const key = s.pose.join(",");
        if (frame === 12) signatures.add(key);
        if (frame === 24 && (clip === "idle" || clip === "run"))
          assert.equal(key === samples.values().next().value, true, clip + " seam");
        samples.add(key);
        skin(rig, s.pose, s.vertices);
        let floor = Infinity;
        for (let i = 2; i < s.vertices.length; i += 6) floor = Math.min(floor, s.vertices[i]);
        assert.ok(floor > -.03, clip + " below ground at frame " + frame + " by " + -floor);
        if (clip === "idle" || (clip === "defeat" && frame === 24))
          assert.ok(floor < .03, clip + " hovering");
      }
      assert.ok(samples.size >= 16, clip + " frozen");
    }
    assert.equal(signatures.size, clips.length, "clips must have different midpoint poses");
  });

  test(id + " is reprojected and lit at each angle, with sockets tied to the same skin clock", () => {
    const rig = decodeRig(asset(id));
    const s = createSurface(rig);
    const view = frameRig(rig, -.24, .12, 340, 220);
    const a = rasterize(s, view, "idle", 0);
    const visible = s.pixels.filter((v,i) => i%4 === 3 && v === 255).length;
    assert.ok(visible > a.sw*a.sh*.14, "missing silhouette");
    const p = rasterize(s, view, "strike", .6);
    assert.ok(p.mouth.x > p.chest.x && p.mouth.x > a.mouth.x, "jaw leads lunge");
    const back = rasterize(s, frameRig(rig, 2.44, .12, 340, 220), "idle", 0);
    assert.ok(back.mouth.x < back.chest.x, "camera crosses the facing axis");
    assert.ok(s.depth.some(z => z < 0) && s.depth.some(z => z > 0 && z < Infinity));
    const d = rasterize(s, view, "defeat", 1);
    assert.ok(d.mouth.y > a.mouth.y && d.h < a.h, "defeat must lower the head and silhouette");
  });
}

test("a broken pack cannot reach the rasterizer", () => {
  const b = asset("emberkit");
  assert.throws(() => decodeRig(b.slice(0, -1)), /dimensions/);
  const changed = new Uint8Array(b);
  changed[16 + 12] = 255;
  assert.throws(() => decodeRig(b), /joint/);
  changed[16 + 12] = 0;
  changed.fill(0, 16 + 16, 16 + 20);
  assert.throws(() => decodeRig(b), /skin/);
});

test("legacy cached rig packs play new cues through compatible clips", () => {
  const modern = asset("emberkit");
  const rig = decodeRig(modern);
  const legacy = modern.slice(0, modern.byteLength - (clips.length - 8) * 25 * rig.frameSize * 2);
  new DataView(legacy).setUint32(0, 0x52443031);
  const cached = decodeRig(legacy);
  const a = new Float32Array(rig.frameSize);
  const b = new Float32Array(rig.frameSize);
  samplePose(cached, "landing", .43, a);
  samplePose(cached, "run", .43, b);
  assert.deepEqual(a, b);
  samplePose(cached, "accept", .67, a);
  samplePose(cached, "bind", .67, b);
  assert.deepEqual(a, b);
});
