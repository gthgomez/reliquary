import { currentStats, typeMod } from "../content.ts";
import { turnOrderSpeed } from "./status.ts";
import type { Beast, ElementId, Skill } from "../types.ts";
import type { RandomSource } from "../rng.ts";

export type SkillResolution = {
  hit: boolean;
  critical: boolean;
  damage: number;
  multiplier: number;
};

export function skillHitChance(skill: Skill, attacker: Beast, bonus = 0): number {
  return Math.min(100, Math.max(0, skill.accuracy + bonus + currentStats(attacker).lck / 20));
}

export function accuracySucceeds(skill: Skill, attacker: Beast, random: RandomSource, accuracyBonus = 0): boolean {
  return skill.accuracy >= 100 || random() * 100 < skillHitChance(skill, attacker, accuracyBonus);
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
  if (!accuracySucceeds(skill, attacker, random, accuracyBonus)) {
    return { hit: false, critical: false, damage: 0, multiplier: 1 };
  }
  if (skill.kind === "heal" || skill.kind === "ward" || skill.kind === "hex" && skill.power === 0) {
    return { hit: true, critical: false, damage: 0, multiplier: 1 };
  }
  const aStats = currentStats(attacker);
  const dStats = currentStats(defender);
  const atkStat = skill.kind === "strike" ? aStats.atk : aStats.mag;
  const defStat = skill.kind === "strike" ? dStats.def : dStats.res;
  const base = Math.floor((2 * attacker.level / 5 + 2) * skill.power * atkStat / Math.max(1, defStat) / 50) + 2;
  const stab = attackerElements.includes(skill.element) ? 1.25 : 1;
  const multiplier = typeMod(skill.element, defenderElements);
  const critical = random() < .06 + aStats.lck / 400;
  const damage = Math.max(1, Math.floor(base * stab * multiplier * (critical ? 1.6 : 1) * (.85 + random() * .15)));
  return { hit: true, critical, damage, multiplier };
}

/**
 * Battle-context damage modifiers the pure resolver does not know about:
 * a warded defender shrugs some harm, a blessed attacker deals more.
 * Kept here (not in resolveElementalDamage) so the resolver stays a pure
 * stat/skill computation and status interactions stay unit-testable.
 */
export function applyCombatContextModifiers(damage: number, attacker: Beast, defender: Beast): number {
  let out = damage;
  if (defender.status === "ward") out = Math.floor(out * .7);
  if (attacker.status === "bless") out = Math.floor(out * 1.15);
  return out;
}

export function statusSucceeds(chance: number, random: RandomSource): boolean {
  return random() * 100 < chance;
}

export function spendSkillMp(attacker: Beast, skill: Skill): boolean {
  if (attacker.mp < skill.mp) return false;
  attacker.mp -= skill.mp;
  return true;
}

/** Pure heal computation: actual HP gained, bounded by current max. */
export function healAmount(target: Beast, amount: number): number {
  const gain = Math.max(0, Math.floor(amount));
  const healed = Math.min(currentStats(target).hp, target.hp + gain) - target.hp;
  return Math.max(0, healed);
}

export function healBeast(target: Beast, amount: number): number {
  // Delegates to the pure calculation; kept for call sites that want the mutation.
  const before = target.hp;
  target.hp = Math.min(currentStats(target).hp, target.hp + Math.max(0, Math.floor(amount)));
  return target.hp - before;
}

export function playerActsFirst(player: Beast, foe: Beast, random: RandomSource): boolean {
  // A bound beast always acts last, regardless of the speed tiebreak.
  // When both are bound their speeds zero out and the roll decides.
  const playerBound = player.status === "bind";
  const foeBound = foe.status === "bind";
  if (playerBound !== foeBound) return foeBound;
  return turnOrderSpeed(player) + random() * 8 >= turnOrderSpeed(foe) + random() * 8;
}
