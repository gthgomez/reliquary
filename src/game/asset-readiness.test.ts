import assert from "node:assert/strict";
import { test } from "node:test";
import { AssetPriority, AssetScheduler } from "./asset-scheduler.ts";
import type { AssetEntry } from "./assets.ts";

const art = (...keys: string[]): AssetEntry[] => keys.map((key) => ({ key, url: `/${key}.png`, type: "image" }));
const decoded = { image: {} as HTMLImageElement, source: "blob:decoded" };
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("queue bounds speculation, promotes shared jobs, and keeps one decoded resource per URL", async () => {
  const assets = art("near", "other", "later", "title", "cottage");
  assets.push({ ...assets[0]!, key: "alias" });
  const started: { key: string; finish: () => void }[] = [];
  const scheduler = new AssetScheduler(assets, () => {}, ({ key }) => new Promise((resolve) => {
    started.push({ key, finish: () => resolve(decoded) });
  }));
  try {
    const speculative = scheduler.prepare(["near", "other", "later"], AssetPriority.Prefetch);
    await tick();
    assert.deepEqual(started.map(({ key }) => key), ["near", "other"]);
    const needed = scheduler.prepare(["title", "alias", "cottage"], AssetPriority.Startup);
    scheduler.retainSpeculation([]);
    await tick();
    assert.deepEqual(started.map(({ key }) => key), ["near", "other", "title", "cottage"]);
    for (const request of started) request.finish();
    assert.equal(await needed, true);
    assert.equal(await speculative, false);
    assert.equal(scheduler.image("near"), scheduler.image("alias"));
    assert.equal(await scheduler.prepare(["near", "title"], AssetPriority.Scene, true), true);
    assert.equal(started.length, 4);
  } finally {
    scheduler.dispose();
  }
});

test("critical stalls expire, retry only the failed resource, and expose bounded failure", async () => {
  const attempts: [string, boolean][] = [];
  const scheduler = new AssetScheduler(art("good", "stalled"), () => {}, async ({ key }, _priority, fresh) => {
    attempts.push([key, fresh]);
    if (key === "good") return decoded;
    return new Promise(() => {});
  }, 15);
  try {
    assert.equal(await scheduler.prepare(["good", "stalled"], AssetPriority.Startup), false);
    assert.deepEqual(attempts, [["good", false], ["stalled", false], ["stalled", true]]);
    assert.deepEqual(scheduler.diagnostics(["stalled"]), [
      { url: "/stalled.png", phase: "failed", attempts: 2, reason: "timeout" },
    ]);
    assert.equal(scheduler.isReady(["good"]), true);
  } finally {
    scheduler.dispose();
  }
});

test("late completions from cancelled loads cannot satisfy a later request", async () => {
  const complete: ((value: typeof decoded) => void)[] = [];
  const scheduler = new AssetScheduler(art("door"), () => {}, () => new Promise((resolve) => complete.push(resolve)));
  try {
    const first = scheduler.prepare(["door"], AssetPriority.Scene);
    await tick();
    scheduler.cancel(["door"]);
    const second = scheduler.prepare(["door"], AssetPriority.Scene);
    await tick();
    complete[0]!(decoded);
    await tick();
    assert.equal(scheduler.isReady(["door"]), false);
    assert.equal(await first, false);
    complete[1]!(decoded);
    assert.equal(await second, true);
  } finally {
    scheduler.dispose();
  }
});

test("unloading a distant optional study releases every alias and leaves critical art ready", async () => {
  const entries = art("study", "required", "cover");
  entries.push({ ...entries[0]!, key: "alias" });
  const requested: string[] = [];
  const scheduler = new AssetScheduler(entries, () => {}, async ({key}) => {
    requested.push(key);
    return decoded;
  });
  try {
    await scheduler.prepare(["cover"], AssetPriority.Startup);
    await scheduler.prepare(["study", "required"], AssetPriority.Encounter);
    await scheduler.prepare(["required"], AssetPriority.Scene);
    assert.deepEqual(scheduler.releaseOptional(["cover", "study", "required"]), []);
    assert.equal(scheduler.image("alias"), decoded.image);
    assert.deepEqual(scheduler.releaseOptional(["study", "alias"]), ["study", "alias"]);
    assert.equal(scheduler.image("study"), undefined);
    assert.equal(scheduler.source("alias"), undefined);
    assert.ok(scheduler.isReady(["required", "cover"]));
    assert.equal(await scheduler.prepare(["alias", "study"], AssetPriority.Prefetch), true);
    assert.deepEqual(requested, ["cover", "study", "required", "alias"]);
  } finally {
    scheduler.dispose();
  }
});
