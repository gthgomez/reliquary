import { test } from "node:test";
import assert from "node:assert/strict";
import { AssetPriority, AssetScheduler } from "../asset-scheduler.ts";
import { collectGameAssets } from "../assets.ts";
import { bindingCut, bindingOakSheet } from "./binding-oak.ts";

test("only the candidate loads the oak, and it can release the sheet outside Elderhall", async () => {
  const key = "art_binding_oak";
  const path = "/game/waymarks/binding-oak.webp";
  assert.ok(!collectGameAssets({ elderhallCandidate: false }).some(entry => entry.url === path));
  const art = collectGameAssets({ elderhallCandidate: true }).filter(entry => entry.url === path);
  assert.deepEqual(art.map(entry => entry.key), [key]);
  const image = { naturalWidth: 576, naturalHeight: 264 } as HTMLImageElement;
  assert.equal(bindingOakSheet(image), image);
  assert.equal(bindingOakSheet(undefined), undefined);
  assert.equal(bindingOakSheet({ ...image, naturalWidth: 575 }), undefined);
  assert.equal(bindingOakSheet({ ...image, naturalHeight: 263 }), undefined);
  const scheduler = new AssetScheduler(art, () => {}, async () => ({ image, source: "blob:oak" }));
  try {
    await scheduler.prepare([key], AssetPriority.Prefetch);
    assert.deepEqual(scheduler.releaseScene([key], [], [key], true), []);
    assert.deepEqual(scheduler.releaseScene([key], [], [], true), [key]);
    assert.equal(scheduler.memoryProfile().decodedBytes, 0);
  } finally {
    scheduler.dispose();
  }
});

test("only a single recorded pact changes the crest, never the oak's roots", () => {
  const oak = (flags: Record<string, boolean>) => bindingCut("green_tree", 416, flags, 480)!;
  assert.equal(oak({}).source.x, 0);
  assert.equal(oak({ starter: true }).source.x, 0);
  assert.equal(oak({ starter_pact_emberkit: true }).source.x, 0);
  assert.equal(oak({ starter: true, starter_pact_emberkit: true, starter_pact_briarling: true }).source.x, 0);
  for (const [id, x] of Object.entries({ emberkit: 144, mirewhelp: 288, briarling: 432 })) {
    const tree = oak({ starter: true, ["starter_pact_" + id]: true });
    assert.equal(tree.source.x, x);
    assert.deepEqual(tree.visual, { x: 200, y: 257, width: 144, height: 168, baseline: 416 });
  }
});

test("the west sign uses local dawn and dusk without moving its post", () => {
  const sign = (minutes: number) => bindingCut("sign_w", 288, {}, minutes)!;
  assert.deepEqual([359, 360, 1079, 1080, 1800].map(t => sign(t).source.x), [96, 0, 0, 96, 0]);
  assert.deepEqual(sign(360).visual, sign(1080).visual);
  assert.equal(sign(1080).visual.baseline, 288);
  assert.equal(bindingCut("sign_n", 288, {}, 1080), undefined);
});
