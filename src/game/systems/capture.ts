import { currentStats } from "../content.ts";
import type { Beast } from "../types.ts";
import type { RandomSource } from "../rng.ts";
import { isAdverseStatus } from "./status.ts";

const ROAD_COMPANIONS = new Set(["gutterrat", "dewslime", "galeskip", "pebblet", "mothwisp"]);

export function captureChance(
  foe: Beast,
  catchRate: number,
  stoneBonus: number,
  mastery = 0,
): number {
  const maxHp = currentStats(foe).hp;
  const statusBonus = isAdverseStatus(foe.status) ? 1.4 : 1;
  const raw = (3 * maxHp - 2 * foe.hp) * catchRate * stoneBonus * statusBonus / (3 * maxHp);
  const chance = Math.min(1, Math.max(0, Math.min(.95, raw / 255) + mastery));
  // Preserve stronger sigils and mastery. The menu and the actual roll share this calculation.
  const young = stoneBonus > 0 && catchRate > 0 && foe.level <= 5 && ROAD_COMPANIONS.has(foe.speciesId);
  return young && foe.hp > 0 && foe.hp * 2 <= maxHp ? Math.max(0.8, chance) : chance;
}

export function captureSucceeds(
  foe: Beast,
  catchRate: number,
  stoneBonus: number,
  random: RandomSource,
): boolean {
  return random() < captureChance(foe, catchRate, stoneBonus);
}

export function storeCapturedBeast(
  party: Beast[],
  box: Beast[],
  foe: Beast,
  partyLimit = 4,
): { party: Beast[]; box: Beast[]; destination: "party" | "box" } {
  if (party.length < partyLimit) return { party: [...party, foe], box: [...box], destination: "party" };
  return { party: [...party], box: [...box, foe], destination: "box" };
}
