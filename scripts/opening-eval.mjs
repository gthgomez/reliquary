// Run with Node 24 from the repository root. The same seeds apply to every starter.
// OPENING_SEEDS controls matched trials per cell and JOURNEY_SEEDS the longer routes.
import assert from "node:assert/strict";
import { ReliquaryGame } from "../src/game/engine.ts";
import { makeBeast, currentStats, healFull } from "../src/game/content.ts";
import { MAPS } from "../src/game/maps.ts";
import { encounterAt } from "../src/game/world/encounters.ts";
import { evolutionTarget } from "../src/game/systems/progression.ts";
import { createSeededRandom, playEncounter, simulateDuel } from "./battle-scenarios.mjs";

const starters = ["emberkit", "mirewhelp", "briarling"];
const trials = Number(process.env.OPENING_SEEDS ?? 100);
const routes = Number(process.env.JOURNEY_SEEDS ?? 10);
assert(Number.isSafeInteger(trials) && trials > 0 && Number.isSafeInteger(routes) && routes > 0);
const offset = Number(process.env.SEED_OFFSET ?? 0);
assert(Number.isSafeInteger(offset) && offset >= 0 && offset + Math.max(trials, routes) <= 0xffffffff);
const round = n => Number(n.toFixed(2));
const mean = values => round(values.reduce((a, b) => a + b, 0) / values.length);
const samples = (n, sample) => Array.from({ length: n }, (_, i) => sample(offset + 1 + i));
function newGame(id, seed) {
  const game = new ReliquaryGame({ random: createSeededRandom(seed) });
  game.lifecycle = "booted";
  game.mode = "world";
  game.mapId = "grove";
  game.saveSessionOnly = true;
  game.setBattleSpeed("instant");
  game.bindStarter(id);
  game.submitCreatureName(null);
  clearPrompts(game);
  game.journeySeed = seed;
  return game;
}

// Keep the same real grass coordinates in both builds, including the old build
// that lacked separate entrance tables. Do not assume a path between habitats.
const verge = ["briar_road", 6, 22];
const road = ["briar_road", 4, 2];
const damp = ["briar_road", 3, 13];
const cart = ["briar_road", 17, 13];
const edge = ["wildwood", 5, 16];
const depths = ["wildwood", 7, 12];
function nextWild(game, [mapId, x, y]) {
  assert(encounterAt(MAPS[mapId], x, y)?.rate > 0);
  game.mapId = mapId;
  game.tx = x;
  game.ty = y;
  for (let i = 1; i <= 1000; i++) {
    game.afterStep();
    if (game.battle) return i;
  }
  throw new Error(`No encounter at ${mapId} (${x}, ${y})`);
}

function play(game, policy) {
  const result = playEncounter(game, policy);
  assert(["win", "lose"].includes(result.battle.phase), `Unfinished battle in ${game.mapId}`);
  return result;
}

function matched(starter, seed, companion) {
  const game = newGame(starter, seed);
  if (!companion) nextWild(game, verge);
  else {
    // Independent fixture stream, so Mothwisp and Ironnewt do not share attribute rolls.
    const random = createSeededRandom(seed ^ 0x1d872b41);
    game.party = [makeBeast(starter, 11, { random }), makeBeast("mothwisp", 10, { random })];
    if (companion === "galeskipLead") game.party.unshift(makeBeast("galeskip", 10, { random }));
    else if (companion !== "pair") game.party.push(makeBeast(companion, 10, { random }));
    game.inventory.tonic = 2;
    game.mapId = "warden_hall";
    game.startWarden();
  }
  const { battle, turns } = play(game, { casualStrikeOnly: !companion, useTonics: !!companion });
  return { won: battle.reward?.outcome === "victory", turns };
}

function controlled() {
  const report = {};
  for (const test of ["firstStrike", "pair", "pebblet", "galeskip", "galeskipLead"]) {
    const cells = report[test] = {};
    for (const starter of starters) {
      const results = samples(trials, seed => matched(starter, seed, test === "firstStrike" ? null : test));
      const wins = results.filter(r => r.won).length;
      cells[starter] = { wins, winPct: round(100 * wins / trials), meanCommands: mean(results.map(r => r.turns)) };
    }
    const rates = starters.map(id => cells[id].winPct);
    cells.gapPoints = round(Math.max(...rates) - Math.min(...rates));
  }
  return report;
}

function clearPrompts(game) {
  for (let i = 0; i < 10 && game.dialog; i++) game.confirm();
  if (game.namePrompt) game.submitCreatureName(null);
  assert(!game.dialog && !game.namePrompt && game.mode === "world");
}

const styles = {
  beginner: { casualStrikeOnly: true, useTonics: true },
  loyalist: { useTonics: true },
  collector: { collect: true, useTonics: true },
  explorer: { collect: true, useTonics: true, sideTrip: true },
  strategist: { collect: true, useTonics: true, tacticalSwitch: true, defensive: true, findReactions: true },
  impatient: { collect: true, useTonics: true, rush: true },
  completionist: { collect: true, useTonics: true, sideTrip: true, trainWeakest: true },
};

function returnFight(beast, seed) {
  const lead = structuredClone(beast);
  healFull(lead);
  const foe = makeBeast("gutterrat", 4, { random: createSeededRandom(seed ^ 0x52894a11) });
  const duel = simulateDuel([lead], [foe], seed, { casualStrikeOnly: true });
  assert(!duel.unfinished);
  return duel;
}

function journey(starter, seed, style) {
  const game = newGame(starter, seed);
  const uid = game.party[0].uid;
  const before = returnFight(game.party[0], seed);
  const briar = style.rush ? 4 : 10;
  const side = style.sideTrip ? 6 : 0;
  const wood = style.rush ? 4 : 12;
  const stats = { steps: 0, commands: 0, losses: 0, roadLosses: 0, edgeLosses: 0, depthsLosses: 0, rests: 0, attempts: 0, binds: 0, xp: 0, starterXp: 0 };
  let evolutionAt = null;
  for (let n = 1; n <= briar + side + wood; n++) {
    if (style.trainWeakest) game.party.sort((a, b) => (a.hp <= 0) - (b.hp <= 0) || a.level - b.level);
    const habitat = n <= 3 ? verge : n <= briar ? road : n <= briar + side
      ? (n % 2 ? damp : cart) : n <= briar + side + 5 ? edge : depths;
    stats.steps += nextWild(game, habitat);
    const collect = style.collect && !game.caught[game.battle.foes[0].speciesId];
    const { battle, turns, binds } = play(game, { ...style, collect });
    stats.commands += turns;
    stats.attempts += binds;
    if (battle.phase === "lose") {
      stats.losses++;
      if (habitat === edge) stats.edgeLosses++;
      else if (habitat === depths) stats.depthsLosses++;
      else stats.roadLosses++;
    }
    stats.binds += Number(battle.reward?.outcome === "bound");
    for (const award of battle.reward?.experience ?? []) {
      stats.xp += award.amount;
      if (award.uid === uid) stats.starterXp += award.amount;
    }
    game.battleConfirm();
    assert(!game.battle);
    clearPrompts(game);
    for (const beast of game.party) {
      const target = evolutionTarget(beast);
      if (!target) continue;
      game.requestEvolution(beast.uid);
      game.commitEvolution();
      assert.equal(beast.speciesId, target.id);
      game.dismissEvolutionNotice();
      evolutionAt ??= n;
    }
    if (game.party.some(b => b.hp <= currentStats(b).hp * 0.35)) {
      game.party.forEach(healFull);
      stats.rests++;
    }
  }
  const lead = game.party.find(b => b.uid === uid);
  const after = returnFight(lead, seed);
  stats.commandsPerBattle = stats.commands / (briar + side + wood);
  stats.starterLevel = lead.level;
  stats.partySize = game.party.length;
  stats.beforeWin = Number(before.won);
  stats.beforeCommands = before.turns;
  stats.returnWin = Number(after.won);
  stats.returnCommands = after.turns;
  stats.evolved = Number(evolutionAt !== null);
  game.party.forEach(healFull);
  game.mapId = "warden_hall";
  game.startWarden();
  const trial = play(game, style);
  stats.caelWin = Number(trial.battle.reward?.outcome === "victory");
  return { stats, evolutionAt };
}

function summarize(rows) {
  const evolved = rows.map(row => row.evolutionAt).filter(n => n !== null);
  return {
    runs: rows.length,
    firstEvolutionBattleWhenReached: evolved.length ? mean(evolved) : null,
    means: Object.fromEntries(Object.keys(rows[0].stats).map(key => [key, mean(rows.map(row => row.stats[key]))])),
  };
}

const report = {
  trials, routesPerStarter: routes, offset,
  seeds: "1 through sample size inclusive",
  assumptions: [
    "No route traversal or wall-clock measurement. Session-only starter pact, seeded eligible steps on repeated tiles, instant commands.",
    "Matched Cael parties are level 11 starter, level 10 Mothwisp and optional level 10 third, two tonics, skill heuristic.",
    "Earned parties use starting items and automatic drops, no shopping. Ten Road encounters then twelve Wildwood, four each if rushing. Side trips add six alternating damp and cart encounters.",
    "Binding attempted only on unowned foes at or below 45% HP. Evolve immediately. Free rests at 35% HP or below and before Cael.",
    "Return fights compare the same level 4 Gutterrat and seed against a fully healed solo starter using Strike before and after the route.",
    "Results are mechanical simulations. No player comprehension, elapsed minutes or enjoyment measured.",
  ],
  controlled: controlled(),
  journeys: {},
};
for (const [name, style] of Object.entries(styles)) {
  const groups = starters.map(id => samples(routes, seed => journey(id, seed, style)));
  report.journeys[name] = {
    combined: summarize(groups.flat()),
    ...Object.fromEntries(starters.map((id, i) => [id, summarize(groups[i])])),
  };
}
console.log(JSON.stringify(report, null, 2));
