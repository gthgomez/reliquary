import { MAX_LEVEL, PRACTICE_COST, PRACTICE_LORE } from "../content.ts";
import type { Beast } from "../types";

export function leadActionHint(index: number, beast: Beast): string | null {
  if (index === 0) return "Party lead — walks the road and enters battle first.";
  if (beast.hp <= 0) return "Cannot lead while fallen. Heal or revive first.";
  return null;
}

export function practiceActionHint(beast: Beast, gold: number): string | null {
  if (beast.hp <= 0) return "Training needs a companion on their feet.";
  if (beast.level >= MAX_LEVEL) return "Already at the level cap.";
  if (gold < PRACTICE_COST) return `Training costs ${PRACTICE_COST} Crowns. You have ${gold}.`;
  return null;
}

export function practiceEnabledHint(): string {
  return `Training: pay ${PRACTICE_COST} cr · gain ${PRACTICE_LORE} EXP · does not restore HP or MP.`;
}
