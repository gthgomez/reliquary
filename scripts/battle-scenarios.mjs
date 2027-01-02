// Shared command driver for seeded, headless combat experiments.
import { SPECIES, SKILLS, currentStats, typeMod } from "../src/game/content.ts";
import { ReliquaryGame } from "../src/game/engine.ts";
import { basicStrike, chooseFoeSkill } from "../src/game/systems/battle-engine.ts";
import { elementalReaction } from "../src/game/systems/affinity-reactions.ts";
import { BATTLE_SIGILS } from "../src/game/world/encounters.ts";
import { WORLD_DUSK_MINUTE } from "../src/game/world/world-time.ts";

export function createSeededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// Advance the actual engine during presentation phases without painting frames.
globalThis.requestAnimationFrame ??= () => 0;

/**
 * Scenario drivers act through the same commands as the UI. Only starting
 * teams, wild tiles, random seeds, and the player's strategy are supplied
 * by the evaluator. Instant pace avoids rendering delays.
 */
export function createScenario(party, random, mapId = "briar_road", tonics = 0, pace = "instant") {
  const game = new ReliquaryGame({ random });
  game.mode = "world";
  game.lifecycle = "booted";
  game.mapId = mapId;
  game.party = structuredClone(party);
  game.inventory = { ...(tonics ? { tonic: tonics } : {}), common_sigil: 12 };
  game.setBattleSpeed(pace);
  return game;
}

export function playEncounter(game, {
  useTonics, tacticalSwitch, casualStrikeOnly, collect, defensive, findReactions, useRestrain, sigil = "common_sigil",
} = {}) {
  const battle = game.battle;
  let turns = 0;
  let binds = 0;
  let presentationMs = 0;
  while (battle.phase !== "win" && battle.phase !== "lose" && turns < 100) {
    if (battle.phase === "intro" || battle.phase === "anim" || battle.phase === "catch") {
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
    if (collect && battle.canBind && opponent.hp <= currentStats(opponent).hp * 0.45 && game.inventory[sigil] > 0) {
      binds += 1;
      game.chooseBattleCommand("Bind");
      game.chooseBattle(BATTLE_SIGILS.filter((id) => game.inventory[id] > 0).indexOf(sigil));
      continue;
    }
    const offered = game.battleSkillIds();
    const available = offered.map((id) => SKILLS[id]).filter((skill) => skill && skill.mp <= active.mp);
    const setup = findReactions && available.find((skill) =>
      skill.element === "tide" && skill.status === "soak" && opponent.status !== "soak" && opponent.status !== "exposed" &&
      available.some((followup) => followup.element === "ice" || followup.element === "lightning"));
    const followup = findReactions && available.find((skill) => elementalReaction(active, opponent, skill));
    const guard = defensive && !active.status && game.battleFoeIntent() && available.find((skill) => skill.id === "brace");
    const restrain = useRestrain && collect && battle.canBind && game.inventory[sigil] > 0 &&
      available.find((skill) => skill.id === "restrain");
    const skill = guard || restrain || followup || setup || (casualStrikeOnly ? basicStrike(active) : chooseFoeSkill(active, opponent, { respectTelegraphs: false }));
    if (skill.id !== "strike" && offered.includes(skill.id)) {
      game.chooseBattleCommand("Skill");
      game.chooseBattle(offered.indexOf(skill.id));
    } else game.chooseBattleCommand("Strike");
  }
  return { battle, turns, binds, presentationMs };
}

export function simulateDuel(teamA, teamB, seed = 1337, opts = {}) {
  const game = createScenario(teamA, createSeededRandom(seed), opts.fixed?.mapId, opts.tonics ?? 0);
  opts.configure?.(game);
  const totalHp = game.party.reduce((sum, beast) => sum + beast.hp, 0);
  const items = game.inventory.tonic ?? 0;
  if (opts.fixed) {
    for (const flag of opts.fixed.requiredFlags) game.flags[flag] = true;
    if (opts.fixed.requiresNight) game.worldMinutes = WORLD_DUSK_MINUTE;
    if (!game.startEncounter(opts.fixed.id)) throw new Error(`Could not start simulated encounter ${opts.fixed.id}`);
  } else if (teamB.length === 1 && SPECIES[teamB[0].speciesId].collection !== "legend") {
    game.beginWild(structuredClone(teamB[0]));
  } else {
    game.beginWarden(structuredClone(teamB));
  }
  const session = game.battleSession;
  const { battle, turns, binds } = playEncounter(game, opts);
  const events = session.view().history;
  if (events[0]?.kind !== "encounter") throw new Error("Balance scenario exceeded the retained event history");
  const damage = events.reduce((sum, event) =>
    sum + (event.kind === "damage" && event.target.side === "player" ? event.amount : 0), 0);
  const interruptions = new Set(events.filter(event => event.kind === "interrupt").map(event => event.actionId));
  const playerActions = events.filter(event => event.kind === "action" && event.actor.side === "player" && !interruptions.has(event.actionId));
  return {
    won: battle.reward?.outcome === "victory",
    bound: battle.reward?.outcome === "bound",
    unfinished: battle.phase !== "win" && battle.phase !== "lose",
    turns,
    hpLostRatio: Number((damage / totalHp).toFixed(3)),
    tonicsUsed: items - (game.inventory.tonic ?? 0),
    faints: game.party.filter((beast) => beast.hp <= 0).length,
    reactions: events.filter((event) => event.kind === "reaction" && event.actor.side === "player").length,
    guards: playerActions.filter((event) => event.action === "Brace").length,
    manaSpent: playerActions.reduce((sum, event) => sum + (SKILLS[event.techniqueId]?.mp ?? 0), 0),
    bindAttempts: binds,
    commonLegendaryVictory: game.chronicle.counters.commonLegendaryVictory ?? 0,
    commonCelestialVictory: game.chronicle.counters.commonCelestialVictory ?? 0,
  };
}
