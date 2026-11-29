import assert from "node:assert/strict";
import test from "node:test";
import { ReliquaryGame } from "../engine.ts";
import { MAPS } from "../maps.ts";

type ArrivalGame = Pick<ReliquaryGame, "getSnapshot" | "chronicle" | "currentSave" | "persist"> & {
  applyWarp: (mapId: string, x: number, y: number, direction: 0) => void;
  applySave: (save: ReturnType<ReliquaryGame["currentSave"]>) => void;
};

function gameWithArrival(t: test.TestContext) {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const game = new ReliquaryGame();
  game.mode = "world";
  return { game: game as unknown as ArrivalGame, storage };
}

function enter(game: ArrivalGame, id: string) {
  const { x, y } = MAPS[id].spawn;
  game.applyWarp(id, x, y, 0);
  return game.getSnapshot().locationArrival;
}

test("ordinary arrivals follow committed map changes and skip movement within the same map", (t) => {
  const { game } = gameWithArrival(t);
  assert.equal(game.getSnapshot().locationArrival, undefined);
  const first = enter(game, "wildwood");
  assert.equal(first?.name, "Wildwood");
  assert.equal(first?.discoveryKind, undefined);
  assert.equal(enter(game, "wildwood"), first);
  assert.ok(enter(game, "ashenbarrow")!.sequence > first!.sequence);
});

test("an authored sanctuary records one discovery and resumes with an ordinary title", (t) => {
  const { game } = gameWithArrival(t);
  enter(game, "cairn_vault");
  assert.equal(game.getSnapshot().locationDiscoveries[0]?.discoveryKind, "hidden");
  assert.equal(game.chronicle.counters["discovery:cairn_vault:location"], 1);
  const saved = structuredClone(game.currentSave());
  enter(game, "ashenbarrow");
  enter(game, "cairn_vault");
  assert.equal(game.getSnapshot().locationDiscoveries.filter(({ mapId }) => mapId === "cairn_vault").length, 1);
  game.applySave(saved);
  assert.equal(enter(game, "cairn_vault")?.initial, true);
  assert.equal(game.getSnapshot().locationDiscoveries.length, 0);
  assert.equal(game.chronicle.counters["discovery:cairn_vault:location"], 1);
});

test("save failures defer discovery receipts until a successful retry", (t) => {
  const { game, storage } = gameWithArrival(t);
  const failWrite = t.mock.method(storage, "setItem", () => { throw new Error("Fixture quota exhausted"); });
  enter(game, "meridian_well");
  enter(game, "ashenbarrow");
  assert.equal(game.getSnapshot().saveIssue, "storage");
  assert.deepEqual(game.getSnapshot().locationDiscoveries, []);
  failWrite.mock.restore();
  assert.equal(game.persist(), true);
  assert.deepEqual(game.getSnapshot().locationDiscoveries.map(({ mapId }) => mapId), ["meridian_well", "ashenbarrow"]);
  assert.equal(game.persist(), true);
  assert.equal(game.chronicle.counters["discovery:meridian_well:location"], 1);
  assert.equal(game.getSnapshot().locationDiscoveries.length, 2);
});

test("legacy saves already in a sanctuary keep their historic record intact", (t) => {
  const { game } = gameWithArrival(t);
  const save = game.currentSave();
  game.applySave({ ...save, mapId: "cairn_vault", ...MAPS.cairn_vault.spawn });
  enter(game, "ashenbarrow");
  enter(game, "cairn_vault");
  assert.equal(game.chronicle.counters["discovery:cairn_vault:location"], undefined);
  assert.equal(game.getSnapshot().locationDiscoveries.some(({ mapId }) => mapId === "cairn_vault"), false);
});

test("authored settlement and route arrivals are visits, and regions are discoveries", (t) => {
  const { game } = gameWithArrival(t);
  enter(game, "home");
  for (const id of ["elderhall", "briar_road", "ashenbarrow"]) enter(game, id);
  assert.deepEqual(game.getSnapshot().locationDiscoveries.map(({ discoveryKind }) => discoveryKind), ["settlement", "route", "region"]);
  assert.deepEqual(game.chronicle.counters, {
    "discovery:elderhall:first-visit": 1,
    "discovery:briar_road:first-visit": 1,
    "discovery:ashenbarrow:location": 1,
  });
});
