import { test } from "node:test";
import assert from "node:assert/strict";
import { timingSeries } from "./road-timing.ts";

test("hidden gaps, empty samples and slow frames are accounted for", () => {
  const times = timingSeries();
  assert.equal(times.report().p95ms, null);
  times.sample(1);
  for (let i = 1; i <= 99; i++) times.sample(1 + 16.7 * i);
  times.pause();
  times.sample(30000);
  times.sample(31500);
  const r = times.report();
  assert.equal(r.intervals, 100);
  assert.equal(r.p95ms, 16.5);
  assert.equal(r.worstMs, 1500);
  assert.equal(r.over50ms, 1);
  assert.equal(r.over33_5ms, 1);
});
