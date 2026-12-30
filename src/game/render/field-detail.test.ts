import assert from "node:assert/strict";
import test from "node:test";
import { FieldDetail } from "./field-detail.ts";

function frames(detail: FieldDetail, count: number, interval: number) {
  for (let i = 0; i < count; i++) detail.beginFrame(interval);
}

test("adaptive field removes ambient effects only after pressure and restores after sustained recovery", () => {
  const detail = new FieldDetail();
  frames(detail, 24, 40);
  assert.equal(detail.ambient, true);
  detail.beginFrame(40);
  assert.equal(detail.ambient, false);
  frames(detail, 126, 16);
  assert.equal(detail.ambient, false);
  frames(detail, 50, 20);
  frames(detail, 188, 16);
  assert.equal(detail.ambient, false);
  detail.beginFrame(16);
  assert.equal(detail.ambient, true);
});

test("background gaps, invalid intervals and lifecycle reset discard partial samples", () => {
  for (const invalid of [500, 0, -1, NaN, Infinity]) {
    const detail = new FieldDetail();
    frames(detail, 24, 40);
    detail.beginFrame(invalid);
    detail.beginFrame(40);
    assert.equal(detail.ambient, true);
    frames(detail, 24, 40);
    assert.equal(detail.ambient, false);
    detail.reset();
    assert.equal(detail.ambient, true);
  }
});

test("nearby, medium and far residents resolve at different rates and recover absolute time", () => {
  const detail = new FieldDetail();
  const actors = [{}, {}, {}];
  const calls = [0, 0, 0];
  for (let now = 0; now < 1000; now += 10) {
    detail.beginFrame(10);
    actors.forEach((actor, i) => {
      const result = detail.sample(actor, now, [3, 6, 7][i]!, false, () => {
        calls[i]++;
        return now;
      });
      assert.equal(result, now - now % [10, 50, 100][i]!);
    });
  }
  assert.deepEqual(calls, [100, 20, 10]);
  assert.equal(detail.sample(actors[2]!, 991, 2, false, () => 991), 991);
});

test("urgent gestures and returning actors bypass cached frames, missing artwork retries", () => {
  const detail = new FieldDetail();
  const actor = {};
  const sample = (time: number, urgent = false) => detail.sample(actor, time, 8, urgent, () => time);
  detail.beginFrame(16);
  assert.equal(detail.sample(actor, 0, 8, false, () => undefined), undefined);
  assert.equal(sample(1), 1);
  assert.equal(sample(2), 1);
  assert.equal(sample(3, true), 3);
  assert.equal(sample(4), 4);
  detail.beginFrame(16);
  detail.beginFrame(16);
  assert.equal(sample(36), 36);
  assert.equal(sample(5), 5);
  detail.reset();
  assert.equal(sample(6), 6);
});

test("pressure halves distant idle cadence without changing nearby or urgent updates", () => {
  const detail = new FieldDetail();
  frames(detail, 25, 40);
  const actor = {};
  const sample = (time: number, distance: number) => detail.sample(actor, time, distance, false, () => time);
  assert.equal(sample(1000, 7), 1000);
  assert.equal(sample(1150, 7), 1000);
  assert.equal(sample(1200, 7), 1200);
  assert.equal(sample(1201, 2), 1201);
});
