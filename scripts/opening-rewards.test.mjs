// Run with node --test scripts/opening-rewards.test.mjs. Exercise both the live driver and the legacy comparison path.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ReliquaryGame } from "../src/game/engine.ts";
import { makeBeast } from "../src/game/content.ts";
import { MAPS } from "../src/game/maps.ts";
import { serializeSave, parseSave } from "../src/game/save.ts";
import { distributeDraftBattleExp } from "../src/game/systems/battle-rewards.ts";

globalThis.requestAnimationFrame ??= () => 0;

function scenario(legacyBattleForTests) {
  const game = new ReliquaryGame({ random: () => 0, legacyBattleForTests });
  game.mode = "world";
  game.lifecycle = "booted";
  game.mapId = "briar_road";
  game.tx = MAPS.briar_road.spawn.x;
  game.ty = MAPS.briar_road.spawn.y;
  game.party = [makeBeast("briarling", 10)];
  game.flags = { starter: true };
  game.setBattleSpeed("instant");
  return game;
}

function bind(game) {
  game.beginWild(makeBeast("gutterrat", 5));
  game.chooseBattleCommand("Bind");
  game.chooseBattle(0);
  for (let i = 0; i < 200 && game.battle.phase !== "win"; i++) game.loop((game.lastTs || 0) + 16);
  assert.equal(game.battle.reward?.outcome, "bound");
  return game.battle.reward.experience.map((award, i) => {
    assert.equal(award.uid, game.party[i].uid);
    return award.amount;
  });
}

for (const legacy of [false, true]) {
  test(`first bind, duplicate command, save round trip and repeat bind (legacy=${legacy})`, () => {
    const game = scenario(legacy);
    game.seen.gutterrat = true; // A sighting alone must not consume discovery.
    assert.deepEqual(bind(game), [70]);
    assert.equal(game.party.length, 2);
    game.chooseBattleCommand("Bind");
    assert.equal(game.party[0].exp, 70);
    assert.equal(game.inventory.common_sigil, 4);
    const raw = serializeSave(game.currentSave());
    assert.ok(raw);
    const save = parseSave(raw);
    assert.equal(save.caught.gutterrat, true);
    const resumed = scenario(legacy);
    resumed.applySave(save, raw);
    assert.equal(resumed.party[0].exp, 70);
    resumed.progressionReward = null;
    assert.ok(resumed.canSharePartyExperience());
    assert.deepEqual(bind(resumed), [42, 18]);
  });
}

test("live opt-out and opt-in survive serialization without a boss flag", () => {
  const game = scenario(false);
  game.party.push(makeBeast("mothwisp", 5));
  game.menu = "settings";
  for (const enabled of [false, true, false]) {
    game.setJourneyPreference("party_exp_share", enabled);
    assert.equal(parseSave(serializeSave(game.currentSave())).flags.party_exp_share, enabled);
  }
  game.menu = null;
  assert.deepEqual(bind(game), [70]);
});

function distribute({ flags = {}, caught = {}, box = [], outcome = "victory", participants = [], foeLevel = 10 } = {}) {
  const party = [makeBeast("emberkit", 10), makeBeast("pebblet", 10),
    makeBeast("mothwisp", 3), { ...makeBeast("dewslime", 4), hp: 0 }];
  const draft = { party, flags, box, caught, playerIndex: 0, participants: participants.map(i => party[i].uid), battleExp: new Map() };
  distributeDraftBattleExp(draft, makeBeast("gutterrat", foeLevel), outcome);
  return party.map(beast => draft.battleExp.get(beast.uid) ?? 0);
}

test("living reserve gains do not tax the lead, stack with participation or boost overleveled allies", () => {
  assert.deepEqual(distribute(), [112, 33, 49, 0]);
  assert.deepEqual(distribute({ flags: { party_exp_share: false } }), [112, 0, 0, 0]);
  assert.deepEqual(distribute({ participants: [1] }), [74, 49, 49, 0]);
  assert.deepEqual(distribute({ foeLevel: 3 }), [33, 9, 9, 0]);
});

test("boxed, evolved and previously recorded species cannot earn first-bind XP again", () => {
  const outcome = "bound";
  assert.equal(distribute({ outcome })[0], 140);
  assert.equal(distribute({ outcome, caught: { gutterrat: true } })[0], 84);
  assert.equal(distribute({ outcome, box: [makeBeast("gutterrat", 3)] })[0], 84);
  assert.equal(distribute({ outcome, box: [{ ...makeBeast("gravegnaw", 14), evolutionHistory: ["gutterrat"] }] })[0], 84);
});

test("returning companions retain their loadout and can relearn the new technique", () => {
  const g = scenario(false);
  g.party[0].skills = ["nip", "rootgrasp", "thornlash"];
  g.party[0].knownSkills = [...g.party[0].skills];
  const original = g.currentSave();
  const saved = parseSave(serializeSave(original));
  assert.deepEqual(saved.party[0].skills, original.party[0].skills);
  assert.equal(saved.party[0].knownSkills.filter(id => id === "flickerspark").length, 1);
  assert.deepEqual(parseSave(serializeSave(saved)).party[0].knownSkills, saved.party[0].knownSkills);
});
