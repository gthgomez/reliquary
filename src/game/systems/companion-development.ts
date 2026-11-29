import type { Beast, Stats } from "../types.ts";

/** A small cosmetic rarity: one alternate palette per 256 stable encounter identities. */
export type CompanionPalette = "standard" | "moonlit";
export const RARE_PALETTE_DENOMINATOR = 256;

export interface DevelopedBeast extends Beast {
  /** Optional for historical saves. Missing values behave as zero. */
  bond?: number;
  /** Optional per-skill use counts, keyed by stable skill ID. */
  skillUses?: Record<string, number>;
  /** Optional cosmetic palette, independent of species/form and combat stats. */
  palette?: CompanionPalette;
}

export const BOND_MILESTONES = [25, 50, 75, 100, 150, 200, 300, 500] as const;
export const SKILL_MASTERY_MILESTONES = [10, 25, 50, 75, 100, 150, 200, 300, 500] as const;

export const TRAINING_ATTRIBUTES = {
  hp: "Health",
  mp: "Mana",
  atk: "Attack",
  def: "Defense",
  mag: "Magic",
  res: "Resistance",
  spd: "Speed",
  lck: "Luck",
} satisfies Record<keyof Stats, string>;
export const TRAINING_ATTRIBUTE_IDS = Object.keys(TRAINING_ATTRIBUTES) as (keyof Stats)[];

export const ASCENSION_REQUIREMENTS = { level: 15, bond: 40, deeds: 12 } as const;
export const ASCENSION_PATHS = {
  vanguard: { name: "Vanguard", attributes: { atk: 12, spd: 8, lck: 4 }, passive: "Physical techniques deal 10% more damage." },
  bulwark: { name: "Bulwark", attributes: { hp: 16, def: 12, res: 8 }, passive: "Incoming technique damage is reduced by 5%." },
  luminary: { name: "Luminary", attributes: { mp: 12, mag: 12, res: 4 }, passive: "Healing techniques restore 15% more Health." },
} as const;
export type AscensionPath = keyof typeof ASCENSION_PATHS;

const MAX_COUNT = Number.MAX_SAFE_INTEGER;
export const TRAINING_MARKS_PER_POINT = 4;

export function recordAttributeTraining(beast: Beast, attribute: keyof Stats, marks: number): boolean {
  if (!Object.hasOwn(TRAINING_ATTRIBUTES, attribute) || !Number.isSafeInteger(marks) || marks <= 0) return false;
  const previous = boundedCount(beast.training?.[attribute], MAX_COUNT);
  const next = Math.min(MAX_COUNT, previous + marks);
  if (next === previous) return false;
  beast.training = { ...beast.training, [attribute]: next };
  return true;
}

export function recordCompanionDeed(beast: Beast): void {
  beast.deeds = Math.min(MAX_COUNT, boundedCount(beast.deeds, MAX_COUNT) + 1);
}

export function canAscend(beast: Beast, chapterWon: boolean): boolean {
  return chapterWon && beast.hp > 0 && !beast.ascension &&
    beast.level >= ASCENSION_REQUIREMENTS.level && (beast.bond ?? 0) >= ASCENSION_REQUIREMENTS.bond &&
    (beast.deeds ?? 0) >= ASCENSION_REQUIREMENTS.deeds;
}

export function ascendCompanion(beast: Beast, path: AscensionPath, chapterWon: boolean): boolean {
  if (!Object.hasOwn(ASCENSION_PATHS, path) || !canAscend(beast, chapterWon)) return false;
  beast.ascension = path;
  return true;
}

export function trainingPoints(beast: Beast, attribute: keyof Stats): number {
  return Math.floor(boundedCount(beast.training?.[attribute], MAX_COUNT) / TRAINING_MARKS_PER_POINT);
}

export interface EarnedAttributeBreakdown {
  lineage: Stats;
  training: Stats;
  ascension: Stats;
}

/** Mutates the freshly calculated stats object. Only the inspection UI needs separate rows. */
export function applyEarnedAttributes(beast: Beast, final: Stats, lineageBonus: number, breakdown?: EarnedAttributeBreakdown): Stats {
  const pathAttributes: Partial<Stats> = beast.ascension ? ASCENSION_PATHS[beast.ascension].attributes : {};
  for (const key of TRAINING_ATTRIBUTE_IDS) {
    const natural = final[key];
    const mastered = Math.min(MAX_COUNT, Math.floor(natural * (1 + lineageBonus)));
    const training = beast.training ? trainingPoints(beast, key) : 0;
    const ascension = pathAttributes[key] ?? 0;
    final[key] = Math.min(MAX_COUNT, mastered + training + ascension);
    if (breakdown) {
      breakdown.lineage[key] = mastered - natural;
      breakdown.training[key] = training;
      breakdown.ascension[key] = ascension;
    }
  }
  return final;
}

export function ascensionDamageTakenMultiplier(beast: Beast): number {
  return beast.ascension === "bulwark" ? .95 : 1;
}

export function ascensionPhysicalMultiplier(beast: Beast): number {
  return beast.ascension === "vanguard" ? 1.1 : 1;
}

export function ascensionHealingMultiplier(beast: Beast): number {
  return beast.ascension === "luminary" ? 1.15 : 1;
}

function boundedCount(value: number | undefined, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.floor(value!)));
}

/** Mutates only the supplied development fields and reports milestones crossed. */
export function awardBond(beast: DevelopedBeast, amount: number): { previous: number; current: number; milestones: number[] } {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Bond award must be a nonnegative finite number");
  const previous = boundedCount(beast.bond, Number.MAX_SAFE_INTEGER);
  const current = Math.min(Number.MAX_SAFE_INTEGER, previous + Math.floor(amount));
  beast.bond = current;
  return { previous, current, milestones: BOND_MILESTONES.filter((milestone) => previous < milestone && current >= milestone) };
}

/** Record one successful use. Repeated actions count; invalid IDs remain caller-validated. */
export function recordSkillUse(beast: DevelopedBeast, skillId: string): { uses: number; milestones: number[] } {
  if (!skillId.trim()) throw new Error("Skill ID is required");
  const uses = Math.min(Number.MAX_SAFE_INTEGER, boundedCount(beast.skillUses?.[skillId], Number.MAX_SAFE_INTEGER) + 1);
  beast.skillUses = { ...(beast.skillUses ?? {}), [skillId]: uses };
  const previous = uses - 1;
  return { uses, milestones: SKILL_MASTERY_MILESTONES.filter((milestone) => previous < milestone && uses >= milestone) };
}

/** Accuracy-only proficiency bonus; callers cap the resulting accuracy at 100%. */
export function skillMasteryAccuracyBonus(uses: number | undefined): number {
  const normalized = boundedCount(uses, Number.MAX_SAFE_INTEGER);
  if (normalized < 10) return 0;
  if (normalized < 25) return 2;
  if (normalized < 50) return 4;
  if (normalized < 75) return 6;
  if (normalized < 100) return 7;
  return 8;
}

/** Technique power continues to grow beyond the early proficiency milestones. */
export function skillMasteryPowerBonus(uses: number | undefined): number {
  return Math.floor(boundedCount(uses, Number.MAX_SAFE_INTEGER) / 50) * .01;
}

/** Bond grants a small, ongoing accuracy benefit at visible relationship ranks. */
export function bondAccuracyBonus(bond: number | undefined): number {
  const normalized = boundedCount(bond, Number.MAX_SAFE_INTEGER);
  if (normalized < 25) return 0;
  return Math.min(8, 1 + Math.floor((normalized - 25) / 50));
}

export function bondPowerBonus(bond: number | undefined): number {
  return Math.floor(boundedCount(bond, Number.MAX_SAFE_INTEGER) / 100) * .01;
}

/** FNV-1a 32-bit hash, intentionally isolated from any mutable gameplay RNG stream. */
export function stableEncounterHash(seed: string | number, speciesId: string): number {
  const value = `${String(seed)}\u0000${speciesId}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function paletteForEncounter(seed: string | number, speciesId: string): CompanionPalette {
  return stableEncounterHash(seed, speciesId) % RARE_PALETTE_DENOMINATOR === 0 ? "moonlit" : "standard";
}
