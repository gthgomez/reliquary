import { recoverPaintedPosition } from "./world/painted-footprints.ts";
import { z } from "zod";
import { currentStats, ITEMS, MAX_LEVEL, setLineageStatBonus, SKILLS, SPECIES } from "./content.ts";
import { MAPS } from "./maps.ts";
import { MORPHOLOGY_MASS_MAX, MORPHOLOGY_MASS_MIN, MORPHOLOGY_SIZE_MAX, MORPHOLOGY_SIZE_MIN, NEUTRAL_MORPHOLOGY } from "./systems/morphology.ts";
import type { Beast, GameSave, Stats, StatusId } from "./types.ts";
import { DIRS, isOccupied } from "./world/movement.ts";
import { isNpcPresent } from "./world/npc-presence.ts";
import { withElderhallRevisited } from "./world/elderhall-revisited.ts";
import { withBrambleInnAtNight } from "./world/bramble.ts";
import { starterPactFlag } from "./world/object-state.ts";
import { isLegacyCoordinateValid, resolveSafeSpawn } from "./world/reachability.ts";
import { ELDERHALL_WORLD_REVISION } from "./build-flags.ts";
import { getLineageCompanionBonus, getRootLineageId, isChronicleState, migrateChronicleState, type ChronicleState } from "./systems/chronicle.ts";
import { emptyCombatResearch, normalizeCombatResearch } from "./systems/combat-knowledge.ts";
import { ASCENSION_PATHS, TRAINING_ATTRIBUTES, type AscensionPath } from "./systems/companion-development.ts";
import { STATUS_NAMES } from "./systems/status.ts";
import { INITIAL_WORLD_MINUTES, isNight } from "./world/world-time.ts";
import { MAX_JOURNEY_SEED_VALUE } from "./world/journey-seed.ts";

// v10 combined the two v9 previews. v11 added Hollow Crown / Ashvale.
// v12 adds strict combatResearch observation persistence across saves.
export const SAVE_VERSION = 12;
export const SAVE_RESUMED_MESSAGE = "The lantern remembers.";
// Preview gate posts change collision; a preview save must not be silently
// mistaken for a compatible production-world save.
export const WORLD_REVISION = ELDERHALL_WORLD_REVISION;
export const SAVE_KEY = "reliquary.save.v3";
export const SAVE_BACKUP = "reliquary.save.v3.bak";
export const SAVE_FORWARD_KEY = "reliquary.save.forward";
export const LEGACY_SAVE_KEY = "reliquary.save.v2";
export const LEGACY_SAVE_BACKUP = "reliquary.save.v2.bak";
export const LEGACY_V1_KEY = "reliquary.save.v1";
export const LEGACY_V1_BACKUP = "reliquary.save.v1.bak";
const NAME_DRAFT_KEY = `reliquary.name-draft.${WORLD_REVISION}`;

const SAVE_SLOTS = [SAVE_KEY, SAVE_BACKUP, LEGACY_SAVE_KEY, LEGACY_SAVE_BACKUP, LEGACY_V1_KEY, LEGACY_V1_BACKUP];

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type ReadableSaveStorage = Pick<SaveStorage, "getItem"> & Partial<SaveStorage>;

const statSchema = z.object({
  hp: z.number().finite().positive(), mp: z.number().finite().positive(),
  atk: z.number().finite().positive(), def: z.number().finite().positive(),
  mag: z.number().finite().positive(), res: z.number().finite().positive(),
  spd: z.number().finite().positive(), lck: z.number().finite().positive(),
}).strict();

const morphologySchema = z.object({
  size: z.number().finite().min(MORPHOLOGY_SIZE_MIN).max(MORPHOLOGY_SIZE_MAX),
  mass: z.number().finite().min(MORPHOLOGY_MASS_MIN).max(MORPHOLOGY_MASS_MAX),
}).strict();

const speciesRecordSchema = z.object({
  smallestCm: z.number().finite().positive().optional(),
  largestCm: z.number().finite().positive().optional(),
  lightestKg: z.number().finite().positive().optional(),
  heaviestKg: z.number().finite().positive().optional(),
  encounteredMinCm: z.number().finite().positive().optional(),
  encounteredMaxCm: z.number().finite().positive().optional(),
  boundCount: z.number().int().nonnegative().optional(),
  defeatedCount: z.number().int().nonnegative().optional(),
}).strict();

const baseBeastFields = {
  uid: z.string().min(1), speciesId: z.string().min(1), nickname: z.string().min(1).max(40),
  level: z.number().int().min(1).max(MAX_LEVEL), exp: z.number().finite().nonnegative(),
  hp: z.number().finite().nonnegative(), mp: z.number().finite().nonnegative(),
  ivs: statSchema, temperament: z.enum(["fierce", "warding", "keen", "sage", "stalwart", "lucid", "wild", "calm"]),
  skills: z.array(z.string().min(1)).max(4),
  pendingSkills: z.array(z.string().min(1)).max(16).optional(),
  status: z.enum(["burn", "soak", "bind", "daze", "ward", "bless"]).nullable(),
  statusTurns: z.number().int().nonnegative(),
};

const beastSchema = z.object({
  ...baseBeastFields,
  morphology: morphologySchema.optional(),
}).strict();

const creatureIdentityFields = {
  uid: z.string().min(1), speciesId: z.string().refine((id) => Boolean(SPECIES[id])),
  nickname: z.string().min(1).max(40),
};
const level = z.number().int().min(1).max(MAX_LEVEL);
const amount = z.number().finite().nonnegative();
const skillIds = z.array(z.string().refine((id) => Boolean(SKILLS[id]))).max(Object.keys(SKILLS).length);
const levelGrowthSchema = z.object({
  ...creatureIdentityFields, previousLevel: level, newLevel: level,
  previousExp: amount, consumedExp: amount, remainingExp: amount,
  beforeStats: statSchema, afterStats: statSchema, learnedSkills: skillIds,
}).strict();
const experienceSchema = z.object({
  ...creatureIdentityFields, previousLevel: level, level,
  previousExp: amount, exp: amount, amount, levels: z.array(levelGrowthSchema).max(MAX_LEVEL - 1),
  learnedSkills: skillIds, evolutionReady: z.boolean(),
}).strict();
const rewardSchema = z.object({
  outcome: z.enum(["victory", "bound", "training"]),
  opponent: z.object(creatureIdentityFields).strict().optional(),
  gold: amount.int(), items: z.record(z.string().refine((id) => Boolean(ITEMS[id])), amount.int()),
  experience: z.array(experienceSchema).max(4), discoveries: z.array(creatureIdentityFields.speciesId),
}).strict();
const evolutionSchema = z.discriminatedUnion("phase", [
  z.object({ phase: z.literal("accepted"), creature: z.object(creatureIdentityFields).strict(), toSpeciesId: creatureIdentityFields.speciesId }).strict(),
  z.object({ phase: z.literal("applied"), notice: z.object({
    uid: creatureIdentityFields.uid, nickname: creatureIdentityFields.nickname,
    fromSpeciesId: creatureIdentityFields.speciesId, toSpeciesId: creatureIdentityFields.speciesId, level,
    beforeStats: statSchema, afterStats: statSchema, learnedSkills: skillIds,
    beforeSizeCm: amount, afterSizeCm: amount, beforeWeightKg: amount, afterWeightKg: amount,
    unlockedReliquary: z.boolean(),
  }).strict() }).strict(),
]);
const currentBeastSchema = beastSchema.extend({
  knownSkills: skillIds.optional(), nicknameCustomized: z.boolean().optional(),
  pendingSkills: skillIds.optional(),
});

const saveFields = {
  playerName: z.string().min(1).max(40), mapId: z.string().min(1),
  x: z.number().int(), y: z.number().int(), dir: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  gold: z.number().int().nonnegative(), playTime: z.number().finite().nonnegative(),
  party: z.array(beastSchema).max(4), box: z.array(beastSchema),
  inventory: z.record(z.string().min(1), z.number().int().nonnegative()),
  flags: z.record(z.string(), z.boolean()), seen: z.record(z.string(), z.boolean()), caught: z.record(z.string(), z.boolean()),
};

export const GameSaveV1Schema = z.object({ version: z.literal(1), ...saveFields }).strict();
export const GameSaveV2Schema = z.object({ version: z.literal(2), ...saveFields }).strict();
export const GameSaveV3Schema = z.object({ version: z.literal(3), worldRevision: z.number().int(), ...saveFields }).strict();
const collectionFields = {
  habitats: z.record(z.string().min(1), z.array(z.string().min(1))).optional(),
  records: z.record(z.string().min(1), speciesRecordSchema).optional(),
  milestones: z.record(z.string().min(1), z.boolean()).optional(),
};
export const GameSaveV4Schema = z.object({
  version: z.literal(4), worldRevision: z.number().int(), ...saveFields, ...collectionFields,
}).strict();
const v5Fields = {
  worldRevision: z.number().int(), ...saveFields, ...collectionFields,
  party: z.array(currentBeastSchema).max(4), box: z.array(currentBeastSchema),
  progressionReward: rewardSchema.optional(), evolutionPresentation: evolutionSchema.optional(),
};
export const GameSaveV5Schema = z.object({ version: z.literal(5), ...v5Fields }).strict();
const developedBeastSchema = currentBeastSchema.extend({
  bond: z.number().int().nonnegative().optional(),
  skillUses: z.record(z.string().refine((id) => id === "strike" || Boolean(SKILLS[id])), z.number().int().nonnegative()).optional(),
  palette: z.enum(["standard", "moonlit"]).optional(),
  evolutionHistory: z.array(creatureIdentityFields.speciesId).max(Object.keys(SPECIES).length).optional(),
});
const v6Fields = {
  ...v5Fields,
  party: z.array(developedBeastSchema).max(4), box: z.array(developedBeastSchema),
  chronicle: z.custom<ChronicleState>(isChronicleState).optional(),
  worldMinutes: z.number().int().nonnegative().optional(),
  journeySeed: z.number().int().min(0).max(MAX_JOURNEY_SEED_VALUE).optional(),
  encounterSteps: z.number().int().nonnegative().optional(),
};
export const GameSaveV6Schema = z.object({ version: z.literal(6), ...v6Fields }).strict();
const trainedBeastSchema = developedBeastSchema.extend({
  status: z.enum(Object.keys(STATUS_NAMES) as StatusId[]).nullable(),
  training: z.partialRecord(z.enum(Object.keys(TRAINING_ATTRIBUTES) as (keyof Stats)[]), z.number().int().nonnegative()).optional(),
  ascension: z.enum(Object.keys(ASCENSION_PATHS) as AscensionPath[]).optional(),
  deeds: z.number().int().nonnegative().optional(),
});

const trainedSaveFields = {
  ...v6Fields,
  party: z.array(trainedBeastSchema).max(4), box: z.array(trainedBeastSchema),
  combatResearch: z.unknown().optional(),
};
const trainedSaveSchema = z.object({
  version: z.literal([7, 8, 9, 10, 11, SAVE_VERSION]), ...trainedSaveFields,
}).strict().refine((data) => data.version >= 12 || data.combatResearch === undefined, {
  message: "combatResearch is only supported in save version 12 and later",
});
export const GameSaveSchema = z.object({
  version: z.literal(SAVE_VERSION), ...trainedSaveFields,
}).strict();
const companionContentIds = z.object({
  speciesId: baseBeastFields.speciesId, skills: baseBeastFields.skills,
  evolutionHistory: z.array(z.string()).optional(),
  knownSkills: z.array(z.string()).optional(), pendingSkills: baseBeastFields.pendingSkills,
});
const saveContentIds = z.object({
  mapId: saveFields.mapId,
  party: z.array(companionContentIds), box: z.array(companionContentIds),
  seen: saveFields.seen, caught: saveFields.caught, inventory: saveFields.inventory,
  habitats: collectionFields.habitats, records: collectionFields.records,
  chronicle: z.object({ lineages: z.record(z.string(), z.unknown()) }).optional(),
});

function browserStorage(): SaveStorage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; }
  catch { return null; }
}

// A draft is local and disposable. The committed save holds the companion's
// pending-offer flag so an absent, corrupt or mismatched draft cannot retarget it.
export function readNameDraft(uid: string, source: ReadableSaveStorage | null = browserStorage()): string | undefined {
  try {
    const raw = source?.getItem(NAME_DRAFT_KEY);
    if (!raw) return undefined;
    const draft = JSON.parse(raw);
    if (draft?.uid === uid && typeof draft.value === "string" && draft.value.length <= 40) return draft.value;
  } catch { /* An unavailable draft falls back to the current nickname. */ }
  return undefined;
}

export function writeNameDraft(uid: string, value: string | null, target: SaveStorage | null = browserStorage()): void {
  try {
    if (value !== null) target?.setItem(NAME_DRAFT_KEY, JSON.stringify({ uid, value }));
    else if (readNameDraft(uid, target) !== undefined) target?.removeItem(NAME_DRAFT_KEY);
  } catch { /* Draft storage cannot prevent in-memory naming. */ }
}

function normalizeBeasts(
  save: GameSave,
  clampOverflow: boolean,
): { party: GameSave["party"]; box: GameSave["box"] } | null {
  const ids = new Set<string>();
  const normalizeList = (list: GameSave["party"]): GameSave["party"] | null => {
    const out: GameSave["party"] = [];
    for (const beast of list) {
      if (ids.has(beast.uid) || !Object.hasOwn(SPECIES, beast.speciesId)) return null;
      ids.add(beast.uid);
      if (beast.skills.some((skill) => !SKILLS[skill])) return null;
      if (beast.pendingSkills?.some((skill) => !SKILLS[skill])) return null;
      const morphology = beast.morphology ?? { ...NEUTRAL_MORPHOLOGY };
      const skills = [...new Set(beast.skills)];
      const pendingSkills = beast.pendingSkills ? [...new Set(beast.pendingSkills)].filter((id) => !skills.includes(id)) : undefined;
      const knownSkills = [...new Set([...skills, ...(beast.knownSkills ?? []), ...(pendingSkills ?? [])])];
      // Returning companions may already be past the new lesson. Keep equipped
      // moves and decisions intact, offering the move only in the library.
      const spark = SPECIES[beast.speciesId]!.learnset.find(({ skill }) => skill === "flickerspark");
      if (spark && beast.level >= spark.level && !knownSkills.includes(spark.skill)) knownSkills.push(spark.skill);
      const normalizedBeast: Beast = {
        ...beast, morphology, skills, pendingSkills, knownSkills,
        exp: beast.level === MAX_LEVEL ? 0 : beast.exp,
      };
      if (save.chronicle) {
        setLineageStatBonus(normalizedBeast, getLineageCompanionBonus(save.chronicle, getRootLineageId(beast.speciesId)));
      }
      const stats = currentStats(normalizedBeast);
      if (normalizedBeast.hp > stats.hp || normalizedBeast.mp > stats.mp) {
        if (!clampOverflow) return null;
        normalizedBeast.hp = Math.min(normalizedBeast.hp, stats.hp);
        normalizedBeast.mp = Math.min(normalizedBeast.mp, stats.mp);
      }
      out.push(normalizedBeast);
    }
    return out;
  };
  const party = normalizeList(save.party);
  const box = party ? normalizeList(save.box) : null;
  if (!party || !box) return null;
  if (Object.keys(save.inventory).some((id) => !ITEMS[id])) return null;
  if (hasUnavailableSpeciesRecords(save)) return null;
  return { party, box };
}

function hasUnavailableSpeciesRecords(save: Pick<GameSave, "seen" | "caught" | "habitats" | "records">): boolean {
  return [save.seen, save.caught, save.habitats, save.records].some((records) =>
    records && Object.keys(records).some((id) => !Object.hasOwn(SPECIES, id)));
}

/**
 * How to treat the save's position during validation:
 * - "none": the coordinate must still be standable (same-revision corruption guard).
 * - "legacy": v1/v2 coordinates are untrusted — reject walls outright, then relocate.
 * - "relocated": the coordinate was valid when the save was written against an
 *   older world; trust it and let resolveSafeSpawn move it if the world moved.
 */
function validateSemantics(save: GameSave, options: { migrate?: "none" | "legacy" | "relocated"; loading?: boolean }): GameSave | null {
  if (!Object.hasOwn(MAPS, save.mapId)) return null;
  const baseMap = MAPS[save.mapId]!;
  const worldMinutes = save.worldMinutes ?? INITIAL_WORLD_MINUTES;
  const night = isNight(worldMinutes);
  const map = withBrambleInnAtNight(withElderhallRevisited(baseMap, night), night, save.flags);
  const migrate = options.migrate ?? "none";
  const chronicle = save.chronicle ?? migrateChronicleState(undefined, save);
  const normalizedBeasts = normalizeBeasts({ ...save, chronicle }, migrate !== "none");
  if (!normalizedBeasts) return null;
  const beasts = [...normalizedBeasts.party, ...normalizedBeasts.box];
  let flags = save.flags;
  if (flags.starter && !beasts.some((beast) => flags[`first_pact_uid:${beast.uid}`])) {
    const pending = beasts.filter((beast) => flags[`name_offer_starter:${beast.uid}`]);
    const lineage = beasts.filter((beast) => flags[starterPactFlag(getRootLineageId(beast.speciesId))]);
    const founder = pending.length === 1 ? pending[0] : pending.length === 0 && lineage.length === 1 ? lineage[0] : undefined;
    if (founder) flags = { ...flags, [`first_pact_uid:${founder.uid}`]: true };
  }
  const evolution = save.evolutionPresentation;
  if (evolution) {
    const evolved = evolution.phase === "applied";
    const identity = evolved ? evolution.notice : evolution.creature;
    const owner = [...normalizedBeasts.party, ...normalizedBeasts.box].find((beast) => beast.uid === identity.uid);
    if (!owner) return null;
    if (evolved) {
      if (owner.speciesId !== evolution.notice.toSpeciesId || owner.level !== evolution.notice.level ||
        SPECIES[evolution.notice.fromSpeciesId]?.evolves?.into !== evolution.notice.toSpeciesId) return null;
    } else {
      const target = SPECIES[owner.speciesId]?.evolves;
      if (owner.speciesId !== evolution.creature.speciesId || !target || target.into !== evolution.toSpeciesId ||
        owner.level < target.level) return null;
    }
  }
  let { x, y } = save;
  if (migrate === "legacy") {
    if (!isLegacyCoordinateValid(map, x, y)) return null;
    ({ x, y } = resolveSafeSpawn(map, { x, y }, save.flags));
  } else if (migrate === "relocated") {
    // Preserve a valid old location even when it is disconnected from the
    // current default spawn; only moved or obstructed tiles need relocation.
    if (isOccupied(map, save.flags, x, y)) ({ x, y } = resolveSafeSpawn(map, { x, y }, save.flags));
  } else if (isOccupied(map, save.flags, x, y)) {
    const restored = options.loading && recoverPaintedPosition(map, flags, x, y);
    if (restored) {
      ({ x, y } = restored);
    } else {
      // A same-version save can predate a recurring character's placement.
      const newcomer = map.npcs.find((npc) => npc.characterId && npc.x === x && npc.y === y && isNpcPresent(npc, flags));
      if (!newcomer || isOccupied(map, flags, x, y, newcomer)) return null;
      const neighbor = Object.values(DIRS).map(({ x: dx, y: dy }) => ({ x: x + dx, y: y + dy }))
        .find((point) => !isOccupied(map, flags, point.x, point.y)
          && !map.warps.some((warp) => warp.x === point.x && warp.y === point.y));
      ({ x, y } = neighbor ?? map.spawn);
    }
  }
  let combatResearch = emptyCombatResearch();
  if (save.combatResearch !== undefined) {
    const normalizedResearch = normalizeCombatResearch(save.combatResearch);
    if (!normalizedResearch) return null;
    combatResearch = normalizedResearch;
  }
  return { ...save, ...normalizedBeasts, flags, chronicle, combatResearch, worldMinutes, x, y, version: SAVE_VERSION, worldRevision: WORLD_REVISION };
}

function migrateParsed(value: unknown): GameSave | null {
  if (!value || typeof value !== "object" || !("version" in value)) return null;
  const version = value.version;
  if (typeof version === "number" && version >= 6 && version <= SAVE_VERSION) {
    const parsed = (version === 6 ? GameSaveV6Schema : trainedSaveSchema).safeParse(value);
    if (!parsed.success || parsed.data.worldRevision > WORLD_REVISION) return null;
    // A save written against an older world may stand where tiles have since
    // solidified: relocate it like the legacy paths instead of discarding it.
    const worldChanged = parsed.data.worldRevision < WORLD_REVISION;
    return validateSemantics(parsed.data as GameSave, { migrate: worldChanged ? "relocated" : "none", loading: true });
  }
  if (version === 3 || version === 4 || version === 5) {
    const parsed = (version === 5 ? GameSaveV5Schema : version === 4 ? GameSaveV4Schema : GameSaveV3Schema).safeParse(value);
    if (!parsed.success) return null;
    if (parsed.data.worldRevision > WORLD_REVISION) return null;
    const draft = { ...parsed.data, version: SAVE_VERSION, worldRevision: WORLD_REVISION } as GameSave;
    return validateSemantics(draft, { migrate: "relocated" });
  }
  if (version === 2) {
    const parsed = GameSaveV2Schema.safeParse(value);
    if (!parsed.success) return null;
    const draft = { ...parsed.data, version: SAVE_VERSION, worldRevision: WORLD_REVISION } as GameSave;
    return validateSemantics(draft, { migrate: "legacy" });
  }
  if (version === 1) {
    const parsed = GameSaveV1Schema.safeParse(value);
    if (!parsed.success) return null;
    const draft = { ...parsed.data, version: SAVE_VERSION, worldRevision: WORLD_REVISION } as GameSave;
    return validateSemantics(draft, { migrate: "legacy" });
  }
  return null;
}

export function parseSave(raw: string): GameSave | null {
  try { return migrateParsed(JSON.parse(raw)); } catch { return null; }
}

export function cloneSave(save: GameSave): GameSave {
  return structuredClone(save);
}

/** Exact bytes produced by current-schema validation and normalization. */
export type SerializedSave = string & { readonly __validatedSave: unique symbol };

export function serializeSave(save: GameSave): SerializedSave | null {
  if (save.version > SAVE_VERSION || (save.worldRevision ?? WORLD_REVISION) > WORLD_REVISION) return null;
  const normalized = { ...save, version: SAVE_VERSION, worldRevision: WORLD_REVISION } as GameSave;
  if (!GameSaveSchema.safeParse(normalized).success) return null;
  const validated = validateSemantics(normalized, { migrate: "none" });
  if (!validated) return null;
  return JSON.stringify(validated) as SerializedSave;
}

/** Undefined means the primary could not be read. Null means a verified empty slot. */
export function readPrimarySave(source: Pick<SaveStorage, "getItem"> | null = browserStorage()): string | null | undefined {
  try { return source?.getItem(SAVE_KEY); } catch { return undefined; }
}

export function loadSaveRecord(source: ReadableSaveStorage | null = browserStorage()): { save: GameSave | null; primary: string | null | undefined } {
  const primary = readPrimarySave(source);
  if (!source) return { save: null, primary };
  for (const key of SAVE_SLOTS) {
    try {
      const raw = key === SAVE_KEY ? primary : source.getItem(key);
      if (!raw) continue;
      const save = parseSave(raw);
      if (save) return { save, primary };
    } catch {
      // Try the next recovery slot; a failing storage read must not crash boot.
    }
  }
  return { save: null, primary };
}

export function loadSave(source: ReadableSaveStorage | null = browserStorage()): GameSave | null {
  return loadSaveRecord(source).save;
}

function isForwardSave(raw: string): boolean {
  let parsed: { version?: unknown; worldRevision?: unknown } | null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Unreadable JSON is not a known forward save; nothing to preserve.
    return false;
  }
  if (!parsed) return false;
  if (typeof parsed.worldRevision === "number" && parsed.worldRevision > WORLD_REVISION) return true;
  if (typeof parsed.version !== "number") return false;
  if (parsed.version > SAVE_VERSION) return true;

  // Independently published v9 previews shared a format number while
  // supporting different content. Preserve an unavailable record intact.
  if (parsed.version < 9) return false;
  const content = saveContentIds.safeParse(parsed);
  if (!content.success) return false;
  const save = content.data;
  return !Object.hasOwn(MAPS, save.mapId) || hasUnavailableSpeciesRecords(save)
    || Object.keys(save.inventory).some((id) => !Object.hasOwn(ITEMS, id))
    || Object.keys(save.chronicle?.lineages ?? {}).some((id) => !Object.hasOwn(SPECIES, id))
    || [...save.party, ...save.box].some(({ speciesId, evolutionHistory, skills, knownSkills, pendingSkills }) =>
      !Object.hasOwn(SPECIES, speciesId) || evolutionHistory?.some((id) => !Object.hasOwn(SPECIES, id))
      || [skills, knownSkills, pendingSkills].some((ids) => ids?.some((id) => !Object.hasOwn(SKILLS, id))));
}

/** Return exact bytes for export, including a newer save preserved by a previous write. */
export function findNewerSave(source: ReadableSaveStorage | null = browserStorage()): string | null {
  if (!source) return null;
  for (const key of [...SAVE_SLOTS, SAVE_FORWARD_KEY]) {
    try {
      const raw = source.getItem(key);
      if (raw && isForwardSave(raw)) return raw;
    } catch {
      // An unavailable slot must not hide a newer record in another slot.
    }
  }
  return null;
}

/** A rollback can archive a record that the restored build can now import. */
export function findArchivedSave(source: ReadableSaveStorage | null = browserStorage()): string | null {
  try {
    const raw = source?.getItem(SAVE_FORWARD_KEY);
    return raw && parseSave(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Preserve a save written by a NEWER build before an older build overwrites
 * it: a primary or backup slot would otherwise be destroyed by a version
 * this build cannot even parse. Refuse the overwrite unless an exact copy
 * is preserved; a different forward archive must not be displaced.
 */
function protectForwardSave(
  target: SaveStorage,
  previous: string | null,
): "safe" | "archive-occupied" | "storage-failed" {
  if (previous === null || !isForwardSave(previous)) return "safe";
  // Storage errors propagate to writeSave's failure handler before any primary
  // write, backup rotation or legacy cleanup can occur.
  const archived = target.getItem(SAVE_FORWARD_KEY);
  if (archived !== null) return archived === previous ? "safe" : "archive-occupied";
  target.setItem(SAVE_FORWARD_KEY, previous);
  return target.getItem(SAVE_FORWARD_KEY) === previous ? "safe" : "storage-failed";
}

export function writeSave(save: GameSave, target: SaveStorage | null = browserStorage()): boolean {
  const text = serializeSave(save);
  return text !== null && writeSerializedSave(text, target) === "verified";
}

/** The only other primary this writer could have installed without seeing its readback. */
export interface SaveWriteHistory {
  /** An ongoing journey can advance while a write awaits readback. File replacement uses exact consent. */
  readonly advance?: boolean;
  unconfirmed?: { next: SerializedSave; previous: string | null; backupBefore: string | null };
}

export function writeSerializedSave(
  text: SerializedSave,
  target: SaveStorage | null = browserStorage(),
  expectedPrimary?: string | null,
  history?: SaveWriteHistory,
): "verified" | "already-written" | "failed" | "conflict" {
  if (!target) return "failed";
  let hadLegacySlots = false;
  try {
    const primary = target.getItem(SAVE_KEY);
    const landed = expectedPrimary !== undefined && primary === text;
    const attempt = history?.unconfirmed;
    if (landed && attempt?.next !== text) {
      if (history) delete history.unconfirmed;
      return "already-written";
    }
    const owned = history?.advance && attempt ? primary === attempt.next || primary === attempt.previous : primary === expectedPrimary;
    if (!landed && expectedPrimary !== undefined && !owned) return "conflict";
    const predecessor = landed && attempt ? attempt.previous : primary;
    const previous = predecessor ?? target.getItem(LEGACY_SAVE_KEY) ?? target.getItem(LEGACY_V1_KEY);
    const hasBackupCandidate = previous !== null && parseSave(previous) !== null;
    const backupBefore = hasBackupCandidate ? target.getItem(SAVE_BACKUP) : null;
    if (landed && attempt && backupBefore !== attempt.backupBefore) {
      // Another writer has already rotated the slot. Its rollback point belongs to that transaction.
      if (history) delete history.unconfirmed;
      return "already-written";
    }
    hadLegacySlots =
      target.getItem(LEGACY_SAVE_KEY) !== null
      || target.getItem(LEGACY_SAVE_BACKUP) !== null
      || target.getItem(LEGACY_V1_KEY) !== null
      || target.getItem(LEGACY_V1_BACKUP) !== null;
    if (protectForwardSave(target, previous) !== "safe") return "failed";
    // A distinct newer backup can stay in its slot while the player saves
    // their active run. A failed attempt to preserve the backup still vetoes
    // the write before any durable primary change.
    const backupProtection = hasBackupCandidate
      ? protectForwardSave(target, backupBefore)
      : "safe";
    if (backupProtection === "storage-failed") return "failed";
    // Write the primary and verify exact readback before rotating backups or removing legacy slots.
    if (expectedPrimary !== undefined && target.getItem(SAVE_KEY) !== primary) return "conflict";
    if (!landed) {
      if (history) history.unconfirmed = { next: text, previous: primary, backupBefore };
      try {
        target.setItem(SAVE_KEY, text);
        if (target.getItem(SAVE_KEY) !== text && (expectedPrimary === undefined || readPrimarySave(target) !== text)) return "failed";
      } catch {
        if (readPrimarySave(target) !== text) return "failed";
      }
    }
    // Backup rotation is best-effort — under quota a failed backup must not
    // undo a durable primary write.
    if (hasBackupCandidate && backupProtection === "safe") {
      try {
        if (target.getItem(SAVE_BACKUP) === backupBefore && target.getItem(SAVE_KEY) === text) target.setItem(SAVE_BACKUP, previous);
      } catch { /* primary is durable */ }
    }
    if (hadLegacySlots) {
      for (const key of [LEGACY_SAVE_KEY, LEGACY_SAVE_BACKUP, LEGACY_V1_KEY, LEGACY_V1_BACKUP]) {
        try {
          const legacy = target.getItem(key);
          // Unknown forward records keep their original slot. Cleanup must not
          // discard them or compete with a different record in the archive.
          if (legacy !== null && !isForwardSave(legacy)) target.removeItem(key);
        } catch { /* retain unreadable legacy slots: primary is durable */ }
      }
    }
    if (history) delete history.unconfirmed;
    // This writer finished its own replacement, including a retry of its pending write.
    return "verified";
  } catch {
    return "failed";
  }
}

export function hasSave(source: ReadableSaveStorage | null = browserStorage()): boolean {
  return loadSave(source) !== null;
}

export function clearSave(target: SaveStorage | null = browserStorage()): void {
  if (!target) return;
  for (const key of [SAVE_KEY, SAVE_BACKUP, SAVE_FORWARD_KEY, LEGACY_SAVE_KEY, LEGACY_SAVE_BACKUP, LEGACY_V1_KEY, LEGACY_V1_BACKUP, NAME_DRAFT_KEY]) {
    try { target.removeItem(key); } catch { /* storage unavailable */ }
  }
}
