import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBeast } from "../content.ts";
import { ReliquaryGame } from "../engine.ts";
import { MAPS } from "../maps.ts";
import { makeElderhallCandidate } from "../maps/elderhall-candidate.ts";
import { parseSave, serializeSave } from "../save.ts";
import { applyEvolution } from "../systems/progression.ts";
import {
  acornGame, campActions, campObservation, chooseWalker, groveGreeting, natureOf,
  observePactStep, pactEvolutionLine, shareCamp, sharedMemories, walkingPartner,
} from "./pact-companion.ts";

const companion = (id: string) => makeBeast(id, 14, { random: () => .5 });

test("selection never reorders battle leads, can be hidden and survives fainting and storage", () => {
  const a = companion("emberkit"), b = companion("mirewhelp");
  const team = [a, b];
  const flags: Record<string, boolean> = { starter: true };
  assert.equal(walkingPartner([], flags), undefined);
  assert.equal(walkingPartner(team, flags), a);
  assert.equal(chooseWalker(team, flags, b.uid), true);
  assert.equal(walkingPartner(team, flags), b);
  assert.equal(walkingPartner([a], flags), a);
  assert.equal(walkingPartner(team, flags), b);
  b.hp = 0;
  assert.equal(walkingPartner(team, flags), a);
  assert.equal(chooseWalker(team, flags, b.uid), false);
  b.hp = 1;
  assert.equal(walkingPartner(team, flags), b);
  assert.equal(chooseWalker(team, flags, null), true);
  assert.equal(walkingPartner(team, flags), undefined);
  assert.equal(chooseWalker(team, flags, a.uid), true);
  assert.equal(walkingPartner([b, a], flags), a);
  assert.deepEqual(team, [a, b]);
  assert.equal(flags.starter, true);
  assert.equal(Object.keys(flags).length, 2);
});

test("all three starter responses differ and care awards only four lifetime points per UID", () => {
  const responses = new Set<string>();
  for (const species of ["emberkit", "mirewhelp", "briarling"]) {
    const b = companion(species);
    const other = companion(species);
    const team = [b, other];
    const flags: Record<string, boolean> = {};
    const initial = structuredClone(b);
    responses.add(shareCamp(team, flags, b.uid, "pet")!.line);
    for (const action of campActions) {
      shareCamp(team, flags, b.uid, action);
      assert.equal(shareCamp(team, flags, b.uid, action)!.gain, 0);
    }
    assert.deepEqual(b, { ...initial, bond: (initial.bond ?? 0) + 4 });
    assert.equal(sharedMemories(b, flags).length, 4);
    assert.equal(sharedMemories(other, flags).length, 0);
    assert.equal(shareCamp(team, flags, "absent", "pet"), undefined);
    other.hp = 0;
    assert.equal(shareCamp(team, flags, other.uid, "play"), undefined);
    assert.equal(Object.keys(flags).length, 4);
  }
  assert.equal(responses.size, 3);
});

test("saved memories, names and travel selection survive a real save round trip and evolution", () => {
  const g = new ReliquaryGame({ random: () => .5 });
  const b = companion("emberkit");
  g.party = [companion("galeskip"), b];
  g.flags = { starter: true, ["first_pact_uid:" + b.uid]: true };
  assert.equal(chooseWalker(g.party, g.flags, b.uid), true);
  shareCamp(g.party, g.flags, b.uid, "play");
  b.nickname = "Coal";
  b.nicknameCustomized = true;
  assert.match(pactEvolutionLine(g.flags, b.uid), /acorn/);
  const growth = applyEvolution(b, "pyrefox");
  assert.ok(growth);
  b.evolutionHistory = [growth.fromSpeciesId];
  const raw = serializeSave(g.currentSave());
  assert.ok(raw);
  const restored = parseSave(raw);
  assert.ok(restored);
  const evolved = walkingPartner(restored.party, restored.flags)!;
  assert.equal(evolved.nickname, "Coal");
  assert.equal(evolved.uid, b.uid);
  assert.equal(evolved.speciesId, "pyrefox");
  assert.match(sharedMemories(evolved, restored.flags).join(" "), /Emberkit/);
  assert.equal(shareCamp(restored.party, restored.flags, b.uid, "play")!.fresh, false);
  assert.match(groveGreeting("briarling", restored.party, [], restored.flags), /Coal/);
  assert.match(groveGreeting("mirewhelp", [], restored.party, restored.flags), /Coal’s stone/);
  assert.doesNotMatch(groveGreeting("mirewhelp", [], restored.party, {}), /Coal/);
});

test("world memories require actual travel, use the current well and bridge and never grow on repeat", () => {
  const a = companion("emberkit");
  const flags: Record<string, boolean> = {};
  const observe = (map: typeof MAPS[string], x: number, y: number) => observePactStep([a], flags, map, 720, x, y);
  observe(MAPS.grove, 6, 10);
  observe(MAPS.mirefen, 2, 7);
  assert.equal(sharedMemories(a, flags).length, 0);
  const elderhall = makeElderhallCandidate(MAPS.elderhall);
  observe(elderhall, 9, 10);
  assert.equal(sharedMemories(a, flags).length, 0);
  observe(elderhall, 14, 9);
  assert.match(sharedMemories(a, flags)[0]!, /well/);
  observe(MAPS.mirefen, 9, 7);
  observe(MAPS.briar_road, 10, 12);
  observe(MAPS.grove, 6, 10);
  observePactStep([a], flags, MAPS.elderhall, 1200, 9, 10);
  assert.equal(sharedMemories(a, flags).length, 5);
  for (let n = 0; n < 100; n++) observe(MAPS.grove, 6, 10);
  assert.equal(sharedMemories(a, flags).length, 5);
  chooseWalker([a], flags, null);
  flags.trial = true;
  observe(MAPS.thornkeep, 10, 10);
  assert.equal(sharedMemories(a, flags).length, 5);
});

test("rescue, trial and evolution references belong to their actual companions", () => {
  const a = companion("mirewhelp"), b = companion("mirewhelp");
  const flags = { trial: true, ["road_rescue_UID:" + b.uid]: true, ["first_pact_uid:" + a.uid]: true };
  assert.match(pactEvolutionLine(flags, b.uid), /moth/);
  assert.doesNotMatch(pactEvolutionLine(flags, a.uid), /moth/);
  assert.match(campObservation(b, "briar_road", flags, 480), /cart/);
  assert.match(sharedMemories(b, flags).join(" "), /Mothwisp/);
  assert.match(groveGreeting("briarling", [a, b], [], flags), /Thorn Mark/);
  assert.doesNotMatch(groveGreeting("briarling", [a, b], [], {}), /Thorn Mark/);
  assert.match(campObservation(a, "mirefen", {}, 720), /water/);
  assert.match(campObservation(companion("emberkit"), "home", {}, 730), /hearth/);
  assert.match(campObservation(companion("briarling"), "wildwood", {}, 720), /grass/);
});

test("every temperament has a distinct play response and solvable, untimed acorn rounds", () => {
  const reactions = new Set<string>();
  for (const temperament of ["fierce", "warding", "keen", "sage", "stalwart", "lucid", "wild", "calm"] as const) {
    const beast = makeBeast("emberkit", 5, { random: () => .5, temperament });
    reactions.add(natureOf(beast).play);
    assert.equal(new Set([0, 1, 2].map(n => acornGame(beast, n).answer)).size, 3);
    for (const n of [0, 1, 2]) {
      const { answer, clue } = acornGame(beast, n);
      assert.match(clue, { Leaf: /stem/, Boot: /laces/, Cup: /tin/ }[answer]);
    }
  }
  assert.equal(reactions.size, 8);
});

test("recovery, night watch, trial and deeds give accurate advice and memories", () => {
  const b = companion("emberkit");
  const flags: Record<string, boolean> = {};
  assert.match(campObservation(b, "thornkeep", flags, 720), /yard/);
  assert.match(campObservation(b, "elderhall", flags, 1200), /stars/);
  observePactStep([b], flags, MAPS.thornkeep, 720, 10, 10);
  assert.equal(sharedMemories(b, flags).length, 0);
  flags.trial = true;
  observePactStep([b], flags, MAPS.thornkeep, 720, 10, 10);
  b.deeds = 1;
  assert.match(sharedMemories(b, flags).join(" "), /Thornkeep.*first battle deed/);
  b.deeds = 4;
  assert.match(sharedMemories(b, flags).join(" "), /4 deeds/);
  const first = shareCamp([b], flags, b.uid, "feed")!;
  assert.notEqual(shareCamp([b], flags, b.uid, "feed")!.line, first.line);
  b.hp = 0;
  assert.match(campObservation(b, "thornkeep", flags, 720), /shrine.*Phoenix Ash/);
  for (const activity of campActions) assert.equal(shareCamp([b], flags, b.uid, activity), undefined);
  assert.equal(b.bond, 1);
});
