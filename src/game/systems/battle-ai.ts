import { currentStats, SKILLS, SPECIES, typeMod } from "../content.ts";
import type { Beast, Skill, StatusId } from "../types.ts";
import { CROWNPOOL_REMATCH } from "../world/crownpool-rematch.ts";
import { REEDCRYPT_WATCH } from "../world/reedcrypt.ts";
import { WESTROAD_WATCH } from "../world/westroad.ts";
import { elementalReaction } from "./affinity-reactions.ts";
import { basicStrike, chooseFoeSkill, plannedFoeSkill } from "./battle-engine.ts";
import { isAdverseStatus } from "./status.ts";

export type FoePlanIntent = Readonly<{
  skillId: string;
  skillName: string;
  kind: "signature" | "stance";
  label: string;
}>;

export type FoePlan = Readonly<{
  skill: Skill;
  intent: FoePlanIntent | null;
  support: boolean;
  stance: boolean;
}>;

type FoeProfile = Readonly<{
  maxSupport: number;
  control?: boolean;
  stance?: "brace" | "star_shelter";
}>;

const ENCOUNTER_PROFILES: Record<string, Record<string, FoeProfile>> = {
  [CROWNPOOL_REMATCH.id]: {
    bogslime: { maxSupport: 2 },
    slime_king: { maxSupport: 2 },
  },
  [REEDCRYPT_WATCH.id]: {
    bogslime: { maxSupport: 2 },
    fenwitch: { maxSupport: 2, control: true },
  },
  [WESTROAD_WATCH.id]: {
    fenwitch: { maxSupport: 2, control: true },
    rootwight: { maxSupport: 2 },
  },
  cairnmaw_trial: {
    cairnmaw: { maxSupport: 2, stance: "brace" },
  },
  vesperion_trial: {
    vesperion: { maxSupport: 2, stance: "star_shelter" },
  },
};

const RESERVED_SIGNATURES: Record<string, string> = {
  cairnmaw: "cairn-breath",
  vesperion: "star-decree",
  slime_king: "tideburst",
  fenwitch: "rune_siphon",
};

const STATUS_UTILITY: Partial<Record<StatusId, number>> = {
  burn: 5,
  poison: 5,
  soak: 6,
  bind: 5,
  daze: 6,
  freeze: 8,
  exposed: 5,
  curse: 6,
  ward: 5,
  bless: 4,
  phase: 5,
};

export function foeProfile(encounterId: string | undefined, speciesId: string): FoeProfile | null {
  return encounterId ? ENCOUNTER_PROFILES[encounterId]?.[speciesId] ?? null : null;
}

export function isPureSupport(skill: Pick<Skill, "kind" | "power">): boolean {
  return skill.power <= 0 || skill.kind === "heal" || skill.kind === "ward";
}

function accuracy(skill: Skill): number {
  return Math.max(0, Math.min(1, (skill.accuracy ?? 100) / 100));
}

function expectedDamage(skill: Skill, foe: Beast, target: Beast): number {
  if (skill.power <= 0 || skill.kind === "heal" || skill.kind === "ward") return 0;
  const atk = currentStats(foe);
  const def = currentStats(target);
  const offensive = skill.kind === "strike" ? atk.atk : atk.mag;
  const rawDefense = skill.kind === "strike" ? def.def : def.res;
  const defense = Math.max(1, rawDefense * (1 - (skill.penetration ?? 0)));
  const base = Math.floor((2 * foe.level / 5 + 2) * skill.power * offensive / defense / 50) + 2;
  const stab = (SPECIES[foe.speciesId]?.elements ?? []).includes(skill.element) ? 1.25 : 1;
  const type = typeMod(skill.element, SPECIES[target.speciesId]?.elements ?? []);
  const reaction = elementalReaction(foe, target, skill)?.damageMultiplier ?? 1;
  const defenseStatus = target.status === "ward" ? 0.7 : target.status === "exposed" ? 1.3 : 1;
  const critChance = Math.min(1, 0.06 + atk.lck / 400);
  const critical = 1 + critChance * 0.6;
  const variance = 0.925;
  return Math.min(
    target.hp,
    Math.max(0, base * stab * type * reaction * defenseStatus * critical * variance * accuracy(skill)),
  );
}

function conditionUtility(skill: Skill, foe: Beast, target: Beast): number {
  if (!skill.status) return 0;
  const reaction = elementalReaction(foe, target, skill);
  if (target.status && target.status !== skill.status && !reaction) return 0;
  if (target.status === skill.status) return 0;
  const base = STATUS_UTILITY[skill.status] ?? 0;
  if (skill.status === "soak" && target.mp <= 0) return 0;
  return base;
}

function stanceFor(
  foe: Beast,
  target: Beast,
  profile: FoeProfile,
  stanceUsed: boolean,
  reserve: number,
): Skill | undefined {
  if (!profile.stance || stanceUsed || target.hp <= 0) return undefined;
  const stats = currentStats(foe);
  const hurt = foe.hp <= stats.hp * 0.45;
  const conditioned = isAdverseStatus(foe.status);
  if (profile.stance === "brace") {
    if (!hurt || foe.status !== null) return undefined;
  } else if (!hurt && !conditioned) return undefined;
  const skill = SKILLS[profile.stance];
  if (!skill || !foe.skills.includes(skill.id)) return undefined;
  if (foe.mp - skill.mp < reserve) return undefined;
  return skill;
}

function profileSkillScore(skill: Skill, foe: Beast, target: Beast, profile: FoeProfile): number {
  if (skill.kind === "heal") {
    const stats = currentStats(foe);
    if (foe.hp >= stats.hp * 0.36) return -Infinity;
    const healed = Math.min(stats.hp - foe.hp, skill.power ?? 0);
    return healed * 1.05 - 0.4 * skill.mp;
  }
  if (skill.kind === "ward") {
    if (isAdverseStatus(foe.status) && !skill.cleanse) return -Infinity;
    if (foe.status === "ward") return -Infinity;
    return 18 - 0.4 * skill.mp;
  }
  if (skill.power <= 0 && !conditionUtility(skill, foe, target)) return -Infinity;
  let score = expectedDamage(skill, foe, target) - 0.4 * skill.mp;
  score += conditionUtility(skill, foe, target);
  if (profile.control && skill.mpDrain && target.mp > 0) {
    score += 0.5 * Math.min(skill.mpDrain, target.mp) * accuracy(skill);
  }
  return score;
}

/** Cael trains his trio to signal a change of pace. Ordinary wild versions
 * keep their own tactics. A plan may be invalidated by a condition or drain. */
function trialTechnique(foe: Beast, target: Beast, round: number, stanceUsed: boolean): Skill | undefined {
  if (foe.status === "freeze") return;
  if (foe.speciesId === "ironnewt" && !stanceUsed && !foe.status &&
    round > 1 && target.status === "ward") {
    // Mirror a Ward once, briefly opening a safe turn to change allies.
    // Brace is Cael's shared zero-cost Pactwarden technique.
    return SKILLS.brace;
  }
  if (foe.speciesId === "chapelite" && round === 3) {
    // Physical pressure after the luminous opening, once per appearance.
    if (foe.skills.includes("ram") && foe.mp >= SKILLS.ram.mp) return SKILLS.ram;
  }
  if (foe.speciesId === "keepdrake" && round === 1 &&
      foe.skills.includes("ironbite") && foe.skills.includes("cinder") && foe.mp >= SKILLS.cinder.mp + SKILLS.ironbite.mp) {
    // Cinder announces the approach of Ironbite. Reserve its mana.
    return SKILLS.cinder;
  }
}

function announcedSkill(skill: Skill, stance = false): FoePlan {
  return {
    skill,
    intent: {
      skillId: skill.id,
      skillName: skill.name,
      kind: stance ? "stance" : "signature",
      label: `Preparing ${skill.name} · if able`,
    },
    support: false,
    stance,
  };
}

export function selectFoePlan(input: {
  foe: Beast;
  target: Beast;
  round: number;
  trial?: boolean;
  encounterId?: string;
  supportUsed?: number;
  stanceUsed?: boolean;
}): FoePlan {
  const { foe, target, round, encounterId } = input;
  const profile = foeProfile(encounterId, foe.speciesId);
  const planned = plannedFoeSkill(foe, round, encounterId);
  if (planned) return announcedSkill(planned);
  if (input.trial) {
    const skill = trialTechnique(foe, target, round, Boolean(input.stanceUsed));
    if (skill) return announcedSkill(skill, skill.kind === "ward");
  }

  if (!profile) {
    return { skill: chooseFoeSkill(foe, target, { encounterId }), intent: null, support: false, stance: false };
  }

  const reserveSkillId = RESERVED_SIGNATURES[foe.speciesId];
  const reserveSkill = reserveSkillId ? SKILLS[reserveSkillId] : undefined;
  const reserve = reserveSkill && foe.skills.includes(reserveSkill.id) && foe.mp >= reserveSkill.mp
    ? reserveSkill.mp
    : 0;
  const stance = stanceFor(foe, target, profile, input.stanceUsed === true, reserve);
  if (stance) return announcedSkill(stance, true);

  const supportUsed = input.supportUsed ?? 0;
  const available = foe.skills
    .map((id) => SKILLS[id])
    .filter((skill): skill is Skill => Boolean(skill))
    .filter((skill) => skill.mp <= foe.mp - reserve)
    .filter((skill) => skill.id !== reserveSkillId)
    .filter((skill) => skill.id !== profile.stance)
    .filter((skill) => !isPureSupport(skill) || supportUsed < profile.maxSupport)
    .filter((skill) => skill.kind !== "heal" || foe.hp < currentStats(foe).hp * 0.36);

  let best = basicStrike(foe);
  let bestScore = expectedDamage(best, foe, target) - 0.4 * best.mp;
  for (const skill of available) {
    const score = profileSkillScore(skill, foe, target, profile);
    if (score > bestScore) {
      bestScore = score;
      best = skill;
    }
  }
  return {
    skill: best,
    intent: null,
    support: isPureSupport(best),
    stance: false,
  };
}
