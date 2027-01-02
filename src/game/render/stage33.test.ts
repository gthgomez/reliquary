import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { briarBytes, briarManifest } from "./briar33.generated.ts";
import { camera, marks, orbit } from "./camera33.ts";
import { readStage33 } from "./road-pack33.ts";
import { ground33 } from "./stage33.ts";
import { floor33, path33 } from "./walk33.ts";
import type { BattleState } from "../types.ts";
import type { FramePlan } from "./battle-director.ts";

test("The compressed road agrees with its authoring manifest and rejects stale or incomplete assets", async () => {
  const mesh = await readFile(new URL("../../../public/game/cinema/briar33.mesh", import.meta.url));
  const data = await readStage33(new Response(new Uint8Array(mesh)));
  assert.equal(data.length, briarBytes);
  assert.equal(data.length, briarManifest.vertexCount * 24);
  const repack = (x: Uint8Array) => new Response(new Uint8Array(gzipSync(x)));
  await assert.rejects(readStage33(repack(data.subarray(1))), /Truncated/);
  await assert.rejects(readStage33(repack(new Uint8Array(briarBytes + 1))), /Oversized/);
  data[12] ^= 1;
  await assert.rejects(readStage33(repack(data)), /revision mismatch/);
  await assert.rejects(readStage33(new Response(null, { status: 404 })), /unavailable/);
});

test("The walk reaches the authored arch at ground level and both camera endpoints stay registered", () => {
  const threshold = briarManifest.sockets.find((p) => p.name === "Arch Threshold")!;
  assert.equal(path33(0), 0);
  assert.ok(Math.abs(path33(threshold.position[1]) - threshold.position[0]) < 0.001);
  for (let i = -60; i <= 116; i++) assert.ok(Math.abs(floor33(path33(i / 10), i / 10)) < 0.1);
  assert.equal(floor33(100, 100), -Infinity);
  assert.equal(orbit(0).angle - orbit(1).angle, Math.PI / 3);
  for (const [index, mark] of Object.values(marks).entries()) {
    assert.ok(Math.abs(floor33(mark[0], mark[1]) - mark[2]) < 0.001);
    for (let i = 0; i <= 30; i++) {
      const { project } = camera(orbit(i / 30), 960, 540);
      const expected = project(briarManifest.sockets[index].position as [number, number, number]);
      const actual = project(mark);
      assert.ok(actual.depth > 0);
      assert.ok(Math.hypot(expected.x - actual.x, expected.y - actual.y) < 0.01);
    }
  }
});

test("Cinder fixes a scorch to one hit on one road, then cools and fades", () => {
  const cast = {
    id: "cinder",
    actor: "player",
    time: 530,
    release: 200,
    hit: 520,
    hurt: true,
    recovery: 0,
  } as FramePlan;
  const battle = {} as BattleState;
  function sample(plan: FramePlan, t: number, b = battle, reduce = false) {
    return ground33(b, plan, t, marks.player, [2.1, 2.0, 0.15], marks.rowan, 1, 1, reduce);
  }
  const idle = { ...cast, id: "entry", hurt: false } as FramePlan;
  assert.equal(sample({ ...cast, miss: true }, 1).burn, undefined);
  assert.equal(sample(cast, 1, battle, true).burn, undefined);
  assert.deepEqual(sample(cast, 2).burn, [marks.foe[0], marks.foe[1], 1]);
  assert.ok(sample(idle, 3).heat > 0);
  assert.equal(sample(idle, 3, {} as BattleState).burn, undefined);
  assert.equal(sample(idle, 7).heat, 0);
  assert.ok(sample(idle, 10).burn);
  assert.equal(sample(idle, 15).burn, undefined);
});
