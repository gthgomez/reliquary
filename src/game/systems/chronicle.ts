import { SPECIES } from "../content.ts";
import { analyzeEvolutionGraph } from "./species-progression.ts";

export interface LineageChronicle {
  defeats: number;
  captures: number;
  escapes: number;
  sightings: number;
  knowledge: number;
}
type ChronicleCounter = keyof LineageChronicle;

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
  type: "movement" | "itemUse" | "interaction" | "discovery" | "evolve" | "skillUse" | "skillMiss" | "blockedStep" | "damage" | "healing" | "statusTaken" | "questComplete" | "battleLost";
  lineageId?: string;
  locationId?: string;
  discoveryId?: string;
  itemId?: string;
  skillId?: string;
  npcId?: string;
} | {
  type: "purchase" | "sale";
  merchantId: string;
  itemId: string;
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

export function createChronicleState(): ChronicleState {
  return { version: 1, lineages: {}, totals: EMPTY_COUNTS(), counters: {}, merchants: {}, merchantItems: {}, displayTitle: "Wanderer" };
}

export function getRootLineageId(speciesId: string, entries = GRAPH): string {
  return entries[speciesId]?.familyRoot ?? speciesId;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function normalizeCounts(raw: unknown): LineageChronicle {
  const input = raw && typeof raw === "object" ? raw as Partial<LineageChronicle> : {};
  return {
    defeats: count(input.defeats), captures: count(input.captures), escapes: count(input.escapes),
    sightings: count(input.sightings), knowledge: count(input.knowledge),
  };
}

/** Upgrade persisted data and fold old species keyed history into root lineages. */
export function migrateChronicleState(raw: unknown, legacy: ChronicleLegacyHistory = {}): ChronicleState {
  const state = createChronicleState();
  const input = raw && typeof raw === "object" ? raw as Partial<ChronicleState> : {};
  if (input.lineages && typeof input.lineages === "object") {
    for (const [id, values] of Object.entries(input.lineages)) {
      if (!id) continue;
      const rootId = getRootLineageId(id);
      const target = state.lineages[rootId] ?? (state.lineages[rootId] = EMPTY_COUNTS());
      const source = normalizeCounts(values);
      for (const key of Object.keys(target) as ChronicleCounter[]) target[key] += source[key];
    }
  }
  for (const field of ["counters", "merchants", "merchantItems"] as const) {
    const values = input[field];
    if (values && typeof values === "object") {
      for (const [key, value] of Object.entries(values)) state[field][key] = count(value);
    }
  }
  if (typeof input.displayTitle === "string") state.displayTitle = input.displayTitle;
  // Older saves tracked discoveries, but not encounter quantities. Preserve one
  // sighting/capture per known species and never invent battle defeats.
  for (const [speciesId, seen] of Object.entries(legacy.seen ?? {})) if (seen) state.lineages[getRootLineageId(speciesId)] ??= EMPTY_COUNTS();
  for (const [speciesId, caught] of Object.entries(legacy.caught ?? {})) {
    if (!caught) continue;
    state.lineages[getRootLineageId(speciesId)] ??= EMPTY_COUNTS();
  }
  for (const [speciesId, record] of Object.entries(legacy.records ?? {})) {
    const target = state.lineages[getRootLineageId(speciesId)] ?? (state.lineages[getRootLineageId(speciesId)] = EMPTY_COUNTS());
    const defeated = count(record.defeatedCount);
    const bound = count(record.boundCount);
    target.defeats = Math.min(Number.MAX_SAFE_INTEGER, target.defeats + defeated);
    target.captures = Math.min(Number.MAX_SAFE_INTEGER, target.captures + bound);
    if (defeated === 0 && legacy.seen?.[speciesId]) target.sightings = Math.max(1, target.sightings);
    if (bound === 0 && legacy.caught?.[speciesId]) target.captures = Math.max(1, target.captures);
  }
  for (const [speciesId, seen] of Object.entries(legacy.seen ?? {})) if (seen && count(legacy.records?.[speciesId]?.defeatedCount) === 0) {
    const target = state.lineages[getRootLineageId(speciesId)]!;
    target.sightings = Math.max(1, target.sightings);
  }
  for (const [speciesId, caught] of Object.entries(legacy.caught ?? {})) if (caught && count(legacy.records?.[speciesId]?.boundCount) === 0) {
    state.lineages[getRootLineageId(speciesId)]!.captures = Math.max(1, state.lineages[getRootLineageId(speciesId)]!.captures);
  }
  for (const record of Object.values(state.lineages)) {
    for (const key of Object.keys(state.totals) as ChronicleCounter[]) state.totals[key] += record[key];
  }
  return state;
}

export function reduceChronicle(state: ChronicleState, event: ChronicleEvent): ChronicleState {
  if (!event.committed) return state;
  const amount = Math.min(Number.MAX_SAFE_INTEGER, count(event.amount ?? 1));
  if (amount === 0) return state;
  const next = migrateChronicleState(state);
  if (["defeats", "captures", "escapes", "sightings", "knowledge"].includes(event.type) && "lineageId" in event && event.lineageId) {
    const record = next.lineages[event.lineageId] ?? (next.lineages[event.lineageId] = EMPTY_COUNTS());
    record[event.type as keyof LineageChronicle] = Math.min(Number.MAX_SAFE_INTEGER, record[event.type as keyof LineageChronicle] + amount);
    next.totals[event.type as keyof LineageChronicle] = Math.min(Number.MAX_SAFE_INTEGER, next.totals[event.type as keyof LineageChronicle] + amount);
  } else if (event.type === "purchase" || event.type === "sale") {
    if (!event.merchantId || !event.itemId) return state;
    const key = `${event.merchantId}:${event.itemId}:${event.type}`;
    next.merchantItems[key] = Math.min(Number.MAX_SAFE_INTEGER, (next.merchantItems[key] ?? 0) + amount);
    next.merchants[event.merchantId] = Math.min(Number.MAX_SAFE_INTEGER, (next.merchants[event.merchantId] ?? 0) + amount);
  } else {
    const key = event.type === "bindingFailure" ? `bindingFailure:${"lineageId" in event ? event.lineageId : "unknown"}` :
      event.type === "itemUse" ? `itemUse:${event.itemId ?? "unknown"}` :
      event.type === "skillUse" ? `skillUse:${event.skillId ?? "unknown"}` :
      event.type === "discovery" ? `discovery:${event.locationId ?? "unknown"}:${event.discoveryId ?? "unknown"}` :
      event.type === "interaction" ? `interaction:${event.locationId ?? "unknown"}:${event.npcId ?? "unknown"}` : event.type;
    next.counters[key] = Math.min(Number.MAX_SAFE_INTEGER, (next.counters[key] ?? 0) + amount);
  }
  return next;
}

export function isChronicleState(value: unknown): value is ChronicleState {
  if (!value || typeof value !== "object") return false;
  const state = value as ChronicleState;
  if (state.version !== 1 || !state.lineages || typeof state.lineages !== "object" || !state.totals || !state.counters || !state.merchants || !state.merchantItems || typeof state.displayTitle !== "string") return false;
  const validCounts = (counts: unknown) => !!counts && typeof counts === "object" && !Array.isArray(counts) && Object.keys(counts).length === 5 &&
    ["defeats", "captures", "escapes", "sightings", "knowledge"].every((key) => Number.isSafeInteger((counts as Record<string, unknown>)[key]) && (counts as Record<string, number>)[key] >= 0);
  const validMap = (map: Record<string, number>) => !!map && typeof map === "object" && !Array.isArray(map) && Object.entries(map).every(([key, n]) => !!key && Number.isSafeInteger(n) && n >= 0);
  return validCounts(state.totals) && Object.values(state.lineages).every(validCounts) && Object.keys(state.lineages).every(Boolean) &&
    validMap(state.counters) && validMap(state.merchants) && validMap(state.merchantItems) && getAvailableChronicleTitles(state).includes(state.displayTitle);
}

export function getLineageDamageBonus(state: ChronicleState, lineageId: string): number {
  const defeats = state.lineages[lineageId]?.defeats ?? 0;
  let bonus = (defeats >= 10 ? 0.01 : 0) + (defeats >= 30 ? 0.03 : 0) + (defeats >= 50 ? 0.06 : 0);
  for (const [threshold, reward] of [[100, .01], [500, .02], [1_000, .03], [10_000, .04], [100_000, .05]] as const) if (defeats >= threshold) bonus += reward;
  if (defeats > 100_000) bonus += Math.floor((defeats - 100_000) / 1_000) * .001;
  return bonus;
}
export function getNextLineageDamageThreshold(state: ChronicleState, lineageId: string): number {
  const n = state.lineages[lineageId]?.defeats ?? 0;
  const thresholds = [10, 30, 50, 100, 500, 1_000, 10_000, 100_000];
  return thresholds.find((threshold) => threshold > n) ?? (Math.floor(n / 1_000) + 1) * 1_000;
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
export function getNextMovementThreshold(state: ChronicleState): number { return (Math.floor((state.counters.movement ?? 0) / 1_000) + 1) * 1_000; }
/** General merchant loyalty based on committed purchases and sales. */
export function getMerchantLoyaltyBonus(state: ChronicleState): number {
  const trades = Object.values(state.merchants).reduce((a, b) => a + b, 0);
  return 0.1 * (trades / (trades + 50));
}
export function getLineageCompanionBonus(state: ChronicleState, lineageId: string): number {
  return Math.min(Number.MAX_SAFE_INTEGER, state.lineages[lineageId]?.defeats ?? 0) * 0.001;
}
export function getLineageCaptureBonus(state: ChronicleState, lineageId: string): number {
  const knowledge = state.lineages[lineageId]?.knowledge ?? 0;
  return 0.25 * (knowledge / (knowledge + 100));
}
export function getLineageEscapeBonus(state: ChronicleState, lineageId: string): number {
  const escapes = state.lineages[lineageId]?.escapes ?? 0;
  return 0.1 * (escapes / (escapes + 50));
}
/** Buying discounts stop at 20% while resale rewards increase with earned merchant rank. */
export function getMerchantPriceMultiplier(state: ChronicleState, merchantId: string, itemId: string, side: "buy" | "sell"): number {
  const n = state.merchants[merchantId] ?? 0;
  const rank = Math.floor(n / 50);
  const itemTrades = state.merchantItems[`${merchantId}:${itemId}:${side === "buy" ? "purchase" : "sale"}`] ?? 0;
  const itemRank = Math.floor(itemTrades / 100);
  return side === "buy" ? Math.max(.8, 1 - .01 * Math.min(rank, 10) - .005 * Math.min(itemRank, 10)) : 1 + .01 * rank + .005 * itemRank;
}
export function getChronicleAnalytics(state: ChronicleState) {
  return { lineageCount: Object.keys(state.lineages).length, ...state.totals, activities: { ...state.counters } };
}

export interface ChronicleAchievement { id: string; title: string; description: string; secret?: boolean; }
export function getChronicleAchievements(state: ChronicleState): ChronicleAchievement[] {
  const a = getChronicleAnalytics(state);
  const results: ChronicleAchievement[] = [];
  if (a.defeats >= 100) results.push({ id: "first-century", title: "A Hundred Little Lessons", description: "Defeat 100 creatures in the field." });
  if (a.defeats >= 100_000) results.push({ id: "last-counter", title: "The Counter Gives Up", description: "Reach 100,000 defeats in a lineage. The record keeps counting." });
  if (a.activities.movement >= 3_000_000) results.push({ id: "long-way-home", title: "You Could Have Taken the Gate", description: "Walk three million committed steps.", secret: true });
  if (a.activities.blockedStep >= 1_000) results.push({ id: "wall-scholar", title: "The Wall Knows Your Name", description: "Test a thousand blocked steps.", secret: true });
  if (a.activities.skillMiss >= 100) results.push({ id: "dramatic-miss", title: "A Warning Shot", description: "Miss one hundred skill attempts.", secret: true });
  if (a.activities.questComplete >= 20) results.push({ id: "errand-keeper", title: "A Person of Your Word", description: "Complete twenty quests." });
  return results;
}

export function getChronicleTitle(state: ChronicleState): string {
  if (state.displayTitle !== "Wanderer") return state.displayTitle;
  const { defeats, captures, escapes, sightings, knowledge } = state.totals;
  const score = defeats + captures * 2 + escapes + sightings + knowledge;
  if (score >= 1000) return "Keeper of the Living Chronicle";
  if (score >= 250) return "Chronicler of the Wilds";
  if (score >= 50) return "Wayfinder";
  return "Wanderer";
}

export function getAvailableChronicleTitles(state: ChronicleState): string[] {
  const { defeats, captures, escapes, sightings, knowledge } = state.totals;
  const score = defeats + captures * 2 + escapes + sightings + knowledge;
  return ["Wanderer", ...(score >= 50 ? ["Wayfinder"] : []), ...(score >= 250 ? ["Chronicler of the Wilds"] : []), ...(score >= 1000 ? ["Keeper of the Living Chronicle"] : [])];
}
export function selectChronicleTitle(state: ChronicleState, title: string): ChronicleState {
  if (!getAvailableChronicleTitles(state).includes(title)) return state;
  return { ...state, displayTitle: title };
}
