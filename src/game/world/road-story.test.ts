import assert from "node:assert/strict";
import test from "node:test";
import { makeBeast } from "../content.ts";
import { ReliquaryGame, TILE } from "../engine.ts";
import { MAPS } from "../maps.ts";
import { parseSave, SAVE_KEY, type SaveStorage } from "../save.ts";
import { currentObjective, objectiveHint, objectivePreview } from "../systems/objective.ts";
import type { Dir } from "../types.ts";
import { withBriarHabitats } from "./briar-habitats.ts";
import { withElderhallRevisited } from "./elderhall-revisited.ts";
import { encounterAt } from "./encounters.ts";
import { selectInteractionTarget } from "./interaction.ts";
import { NPC_DIALOGS, validateInteractions } from "./interactions.ts";
import { isOccupied } from "./movement.ts";
import { isNpcPresent } from "./npc-presence.ts";
import { chooseWalker } from "./pact-companion.ts";
import { reachableTiles } from "./reachability.ts";
import { offerRoadStory, pactGesture, roadAction, roadHelper } from "./road-story.ts";
import { rainfall } from "./world-time.ts";
import { paintRoadLife } from "../render/road-life.ts";

const beast = (id: string) => makeBeast(id, 5, { random: () => .5 });

function chapter(id = "emberkit", random = () => .5) {
  const values = new Map<string, string>();
  const slotStorage: SaveStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
  const game = new ReliquaryGame({ random });
  Object.assign(game, {
    mode: "world", lifecycle: "booted", slotStorage, primaryRaw: null, flags: { starter: true },
    party: [beast(id)], worldMinutes: 520,
  });
  const stand = (mapId: string, x: number, y: number, dir: Dir) => {
    Object.assign(game, { mapId, tx: x, ty: y, px: x * TILE, py: y * TILE, dir, dialog: null });
  };
  stand("briar_road", 14, 11, 2);
  return { game, stand, raw: () => values.get(SAVE_KEY), saved: () => parseSave(values.get(SAVE_KEY) ?? "") };
}

test("a night encounter in Elderhall preserves the first Briar battle through a reload", () => {
  const town = chapter("emberkit", () => 0);
  town.game.flags.briar_introduction = true;
  town.game.worldMinutes = 1200;
  town.stand("elderhall", 19, 14, 3);
  town.game["afterStep"]();
  assert.equal(town.game.battle?.foes[0]?.speciesId, "mothwisp");
  assert.equal(town.saved()?.flags.briar_introduction, true);

  const road = chapter("emberkit", () => 0);
  assert.ok(road.game.importGame(town.raw()!));
  road.stand("briar_road", 4, 2, 3);
  road.game["afterStep"]();
  assert.equal(road.game.battle?.foes[0]?.level, 2);
  const next = chapter("emberkit", () => 0);
  assert.ok(next.game.importGame(road.raw()!));
  next.game["afterStep"]();
  assert.equal(next.game.battle?.foes[0]?.level, 3);
});

test("Quiet Bell protects exactly 100 steps across a save and never carries over to a different journey", () => {
  const first = chapter("mirewhelp", () => 0);
  first.stand("briar_road", 4, 2, 3);
  first.game.inventory = { quiet_bell: 1 };
  first.game.menu = "items";
  first.game.menuConfirm();
  first.game.menu = null;
  for (let i = 0; i < 17; i++) first.game["afterStep"]();
  assert.ok(first.game.persist());
  const reloaded = chapter("mirewhelp", () => 0);
  assert.ok(reloaded.game.importGame(first.raw()!));
  assert.equal(reloaded.game.inventory.quiet_bell, 0);
  assert.equal(reloaded.game.quietBell, 83);
  for (let i = 0; i < 83; i++) reloaded.game["afterStep"]();
  assert.equal(reloaded.game.battle, null);
  assert.ok(reloaded.game.persist());
  assert.ok(first.game.importGame(reloaded.raw()!));
  assert.equal(first.game.quietBell, 0);
  first.game["afterStep"]();
  assert.ok(first.game.battle);
});

test("cottage letter works without the pact and never changes approved data, chair or doorway", () => {
  const before = JSON.stringify(MAPS.home);
  const room = withElderhallRevisited(MAPS.home);
  assert.equal(withElderhallRevisited(MAPS.home), room);
  assert.equal(selectInteractionTarget([], room.objects, 5, 3, 3)?.kind, "object");
  const { game, stand, saved } = chapter();
  game.flags = {};
  game.party = [];
  stand("home", 5, 4, 3);
  game.playerName = "Fern";
  game.confirm();
  assert.match(game.dialog!.pages[0]!, /^Fern,/);
  assert.equal(game.dialog?.doneLabel, "Keep the note");
  game.cancel();
  assert.deepEqual(game.flags, {});
  game.confirm();
  game.confirm();
  assert.equal(saved()?.flags.road_letter, true);
  assert.equal(saved()?.flags.starter, undefined);
  assert.equal(JSON.stringify(MAPS.home), before);
});

for (const [id, affinity, label, phrase] of [
  ["emberkit", "ember", "Warm the axle", /coal/],
  ["briarling", "verdant", "Lift with vines", /tendril/],
  ["mirewhelp", "tide", "Float the wheel", /dew/],
] as const) {
  test(id + " speaks a distinct pact and can help exactly once after cancellation", () => {
    assert.match(pactGesture(id), phrase);
    const { game, saved, raw } = chapter(id);
    const companion = game.party[0]!;
    companion.nickname = "June";
    const before = companion.bond ?? 0;
    game.confirm();
    assert.equal(game.dialog?.doneLabel, label);
    game.confirm();
    assert.match(game.dialog!.pages[1]!, /June/);
    game.cancel();
    assert.equal(raw(), undefined);
    assert.equal(game.flags.road_rescue, undefined);
    game.confirm();
    const stale = game.dialog!.onDone!;
    game.confirm();
    game.confirm();
    const state = saved()!;
    assert.ok(state.flags.road_rescue && state.flags["road_rescue_" + affinity]);
    assert.ok(state.flags["road_rescue_UID:" + companion.uid]);
    assert.equal(state.party[0]!.bond, before + 2);
    assert.equal(roadAction("road_cart", state.flags)?.label, "Inspect the empty cart");
    stale();
    assert.equal(companion.bond, before + 2);
    game.cancel();
    game.confirm();
    assert.equal(game.dialog?.onDone, undefined);
    assert.equal(game.flags.trial, undefined);
  });
}

test("spending the one board at the fork rules out a second shelter, even after a stale click", () => {
  const { game, stand, saved } = chapter("gutterrat");
  game.confirm();
  assert.match(game.dialog!.pages.join(" "), /two steps west/);
  game.cancel();
  stand("briar_road", 12, 11, 2);
  game.confirm();
  assert.equal(game.dialog?.doneLabel, "Pull the rope");
  game.confirm();
  game.confirm();
  assert.ok(saved()!.flags.road_rescue_rope);
  assert.ok(!Object.keys(game.flags).some(k => k.startsWith("road_rescue_UID:")));
  game.cancel();
  const lise = MAPS.elderhall.npcs.find(n => n.talk === "lise")!;
  stand("elderhall", lise.x - 1, lise.y, 2);
  game.confirm();
  const build = game.dialog!.onDone!;
  game.cancel();
  stand("briar_road", 12, 11, 2);
  game.confirm();
  assert.equal(game.dialog?.doneLabel, "Hang the lamp");
  game.confirm();
  assert.ok(saved()!.flags.road_waymark);
  stand("elderhall", lise.x - 1, lise.y, 2);
  build();
  assert.equal(game.flags.road_shelter, undefined);
  game.confirm();
  assert.equal(game.dialog?.onDone, undefined);
  assert.match(game.dialog!.pages.join(" "), /lamp/);
});

test("shelter changes Lise's actual evening location and Tallow's dialogue without trapping a save", () => {
  const { game, stand, saved } = chapter();
  game.flags.road_rescue = true;
  const lise = MAPS.elderhall.npcs.find(n => n.talk === "lise")!;
  stand("elderhall", lise.x - 1, lise.y, 2);
  game.confirm();
  assert.equal(game.dialog?.doneLabel, "Build the shelter");
  game.confirm();
  const { flags } = saved()!;
  assert.ok(flags.road_shelter && !flags.road_waymark);
  assert.equal(saved()!.chronicle?.counters["discovery:elderhall:road_shelter"], 1);
  const towns = [MAPS.elderhall, MAPS.home];
  const occupied = (night: boolean) => towns.flatMap(map => withElderhallRevisited(map, night)
    .npcs.filter(n => n.talk === "lise" && isNpcPresent(n, flags)).map(n => map.id));
  assert.deepEqual(occupied(false), ["elderhall"]);
  assert.deepEqual(occupied(true), ["home"]);
  assert.equal(isOccupied(MAPS.home, {}, 6, 3), true);
  const night = withElderhallRevisited(MAPS.home, true);
  assert.ok(reachableTiles(night, night.spawn, flags).has("6,4"));
  assert.equal(selectInteractionTarget(night.npcs, night.objects, 6, 3, 3, flags)?.kind, "npc");
  game.worldMinutes = 1320;
  stand("home", 6, 4, 3);
  game.confirm();
  assert.match(game.dialog!.pages[0]!, /mend the lining/);
  const tallow = NPC_DIALOGS.tallow!;
  assert.ok(tallow.kind === "lines");
  assert.match(tallow.pages({ flags, strongestLevel: 5 }).join(" "), /sews/);
  assert.equal(game.persist(), true);
});

test("selected, living companions get credit and a replaced journey cannot inherit a pending offer", () => {
  const { game } = chapter();
  const partner = beast("mirewhelp");
  game.party.push(partner);
  assert.ok(chooseWalker(game.party, game.flags, partner.uid));
  assert.equal(roadHelper(game.party, game.flags)?.beast, partner);
  partner.hp = 0;
  assert.equal(roadHelper(game.party, game.flags)?.affinity, "ember");
  game.confirm();
  const pending = game.dialog!.onDone!;
  game.flags = { starter: true };
  pending();
  assert.equal(game.flags.road_rescue, undefined);
});

test("the afternoon shower aligns field art and encounters on just three existing grass tiles", () => {
  const source = MAPS.briar_road;
  const day = withBriarHabitats(source, 795);
  const rain = withBriarHabitats(source, 796);
  assert.equal(withBriarHabitats(source, 915), day);
  assert.equal(withBriarHabitats(source, 840 + 1440), rain);
  assert.equal(rainfall(840), 1);
  assert.equal(rainfall(915), 0);
  assert.equal(day.objects.some(o => o.id === "road_rain"), false);
  assert.equal(rain.objects.some(o => o.id === "road_rain"), true);
  const different = [];
  for (let y = 0; y < day.ground.length; y++) for (let x = 0; x < day.ground[y]!.length; x++) {
    assert.equal(isOccupied(rain, {}, x, y), isOccupied(day, {}, x, y));
    const a = encounterAt(day, x, y), b = encounterAt(rain, x, y);
    assert.equal(a?.rate, b?.rate);
    if (JSON.stringify(a) !== JSON.stringify(b)) different.push([x, y]);
  }
  assert.deepEqual(different, [[3, 13], [4, 13], [5, 13]]);
  assert.equal(encounterAt(rain, 5, 13)!.encounters.find(e => e.species === "mothwisp")?.w, 12);
});

test("Mothwisp observations require rain, current consent and record one sighting with no capture", () => {
  const { game, stand, saved } = chapter();
  stand("briar_road", 5, 12, 3);
  assert.equal(offerRoadStory(game, "road_rain"), false);
  game.worldMinutes = 842;
  game.confirm();
  const pending = game.dialog!.onDone!;
  game.cancel();
  assert.ok(!game.seen.mothwisp);
  game.worldMinutes = 940;
  pending();
  assert.ok(!game.seen.mothwisp);
  game.worldMinutes = 842;
  game.confirm();
  game.confirm();
  const state = saved()!;
  assert.ok(state.flags.road_rainwing && state.seen.mothwisp);
  assert.deepEqual(state.habitats?.mothwisp, ["Briar Road"]);
  assert.ok(!state.caught.mothwisp);
  pending();
  assert.equal(game.chronicle.totals.sightings, 1);
});

test("both drain ends require a discovery and lead to safe, reachable exit tiles", () => {
  const { game, stand, saved } = chapter();
  const exits: [number, number][] = [];
  const cross = (x: number, y: number) => { exits.push([x, y]); };
  stand("briar_road", 5, 9, 3);
  offerRoadStory(game, "road_west", cross);
  assert.equal(game.dialog?.onDone, undefined);
  game.flags.road_rainwing = true;
  offerRoadStory(game, "road_west", cross);
  game.cancel();
  assert.equal(exits.length, 0);
  offerRoadStory(game, "road_west", cross);
  game.confirm();
  game.confirm();
  assert.ok(saved()?.flags.road_drain);
  stand("briar_road", 13, 6, 2);
  offerRoadStory(game, "road_east", cross);
  game.confirm();
  game.confirm();
  assert.deepEqual(exits, [[13, 6], [5, 9]]);
  const reachable = reachableTiles(MAPS.briar_road, MAPS.briar_road.spawn, game.flags);
  for (const [x, y] of exits) {
    assert.ok(reachable.has(x + "," + y));
    assert.equal(encounterAt(MAPS.briar_road, x, y)?.rate ?? 0, 0);
  }
});

test("failed saves are reported and cannot duplicate aid or cross a closed drain", () => {
  const { game, stand, raw } = chapter();
  game.persist = () => false;
  game.confirm();
  game.confirm();
  game.confirm();
  assert.match(game.dialog!.pages.at(-1)!, /couldn’t save/);
  assert.equal(raw(), undefined);
  const bond = game.party[0]!.bond;
  stand("briar_road", 14, 11, 2);
  game.confirm();
  assert.equal(game.dialog?.onDone, undefined);
  assert.equal(game.party[0]!.bond, bond);
  stand("briar_road", 5, 9, 3);
  offerRoadStory(game, "road_west", () => assert.fail("unpersisted shortcut traversed"));
  game.confirm();
  game.confirm();
  assert.match(game.dialog!.pages[0]!, /Save again/);
  game.cancel();
  offerRoadStory(game, "road_west", () => assert.fail("a repeat attempt must still persist before moving"));
  game.confirm();
  game.confirm();
  assert.match(game.dialog!.pages[0]!, /Save again/);
});

test("road and story contacts are registered and the chapter points to playable locations", () => {
  assert.deepEqual(validateInteractions({ ...MAPS, home: withElderhallRevisited(MAPS.home, true) }), []);
  const f = { starter: true, trial: true, ending_seen: true };
  assert.match(currentObjective(f)!, /Ashenbarrow.*southwest grate.*Sela/);
  assert.match(objectiveHint(f, "Ashenbarrow")!, /northwest/);
  assert.match(objectivePreview(f, "westroad")!, /Sela/);
  assert.match(objectiveHint(f, "Hollowmere Westroad")!, /lower grate/);
  assert.match(objectiveHint(f, "The Hushed Gallery")!, /tablet/);
  assert.match(currentObjective({ ...f, westroad_keeper_answered: true })!, /well/);
  assert.match(currentObjective({ ...f, westroad_traveler_answered: true })!, /shrine/);
  assert.match(currentObjective({ ...f, westroad_bell_answered: true })!, /guardian/);
  assert.match(currentObjective({ ...f, westroad_watch_first_win: true })!, /Autumn Sanctuary/);
});

test("motion-reduced stamps are stable and the refuge and lamp appear in different places", () => {
  function marks(map: string, flags: Record<string, boolean>, ms: number, still: boolean) {
    const log: number[][] = [];
    const ctx = { save() {}, restore() {}, fillRect(...p: number[]) { log.push(p); } } as unknown as CanvasRenderingContext2D;
    paintRoadLife(ctx, map, flags, 0, 0, 900, 900, 1200, ms, still, 32);
    return log;
  }
  const shelter = { road_rescue: true, road_shelter: true };
  const lamp = { road_rescue: true, road_waymark: true };
  assert.deepEqual(marks("elderhall", lamp, 0, true), []);
  const after = marks("elderhall", { ...lamp, ending_seen: true }, 0, true);
  assert.ok(after.some(([x]) => Math.abs(x - 304) < 8), "west gate post");
  assert.ok(after.some(([x]) => Math.abs(x - 400) < 8), "east gate post");
  assert.deepEqual(after, marks("elderhall", { ...lamp, ending_seen: true }, 1000, true));
  assert.notDeepEqual(marks("elderhall", shelter, 0, true), []);
  assert.deepEqual(marks("elderhall", shelter, 0, true), marks("elderhall", shelter, 1000, true));
  assert.notDeepEqual(marks("elderhall", shelter, 0, false), marks("elderhall", shelter, 1000, false));
  assert.notDeepEqual(marks("briar_road", shelter, 0, true), marks("briar_road", lamp, 0, true));
});

test("a lamp reveals the drain when walking alone, a shelter needs a partner to spot it", () => {
  const { game, stand } = chapter();
  stand("briar_road", 5, 9, 3);
  game.flags.road_rescue = true;
  assert.ok(chooseWalker(game.party, game.flags, null));
  let count = 0;
  const open = () => offerRoadStory(game, "road_west", () => ++count);
  game.flags.road_shelter = true;
  open();
  assert.equal(game.dialog?.onDone, undefined);
  assert.match(game.dialog!.pages[0]!, /rested companion/);
  delete game.flags.road_shelter;
  game.flags.road_waymark = true;
  open();
  assert.match(game.dialog!.pages[0]!, /guide lamp/);
  game.confirm();
  game.confirm();
  assert.equal(count, 1);
});

test("the choice changes the letter, Maren, Tallow, day and night Lise, and the Lantern hint", () => {
  for (const useLamp of [false, true]) {
    const { game, stand } = chapter();
    assert.equal(offerRoadStory(game, "road_letter"), false);
    const f = game.flags;
    f.road_rescue = true;
    assert.match(objectiveHint(f, "Briar Road")!, /lamp.*shelter/);
    f[useLamp ? "road_waymark" : "road_shelter"] = true;
    assert.match(objectiveHint(f, "Briar Road")!, /carved stone/);
    stand("home", 5, 4, 3);
    game.confirm();
    assert.match(game.dialog!.pages[0]!, /two moth wings/);
    assert.match(game.dialog!.pages[1]!, useLamp ? /lamp/ : /refuge/);
    for (const id of ["maren", "tallow"]) {
      const npc = NPC_DIALOGS[id]!;
      assert.ok(npc.kind === "lines");
      const text = npc.pages({ flags: f, strongestLevel: 5 }).join(" ");
      assert.match(text, useLamp ? /lamp/ : /Lise/);
    }
    stand("elderhall", 0, 0, 0);
    assert.ok(offerRoadStory(game, "road_lise"));
    assert.match(game.dialog!.pages[0]!, useLamp ? /lamp/ : /dry moss/);
    game.worldMinutes = 1200;
    if (!useLamp) stand("home", 6, 4, 3);
    assert.ok(offerRoadStory(game, "road_lise"));
    assert.match(game.dialog!.pages[0]!, useLamp ? /lamp/ : /lining/);
    f.road_drain = true;
    assert.match(objectiveHint(f, "Briar Road")!, /1:15 PM.*3:15 PM/);
  }
});

test("all road actions and the split stone are approachable from the main path", () => {
  const maps = [
    [withBriarHabitats(MAPS.briar_road, 840), ["road_cart", "road_haul", "road_rain", "road_west", "road_east"]],
    [MAPS.ashenbarrow, ["living_stair", "enter_westroad"]],
    [withElderhallRevisited(MAPS.home), ["road_letter"]],
  ] as const;
  const flags = { starter: true };
  for (const [map, ids] of maps) {
    const reachable = reachableTiles(map, map.spawn, flags);
    for (const id of ids) {
      const prop = map.objects.find(o => o.interact === id)!;
      const faces = [[0, 1], [-1, 0], [1, 0], [0, -1]];
      assert.ok(faces.some(([x, y], dir) => {
        if (!reachable.has((prop.x - x) + "," + (prop.y - y))) return false;
        const target = selectInteractionTarget(map.npcs, map.objects, prop.x, prop.y, dir as Dir, flags);
        return target?.kind === "object" && target.object.interact === id;
      }), id + " lacks a reachable approach");
    }
  }
});

test("the directions for the paired stones agree with both landmarks on Briar Road", () => {
  const objects = MAPS.briar_road.objects;
  const offset = (from: string, to: string) => {
    const a = objects.find(o => o.id === from)!;
    const b = objects.find(o => o.id === to)!;
    return [b.x - a.x, b.y - a.y];
  };
  const help = objectiveHint({ starter: true, road_rescue: true, road_waymark: true }, "Briar Road")!;
  assert.match(help, /three steps north and two east of the well/);
  assert.deepEqual(offset("briar_well", "waystone"), [2, -3]);
  assert.match(help, /five north and one west of the cart/);
  assert.deepEqual(offset("cart_wreck", "rock2"), [-1, -5]);
});
