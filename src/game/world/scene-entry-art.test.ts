import assert from "node:assert/strict";
import { test } from "node:test";
import { AssetPriority, AssetScheduler } from "../asset-scheduler.ts";
import { collectGameAssets, isElderhallCandidateBuild, sceneAssetKeys, sceneEntranceArtKeys, sceneOptionalArtKeys } from "../assets.ts";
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

if (isElderhallCandidateBuild()) {
  test("widen the view at camp and both ends of the gate without changing the save or the short layout", () => {
    const game = new ReliquaryGame();
    const canvas = { width: 0, height: 0, getContext: () => null };
    for (const mapId of ["grove", "elderhall", "briar_camp"]) {
      Object.assign(game, { canvas, mode: "world", mapId, tx: 8, ty: 8 });
      const start = game.currentSave();
      for (const [width,height] of [[608,390], [628,390], [1280,800]] as const) {
        game.layout(width, height, false, false, true);
        const expected = width < 900 || mapId === "briar_camp" ? [512,332]
          : mapId === "elderhall" ? [768,480] : [480,332];
        assert.deepEqual([canvas.width,canvas.height], expected, mapId);
        assert.ok(game.cssW >= 600 && game.cssH === height, "fill the wide frame between the touch rails");
        assert.ok(game.cssW <= width && game.cssH <= height);
      }
      game.layout(390, 708, true);
      assert.equal(canvas.width, 352);
      game.layout(384, 320, false, false, true);
      assert.deepEqual([canvas.width,canvas.height], [384,288]);
      assert.deepEqual(game.currentSave(), start);
    }
  });

  test("the desktop pledge uses the full tree line for reading and naming, then restores the walk", () => {
    const game = new ReliquaryGame();
    const canvas = { width: 0, height: 0, getContext: () => null };
    Object.assign(game, { canvas, mode: "world", mapId: "grove", tx: 9, ty: 10 });
    const paint = () => {
      game.layout(1280, 800, false, false, true);
      return [canvas.width, canvas.height];
    };
    const start = paint();
    const position = [game.tx, game.ty];
    game.openDialog("Sign", ["Choose with care."]);
    const meeting = paint();
    assert.deepEqual(meeting, [start[0], MAPS.grove!.ground.length * 32]);
    Object.assign(game, { dialog: null, namePrompt: { speciesId: "briarling", kind: "starter" } });
    assert.deepEqual(paint(), meeting);
    Object.assign(game, { namePrompt: null });
    assert.deepEqual(paint(), start);
    assert.deepEqual([game.tx, game.ty], position);
  });

  test("changing the planned entry leaves the title illustration's retry active", async t => {
    const game = new ReliquaryGame();
    let finish!: () => void;
    const title = new Promise<void>(resolve => { finish = resolve; });
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({key}) => {
      if (key === "title") await title;
      return { image: {} as HTMLImageElement, source: "blob:" + key };
    });
    t.after(() => art.dispose());
    Object.assign(game, { art });
    const retry = game.recoverTitleArtwork();
    await new Promise<void>(done => setImmediate(done));
    game.prepareNewGame();
    finish();
    assert.equal(await retry, "blob:title");
  });

  test("optional portraits follow the actual speakers and discovered species", async t => {
    const game = new ReliquaryGame();
    const portraits = new Set<string>();
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }) => {
      if (/^pose_(?:cameos|folio_|likeness_)/.test(key)) portraits.add(key);
      return { image: {} as HTMLImageElement, source: "blob:" + key };
    });
    t.after(() => art.dispose());
    const warm = async (mapId: "home" | "grove" | "elderhall") => {
      const map = MAPS[mapId]!;
      await art.prepare(sceneAssetKeys(map, game.flags), AssetPriority.Scene);
      Object.assign(game, { art, mode: "world", mapId, tx: map.spawn.x, ty: map.spawn.y });
      game["prepareNearby"]();
      await new Promise<void>(done => setImmediate(done));
    };
    await warm("home");
    assert.deepEqual([...portraits], [], "a fresh cottage needs no index or villager portraits");
    game.seen.emberkit = true;
    await warm("home");
    assert.deepEqual([...portraits].sort(), ["pose_folio_dawn", "pose_likeness_dawn"]);
    game.flags.ending = true;
    await warm("home");
    assert.ok(portraits.has("pose_cameos"), "the deferred ending can still name its speaker");
    delete game.flags.ending;
    assert.deepEqual(art.releaseOptional(["pose_cameos"]), ["pose_cameos"]);
    portraits.clear();
    await warm("elderhall");
    assert.ok(portraits.has("pose_cameos"), "the village warms its current speakers");
    game.seen = {};
    const pictures = ["pose_folio_dawn", "pose_likeness_dawn"];
    assert.deepEqual(art.releaseOptional(pictures), pictures);
    portraits.clear();
    await warm("grove");
    assert.deepEqual([...portraits].sort(), pictures, "pact portraits do not require previous discovery");
  });

  test("the cottage warms the first exit before decorations without making it a startup dependency", async t => {
    const game = new ReliquaryGame();
    const observed: string[] = [];
    const cold: AssetPriority[] = [];
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }, priority) => {
      observed.push(key);
      if (key.startsWith("art_elderhall")) {
        cold.push(priority);
        return { reason: "missing" };
      }
      return { image: {} as HTMLImageElement, source: "blob:" + key };
    });
    t.after(() => art.dispose());
    Object.assign(game, { art });
    game.prepareNewGame();
    await new Promise<void>(done => setImmediate(done));
    assert.ok(art.isReady(sceneAssetKeys(MAPS.home!, {})));
    assert.ok(!observed.includes("art_elderhall"), "no village bytes while deciding whether to play");
    const before = observed.length;
    game.startNew();
    assert.equal(observed[before], "art_elderhall", "start the painting in the same event");
    assert.equal(observed.length, before + 2, "stay inside the two speculative slots");
    assert.equal(observed[before + 1], "art_elderhall-layers", "start the buildings together with the ground");
    await new Promise<void>(done => setImmediate(done));
    assert.equal(game.mapId, "home");
    assert.equal(game.mode, "world");
    assert.deepEqual(cold, [AssetPriority.Prefetch, AssetPriority.Prefetch]);
    const goods = observed.indexOf("pose_goods");
    assert.ok(goods > 0);
    for (const name of ["art_elderhall", "art_elderhall-layers"]) {
      assert.ok(observed.includes(name) && observed.indexOf(name) < goods);
      assert.ok(!art.isReady([name]));
    }
    assert.ok(!observed.includes("art_grove"), "no second hop");
    assert.ok(!observed.includes("art_elderhall-lights"), "no night reflections for a morning exit");
    game.worldMinutes = 17 * 60;
    game["prepareNearby"]();
    await new Promise<void>(done => setImmediate(done));
    assert.equal(observed.filter(key => key === "art_elderhall-lights").length, 1);
    assert.equal(game.mode, "world", "a missing lamp cannot block the cottage at dusk");
    assert.equal(game.mapId, "home");
  });

  test("Start keeps both busy cottage slots and warms the exit once they drain", async t => {
    const game = new ReliquaryGame();
    const observed: string[] = [];
    const held: AbortSignal[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }, _, __, signal) => {
      observed.push(key);
      if (key.startsWith("art_home")) {
        held.push(signal);
        await gate;
      }
      return { image: {} as HTMLImageElement, source: "blob:" + key };
    });
    t.after(() => { release(); art.dispose(); });
    Object.assign(game, { art });
    game.prepareNewGame();
    await new Promise<void>(done => setImmediate(done));
    assert.ok(art.isReady(sceneAssetKeys(MAPS.home!, {})));
    assert.equal(held.length, 2);
    const before = observed.length;
    game.startNew();
    await new Promise<void>(done => setImmediate(done));
    assert.equal(game.mode, "world");
    assert.equal(game.mapId, "home");
    assert.equal(observed.length, before, "the two paintings already decoding keep both slots");
    assert.ok(held.every(signal => !signal.aborted));
    release();
    await new Promise<void>(done => setImmediate(done));
    assert.ok(art.isReady(["art_home", "art_home-layers", "art_elderhall", "art_elderhall-layers"]));
    assert.ok(observed.indexOf("art_elderhall-layers") < observed.indexOf("pose_goods"));
  });

  test("late title recovery starts even if both optional paintings have stalled", async t => {
    const game = new ReliquaryGame();
    const pending = new Set<string>();
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({ key }, _, __, signal) => {
      if (key.startsWith("art_")) {
        pending.add(key);
        await new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }));
        return { reason: "cancelled" };
      }
      return { image: {} as HTMLImageElement, source: "blob:" + key };
    });
    t.after(() => art.dispose());
    Object.assign(game, { art });
    game.prepareNewGame();
    await new Promise<void>(done => setImmediate(done));
    assert.deepEqual([...pending].sort(), ["art_home", "art_home-layers"]);
    const retry = game.recoverTitleArtwork();
    await new Promise<void>(done => setImmediate(done));
    assert.ok(art.isReady(["title"]), "the visible retry does not wait for scene decoration");
    assert.equal(await retry, "blob:title");
    assert.equal(art.isReady(["art_home", "art_home-layers"]), false);
  });

  test("Continue warms only the saved painting and still opens if both layers hang", async t => {
    const game = new ReliquaryGame();
    const saved = { ...game.currentSave(), ...MAPS.grove!.spawn, mapId: "grove", worldMinutes: 540 };
    const slotStorage = { getItem: (key: string) => key === SAVE_KEY ? JSON.stringify(saved) : null };
    const pending = new Set<string>();
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({key}, _, __, signal) => {
      if (key.startsWith("art_")) {
        pending.add(key);
        await new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }));
        return { reason: "cancelled" };
      }
      return { image: {} as HTMLImageElement, source: "blob:ready" };
    });
    t.after(() => art.dispose());
    Object.assign(game, { art, slotStorage });
    game.prepareContinue();
    await new Promise<void>(done => setImmediate(done));
    assert.deepEqual([...pending].sort(), ["art_grove", "art_grove-layers"]);
    assert.ok(art.isReady(sceneAssetKeys(MAPS.grove!, {})));
    assert.ok(!art.isReady(sceneEntranceArtKeys(MAPS.grove!)));
    game.continueGame();
    assert.equal(game.mode, "world");
    assert.equal(game.mapId, "grove");
  });

  test("an active doorway keeps its destination layers and can abandon them on cancel", async t => {
    const game = new ReliquaryGame();
    const art = new AssetScheduler(collectGameAssets(), () => {}, async ({key}, _, __, signal) => {
      if (key === "sprite_lantern_skater" || key.startsWith("art_grove")) {
        await new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }));
        return { reason: "cancelled" };
      }
      return { image: {} as HTMLImageElement, source: "blob:ready" };
    });
    t.after(() => art.dispose());
    await art.prepare(sceneAssetKeys(MAPS.home!, {}), AssetPriority.Scene);
    Object.assign(game, { mode: "world", mapId: "home", art });
    const layers = sceneEntranceArtKeys(MAPS.grove!);
    void art.prepare(layers, AssetPriority.Prefetch);
    await new Promise<void>(done => setImmediate(done));
    game["enterWhenReady"](["sprite_lantern_skater"], "Grove", () => assert.fail(), true, layers);
    await new Promise<void>(done => setImmediate(done));
    const phases = () => art.diagnostics(["art_grove", "art_grove-layers"]).map(r => [r.phase, r.attempts]);
    assert.deepEqual(phases(), [["loading", 1], ["loading", 1]]);
    game.cancelSceneTransition();
    assert.deepEqual(phases(), [["queued", 0], ["queued", 0]]);
    assert.equal(game.mapId, "home");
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

test("edge clearance covers both ends of every map, including the autumn borders", () => {
  const game = new ReliquaryGame();
  for (const [mapId, map] of Object.entries(MAPS)) {
    Object.assign(game, { mode: "world", mapId, tx: 4, ty: 1 });
    assert.equal(game["clearEdge"](), "north", mapId);
    game.ty = Math.floor(map.ground.length / 2);
    assert.equal(game["clearEdge"](), undefined, mapId);
    game.ty = map.ground.length - 2;
    assert.equal(game["clearEdge"](), "south", mapId);
    game.mode = "battle";
    assert.equal(game["clearEdge"](), undefined);
  }
});
