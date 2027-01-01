// Run from a clean checkout with node scripts/living-pact-balance.mjs [seeds].
// Samples are paired by slot and battle stream. Generated level-ten parties
// isolate tactical choices, not newly caught or organically trained teams.
import assert from "node:assert/strict";
import { createSeededRandom, simulateDuel } from "./battle-scenarios.mjs";
import { makeBeast } from "../src/game/content.ts";
import { wardenTeamLevels, WARDEN_TRIAL_TEAM } from "../src/game/world/interactions.ts";

const samples = Number(process.argv[2] ?? 100);
assert.ok(Number.isSafeInteger(samples) && samples > 0);
const rows = [];
const level = 10;
const modes = [
  { tag: "Galeskip", last: "galeskip" },
  { tag: "Mothwisp", last: "mothwisp" },
  { tag: "Mothwisp without Lumen", last: "mothwisp", removeLumen: true },
  { tag: "Strike only with Mothwisp", last: "mothwisp", strike: true },
];
const levels = wardenTeamLevels(level);
for (const starter of ["emberkit", "mirewhelp", "briarling"]) {
  for (const mode of modes) {
    const row = { starter, mode: mode.tag, wins: 0, losses: 0, turns: 0, faints: 0, tonics: 0 };
    for (let seed = 1; seed <= samples; ++seed) {
      const beast = (id, lv, slot) => makeBeast(id, lv, { random: createSeededRandom(seed * 1009 + slot) });
      const party = [starter, "pebblet", mode.last].map((id, slot) => beast(id, level, slot));
      if (mode.removeLumen) {
        assert.ok(party[2].skills.includes("lumen"));
        party[2].skills = party[2].skills.filter(id => id !== "lumen");
      }
      const foes = WARDEN_TRIAL_TEAM.map(({speciesId}, slot) => beast(speciesId, levels[slot], slot + 11));
      const r = simulateDuel(party, foes, seed * 37 + 1000, {
        tonics: 2, useTonics: true, casualStrikeOnly: mode.strike ?? false,
        configure(game) { game.flags.starter = true; game.mapId = "warden_hall"; },
      });
      assert.equal(r.unfinished, false, JSON.stringify({ starter, mode, seed }));
      row.wins += +r.won;
      row.losses += +!r.won;
      row.turns += r.turns;
      row.faints += r.faints;
      row.tonics += r.tonicsUsed;
    }
    rows.push(row);
  }
}
console.log(JSON.stringify({ samples, level, levels, rows }));
