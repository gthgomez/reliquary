// Vary only the opening commands in the Galeskip case from living-pact-balance.
// The existing skill selector and two-tonic policy take over after the opener.
import assert from "node:assert/strict";
import { makeBeast } from "../src/game/content.ts";
import { WARDEN_TRIAL_TEAM, wardenTeamLevels } from "../src/game/world/interactions.ts";
import { createScenario, createSeededRandom, playEncounter } from "./battle-scenarios.mjs";

const samples = Number(process.argv[2] ?? 100);
assert.ok(Number.isSafeInteger(samples) && samples > 0);
const levels = wardenTeamLevels(10);
const openings = [
  { name: "Control" },
  { name: "Brace", guard: true },
  { name: "Galeskip", slot: 2 },
  { name: "Brace then Galeskip", guard: true, slot: 2 },
  { name: "Pebblet", slot: 1 },
  { name: "Brace then Pebblet", guard: true, slot: 1 },
];

function trial(starter, seed, opening) {
  const beast = (id, level, slot) => makeBeast(id, level, { random: createSeededRandom(seed * 1009 + slot) });
  const party = [starter, "pebblet", "galeskip"].map((id, slot) => beast(id, 10, slot));
  const foes = WARDEN_TRIAL_TEAM.map(({ speciesId }, slot) => beast(speciesId, levels[slot], slot + 11));
  const game = createScenario(party, createSeededRandom(seed * 37 + 1000), "warden_hall", 2);
  game.flags.starter = true;
  game.beginWarden(foes);
  const session = game.battleSession;
  const settle = () => {
    for (let frame = 0; frame < 300 && game.battle.phase === "anim"; frame++) game.loop((game.lastTs || 0) + 16);
    assert.equal(game.battle.phase, "command");
  };
  settle();
  if (opening.guard) {
    game.chooseBattleCommand("Skill");
    game.chooseBattle(game.battleSkillIds().indexOf("brace"));
    settle();
    assert.equal(game.party[0].status, "ward");
  }
  if (opening.slot) {
    game.chooseBattleCommand("Party");
    game.chooseBattle(opening.slot);
    settle();
    assert.equal(game.battle.playerIndex, opening.slot);
    if (opening.guard) {
      assert.equal(game.party[opening.slot].status, "ward");
      assert.equal(game.battle.foes[0].status, "ward");
    }
  }
  const openingDamage = session.view().history.reduce((sum, event) =>
    sum + (event.kind === "damage" && event.target.side === "player" ? event.amount : 0), 0);
  const { battle, turns } = playEncounter(game, { useTonics: true });
  assert.ok(battle.phase === "win" || battle.phase === "lose", JSON.stringify({ starter, seed, opening }));
  return { won: battle.phase === "win", openingDamage, turns: turns + Number(!!opening.guard) + Number(!!opening.slot) };
}

const rows = [];
for (const starter of ["emberkit", "mirewhelp", "briarling"]) {
  const controlWins = new Set();
  for (const opening of openings) {
    const row = { starter, opening: opening.name, wins: 0, gained: 0, lost: 0, meanOpeningDamage: null, turns: 0 };
    let openingDamage = 0;
    for (let seed = 1; seed <= samples; seed++) {
      const result = trial(starter, seed, opening);
      row.turns += result.turns;
      openingDamage += result.openingDamage;
      if (opening === openings[0] && result.won) controlWins.add(seed);
      if (result.won) row.wins++;
      if (result.won && !controlWins.has(seed)) row.gained++;
      if (!result.won && controlWins.has(seed)) row.lost++;
    }
    if (opening !== openings[0]) row.meanOpeningDamage = Number((openingDamage / samples).toFixed(2));
    rows.push(row);
  }
}
console.log(JSON.stringify({ samples, levels, rows }));
