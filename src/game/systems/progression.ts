import { currentStats, expToNext, MAX_LEVEL, SKILLS, SPECIES } from "../content.ts";
import { describeMorphology } from "./morphology.ts";
import type { Beast, CreatureIdentity, EvolutionNotice, ExperienceAward, Species, Stats } from "../types.ts";

export function creatureIdentity(beast: Beast): CreatureIdentity {
  const { uid, speciesId, nickname } = beast;
  return { uid, speciesId, nickname };
}

export function evolutionTarget(beast: Beast): Species | null {
  const evolution = SPECIES[beast.speciesId]?.evolves;
  return evolution && beast.level >= evolution.level ? SPECIES[evolution.into] ?? null : null;
}

export function knownSkillIds(beast: Beast): string[] {
  return [...new Set([...beast.skills, ...(beast.knownSkills ?? []), ...(beast.pendingSkills ?? [])])]
    .filter((id) => Boolean(SKILLS[id]));
}

function learnSkills(beast: Beast, eligible: string[]): string[] {
  const library = new Set(knownSkillIds(beast));
  const learned: string[] = [];
  for (const id of eligible) {
    if (!SKILLS[id] || library.has(id)) continue;
    learned.push(id);
    library.add(id);
    if (beast.skills.length < 4) beast.skills.push(id);
    else beast.pendingSkills = [...(beast.pendingSkills ?? []), id];
  }
  beast.knownSkills = [...library];
  return learned;
}

function applyResourceGrowth(beast: Beast, before: Stats, after: Stats): void {
  if (beast.hp > 0) beast.hp = Math.max(1, Math.min(after.hp, beast.hp + after.hp - before.hp));
  beast.mp = Math.max(0, Math.min(after.mp, beast.mp + after.mp - before.mp));
}

/** Award EXP and ordinary growth. Evolution eligibility follows the saved species and level. */
export function awardExperience(beast: Beast, xp: number): ExperienceAward {
  if (!Number.isFinite(xp) || xp < 0 || !Number.isFinite(beast.exp + xp)) {
    throw new Error("EXP must be a nonnegative finite number");
  }
  const identity = creatureIdentity(beast);
  const previousLevel = beast.level;
  const previousExp = beast.exp;
  let balance = previousExp + xp;
  let consumed = 0;
  const levels: ExperienceAward["levels"] = [];
  const species = SPECIES[beast.speciesId]!;
  while (beast.level < MAX_LEVEL && balance >= expToNext(beast.level)) {
    const oldLevel = beast.level;
    const threshold = expToNext(oldLevel);
    const beforeStats = currentStats(beast);
    balance -= threshold;
    consumed += threshold;
    beast.level += 1;
    const learnedSkills = learnSkills(beast, species.learnset
      .filter((entry) => entry.level === beast.level).map((entry) => entry.skill));
    const afterStats = currentStats(beast);
    applyResourceGrowth(beast, beforeStats, afterStats);
    levels.push({
      ...identity, previousLevel: oldLevel, newLevel: beast.level,
      previousExp: oldLevel === previousLevel ? previousExp : 0,
      consumedExp: threshold, remainingExp: balance, beforeStats, afterStats, learnedSkills,
    });
  }
  beast.exp = beast.level === MAX_LEVEL ? 0 : balance;
  if (beast.level === MAX_LEVEL && levels.length) levels[levels.length - 1]!.remainingExp = 0;
  return {
    ...identity, previousLevel, previousExp, level: beast.level, exp: beast.exp,
    amount: Math.max(0, consumed + beast.exp - previousExp), levels,
    learnedSkills: levels.flatMap((level) => level.learnedSkills),
    evolutionReady: evolutionTarget(beast) !== null,
  };
}

/** Apply one eligible stage at the creature's current level. */
export function applyEvolution(beast: Beast, expectedSpeciesId: string): Omit<EvolutionNotice, "unlockedReliquary"> | null {
  const to = evolutionTarget(beast);
  if (!to || to.id !== expectedSpeciesId || to.id === beast.speciesId) return null;
  const from = SPECIES[beast.speciesId]!;
  const { uid, nickname, level } = beast;
  const beforeStats = currentStats(beast);
  const before = describeMorphology(beast, from);
  beast.speciesId = to.id;
  // Older saves cannot distinguish an explicitly chosen default name.
  // Only a recorded automatic name can change during evolution.
  if (beast.nicknameCustomized === false && nickname === from.name) beast.nickname = to.name;
  const afterStats = currentStats(beast);
  const after = describeMorphology(beast, to);
  applyResourceGrowth(beast, beforeStats, afterStats);
  const learnedSkills = learnSkills(beast, to.learnset
    .filter((entry) => entry.level <= level).map((entry) => entry.skill));
  return {
    uid, nickname, level, fromSpeciesId: from.id, toSpeciesId: to.id,
    beforeStats, afterStats, learnedSkills,
    beforeSizeCm: before.sizeCm, afterSizeCm: after.sizeCm,
    beforeWeightKg: before.weightKg, afterWeightKg: after.weightKg,
  };
}

export function equipKnownSkill(beast: Beast, id: string, slot: number): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 4 || slot > beast.skills.length ||
    beast.skills.includes(id) || !knownSkillIds(beast).includes(id)) return false;
  beast.knownSkills = knownSkillIds(beast);
  beast.skills[slot] = id;
  beast.pendingSkills = beast.pendingSkills?.filter((skill) => skill !== id);
  return true;
}
