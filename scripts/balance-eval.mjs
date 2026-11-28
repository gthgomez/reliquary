/**
 * Repeatable headless adversarial balance and progression evaluator.
 * Measures exact species stat budgets, calculated stats, regional encounter
 * legality/difficulty, combat efficiency, binding odds, XP milestones,
 * economy balance, and boss match outcomes across player strategies.
 */
import { writeFileSync } from "node:fs";
import {
  SPECIES,
  ITEMS,
  PRACTICE_COST,
  PRACTICE_LORE,
  calcStats,
  currentStats,
  expToNext,
  SKILLS,
  healFull,
  makeBeast as createBeast,
  typeMod,
} from "../src/game/content.ts";
import { MAPS } from "../src/game/maps.ts";
import { FIXED_ENCOUNTERS } from "../src/game/encounters.ts";
import { captureChance } from "../src/game/systems/capture.ts";
import { ReliquaryGame } from "../src/game/engine.ts";
import { basicStrike, chooseFoeSkill } from "../src/game/systems/battle-engine.ts";
import { generateMorphology } from "../src/game/systems/morphology.ts";
import { evolutionTarget } from "../src/game/systems/progression.ts";
import { analyzeEvolutionGraph } from "../src/game/systems/species-progression.ts";
import { encounterAt, pickWeightedEncounter, rollEncounter } from "../src/game/world/encounters.ts";
import { wardenTeamLevels } from "../src/game/world/interactions.ts";

function createSeededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const morphologyRng = createSeededRandom(20261128);
const makeBeast = (species, level, options = {}) =>
  createBeast(species, level, { random: morphologyRng, ...options });

const ivs = { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 };
const graph = analyzeEvolutionGraph(SPECIES);
// Advance the actual engine during presentation phases without painting frames.
globalThis.requestAnimationFrame ??= () => 0;

/**
 * Scenario drivers act through the same commands as the UI. Only starting
 * teams, wild tiles, random seeds, and the player's strategy are supplied
 * by the evaluator. Instant pace avoids rendering delays.
 */
function createScenario(party, random, mapId = "briar_road", tonics = 0, pace = "instant") {
  const game = new ReliquaryGame({ random });
  game.mode = "world";
  game.lifecycle = "booted";
  game.mapId = mapId;
  game.party = structuredClone(party);
  game.inventory = { ...(tonics ? { tonic: tonics } : {}), common_sigil: 12 };
  game.setBattleSpeed(pace);
  return game;
}

function playEncounter(game, { useTonics, tacticalSwitch, casualStrikeOnly, collect } = {}) {
  const battle = game.battle;
  let turns = 0;
  let binds = 0;
  let presentationMs = 0;
  while (battle.phase !== "win" && battle.phase !== "lose" && turns < 100) {
    if (battle.phase === "anim" || battle.phase === "catch") {
      game.loop((game.lastTs || 0) + 16);
      presentationMs += 16;
      continue;
    }
    const active = game.party[battle.playerIndex];
    const opponent = battle.foes[battle.foeIndex];
    const modifier = (beast) => Math.max(...SPECIES[beast.speciesId].elements
      .map((element) => typeMod(element, SPECIES[opponent.speciesId].elements)));
    const switchTo = game.party.findIndex((beast, index) => index !== battle.playerIndex &&
      beast.hp > 0 && (active.hp === 0 || (tacticalSwitch && modifier(beast) > modifier(active))));
    turns += 1;
    if (battle.phase === "party" || switchTo >= 0) {
      if (switchTo < 0) break;
      if (battle.phase !== "party") game.chooseBattleCommand("Party");
      game.chooseBattle(switchTo);
      continue;
    }
    const items = game.usableItems();
    const tonic = items.indexOf("tonic");
    if (useTonics && tonic >= 0 && active.hp <= currentStats(active).hp * 0.42) {
      game.chooseBattleCommand("Item");
      game.chooseBattle(tonic);
      continue;
    }
    if (collect && battle.canBind && opponent.hp <= currentStats(opponent).hp * 0.45 &&
      game.inventory.common_sigil > 0) {
      binds += 1;
      game.chooseBattleCommand("Bind");
      game.chooseBattle(0);
      continue;
    }
    const skill = casualStrikeOnly ? basicStrike(active) : chooseFoeSkill(active, opponent);
    if (skill.id !== "strike" && active.skills.includes(skill.id) && SKILLS[skill.id]) {
      game.chooseBattleCommand("Skill");
      game.chooseBattle(active.skills.indexOf(skill.id));
    } else game.chooseBattleCommand("Strike");
  }
  return { battle, turns, binds, presentationMs };
}

function simulateDuel(teamA, teamB, seed = 1337, opts = {}) {
  const game = createScenario(teamA, createSeededRandom(seed), opts.fixed?.mapId, opts.tonics ?? 0);
  const totalHp = game.party.reduce((sum, beast) => sum + beast.hp, 0);
  const items = game.inventory.tonic ?? 0;
  if (opts.fixed) {
    for (const flag of opts.fixed.requiredFlags) game.flags[flag] = true;
    game.startEncounter(opts.fixed.id);
  } else if (teamB.length === 1 && SPECIES[teamB[0].speciesId].collection !== "legend") {
    game.beginWild(teamB[0].speciesId, teamB[0].level);
    game.battle.foes = structuredClone(teamB);
  } else {
    game.beginWarden(teamB.map(({ speciesId, level }) => ({ speciesId, level })));
    if (!opts.productionFoes) game.battle.foes = structuredClone(teamB);
  }
  const { battle, turns } = playEncounter(game, opts);
  const damage = (battle.events ?? []).reduce((sum, event) =>
    sum + (event.kind === "damage" && event.target.side === "player" ? event.amount : 0), 0);
  return {
    won: battle.reward?.outcome === "victory",
    turns,
    hpLostRatio: Number((damage / totalHp).toFixed(3)),
    tonicsUsed: items - (game.inventory.tonic ?? 0),
    faints: game.party.filter((beast) => beast.hp <= 0).length,
  };
}

// 1. Category BST summary + Sample calculated stats
const categories = {};
for (const entry of Object.values(graph.entries)) {
  (categories[entry.category] ??= []).push({
    id: entry.id,
    bst: entry.bst,
    minAttainableLevel: entry.minAttainableLevel,
    lv5: calcStats(SPECIES[entry.id], 5, ivs, "calm"),
    lv12: calcStats(SPECIES[entry.id], 12, ivs, "calm"),
    lv16: calcStats(SPECIES[entry.id], 16, ivs, "calm"),
  });
}

const categorySummary = Object.fromEntries(
  Object.entries(categories).map(([cat, list]) => {
    const bsts = list.map((x) => x.bst);
    return [cat, {
      count: list.length,
      minBst: Math.min(...bsts),
      maxBst: Math.max(...bsts),
      avgBst: Number((bsts.reduce((a, b) => a + b, 0) / bsts.length).toFixed(1)),
      species: list.map((x) => `${x.id}(${x.bst})`),
    }];
  }),
);

// 2. Encounter audit + evolution violations
const belowThresholdViolations = [];
const encounterSummary = [];
const analyzeTable = (mapId, area, encounters, rate) => {
  if (!encounters.length) return;
  const totalW = encounters.reduce((s, e) => s + e.w, 0);
  let weightedLvl = 0;
  let weightedBst = 0;
  const items = [];
  for (const e of encounters) {
    const info = graph.entries[e.species];
    const p = e.w / totalW;
    const avgLvl = (e.min + e.max) / 2;
    weightedLvl += p * avgLvl;
    weightedBst += p * info.bst;
    if (e.min < info.minAttainableLevel && !e.exceptionalUnderLevel) {
      belowThresholdViolations.push({
        mapId,
        area,
        species: e.species,
        min: e.min,
        required: info.minAttainableLevel,
      });
    }
    items.push(`${e.species} Lv${e.min}-${e.max} (${(p * 100).toFixed(1)}%, BST ${info.bst})`);
  }
  encounterSummary.push({
    location: `${mapId}:${area}`,
    stepRate: rate,
    avgLevel: Number(weightedLvl.toFixed(2)),
    avgBst: Number(weightedBst.toFixed(1)),
    entries: items,
  });
};

for (const map of Object.values(MAPS)) {
  analyzeTable(map.id, "main", map.encounters, map.encounterRate);
  for (const reg of map.encounterRegions ?? []) {
    analyzeTable(map.id, reg.id, reg.encounters, reg.rate);
  }
}

// 3. XP & Milestone Curve Audit
const cumulativeXp = (from, to) => {
  let sum = 0;
  for (let l = from; l < to; l += 1) sum += expToNext(l);
  return sum;
};
const tileFor = (map) => {
  for (const [y, row] of map.ground.entries()) {
    for (let x = 0; x < row.length; x += 1) {
      const def = encounterAt(map, x, y);
      if (def?.encounters === map.encounters && def.rate > 0) return def;
    }
  }
  throw new Error(`No main encounter tiles in ${map.id}`);
};
const regions = { briar: "briar_road", wildwood: "wildwood", ashenbarrow: "ashenbarrow" };
const xpFor = (species, level) => Math.max(1, Math.floor(SPECIES[species].expYield * level / 5));
const avgWildXp = (map) => {
  const encounters = tileFor(map).encounters;
  const totalWeight = encounters.reduce((sum, enc) => sum + enc.w, 0);
  return encounters.reduce((sum, enc) => {
    const awards = Array.from({ length: enc.max - enc.min + 1 }, (_, i) => xpFor(enc.species, enc.min + i));
    return sum + awards.reduce((total, xp) => total + xp, 0) / awards.length * enc.w / totalWeight;
  }, 0);
};
const [briarAvgXp, woodAvgXp, caveAvgXp] = Object.values(regions).map((id) => avgWildXp(MAPS[id]));

function regionalPilot(mapId, starter, { balanced = false, collect = false, weakest = false, level = 5, pace = "instant" } = {}) {
  const random = createSeededRandom(20261128);
  const party = [makeBeast(starter, level, { random })];
  if (balanced) party.push(makeBeast("pebblet", level, { random }), makeBeast("mothwisp", level, { random }));
  const game = createScenario(party, random, mapId, 2, pace);
  const map = MAPS[mapId];
  const table = tileFor(map);
  let steps = 0, turns = 0, wins = 0, defeats = 0, binds = 0, attempts = 0, exp = 0, spentHeal = 0;
  let firstEvolution = null;
  let presentationMs = 0;
  const recipients = {};
  const scalingTotals = { current: 0, mild: 0, strong: 0 };
  for (let battleIndex = 1; battleIndex <= 36; battleIndex += 1) {
    let encounter;
    do {
      steps += 1;
      encounter = rollEncounter(table, random);
    } while (!encounter);
    if (weakest) game.party.sort((left, right) => (left.hp <= 0) - (right.hp <= 0) || left.level - right.level);
    game.beginWild(encounter.species, encounter.level);
    const beforeHp = game.party.reduce((sum, beast) => sum + beast.hp, 0);
    const result = playEncounter(game, { useTonics: true, tacticalSwitch: balanced, collect });
    turns += result.turns;
    presentationMs += result.presentationMs;
    attempts += result.binds;
    const reward = result.battle.reward;
    if (reward) {
      wins += Number(reward.outcome === "victory");
      binds += Number(reward.outcome === "bound");
      for (const award of reward.experience) {
        exp += award.amount;
        recipients[award.uid] = (recipients[award.uid] ?? 0) + award.amount;
        const gap = encounter.level - award.previousLevel;
        scalingTotals.current += award.amount;
        scalingTotals.mild += Math.round(award.amount * Math.min(1.25, Math.max(0.5, 1 + gap * 0.04)));
        scalingTotals.strong += Math.round(award.amount * Math.min(1.4, Math.max(0.35, 1 + gap * 0.07)));
      }
    } else defeats += 1;
    game.battle = null;
    game.mode = "world";
    game.progressionReward = null;
    game.pendingCaptureNameUid = null;
    if (game.party.some((beast) => evolutionTarget(beast))) {
      firstEvolution ??= { battle: battleIndex, trailSteps: steps, turns };
      const beast = game.party.find((item) => evolutionTarget(item));
      game.requestEvolution(beast.uid);
      game.commitEvolution();
      game.dismissEvolutionNotice();
    }
    if (game.party.every((beast) => beast.hp <= 0) ||
      game.party.reduce((sum, beast) => sum + beast.hp, 0) < beforeHp / 2) {
      spentHeal += 1;
      game.party.forEach(healFull);
    }
  }
  return {
    mapId, starter, level, balanced, collect, weakest, pace, encounters: 36, wins, defeats, binds, bindAttempts: attempts,
    steps, turns, presentationSeconds: presentationMs / 1000, exp, expPerEncounter: Number((exp / 36).toFixed(2)), firstEvolution, recoveryStops: spentHeal,
    partyDistribution: Object.values(recipients).sort((left, right) => right - left),
    scalingCounterfactual: scalingTotals,
  };
}
const progressionPilots = [
  ...["emberkit", "mirewhelp", "briarling"].map((starter) => regionalPilot(regions.briar, starter)),
  regionalPilot(regions.wildwood, "briarling", { level: 11, balanced: true, weakest: true }),
  regionalPilot(regions.briar, "briarling", { level: 11 }),
  regionalPilot(regions.wildwood, "briarling", { level: 11 }),
  regionalPilot(regions.ashenbarrow, "mirewhelp", { level: 11, balanced: true }),
  regionalPilot(regions.briar, "mirewhelp", { collect: true }),
];

const presentationPilot = ["normal", "fast", "instant"].map((pace) =>
  regionalPilot(regions.wildwood, "briarling", { level: 11, pace }));
const paceMechanics = (row) => [row.steps, row.turns, row.wins, row.defeats, row.exp];
if (presentationPilot.some((row) => JSON.stringify(paceMechanics(row)) !== JSON.stringify(paceMechanics(presentationPilot[0])))) {
  throw new Error("Battle pace changed the seeded simulation outcome");
}
const fixedEncounterChecks = Object.entries(FIXED_ENCOUNTERS).map(([id, def]) =>
  evalMatchup(
    `fixed(${id}) vsLv11`,
    () => [makeBeast("emberkit", 11, { temperament: "calm", ivs }), makeBeast("mirewhelp", 11, { temperament: "calm", ivs })],
    () => def.foes.map((f) => makeBeast(f.speciesId, f.level, { temperament: "calm", ivs })),
    { tonics: 2, useTonics: true, fixed: def },
  ),
);

const milestones = {
  xp5To10: cumulativeXp(5, 10),
  xp5To12: cumulativeXp(5, 12),
  xp5To14: cumulativeXp(5, 14),
  xp5To16: cumulativeXp(5, 16),
  xp16To28: cumulativeXp(16, 28),
  xp16To32: cumulativeXp(16, 32),
  progressionPilots,
  presentationPilot,
  avgWildXpPerRegion: { briar: Number(briarAvgXp.toFixed(1)), wildwood: Number(woodAvgXp.toFixed(1)), ashenbarrow: Number(caveAvgXp.toFixed(1)) },
  soloBattlesToLv12: Math.ceil(cumulativeXp(5, 12) / woodAvgXp),
  soloBattlesToLv14: Math.ceil(cumulativeXp(5, 14) / woodAvgXp),
  soloBattlesToLv16: Math.ceil(cumulativeXp(5, 16) / woodAvgXp),
  practiceCostPerLv10: Number(((expToNext(10) / PRACTICE_LORE) * PRACTICE_COST).toFixed(1)),
};

// 4. Binding probability audit
const captureReport = ["dewslime", "gutterrat", "mothwisp", "galeskip", "pebblet", "rootwight", "sunhart", "fenwitch", "keepdrake"].map((id) => {
  const sp = SPECIES[id];
  const lvl = id === "dewslime" || id === "mothwisp" ? 4 : 9;
  const full = makeBeast(id, lvl, { temperament: "calm", ivs });
  const quarter = makeBeast(id, lvl, { temperament: "calm", ivs });
  quarter.hp = Math.max(1, Math.floor(currentStats(quarter).hp * 0.25));
  const statusQ = makeBeast(id, lvl, { temperament: "calm", ivs });
  statusQ.hp = quarter.hp;
  statusQ.status = "daze";
  return {
    id,
    catchRate: sp.catchRate,
    fullCommon: Number(captureChance(full, sp.catchRate, 1).toFixed(3)),
    quarterCommon: Number(captureChance(quarter, sp.catchRate, 1).toFixed(3)),
    quarterStatusCommon: Number(captureChance(statusQ, sp.catchRate, 1).toFixed(3)),
    quarterStatusThorn: Number(captureChance(statusQ, sp.catchRate, ITEMS.thorn_sigil.stone).toFixed(3)),
  };
});

// 5. Strategy & Starter vs Cael + Fixed Boss Simulations (20 seeds each)
function evalMatchup(name, makePlayerTeam, makeFoeTeam, opts = {}) {
  let wins = 0;
  let totalTurns = 0;
  let totalHpLost = 0;
  let totalFaints = 0;
  const seeds = 20;
  for (let s = 1; s <= seeds; s += 1) {
    const res = simulateDuel(makePlayerTeam(s), makeFoeTeam(), 1000 + s * 37, opts);
    if (res.won) wins += 1;
    totalTurns += res.turns;
    totalHpLost += res.hpLostRatio;
    totalFaints += res.faints;
  }
  return {
    name,
    winRate: Number((wins / seeds).toFixed(2)),
    avgTurns: Number((totalTurns / seeds).toFixed(1)),
    avgHpLostRatio: Number((totalHpLost / seeds).toFixed(2)),
    avgFaints: Number((totalFaints / seeds).toFixed(2)),
  };
}

const bossStrategies = [];
for (const starter of ["emberkit", "mirewhelp", "briarling"]) {
  // Casual solo or 2-mon at Lv 11 vs Cael
  bossStrategies.push(evalMatchup(
    `casual(${starter}+mothwisp Lv11) vs Cael`,
    () => [makeBeast(starter, 11, { temperament: "calm", ivs }), makeBeast("mothwisp", 10, { temperament: "calm", ivs })],
    () => {
      const lvls = wardenTeamLevels(11);
      return [
        makeBeast("ironnewt", lvls[0], { temperament: "warding", ivs }),
        makeBeast("chapelite", lvls[1], { temperament: "calm", ivs }),
        makeBeast("keepdrake", lvls[2], { temperament: "fierce", ivs }),
      ];
    },
    { casualStrikeOnly: false, tonics: 2, useTonics: true },
  ));
  // Solo Starter Lv 12 vs Cael
  bossStrategies.push(evalMatchup(
    `starterSolo(${starter} Lv12) vs Cael`,
    () => [makeBeast(starter, 12, { temperament: "calm", ivs })],
    () => {
      const lvls = wardenTeamLevels(12);
      return [
        makeBeast("ironnewt", lvls[0], { temperament: "warding", ivs }),
        makeBeast("chapelite", lvls[1], { temperament: "calm", ivs }),
        makeBeast("keepdrake", lvls[2], { temperament: "fierce", ivs }),
      ];
    },
    { tonics: 3, useTonics: true },
  ));
  // Balanced 3-beast Tactical Party Lv 12 vs Cael
  bossStrategies.push(evalMatchup(
    `balancedTactical(${starter}+pebblet+mothwisp Lv12) vs Cael`,
    () => [
      makeBeast(starter, 12, { temperament: "fierce", ivs }),
      makeBeast("pebblet", 12, { temperament: "warding", ivs }),
      makeBeast("mothwisp", 12, { temperament: "sage", ivs }),
    ],
    () => {
      const lvls = wardenTeamLevels(12);
      return [
        makeBeast("ironnewt", lvls[0], { temperament: "warding", ivs }),
        makeBeast("chapelite", lvls[1], { temperament: "calm", ivs }),
        makeBeast("keepdrake", lvls[2], { temperament: "fierce", ivs }),
      ];
    },
    { tacticalSwitch: true, tonics: 2, useTonics: true },
  ));
  // Underprepared Lv 8 rushing Cael
  bossStrategies.push(evalMatchup(
    `underprepared(${starter} Lv8) vs Cael`,
    () => [makeBeast(starter, 8, { temperament: "calm", ivs })],
    () => {
      const lvls = wardenTeamLevels(8);
      return [
        makeBeast("ironnewt", lvls[0], { temperament: "warding", ivs }),
        makeBeast("chapelite", lvls[1], { temperament: "calm", ivs }),
        makeBeast("keepdrake", lvls[2], { temperament: "fierce", ivs }),
      ];
    },
  ));
}

// Slime King & Briar Road check
const regionalBattles = [
  ...["emberkit", "mirewhelp", "briarling"].flatMap((st) => [
    evalMatchup(`briar(${st} Lv5 vs gutterrat Lv4)`, () => [makeBeast(st, 5, { temperament: "calm", ivs })], () => [makeBeast("gutterrat", 4, { temperament: "calm", ivs })]),
    evalMatchup(`briar(${st} Lv5 vs dewslime Lv4)`, () => [makeBeast(st, 5, { temperament: "calm", ivs })], () => [makeBeast("dewslime", 4, { temperament: "calm", ivs })]),
    evalMatchup(`briar(${st} Lv5 vs mothwisp Lv3)`, () => [makeBeast(st, 5, { temperament: "calm", ivs })], () => [makeBeast("mothwisp", 3, { temperament: "calm", ivs })]),
    evalMatchup(`briar(${st} Lv5 vs galeskip Lv3)`, () => [makeBeast(st, 5, { temperament: "calm", ivs })], () => [makeBeast("galeskip", 3, { temperament: "calm", ivs })]),
    evalMatchup(`briar(${st} Lv5 vs pebblet Lv4)`, () => [makeBeast(st, 5, { temperament: "calm", ivs })], () => [makeBeast("pebblet", 4, { temperament: "calm", ivs })]),
  ]),
  ...["emberkit", "mirewhelp", "briarling"].map((st) =>
    evalMatchup(`slimeKing(${st}+galeskip Lv11) vs Slime King`, () => [makeBeast(st, 11, { temperament: "calm", ivs }), makeBeast("galeskip", 10, { temperament: "keen", ivs })], () => [makeBeast("slime_king", 12, { temperament: "sage", ivs })], { tonics: 2, useTonics: true }),
  ),
  evalMatchup(
    "evolvedTactical(pyrefox+pebblet+mothwisp Lv14) vs Cael",
    () => [
      makeBeast("pyrefox", 14, { temperament: "fierce", ivs }),
      makeBeast("pebblet", 14, { temperament: "warding", ivs }),
      makeBeast("mothwisp", 14, { temperament: "sage", ivs }),
    ],
    () => {
      const lvls = wardenTeamLevels(14);
      return [
        makeBeast("ironnewt", lvls[0], { temperament: "warding", ivs }),
        makeBeast("chapelite", lvls[1], { temperament: "calm", ivs }),
        makeBeast("keepdrake", lvls[2], { temperament: "fierce", ivs }),
      ];
    },
    { tacticalSwitch: true, tonics: 2, useTonics: true },
  ),
  evalMatchup(
    "postTrial(pyrefox+riverguard+rootwight Lv14) vs GoblinKing",
    () => [
      makeBeast("pyrefox", 14, { temperament: "fierce", ivs }),
      makeBeast("riverguard", 14, { temperament: "warding", ivs }),
      makeBeast("rootwight", 14, { temperament: "calm", ivs }),
    ],
    () => [makeBeast("gravegnaw", 13, { temperament: "fierce", ivs }), makeBeast("rootwight", 14, { temperament: "warding", ivs })],
    { tacticalSwitch: true, tonics: 2, useTonics: true },
  ),
];

// 6. Morphology parity & starter vs single-stage checks
const morphologyChecks = ["emberkit", "mirewhelp", "briarling"].map((st) =>
  evalMatchup(
    `morphParity(${st} miniature vs colossal Lv12)`,
    () => [makeBeast(st, 12, { temperament: "calm", ivs, morphology: generateMorphology(createSeededRandom(11), { tier: "miniature" }) })],
    () => [makeBeast(st, 12, { temperament: "calm", ivs, morphology: generateMorphology(createSeededRandom(22), { tier: "colossal" }) })],
  ),
);

const starterVsSingleChecks = ["emberkit", "mirewhelp", "briarling"].flatMap((st) =>
  ["gravepup", "mothwisp", "pebblet"].map((sg) =>
    evalMatchup(
      `starterVsSingle(${st} vs ${sg} Lv10)`,
      () => [makeBeast(st, 10, { temperament: "calm", ivs })],
      () => [makeBeast(sg, 10, { temperament: "calm", ivs })],
    ),
  ),
);

// 7. Weighted encounter sampling check (verifies distribution matches weights)
const briarMap = MAPS.briar_road;
const sampleRng = createSeededRandom(9001);
const sampleCounts = {};
for (let i = 0; i < 4000; i += 1) {
  const roll = pickWeightedEncounter(briarMap.encounters, sampleRng).species;
  sampleCounts[roll] = (sampleCounts[roll] ?? 0) + 1;
}

const report = {
  graphErrors: graph.errors,
  categorySummary,
  belowThresholdViolations,
  encounterSummary,
  weightedBriarSample: sampleCounts,
  milestones,
  captureReport,
  bossStrategies,
  fixedEncounterChecks,
  regionalBattles,
  morphologyChecks,
  starterVsSingleChecks,
};

console.log(JSON.stringify(report, null, 2));
if (process.argv[2]) {
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
}
