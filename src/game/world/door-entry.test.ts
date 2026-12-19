import assert from "node:assert/strict";
import { test } from "node:test";
import { bootWithTestArtwork } from "../test-artwork.ts";
import { ReliquaryGame, TILE } from "../engine.ts";
import { makeBeast } from "../content.ts";
import { MAPS } from "../maps.ts";
import { ELDERHALL_WORLD_REVISION } from "../build-flags.ts";
import { isOccupied } from "./movement.ts";
import { starterPactFlag } from "./object-state.ts";

async function withGame(run: (game: ReliquaryGame, frame: (ts: number) => void) => void) {
  const globals = globalThis as Record<string, unknown>;
  const names = ["window", "document", "requestAnimationFrame", "cancelAnimationFrame", "HTMLElement"];
  const previous = names.map((name) => [name, globals[name]] as const);
  let rafCallback: (ts: number) => void = () => {};
  globals.window = { addEventListener() {}, removeEventListener() {} };
  globals.document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
  globals.HTMLElement = class {};
  globals.requestAnimationFrame = (fn: (ts: number) => void) => {
    rafCallback = fn;
    return 1;
  };
  globals.cancelAnimationFrame = () => {};
  const game = new ReliquaryGame({ random: () => 0.5 });
  try {
    await bootWithTestArtwork(game, { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement);
    run(game, (ts) => rafCallback(ts));
  } finally {
    game.destroy();
    for (const [name, value] of previous) {
      if (value === undefined) delete globals[name];
      else globals[name] = value;
    }
  }
}

function stand(game: ReliquaryGame, mapId: string, x: number, y: number) {
  game.mode = "world";
  game.dialog = null;
  game.menu = null;
  game.moving = false;
  game.mapId = mapId;
  game.tx = x;
  game.ty = y;
  game.px = x * TILE;
  game.py = y * TILE;
  game.dir = 3;
}

test("a quick keyboard tap between frames takes one step and opening the Lantern cancels a pending tap", async () => {
  await withGame((game, frame) => {
    stand(game, "home", 5, 6);
    const input = game as unknown as { onKeyDown(event: KeyboardEvent): void; onKeyUp(event: KeyboardEvent): void };
    const down = { code: "ArrowDown", preventDefault() {} } as KeyboardEvent;
    input.onKeyDown(down);
    input.onKeyUp(down);
    for (let ts = 16; ts <= 448; ts += 16) frame(ts);
    assert.deepEqual([game.tx, game.ty], [5, 7]);
    const up = { code: "ArrowUp", preventDefault() {} } as KeyboardEvent;
    input.onKeyDown(up);
    input.onKeyUp(up);
    game.toggleMenu();
    frame(464);
    game.toggleMenu();
    for (let ts = 480; ts <= 912; ts += 16) frame(ts);
    assert.deepEqual([game.tx, game.ty], [5, 7]);
  });
});

test("known painted door tiles enter, and the neighboring side tiles do not", async () => {
  await withGame((game, frame) => {
    let ts = 16;
    const centerX = ELDERHALL_WORLD_REVISION === 5;
    const doors = [
      ["h_home", "elderhall", centerX ? 5 : 4, 14, "home"],
      ["h_guild", "elderhall", centerX ? 5 : 4, 8, "guild_in"],
      ["h_inn", "elderhall", 16, 4, "inn_in"],
      ["h_shop", "elderhall", centerX ? 17 : 16, 8, "shop_in"],
      ["k_inn", "thornkeep", 4, 4, "keep_inn"],
      ["k_hall", "thornkeep", 14, 4, "warden_hall"],
      ["k_shop", "thornkeep", 14, 9, "keep_shop"],
    ] as const;
    for (const [id, mapId, doorX, doorY, destination] of doors) {
      const map = Object.values(MAPS).find((entry) => entry.objects.some((object) => object.id === id));
      assert.ok(map, id);
      assert.equal(map.id, mapId);
      const house = map.objects.find((object) => object.id === id)!;
      assert.ok(house.autoEnter && house.interact);
      stand(game, map.id, doorX, doorY + 1);
      game.setKeys(["KeyW"]);
      frame(ts);
      ts += 16;
      assert.equal(game.mapId, destination, `${id} door`);
      game.setKeys([]);
      frame(ts);
      ts += 16;
    }

    const home = MAPS.elderhall.objects.find((object) => object.id === "h_home")!;
    const doorX = centerX ? 5 : 4;
    for (const x of [doorX - 1, doorX + 1]) {
      stand(game, "elderhall", x, 15);
      game.setKeys(["KeyW"]);
      frame(ts);
      ts += 16;
      assert.equal(game.mapId, "elderhall", `approaching side tile ${x} does not enter`);
      assert.equal(game.dialog, null);
    }
    assert.equal(home.interactZone?.x, centerX ? 1 : 0, "house targeting follows this world revision");
  });
});

test("a released tap in Thornkeep cannot immediately leave Ashenbarrow after confirming its doorway", async () => {
  await withGame((game, frame) => {
    stand(game, "thornkeep", 4, 8);
    const input = game as unknown as { onKeyDown(event: KeyboardEvent): void; onKeyUp(event: KeyboardEvent): void };
    const up = { code: "ArrowUp", preventDefault() {} } as KeyboardEvent;
    input.onKeyDown(up);
    input.onKeyUp(up);
    game.confirm();
    assert.equal(game.mapId, "ashenbarrow");
    frame(16);
    assert.equal(game.mapId, "ashenbarrow");
    assert.deepEqual([game.tx, game.ty], [9, 2]);
  });
});

test("a doorway warp ignores auto-entry until the movement key is released, and confirm still enters", async () => {
  await withGame((game, frame) => {
    const x = ELDERHALL_WORLD_REVISION === 5 ? 5 : 4;
    const y = 15;
    stand(game, "elderhall", x, y);
    game.setKeys(["KeyW"]);
    frame(16);
    assert.equal(game.mapId, "home");

    stand(game, "elderhall", x, y);
    game.setKeys(["KeyW"]);
    frame(32);
    assert.equal(game.mapId, "elderhall", "held Up does not immediately re-enter");

    game.confirm();
    assert.equal(game.mapId, "home", "confirm still enters while auto-entry is latched");

    stand(game, "elderhall", x, y);
    game.setKeys([]);
    frame(48);
    game.setKeys(["KeyW"]);
    frame(64);
    assert.equal(game.mapId, "home", "Up enters again after release");
  });
});

test("Elderhall inn rejects side entry in the candidate while preserving revision-2 behavior", async () => {
  const candidate = ELDERHALL_WORLD_REVISION === 5;
  assert.equal(isOccupied(MAPS.elderhall, {}, 15, 4), false, "the west approach is walkable");

  await withGame((game, frame) => {
    stand(game, "elderhall", 15, 4);
    game.setKeys(["KeyD"]);
    frame(16);
    assert.equal(game.mapId, candidate ? "elderhall" : "inn_in", "movement from west follows this revision's door contract");
  });

  await withGame((game) => {
    stand(game, "elderhall", 15, 4);
    game.dir = 2;
    game.confirm();
    assert.equal(game.mapId, candidate ? "elderhall" : "inn_in", "confirm from west follows this revision's door contract");

    stand(game, "elderhall", 16, 5);
    game.dir = 3;
    game.confirm();
    assert.equal(game.mapId, "inn_in", "confirm from the south still enters the inn");
  });
});

test("walking into a sign or the cellar hatch does not warp", async () => {
  await withGame((game, frame) => {
    stand(game, "elderhall", 2, 9);
    game.setKeys(["KeyW"]);
    frame(16);
    assert.equal(game.mapId, "elderhall");
    assert.equal(game.ty, 9);
    assert.equal(game.dialog, null, "a sign still needs confirm");

    stand(game, "shop_in", 8, 7);
    game.setKeys(["KeyW"]);
    frame(32);
    assert.equal(game.mapId, "shop_in");
    assert.equal(game.ty, 7, "the cellar hatch still needs confirm");
    assert.equal(game.dialog, null);
  });
});

test("starting forward movement clears a stationary interaction hint immediately", async () => {
  await withGame((game, frame) => {
    const sign = MAPS.elderhall.objects.find((object) => object.id === "sign_w")!;
    const wasSolid = sign.solid;
    try {
      sign.solid = false;
      game.mode = "world";
      window.__controlsTest?.warp?.("elderhall", 2, 7);
      frame(16);
      assert.equal(isOccupied(MAPS.elderhall, {}, 2, 8), false, "the test sign tile is walkable");
      assert.equal(game.getSnapshot().interaction?.label, "Read sign",
        "settling beside the sign publishes its genuine contextual hint");
      const signAction = game.getSnapshot().interaction!;
      game.setKeys(["KeyS"]);
      frame(32);
      assert.equal(game.moving, true);
      assert.equal(game.getSnapshot().interaction, null);
      game.activateWorldInteraction(signAction.key);
      assert.equal(game.getSnapshot().dialog, null, "a queued tap after movement cannot open the old sign");
    } finally {
      sign.solid = wasSolid;
    }
  });
});

test("legacy starter saves hide absent creatures while new pacts allow observation", async () => {
  await withGame((game, frame) => {
    game.flags.starter = true;
    game.party = [makeBeast("emberkit", 5, { random: () => 0.5 })];
    game.mode = "world";
    assert.equal(isOccupied(MAPS.grove, game.flags, 4, 7), false, "the tile south of the starter is walkable");
    window.__controlsTest?.warp?.("grove", 4, 8);
    game.setKeys(["KeyW"]);
    frame(16);
    game.setKeys([]);
    for (const ts of [32, 64, 96, 128, 160, 192, 224]) frame(ts);
    assert.equal(game.mapId, "grove");
    assert.deepEqual({ x: game.tx, y: game.ty }, { x: 4, y: 7 }, "the northbound step settles south of the starter");
    assert.equal(game.moving, false, "the player is settled after releasing movement");
    assert.equal(game.dir, 3, "the player is still facing the completed starter object");
    assert.equal(game.getSnapshot().interaction, null, "completed starter objects are not advertised");
    game.confirm();
    assert.equal(game.getSnapshot().dialog, null, "an invisible starter cannot open a dialogue");

    game.party = [makeBeast("mirewhelp", 5, { random: () => 0.5 })];
    game.flags[starterPactFlag("mirewhelp")] = true;
    game.setKeys(["KeyW"]);
    frame(256);
    game.setKeys([]);
    assert.equal(game.getSnapshot().interaction?.label, "Observe Emberkit");
    game.confirm();
    assert.match(game.getSnapshot().dialog?.text ?? "", /pact is already spoken/i,
      "the still-present companion has an observation response");
  });
});

test("leaving each interior returns to its revision's painted door approach", async () => {
  await withGame((game, frame) => {
    const centerX = ELDERHALL_WORLD_REVISION === 5;
    for (const [mapId, insideX, insideY, x, y] of [["home", 5, 7, centerX ? 5 : 4, 15],
      ["guild_in", 6, 9, centerX ? 5 : 4, 9], ["shop_in", 5, 7, centerX ? 17 : 16, 9],
      ["inn_in", 6, 8, 16, 5]] as const) {
      stand(game, mapId, insideX, insideY);
      game.dir = 0;
      game.setKeys(["KeyS"]);
      frame(16);
      assert.equal(game.mapId, "elderhall", `${mapId} returns outside`);
      assert.deepEqual({ x: game.tx, y: game.ty }, { x, y }, `${mapId} lands at its doorway approach`);
      game.setKeys([]);
      frame(32);
    }
  });
});

test("each 160 ms step holds one lead foot through midpoint and alternates only on landing", async () => {
  await withGame((game, frame) => {
    stand(game, "home", 4, 6);
    let ts = 16;
    const step = (key: string, x: number, y: number, lead: number) => {
      const startX = game.px, startY = game.py;
      game.setKeys([key]);
      frame(ts);
      game.setKeys([]);
      assert.equal(game.walkFrame, 0);
      for (const offset of [20, 40, 60, 80, 100, 120, 140, 160]) {
        frame(ts + offset);
        assert.equal(game.walkFrame, offset >= 40 && offset < 120 ? lead : 0, key + " at " + offset);
        const expected = [1, 1, 2, 2, 3, 3, 4, 4][offset / 20 - 1]!;
        assert.equal(game.walkPhase, (expected + (lead === 1 ? 0 : 4)) % 8);
        assert.equal(game.px, startX + (x * TILE - startX) * offset / 160);
        assert.equal(game.py, startY + (y * TILE - startY) * offset / 160);
        assert.equal(game.moving, offset < 160);
      }
      assert.deepEqual([game.tx, game.ty], [x, y]);
      ts += 176;
    };
    step("KeyD", 5, 6, 1);
    step("KeyD", 6, 6, 3);
    step("KeyS", 6, 7, 1);
    game.setKeys(["KeyS"]); // Solid south wall. No phantom foot change.
    frame(ts);
    assert.equal(game.moving, false);
    assert.equal(game.walkFrame, 0);
    ts += 16;
    step("KeyA", 5, 7, 3);
    step("KeyW", 5, 6, 1);
  });
});
