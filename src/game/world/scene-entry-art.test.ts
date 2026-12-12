import assert from "node:assert/strict";
import { test } from "node:test";
import { AssetPriority, AssetScheduler } from "../asset-scheduler.ts";
import { collectGameAssets, sceneAssetKeys, sceneOptionalArtKeys } from "../assets.ts";
import { ReliquaryGame } from "../engine.ts";
import { MAPS } from "../maps.ts";
import { SAVE_KEY, writeSave, type SaveStorage } from "../save.ts";

test("Mirefen can reopen by day when the feeding Skater's artwork is unavailable", async (t) => {
  const game = new ReliquaryGame();
  const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }) => key === "sprite_lantern_skater"
    ? { reason: "missing" } : { image: {} as HTMLImageElement, source: "blob:ready" });
  t.after(() => art.dispose());
  const saved = { ...game.currentSave(), ...MAPS.mirefen!.spawn, mapId: "mirefen", worldMinutes: 600 };
  const slotStorage = { getItem: (key: string) => key === SAVE_KEY ? JSON.stringify(saved) : null };
  Object.assign(game, { art, slotStorage });
  game.prepareContinue();
  await new Promise<void>((done) => setImmediate(done));
  game.continueGame();
  assert.equal(game.mapId, "mirefen");
  assert.equal(game.mode, "world");
  assert.equal(art.isReady(["sprite_lantern_skater"]), false);
});

for (const entry of ["Continue", "warp", "import"] as const) {
  test(`nighttime ${entry} requires Bramble's visible still at the Quiet Lantern and retries without his atlas`, async (t) => {
    const game = new ReliquaryGame();
    const values = new Map<string, string>();
    const slotStorage: SaveStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value); },
      removeItem: (key) => { values.delete(key); },
    };
    let stillAvailable = false;
    const inventory = collectGameAssets();
    const art = new AssetScheduler(inventory, () => {}, async ({ key }) => {
      if (key === "npc_atlas_bramble" || (key === "npc_bramble" && !stillAvailable)) return { reason: "missing" };
      return { image: {} as HTMLImageElement, source: "blob:ready" };
    });
    t.after(() => art.dispose());
    await art.prepare(inventory.filter(({ key }) => key !== "npc_bramble" && key !== "npc_atlas_bramble").map(({ key }) => key), AssetPriority.Scene);
    Object.assign(game, { art, slotStorage });
    const flags = { ending_seen: true, bramble_complete: true, bramble_left_keep: true, bramble_left_inn: true };
    const save = { ...game.currentSave(), ...MAPS.inn_in!.spawn, mapId: "inn_in", worldMinutes: 1200, flags };
    if (entry === "Continue") {
      assert.ok(writeSave(save, slotStorage));
      game.prepareContinue();
      await new Promise<void>((done) => setImmediate(done));
      game.continueGame();
      assert.equal(game.mode, "title", "cannot enter with an invisible interactable NPC");
      assert.equal(game.getSnapshot().titleArt?.failed, true);
    } else {
      game.mode = "world";
      if (entry === "warp") {
        game.flags = flags;
        game.worldMinutes = 1200;
        (game as unknown as { warp(id: string, x: number, y: number, dir: number): void }).warp("inn_in", save.x, save.y, 0);
      } else {
        game.importGame(JSON.stringify(save));
      }
      await new Promise<void>((done) => setImmediate(done));
      assert.equal(game.mapId, "elderhall", "failed destination art leaves the source scene intact");
      assert.equal(game.getSnapshot().transitionArt?.failed, true);
    }
    stillAvailable = true;
    await game.retryWorldAssets();
    if (entry === "Continue") game.continueGame();
    assert.equal(game.mapId, "inn_in");
    assert.equal(game.mode, "world");
    assert.equal(art.isReady(["npc_bramble"]), true);
    assert.equal(art.isReady(["npc_atlas_bramble"]), false, "the still allows an optional animation failure");
  });
}

for (const exit of ["cancel", "return"] as const) {
  test(`a cold encounter restores interrupted world artwork on ${exit} without another step`, async t => {
    const game = new ReliquaryGame();
    const optional = sceneOptionalArtKeys(MAPS.grove!)[0]!;
    const required = "sprite_lantern_skater";
    const tick = () => new Promise<void>(done => setImmediate(done));
    let attempts = 0;
    let interrupted = false;
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }, _, __, signal) => {
      if ((key === optional && ++attempts === 1) || (key === required && exit === "cancel")) {
        await new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }));
        if (key === optional) interrupted = true;
        return { reason: "cancelled" };
      }
      return { image: {} as HTMLImageElement, source: "blob:ready" };
    });
    t.after(() => art.dispose());
    await art.prepare(sceneAssetKeys(MAPS.grove!, {}), AssetPriority.Scene);
    Object.assign(game, { mode: "world", mapId: "grove", art, tx: 8, ty: 11, retryProgressionSave: () => {} });
    game["prepareNearby"]();
    await tick();
    assert.equal(attempts, 1);
    game["enterWhenReady"]([required], "Encounter", () => { game.mode = "battle"; });
    await tick();
    assert.ok(interrupted);
    if (exit === "return") {
      assert.equal(game.mode, "battle");
      game["endBattle"](false);
    } else {
      assert.ok(game.getSnapshot().transitionArt?.canCancel);
      game.cancelSceneTransition();
    }
    await tick();
    assert.equal(game.mode, "world");
    assert.equal(attempts, 2);
    assert.ok(art.isReady([optional]));
  });
}

test("Grove boughs yield when ordinary movement reaches the edge and return on departure", () => {
  const game = new ReliquaryGame();
  Object.assign(game, { mode: "world", mapId: "grove", tx: 8, ty: 11, viewH: 14, worldMinutes: 540 });
  game.emitPublic();
  assert.equal(game.getSnapshot().clearEdge, undefined);
  game.ty = 12;
  game["afterStep"]();
  assert.equal(game.getSnapshot().clearEdge, "south");
  game.ty = 11;
  game["afterStep"]();
  assert.equal(game.getSnapshot().clearEdge, undefined);
});
