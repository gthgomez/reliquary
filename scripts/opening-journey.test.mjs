import { assertPactJourney } from "./pact-checkpoint.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { currentStats, makeBeast, SKILLS, expToNext } from "../src/game/content.ts";
import { MAPS } from "../src/game/maps.ts";
import { encounterAt } from "../src/game/world/encounters.ts";
import { awardBattleGrowth } from "../src/game/systems/battle-rewards.ts";
import { applyEvolution, evolutionTarget } from "../src/game/systems/progression.ts";
import { selectFoePlan } from "../src/game/systems/battle-ai.ts";
import { resolveSkillUse } from "../src/game/systems/battle-engine.ts";
import { captureChance } from "../src/game/systems/capture.ts";
import { createScenario, createSeededRandom, playEncounter } from "./battle-scenarios.mjs";

const beast = (id, level) => makeBeast(id, level, {random: createSeededRandom(17)});

test("the road, forest margin and depths retain different level bands", () => {
  const levels = (map, x, y) => encounterAt(MAPS[map], x, y).encounters.map(e => e.max);
  assert.equal(Math.max(...levels("briar_road", 6, 22)), 3);
  assert.equal(Math.max(...levels("wildwood", 5, 16)), 7);
  assert.equal(Math.max(...levels("wildwood", 7, 12)), 11);
  assert.equal(encounterAt(MAPS.wildwood, 10, 15)?.rate ?? 0, 0);
});

test("young Road binding floor stops at half HP and respects superior odds", () => {
  const foe = beast("galeskip", 5);
  foe.hp = Math.floor(currentStats(foe).hp / 2);
  assert.equal(captureChance(foe, 54, 1), .8);
  assert.ok(captureChance(foe, 54, 10) > .8);
  foe.hp++;
  assert.ok(captureChance(foe, 54, 1) < .8);
  for (const other of [beast("galeskip", 6), beast("keepdrake", 5)]) {
    other.hp = 1;
    assert.ok(captureChance(other, 54, 1) < .8);
  }
});

test("opening bonuses respect level, fainting and encounter boundaries", () => {
  for (const [level, wild, expected, heals] of [[9,true,15,true],[10,true,10,true],[12,true,10,true],[13,true,10,false],[9,false,10,false]]) {
    const b = beast("mirewhelp", level);
    b.mp = 0;
    b.hp = 1;
    assert.equal(awardBattleGrowth(b, 10, wild).amount, expected);
    assert.equal(b.hp > 1 && b.mp > 0, heals);
  }
  const fainted = beast("emberkit", 7);
  fainted.hp = 0;
  awardBattleGrowth(fainted, 10, true);
  assert.equal(fainted.hp, 0);
});

test("Dewslime grows once at eight with identity and prior skills intact", () => {
  const b = beast("dewslime", 7);
  const { uid, skills } = structuredClone(b);
  assert.equal(evolutionTarget(b), null);
  b.exp = expToNext(7) - 1;
  assert.ok(awardBattleGrowth(b, 1, true).evolutionReady);
  assert.ok(applyEvolution(b, "bogslime"));
  assert.equal(b.uid, uid);
  assert.ok(skills.every(id => b.skills.includes(id)));
  assert.equal(applyEvolution(b, "bogslime"), null);
});

test("the warned Ironbite is conditional and Conduct rewards Soak", () => {
  const foe = beast("keepdrake", 12), target = beast("galeskip", 7);
  const plan = round => selectFoePlan({ foe, target, round });
  assert.ok(target.skills.includes("flickerspark"));
  assert.notEqual(plan(1).skill.id, "ironbite");
  assert.equal(plan(2).intent.skillId, "ironbite");
  foe.mp = 0;
  assert.notEqual(plan(2).skill.id, "ironbite");
  const hit = () => resolveSkillUse(target, foe, SKILLS.flickerspark, () => .5)[0];
  const plain = hit();
  foe.status = "soak";
  const wet = hit();
  assert.equal(wet.reaction, "conduct");
  assert.ok(wet.amount > plain.amount);
  assert.equal(wet.status, "daze");
});

test("fast and instant preserve opening outcome while shortening presentation", () => {
  const results = ["normal", "fast", "instant"].map(speed => {
    const g = createScenario([beast("emberkit", 5)], createSeededRandom(23), "briar_road", 0, speed);
    g.beginWild(beast("gutterrat", 2));
    const { battle, turns, presentationMs } = playEncounter(g, { casualStrikeOnly: true });
    return { outcome: battle.reward?.outcome, turns, presentationMs, hp: g.party[0].hp, exp: g.party[0].exp };
  });
  console.log("Opening pace", results);
  assert.equal(results[0].outcome, "victory");
  for (const { presentationMs, ...snapshot } of results) assert.deepEqual({ ...snapshot, presentationMs }, { ...results[0], presentationMs });
  assert.ok(results[0].presentationMs > results[1].presentationMs && results[1].presentationMs > results[2].presentationMs);
});

test("the road introduction lasts one encounter, including a reload before the first fight", () => {
  for (const id of ["emberkit", "briarling", "mirewhelp"]) {
    const g = createScenario([], () => 0);
    g.bindStarter(id);
    g.submitCreatureName(null);
    for (let i = 0; i < 10 && g.dialog; i++) g.confirm();
    const save = g.currentSave();
    assert.equal(save.flags.briar_introduction, true);
    const h = createScenario([], () => 0);
    h.applySave(structuredClone(save), JSON.stringify(save));
    h.tx = 4;
    h.ty = 2;
    h.afterStep();
    assert.equal(h.battle.foes[0].level, 2);
    assert.ok(!h.flags.briar_introduction);
    assert.equal(playEncounter(h, { casualStrikeOnly: true }).battle.reward.outcome, "victory");
    h.battleConfirm();
    h.encounterLock = false;
    h.quietBell = 0;
    h.afterStep();
    assert.equal(h.battle.foes[0].level, 3);
    assert.match(h.battle.log.join(" "), /Try Bind/);
  }
});

test("journey checks reject missing memories, fallback lamp orders, swapped companions and contradictory rescues", () => {
  const route = {id:"emberkit", nickname:"Kindling", method:"ember"};
  const save = {
    party:[{uid:"a",speciesId:route.id,nickname:route.nickname},{uid:"b",nickname:"Fogmote"}],
    flags:{starter:true,starter_pact_emberkit:true,"first_pact_uid:a":true,"pact:pet:a":true,"pact:feed:a":true,
      road_letter:true,road_rescue:true,"road_rescue_UID:a":true,road_rescue_ember:true,road_waymark:true,
      hall_lit:true,trial:true,ending:true,ending_seen:true},
  };
  const check = s => assertPactJourney(s, route, "a", "b");
  check(save);
  for (const k of Object.keys(save.flags)) {
    const bad = structuredClone(save);
    delete bad.flags[k];
    assert.throws(() => check(bad), assert.AssertionError, "Should reject missing " + k);
  }
  for (const k of ["starter_pact_briarling","first_pact_uid:b","road_rescue_UID:b","road_rescue_rope","road_shelter"])
    assert.throws(() => check({...save,flags:{...save.flags,[k]:true}}), assert.AssertionError);
  const impostor = structuredClone(save);
  impostor.party[1].uid = "c";
  assert.throws(() => check(impostor), /changed identity/);
});
