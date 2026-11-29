import { currentStats, typeMod } from "../content.ts";
import { turnOrderSpeed } from "./status.ts";
import type { Beast, ElementId, Skill, StatusId } from "../types.ts";
import type { RandomSource } from "../rng.ts";

export type SkillResolution = {
  hit: boolean;
  critical: boolean;
  damage: number;
  multiplier: number;
};

export function probability(value: number): number {
  return Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
}

/** Battle state persists exact integer HP, MP, damage, and restoration values. */
export function combatAmount(value: number): number {
  return Number.isNaN(value) ? 0 : Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)));
}

export function skillHitChance(skill: Skill, attacker: Beast, bonus = 0, defender?: Beast): number {
  const hostile = skill.kind !== "ward" && skill.kind !== "heal";
  const evasion = hostile && defender?.status === "phase" ? 20 : 0;
  return probability((skill.accuracy + bonus + currentStats(attacker).lck / 20 - evasion) / 100) * 100;
}

export function accuracySucceeds(skill: Skill, attacker: Beast, random: RandomSource, accuracyBonus = 0, defender?: Beast): boolean {
  const chance = skillHitChance(skill, attacker, accuracyBonus, defender);
  return (skill.accuracy >= 100 && chance === 100) || random() * 100 < chance;
}

export function criticalChance(attacker: Beast): number {
  return probability(.06 + currentStats(attacker).lck / 400);
}

export function healingModifier(attacker: Beast): number {
  return attacker.status === "curse" ? .65 : 1;
}

/** Resolve the elemental/stab calculation used by the engine. */
export function resolveElementalDamage(
  attacker: Beast,
  defender: Beast,
  skill: Skill,
  attackerElements: ElementId[],
  defenderElements: ElementId[],
  random: RandomSource,
  accuracyBonus = 0,
): SkillResolution {
  if (!accuracySucceeds(skill, attacker, random, accuracyBonus, defender)) {
    return { hit: false, critical: false, damage: 0, multiplier: 1 };
  }
  if (skill.kind === "heal" || skill.kind === "ward" || skill.kind === "hex" && skill.power === 0) {
    return { hit: true, critical: false, damage: 0, multiplier: 1 };
  }
  const aStats = currentStats(attacker);
  const dStats = currentStats(defender);
  const atkStat = skill.kind === "strike" ? aStats.atk : aStats.mag;
  const defense = skill.kind === "strike" ? dStats.def : dStats.res;
  const defStat = Math.max(1, defense * (1 - probability(skill.penetration ?? 0)));
  const base = Math.floor((2 * attacker.level / 5 + 2) * skill.power * atkStat / defStat / 50) + 2;
  const stab = attackerElements.includes(skill.element) ? 1.25 : 1;
  const multiplier = typeMod(skill.element, defenderElements);
  const critical = random() < criticalChance(attacker);
  const damage = Math.max(1, combatAmount(base * stab * multiplier * (critical ? 1.6 : 1) * (.85 + random() * .15)));
  return { hit: true, critical, damage, multiplier };
}

/**
 * Battle-context damage modifiers the pure resolver does not know about:
 * a warded defender shrugs some harm, a blessed attacker deals more.
 * Kept here (not in resolveElementalDamage) so the resolver stays a pure
 * stat/skill computation and status interactions stay unit-testable.
 */
export function applyCombatContextModifiers(damage: number, attacker: Beast, defender: Beast, ignore?: StatusId): number {
  let out = damage;
  if (defender.status === "ward" && ignore !== "ward") out = Math.floor(out * .7);
  if (defender.status === "exposed" && ignore !== "exposed") out = Math.floor(out * 1.3);
  if (attacker.status === "bless") out = Math.floor(out * 1.15);
  if (attacker.status === "curse") out = Math.floor(out * .8);
  return out;
}

export function statusSucceeds(chance: number, random: RandomSource): boolean {
  return random() < probability(chance / 100);
}

export function spendSkillMp(attacker: Beast, skill: Skill): boolean {
  if (attacker.mp < skill.mp) return false;
  attacker.mp -= skill.mp;
  return true;
}

/** Pure heal computation: actual HP gained, bounded by current max. */
export function healAmount(target: Beast, amount: number): number {
  return Math.min(combatAmount(amount), Math.max(0, currentStats(target).hp - target.hp));
}

export function healBeast(target: Beast, amount: number): number {
  // Delegates to the pure calculation; kept for call sites that want the mutation.
  const gain = healAmount(target, amount);
  target.hp += gain;
  return gain;
}

export function playerActsFirst(player: Beast, foe: Beast, random: RandomSource): boolean {
  // A bound beast always acts last, regardless of the speed tiebreak.
  // When both are bound their speeds zero out and the roll decides.
  const playerBound = player.status === "bind";
  const foeBound = foe.status === "bind";
  if (playerBound !== foeBound) return foeBound;
  return turnOrderSpeed(player) + random() * 8 >= turnOrderSpeed(foe) + random() * 8;
}
