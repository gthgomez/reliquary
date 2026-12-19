/**
 * Battle resolution core (issue #34, stage 1): skill use resolves to an
 * event list — pure, deterministic under an injected RandomSource, importable
 * headlessly with no DOM/audio/React imports.
 *
 * The engine stays presentation: it applies the events to the beasts, plays
 * the sound, and writes the battle log. Log strings are produced HERE so the
 * battle record is part of the tested resolution, not scattered call sites.
 */
import { currentStats, SKILLS, SPECIES, typeMod } from "../content.ts";
import {
  applyCombatContextModifiers,
  combatAmount,
  healAmount,
  healingModifier,
  resolveElementalDamage,
  statusSucceeds,
} from "./combat.ts";
import { elementalReaction, type ElementalReactionId } from "./affinity-reactions.ts";
import { applyStatus, canApplyOwnSkillStatus, clearStatus, DEFAULT_STATUS_DURATION, isAdverseStatus, STATUS_ADJECTIVES } from "./status.ts";
import { CROWNPOOL_REMATCH } from "../world/crownpool-rematch.ts";
import { REEDCRYPT_WATCH } from "../world/reedcrypt.ts";
import { WESTROAD_WATCH } from "../world/westroad.ts";
import type { Beast, Skill, StatusId } from "../types.ts";
import type { RandomSource } from "../rng.ts";

type SkillEffects = {
  reaction?: ElementalReactionId;
  status?: StatusId | null;
  statusSide?: "attacker" | "defender";
  statusTurns?: number;
  resistedStatus?: StatusId;
  consumes?: "attacker" | "defender";
  cleanse?: boolean;
  drainedMp?: number;
  restoredHp?: number;
};

export type SkillEvent =
  | { kind: "miss"; log: string; sfx: "fail" }
  | (SkillEffects & (
  | { kind: "heal"; amount: number; log: string; sfx: "heal" }
  | { kind: "status-only"; side: "attacker" | "defender"; status: StatusId | null; log: string | null; sfx: "menu" }
  | {
      kind: "damage";
      amount: number;
      critical: boolean;
      multiplier: number;
      /** Status to apply to the defender after the HP deduction, if rolled. */
      status: StatusId | null;
      log: string;
      sfx: "crit" | "hit";
    }));

export type SkillModifiers = {
  accuracyBonus?: number;
  damageMultiplier?: number;
  defenseMultiplier?: number;
  healMultiplier?: number;
  statusDuration?: (status: StatusId, nominalDuration: number) => number;
};

function resolvedStatus(
  status: StatusId | undefined,
  side: "attacker" | "defender",
  duration: number,
  modifiers: SkillModifiers,
): SkillEffects {
  if (!status) return { status: null };
  const allowed = side === "defender" && isAdverseStatus(status)
    ? (modifiers.statusDuration?.(status, duration) ?? duration) : duration;
  const turns = Math.min(duration, combatAmount(allowed));
  return turns > 0 ? { status, statusSide: side, statusTurns: turns } : { status: null, resistedStatus: status };
}

/**
 * Resolve one skill use between two beasts. Consumes the RandomSource in the
 * engine's historical order (accuracy → crit → variance → status chance) so
 * seeded runs replay identically to the pre-extraction engine.
 */
export function resolveSkillUse(
  atk: Beast,
  def: Beast,
  skill: Skill,
  random: RandomSource,
  modifiers: SkillModifiers = {},
): SkillEvent[] {
  const resolved = resolveElementalDamage(atk, def, skill, SPECIES[atk.speciesId].elements, SPECIES[def.speciesId].elements, random, modifiers.accuracyBonus);
  if (!resolved.hit) {
    return [{ kind: "miss", log: `${atk.nickname}'s ${skill.name} misses.`, sfx: "fail" }];
  }
  const reaction = elementalReaction(atk, def, skill);
  const cleanup: SkillEffects = reaction ? { reaction: reaction.id, consumes: reaction.target } : {};
  if (skill.cleanse && isAdverseStatus(atk.status)) cleanup.cleanse = true;
  const side = reaction?.target ?? (skill.kind === "ward" || skill.kind === "heal" ? "attacker" : "defender");
  const statusTarget = side === "attacker" ? atk : def;
  const selfBlocked = side === "attacker" && !canApplyOwnSkillStatus(atk, skill);
  const resolveStatus = (canApply: boolean, regularChance: number, alwaysRoll = false) => {
    if (!canApply || selfBlocked) return { status: null };
    if (reaction) return resolvedStatus(reaction.replacement?.status, side, reaction.replacement?.turns ?? 0, modifiers);
    const rolled = skill.status && ((!alwaysRoll && regularChance >= 100) || statusSucceeds(regularChance, random));
    return resolvedStatus(rolled ? skill.status : undefined, side, DEFAULT_STATUS_DURATION, modifiers);
  };
  if (skill.kind === "heal") {
    return [{
      kind: "heal",
      ...cleanup,
      ...resolveStatus(true, skill.statusChance ?? 100),
      amount: healAmount(atk, skill.power * (currentStats(atk).mag / 40) * healingModifier(atk) * (modifiers.healMultiplier ?? 1)),
      log: "",
      sfx: "heal",
    }];
  }
  if (resolved.damage === 0) {
    const effects = resolveStatus(true, skill.statusChance ?? 100);
    return [{
      kind: "status-only",
      ...cleanup,
      ...effects,
      side,
      status: effects.status ?? null,
      log: effects.status ? `${skill.name}: ${statusTarget.nickname} is ${STATUS_ADJECTIVES[effects.status]}.`
        : cleanup.cleanse ? `${skill.name} clears ${atk.nickname}'s condition.`
        : selfBlocked ? `${atk.nickname}'s condition prevents ${skill.name}.` : null,
      sfx: "menu",
    }];
  }
  const ignoredStatus = reaction?.target === "defender" && reaction.removeBeforeDamage ? reaction.condition : undefined;
  const contextDamage = applyCombatContextModifiers(resolved.damage, atk, def, ignoredStatus);
  const boosted = Math.max(1, combatAmount(contextDamage * (modifiers.damageMultiplier ?? 1) *
    (modifiers.defenseMultiplier ?? 1) * (reaction?.damageMultiplier ?? 1)));
  const amount = Math.min(Math.max(0, def.hp - (skill.nonlethal ? 1 : 0)), boosted);
  let log = `${atk.nickname} uses ${skill.name}! ${amount} damage.`;
  if (resolved.multiplier > 1) log += " It bites deep.";
  else if (resolved.multiplier < 1) log += " It glances.";
  if (resolved.critical) log += " A true cut.";
  const effects = resolveStatus(side === "attacker" || def.hp - amount > 0, skill.statusChance ?? 0, true);
  if (reaction) log += ` ${reaction.name}!`;
  if (effects.status) log += ` ${statusTarget.nickname} is ${STATUS_ADJECTIVES[effects.status]}.`;
  const drainedMp = Math.min(def.mp, combatAmount(skill.mpDrain ?? 0));
  const restoredHp = healAmount(atk, amount * (skill.drain ?? 0) * healingModifier(atk) * (modifiers.healMultiplier ?? 1));
  return [{
    kind: "damage", ...cleanup, ...effects, amount, critical: resolved.critical, multiplier: resolved.multiplier,
    status: effects.status ?? null, log, sfx: resolved.critical ? "crit" : "hit",
    ...(drainedMp ? { drainedMp } : {}), ...(restoredHp ? { restoredHp } : {}),
  }];
}

/**
 * Apply resolution events to the beasts (HP and statuses) and return the
 * battle-log line — null when the log should stay untouched (a zero-power
 * skill with no status). Exported so tests verify application headlessly.
 */
export function applySkillEvents(atk: Beast, def: Beast, skill: Skill, events: SkillEvent[], statusTurns?: number): string | null {
  let log: string | null = null;
  for (const event of events) {
    if (event.kind === "miss") {
      log = event.log;
      continue;
    }
    if (event.consumes) clearStatus(event.consumes === "attacker" ? atk : def);
    if (event.cleanse) clearStatus(atk);
    switch (event.kind) {
      case "heal": {
        const before = atk.hp;
        atk.hp += event.amount;
        log = `${atk.nickname} mends for ${atk.hp - before}.`;
        break;
      }
      case "status-only": {
        log = statusTurns === 0 && event.status ? null : event.log;
        break;
      }
      case "damage": {
        def.hp = Math.max(0, def.hp - event.amount);
        def.mp = Math.max(0, def.mp - (event.drainedMp ?? 0));
        atk.hp += event.restoredHp ?? 0;
        log = event.log;
        break;
      }
    }
    const turns = statusTurns ?? event.statusTurns ?? DEFAULT_STATUS_DURATION;
    if (event.status && turns > 0) {
      const side = event.statusSide ?? (event.kind === "status-only" ? event.side : "defender");
      applyStatus(side === "attacker" ? atk : def, event.status, turns);
    }
  }
  void skill;
  return log;
}

export function basicStrike(b: Beast): Skill {
  return {
    id: "strike",
    name: "Strike",
    element: SPECIES[b.speciesId]!.elements[0]!,
    kind: "strike",
    power: 45,
    accuracy: 100,
    mp: 0,
    desc: "A plain blow.",
  };
}

type FoeTactic = { skill: string; firstRound: number; interval?: number };

const FOE_TACTICS: Record<string, FoeTactic> = {

  dewslime: { skill: "soak", firstRound: 1 },
  mothwisp: { skill: "gleam", firstRound: 1 },
  galeskip: { skill: "gust", firstRound: 1 },
  pebblet: { skill: "ram", firstRound: 1 },
  ironnewt: { skill: "ram", firstRound: 1 },
  chapelite: { skill: "gleam", firstRound: 1 },
  keepdrake: { skill: "ironbite", firstRound: 2, interval: 3 },
  cairnmaw: { skill: "cairn-breath", firstRound: 1, interval: 3 },
  vesperion: { skill: "star-decree", firstRound: 2, interval: 3 },
};

const ENCOUNTER_TACTICS: Record<string, Record<string, FoeTactic>> = {
  [CROWNPOOL_REMATCH.id]: {
    bogslime: { skill: "soak", firstRound: 1 },
    slime_king: { skill: "tideburst", firstRound: 1, interval: 3 },
  },
  [REEDCRYPT_WATCH.id]: {
    bogslime: { skill: "soak", firstRound: 1 },
    fenwitch: { skill: "rune_siphon", firstRound: 1, interval: 3 },
  },
  [WESTROAD_WATCH.id]: {
    fenwitch: { skill: "rune_siphon", firstRound: 2, interval: 3 },
    rootwight: { skill: "rootgrasp", firstRound: 1, interval: 4 },
  },
};

function foeTactic(foe: Beast, encounterId?: string): FoeTactic | undefined {
  if (foe.speciesId === "gutterrat" && foe.level === 2) return { skill: "nip", firstRound: 1 };
  return (encounterId ? ENCOUNTER_TACTICS[encounterId]?.[foe.speciesId] : undefined) ?? FOE_TACTICS[foe.speciesId];
}

/** Display and execution use the same round, measured from this foe's entry. */
export function plannedFoeSkill(foe: Beast, round: number, encounterId?: string): Skill | undefined {
  if (foe.status === "freeze") return;
  const tactic = foeTactic(foe, encounterId);
  if (!tactic || !foe.skills.includes(tactic.skill)) return;
  const elapsed = round - tactic.firstRound;
  if (elapsed !== 0 && (elapsed < 0 || !tactic.interval || elapsed % tactic.interval !== 0)) return;
  const skill = SKILLS[tactic.skill];
  return skill && skill.mp <= foe.mp ? skill : undefined;
}

/**
 * Shared tactical skill selector used by both live combat (`engine.foeTurn`)
 * and headless balance evaluation so simulation and gameplay never diverge.
 */
export function chooseFoeSkill(
  foe: Beast,
  target: Beast,
  opts?: { allowHeal?: boolean; allowStatus?: boolean; healThreshold?: number; respectTelegraphs?: boolean; encounterId?: string },
): Skill {
  const allowHeal = opts?.allowHeal ?? true;
  const allowStatus = opts?.allowStatus ?? true;
  const healThreshold = opts?.healThreshold ?? 0.36;
  const skills = foe.skills.map((id) => SKILLS[id]).filter((s): s is Skill => Boolean(s));
  const tactic = opts?.respectTelegraphs === false ? undefined : foeTactic(foe, opts?.encounterId);
  const reservedSkill = tactic?.interval ? tactic.skill : undefined;
  const signature = skills.find((skill) => skill.id === reservedSkill);
  const spendableMana = foe.mp - (signature && foe.mp >= signature.mp ? signature.mp : 0);
  const available = skills.filter((skill) => skill.id !== reservedSkill && skill.mp <= spendableMana);
  const foeStats = currentStats(foe);
  if (allowHeal && foe.hp < foeStats.hp * healThreshold) {
    const heal = available.find((s) => s.kind === "heal");
    if (heal) return heal;
  }
  const atkElements = SPECIES[foe.speciesId]?.elements ?? [];
  const defElements = SPECIES[target.speciesId]?.elements ?? [];
  let best = basicStrike(foe);
  const baseStab = atkElements.includes(best.element) ? 1.25 : 1;
  let bestScore = best.power * baseStab * typeMod(best.element, defElements);
  for (const s of available) {
    if (s.kind === "heal") continue;
    if (s.kind === "ward" && (!allowStatus || (foe.status !== null && !s.cleanse))) continue;
    if (s.power === 0 && (!allowStatus || !s.status || target.status !== null)) continue;
    const stab = atkElements.includes(s.element) ? 1.25 : 1;
    const statusBonus = s.status && target.status === null ? 22 : 0;
    const reaction = elementalReaction(foe, target, s);
    const score = (s.power > 0 ? s.power * stab * typeMod(s.element, defElements) * (reaction?.damageMultiplier ?? 1) : 0) + (s.kind === "ward" ? 18 : statusBonus);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}
