export type CompanionHealthCondition = "fainted" | "critical";

export function companionHealthCondition(health: number, maxHealth: number): CompanionHealthCondition | null {
  if (health <= 0) return "fainted";
  if (health <= maxHealth / 4) return "critical";
  return null;
}
