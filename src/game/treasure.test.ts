import assert from "node:assert/strict";
import { test } from "node:test";
import { ReliquaryGame, TILE } from "./engine.ts";
import { ITEMS, makeBeast } from "./content.ts";
import { MAPS } from "./maps.ts";
import { CHEST_LOOT } from "./world/interactions.ts";
import { DIRS, isOccupied } from "./world/movement.ts";
import { parseSave, serializeSave } from "./save.ts";
import type { Dir } from "./types.ts";
import { paintReward } from "./render/treasure.ts";

function approach(id: string) {
  const map = Object.values(MAPS).find(m => m.objects.some(o => o.interact === id))!;
  const o = map.objects.find(obj => obj.interact === id)!;
  const game = new ReliquaryGame();
  game.mode = "world";
  game.mapId = map.id;
  game.party = [makeBeast("emberkit", 6)];
  game.flags.starter = true;
  for (const dir of [3, 2, 1, 0] as Dir[]) {
    const x = o.x - DIRS[dir].x, y = o.y - DIRS[dir].y;
    if (isOccupied(map, game.flags, x, y)) continue;
    game.tx = x;
    game.ty = y;
    game.px = x * TILE;
    game.py = y * TILE;
    game.dir = dir;
    game["emit"]();
    const target = game.getSnapshot().interaction;
    if (target?.label === "Open chest") return { game, key: target.key };
  }
  throw new Error("No approach to " + id);
}

for (const [id, loot] of Object.entries(CHEST_LOOT)) {
  test(`${id} awards the pictured stack once, even on fast close and reload`, () => {
    const { game, key } = approach(id);
    const before = game.inventory[loot.item] ?? 0;
    game.activateWorldInteraction(key);
    const dialog = game.getSnapshot().dialog;
    assert.deepEqual(dialog?.treasure, loot);
    assert.ok(dialog?.text.includes(ITEMS[loot.item]!.name));
    assert.ok(dialog.text.includes("×" + loot.count));
    game.activateWorldInteraction(key);
    const raw = serializeSave(game.currentSave());
    assert.ok(raw);
    game.confirm();
    game.activateWorldInteraction(key);
    assert.equal(game.inventory[loot.item], before + loot.count);
    const restored = parseSave(raw);
    assert.ok(restored);
    const next = new ReliquaryGame();
    next["applySave"](restored, raw);
    next.activateWorldInteraction(key);
    assert.equal(next.flags[id], true);
    assert.equal(next.inventory[loot.item], before + loot.count);
    assert.equal(next.getSnapshot().dialog, null);
  });
}

test("full pack leaves the chest available and never promises a partial stack", () => {
  const { game, key } = approach("chest_wood");
  game.inventory.greater_tonic = Number.MAX_SAFE_INTEGER - 1;
  game.activateWorldInteraction(key);
  assert.ok(!game.flags.chest_wood);
  assert.equal(game.inventory.greater_tonic, Number.MAX_SAFE_INTEGER - 1);
  assert.equal(game.getSnapshot().dialog?.treasure, undefined);
  game.confirm();
  game.inventory.greater_tonic = 0;
  game.activateWorldInteraction(key);
  assert.equal(game.inventory.greater_tonic, 2);
});

test("each loot type has distinct art inside the icon frame", () => {
  const pictures = new Set<string>();
  for (const item of new Set(Object.values(CHEST_LOOT).map(loot => loot.item))) {
    const pixels: string[] = [];
    const pen = { fillStyle: "", fillRect(x: number, y: number) {
      assert.ok(x >= 0 && y >= 0 && x < 16 && y < 16);
      pixels.push([x, y, pen.fillStyle].join(","));
    } };
    paintReward(pen as unknown as CanvasRenderingContext2D, item);
    assert.ok(pixels.length > 40);
    assert.ok(!pictures.has(pixels.join("|")));
    pictures.add(pixels.join("|"));
  }
});
