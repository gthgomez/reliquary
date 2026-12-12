import assert from "node:assert/strict";
import { test } from "node:test";
import { ReliquaryGame, TILE, VIEW_H_PORT, VIEW_W_PORT } from "./engine.ts";
import { adjustCamYForHudInset } from "./render/world-camera-safe.ts";
import { isElderhallCandidateBuild } from "./build-flags.ts";

// The painted village and grove share eleven columns. Revision 2 keeps
// its original ten-column phone camera and padding around small maps.
const painted = isElderhallCandidateBuild();
const gateWidth = painted ? 352 : 320;
const villageFrame = painted ? [352, 576, 390, 638] : [320, 576, 390, 702];

function gameWithCanvas() {
  const game = new ReliquaryGame();
  const canvas = { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement;
  game.canvas = canvas;
  game.mode = "world";
  return { game, canvas };
}

test("portrait exploration uses phone width and respects the reserved control strip", () => {
  const { game, canvas } = gameWithCanvas();
  // The caller has already removed the control strip and safe-area padding.
  game.layout(390, 708, true);
  assert.deepEqual([canvas.width, canvas.height, game.cssW, game.cssH], villageFrame);
  assert.equal(game.viewH, 18, "Elderhall must not expose area below the 18-tile map");

  game.layout(390, 548, true);
  assert.equal(canvas.width, gateWidth);
  assert.equal(canvas.height, painted ? 494 : 449);
  assert.equal(game.cssW, 390);
  assert.ok(game.cssH <= 548 && game.cssH >= 546);
  assert.ok(Math.abs(game.cssW / canvas.width - game.cssH / canvas.height) < 0.004, "art is uniformly scaled");
});

test("short maps, large maps, resizes and save state retain safe bounds", () => {
  const { game, canvas } = gameWithCanvas();
  const originalSave = game.currentSave();
  let notifications = 0;
  game.subscribe(() => { notifications += 1; });
  game.layout(390, 708, true);
  game.layout(390, 708, true);
  assert.equal(notifications, 1, "unchanged ResizeObserver measurements do not emit again");
  assert.deepEqual(game.currentSave(), originalSave, "camera dimensions do not alter save data");

  game.mapId = "home"; // 9 tiles high: do not make its existing empty area larger.
  game.layout(390, 708, true);
  assert.deepEqual([canvas.width, canvas.height, game.cssW, game.cssH],
    painted ? [320, 288, 390, 351] : [320, 512, 390, 624]);
  game.layout(390, 548, true);
  assert.equal(canvas.height, painted ? 288 : 449, "the painted interior stops at its last row");
  assert.equal(game.cssW, 390, "short phones still use the available width in interiors");

  game.mapId = "briar_road"; // A taller map may use more of a very tall screen, with a cap.
  game.layout(390, 1100, true);
  assert.equal(canvas.height, 20 * TILE);
  assert.ok(game.cssH <= 1100);
});

test("the portrait cottage frame shows the whole room without canvas padding", () => {
  const { game, canvas } = gameWithCanvas();
  game.mapId = "home";
  const save = game.currentSave();

  game.layout(390, 520, true, true);
  assert.deepEqual([canvas.width, canvas.height, game.cssW, game.cssH], [352, 288, 390, 319]);
  game.layout(320, 190, true, true);
  assert.deepEqual([canvas.width, canvas.height, game.cssW, game.cssH], [352, 288, 232, 190]);
  assert.deepEqual(game.currentSave(), save);
});

test("the tall portrait Grove ends at the map edge at the Elderhall tile scale", () => {
  const { game, canvas } = gameWithCanvas();
  game.layout(390, 712, true);
  const worldWidth = canvas.width;
  const cssWidth = game.cssW;

  game.mapId = "grove";
  game.layout(390, 712, true);
  assert.equal(canvas.width, worldWidth);
  assert.equal(game.cssW, cssWidth);
  assert.equal(canvas.height, 14 * TILE);
  assert.equal(game.cssH, painted ? 496 : 546);

  game.dialog = { speaker: "", pages: [""], index: 0, npcId: null, portraitKey: null };
  game.layout(390, 756, true);
  assert.equal(game.cssH, painted ? 496 : 546, "a dialogue can use available shell space while the world frame holds still");
});

test("exploration, menu and dialogue keep their camera sizes; battles get a fitted stage", () => {
  const { game, canvas } = gameWithCanvas();
  game.mode = "title";
  game.layout(390, 708, true);
  assert.deepEqual([canvas.width, canvas.height], [VIEW_W_PORT * TILE, VIEW_H_PORT * TILE], "title");
  // Battles own an integer grid fitted to the phone stage so status cards, two
  // creatures and the 2x3 command grid all fit above the dock.
  game.mode = "battle";
  game.layout(390, 708, true);
  assert.deepEqual([canvas.width, canvas.height], [352, 640], "battle portrait stage");
  assert.ok(game.cssW <= 390 && game.cssH <= 708, "battle portrait fills the phone without overflow");
  game.mode = "world";
  game.menu = "root";
  game.layout(390, 708, true);
  assert.deepEqual([canvas.width, canvas.height], [gateWidth, VIEW_H_PORT * TILE], "menu");
  game.menu = null;
  game.dialog = { speaker: "", pages: [""], index: 0, npcId: null, portraitKey: null };
  game.layout(390, 708, true);
  assert.deepEqual(
    [canvas.width, canvas.height, game.cssW, game.cssH],
    villageFrame,
    "dialogue keeps the exploration view",
  );
  game.dialog = null;
  // Landscape can leave a tall content box after side-control padding; it must not use adaptive portrait mode.
  game.layout(304, 320, false);
  assert.deepEqual([canvas.width, canvas.height, game.cssW, game.cssH], painted ? [352, 512, 220, 320] : [320, 512, 200, 320]);
  game.layout(844, 390, false);
  assert.deepEqual([canvas.width, canvas.height], [384, 288]);
});

test("the expanded Elderhall view still clears the HUD and contains the player at map edges", () => {
  const { game } = gameWithCanvas();
  game.layout(390, 708, true);
  const canvasHeight = game.ch();
  const hudInset = 123; // About 150 CSS px at this scale, including a visible toast.
  for (let tileY = 0; tileY < 18; tileY += 1) {
    const py = tileY * TILE;
    const camY = Math.max(0, Math.min(py - (game.viewH / 2 - 0.5) * TILE, 18 * TILE - canvasHeight));
    const headY = py - TILE * 0.5 - camY;
    const state = { relief: 0, contentPanY: 0 };
    let result = adjustCamYForHudInset(camY, headY, hudInset, state);
    for (let i = 0; i < 160; i += 1) result = adjustCamYForHudInset(camY, headY, hudInset, state);
    const feetY = py + TILE - result.camY + result.contentPanY;
    assert.ok(result.effectiveHeadCanvasY >= hudInset + 3, `row ${tileY} clears the HUD once the camera settles`);
    assert.ok(feetY <= canvasHeight + 0.1, `row ${tileY} stays above controls`);
  }
});
