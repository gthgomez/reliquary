import assert from "node:assert/strict";
import test from "node:test";
import { ReliquaryGame } from "../engine.ts";
import { MAPS } from "../maps.ts";

type ArrivalGame = Pick<ReliquaryGame, "getSnapshot" | "chronicle" | "currentSave" | "persist"> & {
  applyWarp: (mapId: string, x: number, y: number, direction: 0) => void;
  applySave: (save: ReturnType<ReliquaryGame["currentSave"]>) => void;
};

function gameWithArrival() {
  const game = new ReliquaryGame();
  game.mode = "world";
  game.persist = () => true;
  return game as unknown as ArrivalGame;
}

function enter(game: ArrivalGame, id: string) {
  const { x, y } = MAPS[id].spawn;
  game.applyWarp(id, x, y, 0);
  return game.getSnapshot().locationArrival;
}

test("ordinary arrivals follow committed map changes and skip movement within the same map", () => {
  const game = gameWithArrival();
  assert.equal(game.getSnapshot().locationArrival, undefined);
  const first = enter(game, "wildwood");
  assert.equal(first?.name, "Wildwood");
  assert.equal(first?.discovered, false);
  assert.equal(enter(game, "wildwood"), first);
  assert.ok(enter(game, "ashenbarrow")!.sequence > first!.sequence);
});

test("an authored sanctuary records one discovery and resumes with an ordinary title", () => {
  const game = gameWithArrival();
  assert.equal(enter(game, "cairn_vault")?.discovered, true);
  assert.equal(game.chronicle.counters["discovery:cairn_vault:location"], 1);
  const saved = structuredClone(game.currentSave());
  enter(game, "ashenbarrow");
  assert.equal(enter(game, "cairn_vault")?.discovered, false);
  game.applySave(saved);
  assert.equal(enter(game, "cairn_vault")?.initial, true);
  assert.equal(game.getSnapshot().locationArrival?.discovered, false);
  assert.equal(game.chronicle.counters["discovery:cairn_vault:location"], 1);
});

test("a failed discovery save uses an ordinary arrival title", () => {
  const game = gameWithArrival();
  game.persist = () => false;
  assert.equal(enter(game, "meridian_well")?.discovered, false);
});
