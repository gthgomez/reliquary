import { ELEMENTS, ELEMENT_LIST, SPECIES } from "../content.ts";
import type { CreatureClassification, ElementId, NaturalRarity, StatusId } from "../types.ts";
import { AFFINITY_REACTIONS, type ElementalReactionId } from "./affinity-reactions.ts";
import { BRIAR_SURVEY } from "../world/briar-habitats.ts";
import { analyzeEvolutionGraph } from "./species-progression.ts";
import { legitimateResearchMetrics, type CombatResearchV1 } from "./combat-knowledge.ts";

export interface LineageChronicle {
  defeats: number;
  captures: number;
  escapes: number;
  sightings: number;
  knowledge: number;
}

export interface ChronicleState {
  version: 1;
  lineages: Record<string, LineageChronicle>;
  totals: LineageChronicle;
  counters: Record<string, number>;
  merchants: Record<string, number>;
  merchantItems: Record<string, number>;
  displayTitle: string;
}

export type ChronicleEvent = ({
  type: keyof LineageChronicle | "bindingFailure";
  lineageId: string;
} | {
  type: "movement" | "itemUse" | "interaction" | "discovery" | "evolve" | "skillUse" | "skillMiss" | "blockedStep" | "damage" | "healing" | "statusTaken" | "questComplete" | "battleLost" | "lodgeLesson";
  lineageId?: string;
  locationId?: string;
  discoveryId?: string;
  itemId?: string;
  skillId?: string;
  npcId?: string;
  statusId?: string;
} | {
  type: "purchase" | "sale";
  merchantId: string;
  itemId: string;
} | {
  type: "affinityUse" | "affinityVictory" | "affinityResearch";
  affinityId: ElementId;
} | {
  type: "specimenSighted" | "specimenDefeated" | "specimenBound";
  rarity: NaturalRarity;
  classification: CreatureClassification;
} | {
  type: "reaction";
  reactionId: ElementalReactionId;
} | {
  type: "contractComplete";
  contractId: string;
} | {
  type: "ascension" | "firstPactVictory" | "commonLegendaryVictory" | "commonCelestialVictory";
}) & {
  amount?: number;
  committed: boolean;
};

export interface ChronicleLegacyHistory {
  seen?: Record<string, boolean>;
  caught?: Record<string, boolean>;
  records?: Record<string, { defeatedCount?: number; boundCount?: number }>;
}

const EMPTY_COUNTS = (): LineageChronicle => ({ defeats: 0, captures: 0, escapes: 0, sightings: 0, knowledge: 0 });
const GRAPH = analyzeEvolutionGraph(SPECIES).entries;
const COUNTERS = ["defeats", "captures", "escapes", "sightings", "knowledge"] as const;

const DAMAGE_MILESTONES = [
  { at: 10, bonus: .01, title: (family: string) => `${family} Scout` },
  { at: 30, bonus: .02, title: (family: string) => `${family} Tracker` },
  { at: 50, bonus: .03, title: (family: string) => `${family} Hunter` },
  { at: 100, bonus: .04, title: (family: string) => `${family} Stalker` },
  { at: 250, bonus: .05, title: (family: string) => `${family} Slayer` },
  { at: 500, bonus: .07, title: (family: string) => `${family} Bane` },
  { at: 1_000, bonus: .10, title: (family: string) => `Scourge of ${family}` },
  { at: 10_000, bonus: .20, title: (family: string) => `Watch of the ${family}` },
  { at: 100_000, bonus: 1, title: (family: string) => `Living Legend of ${family}` },
] as const;

const MAX_COUNT = Number.MAX_SAFE_INTEGER;
const addCount = (current: number, amount: number) => Math.min(MAX_COUNT, current + amount);
const isRoot = (id: string) => Object.hasOwn(SPECIES, id) && getRootLineageId(id) === id;

export function createChronicleState(): ChronicleState {
  return { version: 1, lineages: {}, totals: EMPTY_COUNTS(), counters: {}, merchants: {}, merchantItems: {}, displayTitle: "Wanderer" };
}

export function getRootLineageId(speciesId: string, entries = GRAPH): string {
  return entries[speciesId]?.familyRoot ?? speciesId;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(MAX_COUNT, Math.floor(value)) : 0;
}

/** Upgrade persisted data and fold old species keyed history into root lineages. */
export function migrateChronicleState(raw: unknown, legacy: ChronicleLegacyHistory = {}): ChronicleState {
  if (isChronicleState(raw)) return raw;
  const state = createChronicleState();
  const speciesIds = new Set([
    ...Object.keys(legacy.seen ?? {}), ...Object.keys(legacy.caught ?? {}), ...Object.keys(legacy.records ?? {}),
  ]);
  for (const speciesId of speciesIds) {
    if (!Object.hasOwn(SPECIES, speciesId)) continue;
    const root = getRootLineageId(speciesId);
    const record = legacy.records?.[speciesId];
    const target = state.lineages[root] ?? (state.lineages[root] = EMPTY_COUNTS());
    target.defeats = addCount(target.defeats, count(record?.defeatedCount));
    target.captures = addCount(target.captures, record?.boundCount === undefined ? Number(Boolean(legacy.caught?.[speciesId])) : count(record.boundCount));
    target.sightings = addCount(target.sightings, Number(Boolean(legacy.seen?.[speciesId])));
  }
  for (const record of Object.values(state.lineages)) {
    for (const key of COUNTERS) state.totals[key] = addCount(state.totals[key], record[key]);
  }
  return state;
}

export function reduceChronicle(state: ChronicleState, event: ChronicleEvent): ChronicleState {
  const amount = count(event.amount ?? 1);
  if (!event.committed || !amount) return state;
  switch (event.type) {
    case "defeats":
    case "captures":
    case "escapes":
    case "sightings":
    case "knowledge": {
      if (!isRoot(event.lineageId)) return state;
      const record = state.lineages[event.lineageId] ?? EMPTY_COUNTS();
      return {
        ...state,
        lineages: { ...state.lineages, [event.lineageId]: { ...record, [event.type]: addCount(record[event.type], amount) } },
        totals: { ...state.totals, [event.type]: addCount(state.totals[event.type], amount) },
      };
    }
    case "purchase":
    case "sale": {
      if (!event.merchantId || !event.itemId) return state;
      const key = `${event.merchantId}:${event.itemId}:${event.type}`;
      return {
        ...state,
        merchantItems: { ...state.merchantItems, [key]: addCount(state.merchantItems[key] ?? 0, amount) },
        merchants: { ...state.merchants, [event.merchantId]: addCount(state.merchants[event.merchantId] ?? 0, amount) },
      };
    }
    case "affinityUse":
    case "affinityVictory":
    case "affinityResearch":
      return Object.hasOwn(ELEMENTS, event.affinityId)
        ? incrementActivity(state, amount, [`${event.type}:${event.affinityId}`]) : state;
    case "specimenSighted":
    case "specimenDefeated":
    case "specimenBound":
      return incrementActivity(state, amount, [
        `${event.type}:rarity:${event.rarity}`,
        `${event.type}:class:${event.classification}`,
        `${event.type}:class:${event.classification}:rarity:${event.rarity}`,
      ]);
    case "contractComplete":
      return event.contractId === BRIAR_SURVEY.id ? incrementActivity(state, amount, [BRIAR_SURVEY.receipt, "questComplete"]) : state;
    case "reaction":
      return Object.hasOwn(AFFINITY_REACTIONS, event.reactionId)
        ? incrementActivity(state, amount, [`reaction:${event.reactionId}`, "reaction"]) : state;
    default: {
      const key = event.type === "bindingFailure" ? `bindingFailure:${event.lineageId}` :
        event.type === "itemUse" ? `itemUse:${event.itemId ?? "unknown"}` :
        event.type === "skillUse" ? `skillUse:${event.skillId ?? "unknown"}` :
        event.type === "discovery" ? `discovery:${event.locationId ?? "unknown"}:${event.discoveryId ?? "unknown"}` :
        event.type === "interaction" ? `interaction:${event.locationId ?? "unknown"}:${event.npcId ?? "unknown"}` :
        event.type === "statusTaken" ? `statusTaken:${event.statusId ?? "unknown"}` : event.type;
      const counters = { ...state.counters, [key]: addCount(state.counters[key] ?? 0, amount) };
      if (event.type === "statusTaken" && event.lineageId && isRoot(event.lineageId) && event.statusId) {
        const scoped = `statusTaken:${event.lineageId}:${event.statusId}`;
        counters[scoped] = addCount(counters[scoped] ?? 0, amount);
      }
      return { ...state, counters };
    }
  }
}

function incrementActivity(state: ChronicleState, amount: number, keys: string[]): ChronicleState {
  const counters = { ...state.counters };
  for (const key of keys) counters[key] = addCount(counters[key] ?? 0, amount);
  return { ...state, counters };
}

/** Knowledge from committed activity benefits every eligible technique, including newly bound companions. */
export function getAffinityProgress(state: ChronicleState, affinity: ElementId) {
  const uses = state.counters[`affinityUse:${affinity}`] ?? 0;
  const victories = state.counters[`affinityVictory:${affinity}`] ?? 0;
  const research = state.counters[`affinityResearch:${affinity}`] ?? 0;
  const ranks = Math.floor(uses / 25) + Math.floor(victories / 10) + Math.floor(research / 4);
  const allElements = state.counters["affinityUse:ember"] !== undefined &&
    ELEMENT_LIST.every((element) => (state.counters[`affinityUse:${element}`] ?? 0) >= 25);
  const milestone = (uses >= 100 ? 2 : 0) + (uses >= 100_000 ? 10 : 0) + (allElements ? 2 : 0);
  return { uses, victories, research, bonus: (ranks + milestone) * .01 };
}

export function getLegendaryFeatDamageBonus(state: ChronicleState): number {
  return (state.counters.commonLegendaryVictory ? .01 : 0) +
    (state.counters.commonCelestialVictory ? .02 : 0) +
    (state.counters["specimenDefeated:rarity:mythic"] ? .01 : 0);
}

export function isChronicleState(value: unknown): value is ChronicleState {
  if (!value || typeof value !== "object") return false;
  const state = value as ChronicleState;
  if (state.version !== 1 || !state.lineages || typeof state.lineages !== "object" || !state.totals || !state.counters || !state.merchants || !state.merchantItems || typeof state.displayTitle !== "string") return false;
  const validCounts = (counts: unknown) => !!counts && typeof counts === "object" && !Array.isArray(counts) &&
    Object.keys(counts).length === COUNTERS.length && COUNTERS.every((key) => {
      const n = (counts as Record<string, number>)[key];
      return Number.isSafeInteger(n) && n >= 0;
    });
  const validMap = (map: Record<string, number>) => !!map && typeof map === "object" && !Array.isArray(map) &&
    Object.entries(map).every(([key, n]) => Boolean(key) && Number.isSafeInteger(n) && n >= 0);
  if (!validCounts(state.totals) || Array.isArray(state.lineages) ||
    !Object.entries(state.lineages).every(([id, counters]) => isRoot(id) && validCounts(counters)) ||
    !validMap(state.counters) || !validMap(state.merchants) || !validMap(state.merchantItems)) return false;
  const records = Object.values(state.lineages);
  return COUNTERS.every((key) => records.reduce((sum, record) => addCount(sum, record[key]), 0) === state.totals[key]) &&
    getAvailableChronicleTitles(state).includes(state.displayTitle);
}

export function getLineageDamageBonus(state: ChronicleState, lineageId: string): number {
  const defeats = state.lineages[lineageId]?.defeats ?? 0;
  let early: number = 0;
  for (const milestone of DAMAGE_MILESTONES) if (defeats >= milestone.at) early = milestone.bonus;
  return early + Math.max(0, Math.floor((defeats - 100_000) / 1_000)) * .01;
}
export function getNextLineageDamageThreshold(state: ChronicleState, lineageId: string): number {
  const n = state.lineages[lineageId]?.defeats ?? 0;
  return DAMAGE_MILESTONES.find((milestone) => milestone.at > n)?.at ??
    Math.min(MAX_COUNT, (Math.floor(n / 1_000) + 1) * 1_000);
}

export function getLineageDamageMultiplier(state: ChronicleState, lineageId: string): number {
  return 1 + getLineageDamageBonus(state, lineageId);
}

/** Movement earns a permanent 1% per 1,000 committed steps, with no cap. */
export function getMovementBonus(state: ChronicleState): number {
  const steps = state.counters.movement ?? 0;
  return Math.floor(steps / 1_000) * .01;
}
export function getMovementMultiplier(state: ChronicleState): number { return 1 + getMovementBonus(state); }
export function getNextMovementThreshold(state: ChronicleState): number { return Math.min(MAX_COUNT, (Math.floor((state.counters.movement ?? 0) / 1_000) + 1) * 1_000); }
export function getLineageCompanionBonus(state: ChronicleState, lineageId: string): number {
  return Math.min(Number.MAX_SAFE_INTEGER, state.lineages[lineageId]?.defeats ?? 0) * 0.001;
}
/** Resistance belongs to the actual source lineage. Historical aggregate
 * observations lack attribution and must not grant global immunity. */
export function getAdverseStatusDuration(state: ChronicleState, status: StatusId, sourceLineageId?: string): number {
  if (!sourceLineageId || !isRoot(sourceLineageId)) return 3;
  const exposures = state.counters[`statusTaken:${sourceLineageId}:${status}`] ?? 0;
  return exposures >= 100 ? 0 : exposures >= 50 ? 1 : exposures >= 25 ? 2 : 3;
}
function hasSilentWatch(state: ChronicleState): boolean {
  const owl = state.lineages.hollowowl;
  return Boolean(state.counters["discovery:elderhall:hollowmere_lantern"] && owl && owl.escapes >= 3 && owl.captures >= 1);
}

export function getLineageCaptureBonus(state: ChronicleState, lineageId: string): number {
  const knowledge = state.lineages[lineageId]?.knowledge ?? 0;
  return knowledge * .001 + (lineageId === "hollowowl" && hasSilentWatch(state) ? .02 : 0);
}
export function getLineageEscapeBonus(state: ChronicleState, lineageId: string): number {
  const escapes = state.lineages[lineageId]?.escapes ?? 0;
  return escapes * .002 + (state.lineages[lineageId]?.sightings ?? 0) * .0005;
}
/** Unbounded merchant/item expertise maps to positive purchase multipliers
 * and increasing resale multipliers. Currency granularity is handled by quotes. */
export function getMerchantPriceMultiplier(state: ChronicleState, merchantId: string, itemId: string, side: "buy" | "sell"): number {
  const n = state.merchants[merchantId] ?? 0;
  const rank = Math.floor(n / 50);
  const itemTrades = state.merchantItems[`${merchantId}:${itemId}:${side === "buy" ? "purchase" : "sale"}`] ?? 0;
  const itemRank = Math.floor(itemTrades / 100);
  const expertise = .01 * rank + .005 * itemRank;
  return side === "buy" ? 1 / (1 + expertise) : 1 + expertise;
}
export function getChronicleAnalytics(state: ChronicleState) {
  return { lineageCount: Object.keys(state.lineages).length, ...state.totals, activities: { ...state.counters } };
}

export interface ChronicleAchievement { id: string; title: string; description: string; secret?: boolean; }
export function getChronicleAchievements(state: ChronicleState): ChronicleAchievement[] {
  const { totals, counters } = state;
  const results: ChronicleAchievement[] = [];
  if (totals.defeats >= 100) results.push({ id: "first-century", title: "A Hundred Little Lessons", description: "Defeat 100 creatures in the field." });
  if (Object.values(state.lineages).some((record) => record.defeats >= 100_000)) results.push({ id: "last-counter", title: "The Counter Gives Up", description: "Reach 100,000 defeats in a lineage. The record keeps counting." });
  if (counters.movement >= 3_000_000) results.push({ id: "long-way-home", title: "You Could Have Taken the Gate", description: "Walk three million committed steps.", secret: true });
  if (counters.blockedStep >= 1_000) results.push({ id: "wall-scholar", title: "The Wall Knows Your Name", description: "Test a thousand blocked steps.", secret: true });
  if (counters.skillMiss >= 100) results.push({ id: "dramatic-miss", title: "A Warning Shot", description: "Miss one hundred skill attempts.", secret: true });
  if (hasSilentWatch(state)) results.push({ id: "silent-watch", title: "A Silent Watch", description: "The watch lamp and your patience with Hollowowls earned +2% binding chance for their lineage.", secret: true });
  if (counters["discovery:elderhall:hollowmere_lantern"]) results.push({ id: "night-watch", title: "Keeper of the Watch Lamp", description: "Find the Wardens’ Lamp after dusk." });
  if (counters["discovery:reedcrypt_intake:reedcrypt_sluice_open"]) results.push({
    id: "reedcrypt-sluice", title: "Keeper of the Deep Channel", description: "Open the old bypass in Reedcrypt Intake.",
  });
  if (Object.entries(counters).some(([key, n]) => key.startsWith("bindingFailure:") && n >= 10)) results.push({ id: "ten-tries", title: "Third Time Was Optimistic", description: "Fail ten binding attempts against the same lineage.", secret: true });
  if (counters[BRIAR_SURVEY.receipt]) results.push({ id: "briar-naturalist", title: "Briar Road Naturalist", description: "Return a survey of the road’s daylight and dusk wildlife." });
  if (counters.questComplete >= 20) results.push({ id: "errand-keeper", title: "A Person of Your Word", description: "Complete twenty quests." });
  if ((counters["affinityUse:ember"] ?? 0) >= 100) results.push({ id: "first-flame", title: "First Flame", description: "Use 100 Fire techniques. Adds 2% Fire power." });
  if ((counters["affinityUse:ember"] ?? 0) >= 100_000) results.push({ id: "eternal-flame", title: "Eternal Flame", description: "Use 100,000 Fire techniques. Adds 10% Fire power.", secret: true });
  if ((counters["affinityUse:lightning"] ?? 0) >= 100) results.push({ id: "stormcaller", title: "Stormcaller", description: "Use 100 Lightning techniques. Adds 2% Lightning power." });
  if ((counters["affinityUse:ice"] ?? 0) >= 100) results.push({ id: "frostborn", title: "Frostborn", description: "Use 100 Ice techniques. Adds 2% Ice power." });
  if (counters["specimenDefeated:class:dragon:rarity:legendary"] || counters["specimenDefeated:class:dragon:rarity:mythic"]) {
    results.push({ id: "dragon-slayer", title: "Dragon Slayer", description: "Defeat a Legendary or Mythic dragon." });
  }
  if (counters["specimenBound:class:dragon"] && counters["affinityResearch:dragon"]) {
    results.push({ id: "dragon-tamer", title: "Dragon Tamer", description: "Bind a dragon and research the Dragon affinity." });
  }
  if ((counters["affinityResearch:celestial"] ?? 0) > 0) results.push({ id: "starbound", title: "Starbound", description: "Record your first research into the Celestial affinity." });
  if (counters["specimenDefeated:rarity:mythic"]) results.push({ id: "godslayer", title: "Godslayer", description: "Defeat a Mythic guardian. Adds 1% technique damage." });
  if (counters.commonLegendaryVictory) results.push({ id: "humble-beginnings", title: "Humble Beginnings", description: "Defeat a Legendary or Mythic foe with a companion from a Common lineage. Adds 1% technique damage." });
  if (counters.commonCelestialVictory) results.push({ id: "against-heavens", title: "Against the Heavens", description: "Defeat a Celestial foe with a companion from a Common lineage. Adds 2% technique damage.", secret: true });
  if ((counters.firstPactVictory ?? 0) >= 25) results.push({ id: "unbreakable-pact", title: "Unbreakable Pact", description: "Win 25 encounters with your first companion." });
  if (counters.ascension) results.push({ id: "ascension", title: "The Second Promise", description: "Help a companion ascend." });
  if ((counters.reaction ?? 0) >= 25) results.push({ id: "reaction", title: "Chain of Consequence", description: "Resolve 25 elemental reactions." });
  if (ELEMENT_LIST.every((element) => (counters[`affinityUse:${element}`] ?? 0) >= 25)) {
    results.push({ id: "all-elements", title: "Master of All Elements", description: "Use 25 techniques from each affinity. Adds 2% power to each affinity." });
  }
  if (counters.commonCelestialVictory && counters.ascension && totals.defeats >= 10_000) {
    results.push({ id: "eternal-warden", title: "The Eternal Warden", description: "Earn Ascension, defeat a Celestial foe with a Common lineage and record 10,000 defeats.", secret: true });
  }
  if (counters["research:field-observer"]) {
    results.push({ id: "research:field-observer", title: "Field Observer", description: "Record legitimate combat research against 3 distinct species. Cosmetic distinction only." });
  }
  if (counters["research:pact-researcher"]) {
    results.push({ id: "research:pact-researcher", title: "Pact Researcher", description: "Record legitimate combat research across 8 distinct species and 3 affinities. Cosmetic title only." });
  }
  return results;
}

export function grantResearchAchievements(state: ChronicleState, research: CombatResearchV1): ChronicleState {
  const { speciesCount, affinityCount } = legitimateResearchMetrics(research);
  const earnObserver = speciesCount >= 3 && !state.counters["research:field-observer"];
  const earnResearcher = speciesCount >= 8 && affinityCount >= 3 && !state.counters["research:pact-researcher"];
  if (!earnObserver && !earnResearcher) return state;
  return {
    ...state,
    counters: {
      ...state.counters,
      ...(earnObserver ? { "research:field-observer": 1 } : {}),
      ...(earnResearcher ? { "research:pact-researcher": 1 } : {}),
    },
  };
}

export function getAvailableChronicleTitles(state: ChronicleState): string[] {
  const { defeats, captures, escapes, sightings, knowledge } = state.totals;
  const score = defeats + captures * 2 + escapes + sightings + knowledge;
  const titles = ["Wanderer"];
  if (score >= 50) titles.push("Wayfinder");
  if (score >= 250) titles.push("Chronicler of the Wilds");
  if (score >= 1000) titles.push("Keeper of the Living Chronicle");
  for (const [root, history] of Object.entries(state.lineages)) {
    for (const milestone of DAMAGE_MILESTONES) {
      if (history.defeats >= milestone.at) titles.push(milestone.title(SPECIES[root]?.name ?? root));
    }
  }
  return [...titles, ...getChronicleAchievements(state).map((achievement) => achievement.title)];
}
export function selectChronicleTitle(state: ChronicleState, title: string): ChronicleState {
  if (!getAvailableChronicleTitles(state).includes(title)) return state;
  return { ...state, displayTitle: title };
}
