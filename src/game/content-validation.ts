import { ELEMENTS, ITEMS, MAX_LEVEL, SKILLS, SPECIES } from "./content.ts";
import { FIXED_ENCOUNTERS } from "./encounters.ts";
import { MAPS } from "./maps.ts";
import {
  CONTEXT_ANIMATION_PROFILES,
  DYNAMIC_STRIKE_AFFINITIES,
  TECHNIQUE_ANIMATION_PROFILES,
  type ContextProfileId,
  type TechniqueAnimationProfile,
} from "./render/technique-animation-profiles.ts";
import { analyzeEvolutionGraph, type DerivedSpeciesProgression } from "./systems/species-progression.ts";
import { mapIsRectangular, canStandAt } from "./systems/world.ts";
import { CLASSIFICATIONS, RARITIES } from "./creature-classification.ts";
import { STATUS_NAMES } from "./systems/status.ts";
import type { Encounter } from "./types.ts";
import { validateInteractions, WARP_TABLE } from "./world/interactions.ts";
import { isOccupied } from "./world/movement.ts";
import { NPC_ANIMATIONS } from "./world/npc-animation-registry.ts";

const SKILL_KINDS = new Set(["strike", "spell", "heal", "ward", "hex"]);
const ITEM_KINDS = new Set(["heal", "ether", "status", "revive", "field", "sigil", "key"]);
const ANIMATION_FAMILIES = new Set(["contact", "charge", "tether", "projectile", "stream", "ground", "vertical", "hex", "aura"]);
const REQUIRED_CONTEXT_PROFILES: readonly ContextProfileId[] = [
  "entry",
  "item",
  "bind",
  "flee",
  "switch-out",
  "switch-in",
  "condition-tick",
  "interrupt",
  "knockout",
  "outcome",
  "evolution-handoff",
  "idle",
];
const MAX_EXCEPTIONAL_UNDER_LEVEL_SHARE = 0.01;

export type ContentTables = {
  ELEMENTS: typeof ELEMENTS;
  SPECIES: typeof SPECIES;
  SKILLS: typeof SKILLS;
  ITEMS: typeof ITEMS;
  MAPS: typeof MAPS;
  FIXED_ENCOUNTERS: typeof FIXED_ENCOUNTERS;
  ANIMATION_PROFILES?: Readonly<Record<string, TechniqueAnimationProfile>>;
};

function validateEncounterEntries(
  locationLabel: string,
  encounters: readonly Encounter[],
  speciesTable: ContentTables["SPECIES"],
  derivedEntries: Record<string, DerivedSpeciesProgression>,
  errors: string[],
  checkMaxCap: boolean,
): void {
  const totalWeight = encounters.reduce((sum, entry) => sum + (entry.w > 0 ? entry.w : 0), 0);
  for (const encounter of encounters) {
    if (
      !speciesTable[encounter.species] ||
      !Number.isInteger(encounter.min) ||
      !Number.isInteger(encounter.max) ||
      encounter.min < 1 ||
      encounter.max < encounter.min ||
      (checkMaxCap && encounter.max > MAX_LEVEL) ||
      !Number.isFinite(encounter.w) ||
      encounter.w <= 0
    ) {
      errors.push(`${locationLabel}`);
      continue;
    }
    const sp = speciesTable[encounter.species]!;
    if (sp.collection === "legend") {
      errors.push(`${locationLabel}: legend/boss species "${encounter.species}" cannot appear in wild encounter tables`);
    }
  }
  let underLevelShareSum = 0;
  for (const encounter of encounters) {
    if (
      !speciesTable[encounter.species] ||
      !Number.isInteger(encounter.min) ||
      !Number.isInteger(encounter.max) ||
      encounter.min < 1 ||
      encounter.max < encounter.min ||
      (checkMaxCap && encounter.max > MAX_LEVEL) ||
      !Number.isFinite(encounter.w) ||
      encounter.w <= 0
    ) {
      continue;
    }
    const derived = derivedEntries[encounter.species];
    if (derived && encounter.min < derived.minAttainableLevel) {
      const ex = encounter.exceptionalUnderLevel;
      const share = totalWeight > 0 ? encounter.w / totalWeight : 1;
      underLevelShareSum += share;
      if (
        !ex ||
        !ex.reason.trim() ||
        !Number.isFinite(ex.maxShare) ||
        ex.maxShare <= 0 ||
        ex.maxShare > MAX_EXCEPTIONAL_UNDER_LEVEL_SHARE ||
        share > ex.maxShare
      ) {
        errors.push(
          `${locationLabel}: ${encounter.species} min level ${encounter.min} is below evolution threshold ${derived.minAttainableLevel} (weight share ${(share * 100).toFixed(2)}%)`,
        );
      }
    }
  }
  if (underLevelShareSum > MAX_EXCEPTIONAL_UNDER_LEVEL_SHARE) {
    errors.push(
      `${locationLabel}: combined below-threshold encounter weight share (${(underLevelShareSum * 100).toFixed(2)}%) exceeds ${(MAX_EXCEPTIONAL_UNDER_LEVEL_SHARE * 100).toFixed(0)}% cap`,
    );
  }
}

export function validateContent(tables: ContentTables = { ELEMENTS, SPECIES, SKILLS, ITEMS, MAPS, FIXED_ENCOUNTERS }): string[] {
  const { ELEMENTS: elements, SPECIES: speciesTable, SKILLS: skillsTable, ITEMS: itemsTable, MAPS: mapsTable, FIXED_ENCOUNTERS: fixedEncounters } = tables;
  const errors: string[] = [];
  const speciesIds = new Set(Object.keys(speciesTable));
  const skillIds = new Set(Object.keys(skillsTable));
  const collectionNumbers = new Set<number>();
  for (const [id, species] of Object.entries(speciesTable)) {
    if (id !== species.id) errors.push(`species ${id}: id mismatch`);
    if (!Number.isInteger(species.collectionNumber) || species.collectionNumber < 1) {
      errors.push(`species ${id}: invalid collectionNumber`);
    } else if (collectionNumbers.has(species.collectionNumber)) {
      errors.push(`species ${id}: duplicate collectionNumber ${species.collectionNumber}`);
    } else {
      collectionNumbers.add(species.collectionNumber);
    }
    if (!species.combatRole || !species.combatRole.trim()) {
      errors.push(`species ${id}: missing combatRole`);
    }
    if (!Object.hasOwn(RARITIES, species.rarity) || !Object.hasOwn(CLASSIFICATIONS, species.classification)) errors.push(`species ${id}: invalid rarity or classification`);
    const dim = species.dimensions;
    if (
      !dim ||
      (dim.measurement !== "height" && dim.measurement !== "length") ||
      !Number.isFinite(dim.typicalSizeCm) ||
      dim.typicalSizeCm <= 0 ||
      !Number.isFinite(dim.typicalWeightKg) ||
      dim.typicalWeightKg <= 0
    ) {
      errors.push(`species ${id}: invalid dimensions`);
    }
    if (species.elements.length < 1 || species.elements.length > 2 || new Set(species.elements).size !== species.elements.length || species.elements.some((element) => !Object.hasOwn(elements, element))) errors.push(`species ${id}: invalid elements`);
    if (Object.values(species.base).some((value) => !Number.isFinite(value) || value <= 0)) errors.push(`species ${id}: invalid base stats`);
    if (species.catchRate <= 0 || species.catchRate > 255 || species.expYield <= 0) errors.push(`species ${id}: invalid catch/exp values`);
    let previousLevel = 0;
    for (const learn of species.learnset) {
      if (!skillIds.has(learn.skill) || learn.level < 1 || learn.level < previousLevel || learn.level > MAX_LEVEL) errors.push(`species ${id}: invalid learnset entry`);
      previousLevel = learn.level;
    }
    if (species.evolves && (!speciesIds.has(species.evolves.into) || species.evolves.level < 1 || species.evolves.level > MAX_LEVEL)) errors.push(`species ${id}: invalid evolution`);
  }
  const graph = analyzeEvolutionGraph(speciesTable, MAX_LEVEL);
  errors.push(...graph.errors);
  for (const [id, skill] of Object.entries(skillsTable)) {
    if (id !== skill.id) errors.push(`skill ${id}: id mismatch`);
    if (!elements[skill.element] || !SKILL_KINDS.has(skill.kind) || skill.power < 0 || skill.mp < 0 || skill.accuracy <= 0 || skill.accuracy > 100) errors.push(`skill ${id}: invalid values`);
    if (skill.status && !Object.hasOwn(STATUS_NAMES, skill.status)) errors.push(`skill ${id}: invalid status`);
    if (skill.statusChance !== undefined && (skill.statusChance < 0 || skill.statusChance > 100)) errors.push(`skill ${id}: invalid status chance`);
  }
  for (const [id, item] of Object.entries(itemsTable)) {
    if (id !== item.id || !ITEM_KINDS.has(item.kind) || item.price < 0 || !Number.isFinite(item.price)) errors.push(`item ${id}: invalid identity/economy`);
    if (item.power !== undefined && (!Number.isFinite(item.power) || item.power < 0)) errors.push(`item ${id}: invalid power`);
  }
  for (const [id, map] of Object.entries(mapsTable)) {
    if (id !== map.id || !mapIsRectangular(map) || !canStandAt(map, map.spawn.x, map.spawn.y)) errors.push(`map ${id}: invalid shape or spawn`);
    for (const npc of map.npcs) {
      if (!npc.characterId) continue;
      const flags = Object.fromEntries((npc.requiredFlags ?? []).map((flag) => [flag, true]));
      const here = (x: number, y: number) => x === npc.x && y === npc.y;
      const reserved = here(map.spawn.x, map.spawn.y) || map.warps.some((warp) => here(warp.x, warp.y))
        || Object.values(mapsTable).some((source) => source.warps.some((warp) => warp.to === id && here(warp.tx, warp.ty)))
        || Object.values(WARP_TABLE).some((warp) => warp.to === id && here(warp.x, warp.y));
      if (npc.requiredFlags?.some((flag) => npc.excludedFlags?.includes(flag))) errors.push(`map ${id}: npc ${npc.id} has contradictory progression requirements`);
      if (npc.animation && !Object.hasOwn(NPC_ANIMATIONS[npc.sprite]?.clips ?? {}, npc.animation)) errors.push(`map ${id}: npc ${npc.id} uses an unknown animation`);
      if (reserved || isOccupied(map, flags, npc.x, npc.y, npc)) errors.push(`map ${id}: npc ${npc.id} obstructs a reserved or occupied tile`);
    }
    validateEncounterEntries(`map ${id}: invalid encounter`, map.encounters, speciesTable, graph.entries, errors, true);
    for (const region of map.encounterRegions ?? []) {
      if (region.w <= 0 || region.h <= 0 || region.x < 0 || region.y < 0 || !Number.isFinite(region.rate) || region.rate < 0) errors.push(`map ${id}: invalid encounter region ${region.id}`);
      validateEncounterEntries(`map ${id}: invalid encounter region ${region.id}`, region.encounters, speciesTable, graph.entries, errors, true);
    }
    for (const warp of map.warps) {
      const destination = mapsTable[warp.to];
      if (!canStandAt(map, warp.x, warp.y) || !destination || !canStandAt(destination, warp.tx, warp.ty)) errors.push(`map ${id}: invalid warp`);
    }
  }
  for (const [encId, def] of Object.entries(fixedEncounters)) {
    const map = mapsTable[def.mapId];
    if (!map) errors.push(`encounter ${encId}: unknown map ${def.mapId}`);
    for (const foe of def.foes) {
      if (!speciesIds.has(foe.speciesId)) errors.push(`encounter ${encId}: unknown species ${foe.speciesId}`);
    }
    if (def.uniqueBinding && (!def.canBind || def.foes.length !== 1 || !def.repeatable)) errors.push(`encounter ${encId}: invalid unique pact`);
    if (def.onceFlag && typeof def.onceFlag !== "string") errors.push(`encounter ${encId}: invalid once flag`);
  }
  for (const [id, element] of Object.entries(elements)) {
    const targets = [...element.strong, ...element.weak];
    if (targets.some((target) => !Object.hasOwn(elements, target))) errors.push(`element ${id}: unknown relationship`);
    const clash = element.strong.filter((target) => element.weak.includes(target));
    if (clash.length) errors.push(`element ${id}: ${clash.join(", ")} listed as both strong and weak (weak is unreachable)`);
  }
  errors.push(...validateInteractions(mapsTable));

  const animationProfiles = tables.ANIMATION_PROFILES ?? TECHNIQUE_ANIMATION_PROFILES;
  const expectedSkillProfileIds = new Set([...Object.keys(skillsTable), "strike"]);
  for (const expectedId of expectedSkillProfileIds) {
    if (!Object.hasOwn(animationProfiles, expectedId)) {
      errors.push(`animation-profile ${expectedId}: missing technique animation profile`);
    }
  }
  for (const [profileId, profile] of Object.entries(animationProfiles)) {
    if (!expectedSkillProfileIds.has(profileId)) {
      errors.push(`animation-profile ${profileId}: orphan technique animation profile`);
    }
    if (profile.id !== profileId) errors.push(`animation-profile ${profileId}: id mismatch`);
    if (!ANIMATION_FAMILIES.has(profile.family)) errors.push(`animation-profile ${profileId}: invalid family ${profile.family}`);
    const t = profile.timing;
    if (
      t.announceMs < 0 ||
      t.releaseMs < t.announceMs ||
      t.impactMs < t.releaseMs ||
      t.recoveryStartMs < t.impactMs ||
      t.endMs < t.recoveryStartMs ||
      t.endMs > 900
    ) {
      errors.push(`animation-profile ${profileId}: invalid timing order or duration`);
    }
    if (profile.sound.gain < 0 || profile.sound.gain > 0.12 || profile.sound.frequencyHz <= 0 || profile.sound.durationMs <= 0) {
      errors.push(`animation-profile ${profileId}: invalid sound bounds`);
    }
    if (profile.reducedMotion.visibleMs <= 0) {
      errors.push(`animation-profile ${profileId}: invalid reducedMotion.visibleMs`);
    }
    const skill = skillsTable[profileId];
    if (skill) {
      if (profile.affinity !== skill.element || profile.kind !== skill.kind) {
        errors.push(`animation-profile ${profileId}: affinity/kind mismatch with skill registry`);
      }
    } else if (profileId === "strike" && profile.affinity !== "active-primary") {
      errors.push(`animation-profile strike: expected active-primary affinity`);
    }
  }
  const strikeAffinities = new Set<string>(DYNAMIC_STRIKE_AFFINITIES);
  for (const elId of Object.keys(elements)) {
    if (!strikeAffinities.has(elId)) errors.push(`animation-profile strike: missing dynamic affinity ${elId}`);
  }
  for (const ctxId of REQUIRED_CONTEXT_PROFILES) {
    const ctx = CONTEXT_ANIMATION_PROFILES[ctxId];
    if (!ctx || ctx.impactMs < 0 || ctx.endMs < ctx.impactMs) {
      errors.push(`animation-context ${ctxId}: missing or invalid contextual profile`);
    }
  }

  return errors;
}

export function assertContentValid(): void {
  const errors = validateContent();
  if (errors.length) throw new Error(`Content validation failed:\n${errors.join("\n")}`);
}
