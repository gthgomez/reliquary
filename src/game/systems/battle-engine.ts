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
  healAmount,
  resolveElementalDamage,
  statusSucceeds,
} from "./combat.ts";
import { applyStatus, STATUS_ADJECTIVES } from "./status.ts";
import type { Beast, Skill, StatusId } from "../types.ts";
import type { RandomSource } from "../rng.ts";

export type SkillEvent =
  | { kind: "miss"; log: string; sfx: "fail" }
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
    };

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
  modifiers: { accuracyBonus?: number; damageMultiplier?: number } = {},
): SkillEvent[] {
  const resolved = resolveElementalDamage(atk, def, skill, SPECIES[atk.speciesId].elements, SPECIES[def.speciesId].elements, random, modifiers.accuracyBonus);
  if (!resolved.hit) {
    return [{ kind: "miss", log: `${atk.nickname}'s ${skill.name} misses.`, sfx: "fail" }];
  }
  if (skill.kind === "heal") {
    return [{
      kind: "heal",
      amount: healAmount(atk, skill.power * (currentStats(atk).mag / 40)),
      log: "",
      sfx: "heal",
    }];
  }
  if (resolved.damage === 0) {
    if (skill.status && ((skill.statusChance ?? 100) >= 100 || statusSucceeds(skill.statusChance ?? 100, random))) {
      const side = skill.kind === "ward" ? ("attacker" as const) : ("defender" as const);
      const target = side === "attacker" ? atk : def;
      return [{
        kind: "status-only",
        side,
        status: skill.status,
        log: `${skill.name}: ${target.nickname} is ${STATUS_ADJECTIVES[skill.status]}.`,
        sfx: "menu",
      }];
    }
    return [{ kind: "status-only", side: "attacker", status: null, log: null, sfx: "menu" }];
  }
  const boosted = Math.floor(applyCombatContextModifiers(resolved.damage, atk, def) * (modifiers.damageMultiplier ?? 1));
  const amount = Math.min(Math.max(0, def.hp - (skill.nonlethal ? 1 : 0)), boosted);
  let log = `${atk.nickname} uses ${skill.name}! ${amount} damage.`;
  if (resolved.multiplier > 1) log += " It bites deep.";
  else if (resolved.multiplier < 1) log += " It glances.";
  if (resolved.critical) log += " A true cut.";
  let status: StatusId | null = null;
  if (skill.status && def.hp - amount > 0 && statusSucceeds(skill.statusChance ?? 0, random)) {
    status = skill.status;
    log += ` ${def.nickname} is ${STATUS_ADJECTIVES[skill.status]}.`;
  }
  return [{ kind: "damage", amount, critical: resolved.critical, multiplier: resolved.multiplier, status, log, sfx: resolved.critical ? "crit" : "hit" }];
}

/**
 * Apply resolution events to the beasts (HP and statuses) and return the
 * battle-log line — null when the log should stay untouched (a zero-power
 * skill with no status). Exported so tests verify application headlessly.
 */
export function applySkillEvents(atk: Beast, def: Beast, skill: Skill, events: SkillEvent[], statusTurns = 3): string | null {
  let log: string | null = null;
  for (const event of events) {
    switch (event.kind) {
      case "miss":
        log = event.log;
        break;
      case "heal": {
        const before = atk.hp;
        atk.hp = Math.min(currentStats(atk).hp, atk.hp + event.amount);
        log = `${atk.nickname} mends for ${atk.hp - before}.`;
        break;
      }
      case "status-only": {
        if (event.status && statusTurns > 0) {
          applyStatus(event.side === "attacker" ? atk : def, event.status, statusTurns);
          log = event.log;
        } else {
          log = null;
        }
        break;
      }
      case "damage": {
        def.hp = Math.max(0, def.hp - event.amount);
        if (event.status && statusTurns > 0) applyStatus(def, event.status, statusTurns);
        log = event.log;
        break;
      }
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

/**
 * Shared tactical skill selector used by both live combat (`engine.foeTurn`)
 * and headless balance evaluation so simulation and gameplay never diverge.
 */
export function chooseFoeSkill(
  foe: Beast,
  target: Beast,
  opts?: { allowHeal?: boolean; allowStatus?: boolean; healThreshold?: number },
): Skill {
  const allowHeal = opts?.allowHeal ?? true;
  const allowStatus = opts?.allowStatus ?? true;
  const healThreshold = opts?.healThreshold ?? 0.36;
  const skills = foe.skills.map((id) => SKILLS[id]).filter((s): s is Skill => Boolean(s));
  const foeStats = currentStats(foe);
  if (allowHeal && foe.hp < foeStats.hp * healThreshold) {
    const heal = skills.find((s) => s.kind === "heal" && foe.mp >= s.mp);
    if (heal) return heal;
  }
  const atkElements = SPECIES[foe.speciesId]?.elements ?? [];
  const defElements = SPECIES[target.speciesId]?.elements ?? [];
  let best = basicStrike(foe);
  const baseStab = atkElements.includes(best.element) ? 1.25 : 1;
  let bestScore = best.power * baseStab * typeMod(best.element, defElements);
  for (const s of skills) {
    if (s.mp > foe.mp || s.kind === "heal") continue;
    if (s.kind === "ward" && (!allowStatus || foe.status !== null)) continue;
    if (s.power === 0 && (!allowStatus || !s.status || target.status !== null)) continue;
    const stab = atkElements.includes(s.element) ? 1.25 : 1;
    const statusBonus = s.status && target.status === null ? 22 : 0;
    const score = (s.power > 0 ? s.power * stab * typeMod(s.element, defElements) : 0) + (s.kind === "ward" ? 18 : statusBonus);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}
