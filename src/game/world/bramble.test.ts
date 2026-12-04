import assert from "node:assert/strict";
import { test } from "node:test";
import { MAPS } from "../maps.ts";
import { parseSave, SAVE_VERSION, WORLD_REVISION } from "../save.ts";
import { isNpcPresent } from "./npc-presence.ts";
import { reachableTiles } from "./reachability.ts";
import { brambleDepartureFlag, BRAMBLE_APPEARANCES, BRAMBLE_LANTERN_VISIT, BRAMBLE_MEMORIES, getBrambleDialogue, withBrambleInnAtNight } from "./bramble.ts";

test("Bramble has grounded, reachable, phase-exclusive appearances", () => {
  assert.equal(BRAMBLE_APPEARANCES.length, 5);
  for (const appearance of [...BRAMBLE_APPEARANCES, BRAMBLE_LANTERN_VISIT]) {
    const map = MAPS[appearance.mapId];
    assert.ok(map, `${appearance.id} references a real map`);
    assert.ok(map.ground[appearance.y]?.[appearance.x] !== "#", `${appearance.id} is on walkable ground`);
    const reachable = reachableTiles(map, map.spawn, {});
    assert.ok(
      [[appearance.x - 1, appearance.y], [appearance.x + 1, appearance.y], [appearance.x, appearance.y - 1], [appearance.x, appearance.y + 1]]
        .some(([x, y]) => reachable.has(`${x},${y}`)),
      `${appearance.id} can be approached from spawn`,
    );
  }
  assert.deepEqual(BRAMBLE_APPEARANCES[0], {
    id: "bramble_intro", mapId: "elderhall", x: 14, y: 6,
    excludedFlags: ["starter", "ending_seen"], animation: "dance",
  });
  assert.ok(reachableTiles(MAPS.elderhall!, MAPS.elderhall!.spawn, {}).has("14,7"), "the Quiet Lantern placement is approachable from south in the default world revision");
  assert.equal(BRAMBLE_APPEARANCES[1]?.mapId, "briar_road");
  assert.ok(BRAMBLE_APPEARANCES[1]?.requiredFlags?.includes("starter"));
  assert.ok(BRAMBLE_APPEARANCES[1]?.excludedFlags?.includes("trial"));
  assert.equal(BRAMBLE_APPEARANCES[2]?.mapId, "thornkeep");
  assert.ok(BRAMBLE_APPEARANCES[2]?.requiredFlags?.includes("ending_seen"));
  assert.equal(BRAMBLE_APPEARANCES[3]?.mapId, "keep_inn");
  assert.equal(BRAMBLE_APPEARANCES[4]?.mapId, "elderhall");
  assert.equal(brambleDepartureFlag("thornkeep", { bramble_act3: true }), "bramble_left_keep");
  assert.equal(brambleDepartureFlag("keep_inn", { bramble_act4: true }), "bramble_left_inn");
  assert.equal(brambleDepartureFlag("thornkeep", { bramble_act3: true, bramble_left_keep: true }), undefined);
});

test("Acts I and II stay available for a repeat inside their milestone windows", () => {
  assert.ok(!BRAMBLE_APPEARANCES[0]?.excludedFlags?.includes("bramble_act1"));
  assert.ok(!BRAMBLE_APPEARANCES[1]?.excludedFlags?.includes("bramble_act2"));
  assert.ok(BRAMBLE_APPEARANCES[2]?.excludedFlags?.includes("bramble_left_keep"));
  assert.ok(BRAMBLE_APPEARANCES[3]?.excludedFlags?.includes("bramble_left_inn"));
  assert.ok(BRAMBLE_APPEARANCES[4]?.requiredFlags?.includes("bramble_left_keep"));
  assert.ok(BRAMBLE_APPEARANCES[4]?.requiredFlags?.includes("bramble_left_inn"));
  assert.equal(BRAMBLE_APPEARANCES[4]?.excludedFlags, undefined);
});

test("Act I welcomes a new traveler and gives returning listeners a distinct scene", () => {
  const first = getBrambleDialogue("bramble_intro", {});
  const repeat = getBrambleDialogue("bramble_intro", { bramble_met: true, bramble_act1: true });
  assert.match(first.pages.join(" "), /The road is long, friend/);
  assert.notDeepEqual(first.pages, repeat.pages);
  assert.ok(first.onCompleteFlags?.includes("bramble_met"));
  assert.equal(first.offer?.label, "Watch dance");
  assert.ok(first.offer?.pages.join(" ").includes("tail"));
  assert.equal(first.offer?.animation, "danceAlt");
  assert.ok(repeat.offer, "the dance stays available on repeat");
});

test("Act II has unseen, known, and repeat dialogue and never branches on an impossible trial state", () => {
  const unseen = getBrambleDialogue("bramble_act2", { starter: true });
  const known = getBrambleDialogue("bramble_act2", { starter: true, bramble_met: true });
  const repeat = getBrambleDialogue("bramble_act2", { starter: true, bramble_met: true, bramble_act2: true });
  assert.match(unseen.pages.join(" "), /I'm Bramble/i);
  assert.notDeepEqual(unseen.pages, known.pages);
  assert.match(known.pages.join(" "), /We met by the Quiet Lantern/);
  assert.notDeepEqual(known.pages, repeat.pages);
  assert.deepEqual(
    getBrambleDialogue("bramble_act2", { starter: true, trial: true }).pages,
    unseen.pages,
    "the Act II resolver does not branch on a trial state that hides its placement",
  );
  assert.ok(unseen.onCompleteFlags?.includes("bramble_met"));
  assert.ok(unseen.onCompleteFlags?.includes("bramble_act2"));
  assert.equal(unseen.offer?.label, "Watch dance");
  assert.ok(unseen.offer?.pages.join(" ").includes("tail"));
  assert.equal(unseen.offer?.animation, "dance");
  assert.ok(repeat.offer, "the dance stays available on repeat");
});

test("Act III distinguishes first meeting, recognized friend, and repeat while recording a skipped introduction", () => {
  const unseen = getBrambleDialogue("bramble_act3", { ending_seen: true });
  const known = getBrambleDialogue("bramble_act3", { ending_seen: true, bramble_met: true });
  const repeat = getBrambleDialogue("bramble_act3", { ending_seen: true, bramble_met: true, bramble_act3: true });
  assert.notDeepEqual(unseen.pages, known.pages);
  assert.notDeepEqual(known.pages, repeat.pages);
  assert.ok(unseen.onCompleteFlags?.includes("bramble_met"));
  assert.match(unseen.pages.join(" "), /I'm Bramble/);
  assert.equal(known.afterAnimation, "celebrate");
  assert.equal(known.expression, "heartfelt");
  assert.equal(repeat.afterAnimation, undefined);
});

test("Act IV and the completed Act V vary on repeat, preserving a retryable optional memory", () => {
  const actFour = getBrambleDialogue("bramble_act4", {});
  const actFourRepeat = getBrambleDialogue("bramble_act4", { bramble_act4: true });
  assert.notDeepEqual(actFour.pages, actFourRepeat.pages);

  const first = getBrambleDialogue("bramble_act5", { ending_seen: true });
  const declined = getBrambleDialogue("bramble_act5", { ending_seen: true, bramble_complete: true });
  const saved = getBrambleDialogue("bramble_act5", { ending_seen: true, bramble_complete: true, bramble_memory_saved: true });
  assert.ok(first.offer?.memory);
  assert.equal(first.offer.memory, BRAMBLE_MEMORIES[0]);
  assert.equal(first.onCompleteFlags?.includes("bramble_complete"), true);
  assert.equal(first.offer?.flags?.includes("bramble_memory_saved"), true);
  assert.match(first.offer?.pages.join(" ") ?? "", /Would you keep it in your Chronicle/);
  assert.notDeepEqual(first.pages, declined.pages);
  assert.notDeepEqual(declined.pages, saved.pages);
  assert.ok(declined.offer?.memory, "declining leaves the page available to keep later");
  assert.equal(saved.offer, undefined);
});


test("Bramble shares one quiet-inn scene only after the original five acts and only after dusk", () => {
  const phases = { ending_seen: true, bramble_left_keep: true, bramble_left_inn: true };
  const current = (mapId: string, night: boolean, flags: Record<string, boolean>) =>
    withBrambleInnAtNight(MAPS[mapId]!, night, flags).npcs.filter((npc) =>
      npc.characterId === "bramble" && isNpcPresent(npc, flags)).map(({ id }) => id);
  const finished = { ...phases, bramble_complete: true };
  assert.deepEqual(current("elderhall", true, phases), ["bramble_act5"]);
  assert.deepEqual(current("inn_in", true, phases), []);
  assert.deepEqual(current("elderhall", false, finished), ["bramble_act5"]);
  assert.deepEqual(current("inn_in", false, finished), []);
  assert.deepEqual(current("elderhall", true, finished), []);
  assert.deepEqual(current("inn_in", true, finished), ["bramble_lantern_verse"]);

  const verse = getBrambleDialogue("bramble_lantern_verse", finished);
  assert.match(verse.pages.join(" "), /Cald.*last note/i);
  assert.equal(verse.offer?.memory, BRAMBLE_MEMORIES[1]);
  assert.equal(verse.offer?.flags?.[0], "bramble_lantern_verse_saved");
  const remembered = getBrambleDialogue("bramble_lantern_verse", { ...finished, bramble_lantern_verse_saved: true });
  assert.equal(remembered.offer, undefined);
  assert.match(remembered.pages.join(" "), /Chronicle/);
});

test("a timed Bramble placement does not displace a save while the guest is absent", () => {
  const common = {
    version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
    dir: 0, gold: 120, playTime: 0, inventory: {}, party: [], box: [], caught: {}, seen: {},
    flags: { ending_seen: true, bramble_left_keep: true, bramble_left_inn: true, bramble_complete: true },
  };
  function restoredPosition(mapId: string, x: number, y: number, worldMinutes: number) {
    const save = parseSave(JSON.stringify({ ...common, mapId, x, y, worldMinutes }));
    assert.ok(save);
    return [save.x, save.y];
  }
  const outdoor = BRAMBLE_APPEARANCES[4]!;
  const indoor = BRAMBLE_LANTERN_VISIT;
  assert.deepEqual(restoredPosition(outdoor.mapId, outdoor.x, outdoor.y, 1200), [outdoor.x, outdoor.y]);
  assert.deepEqual(restoredPosition(indoor.mapId, indoor.x, indoor.y, 600), [indoor.x, indoor.y]);
  assert.notDeepEqual(restoredPosition(indoor.mapId, indoor.x, indoor.y, 1200), [indoor.x, indoor.y]);
});
