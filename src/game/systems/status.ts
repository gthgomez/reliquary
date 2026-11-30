import { currentStats } from "../content.ts";
import type { Beast, Skill, StatusId } from "../types.ts";

/** Chance a dazed beast fumbles its next attack. */
export const DAZE_FUMBLE_CHANCE = 0.25;
export const DEFAULT_STATUS_DURATION = 3;

export const STATUS_ADJECTIVES: Record<StatusId, string> = {
  burn: "burning",
  soak: "soaked",
  bind: "bound",
  daze: "dazed",
  ward: "warded",
  bless: "blessed",
  freeze: "frozen",
  poison: "poisoned",
  exposed: "exposed",
  phase: "phased",
  curse: "cursed",
};

/** Display nouns for status chips and action details. */
export const STATUS_NAMES: Record<StatusId, string> = {
  burn: "Burn",
  soak: "Soak",
  bind: "Bind",
  daze: "Daze",
  ward: "Ward",
  bless: "Bless",
  freeze: "Freeze",
  poison: "Poison",
  exposed: "Exposed",
  phase: "Phase",
  curse: "Curse",
};

export const STATUS_EFFECTS: Record<StatusId, string> = {
  burn: "Loses 6% of maximum HP each turn, down to 1 HP.",
  soak: "Loses 2 MP each turn and enables Conduct, Freeze and Corrosion.",
  bind: "Acts last and cannot flee. Fire can Ignite the binding.",
  daze: "Has a 25% chance to lose an attempted attack.",
  ward: "Takes 30% less direct damage. Void can Unravel the ward.",
  bless: "Deals 15% more direct damage.",
  freeze: "Cannot attack until thawed. Earth can Shatter the ice.",
  poison: "Loses 9% of maximum HP each turn, down to 1 HP.",
  exposed: "Takes 30% more direct damage.",
  phase: "Incoming hostile techniques lose 20 percentage points of accuracy.",
  curse: "Deals 20% less direct damage and restores 35% less HP with techniques.",
};

export function isAdverseStatus(status: StatusId | null): boolean {
  return status !== null && status !== "ward" && status !== "bless" && status !== "phase";
}

export function canApplyOwnSkillStatus(target: Beast, skill: Skill): boolean {
  return !skill.status || skill.cleanse === true || isAdverseStatus(skill.status) || !isAdverseStatus(target.status);
}

export function clearStatus(target: Beast): void {
  target.status = null;
  target.statusTurns = 0;
}

export function applyStatus(target: Beast, status: StatusId, turns = DEFAULT_STATUS_DURATION): void {
  target.status = status;
  target.statusTurns = turns;
}

export function tickStatus(target: Beast): void {
  if (!target.status) return;
  if (target.status === "burn" || target.status === "poison") {
    const share = target.status === "burn" ? .06 : .09;
    target.hp = Math.max(1, target.hp - Math.floor(currentStats(target).hp * share));
  }
  if (target.status === "soak") target.mp = Math.max(0, target.mp - 2);
  target.statusTurns -= 1;
  if (target.statusTurns <= 0) clearStatus(target);
}

/** Movement speed for acting order: a bound beast keeps moving, but last. */
export function turnOrderSpeed(target: Beast): number {
  if (target.status === "bind") return 0;
  return currentStats(target).spd;
}

/** True when a dazed beast fumbles the attack it was about to make. */
export function dazeFumbles(target: Beast, random: () => number): boolean {
  return target.status === "daze" && random() < DAZE_FUMBLE_CHANCE;
}

export function conditionStopsAction(target: Beast, random: () => number): boolean {
  return target.status === "freeze" || dazeFumbles(target, random);
}
