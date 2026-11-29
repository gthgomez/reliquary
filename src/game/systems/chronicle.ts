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
  type: "movement" | "itemUse" | "interaction" | "discovery" | "evolve" | "skillUse" | "blockedStep";
  lineageId?: string;
  locationId?: string;
  discoveryId?: string;
  itemId?: string;
  skillId?: string;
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
  for (const [speciesId, seen] of Object.entries(legacy.seen ?? {})) {
    if (seen) state.lineages[getRootLineageId(speciesId)] ??= EMPTY_COUNTS();
    if (seen) state.lineages[getRootLineageId(speciesId)]!.sightings = Math.max(1, state.lineages[getRootLineageId(speciesId)]!.sightings);
  }
  for (const [speciesId, caught] of Object.entries(legacy.caught ?? {})) {
    if (!caught) continue;
    const record = state.lineages[getRootLineageId(speciesId)] ?? (state.lineages[getRootLineageId(speciesId)] = EMPTY_COUNTS());
    record.captures = Math.max(1, record.captures);
  }
  for (const [speciesId, record] of Object.entries(legacy.records ?? {})) {
    const target = state.lineages[getRootLineageId(speciesId)] ?? (state.lineages[getRootLineageId(speciesId)] = EMPTY_COUNTS());
    target.defeats = Math.max(target.defeats, count(record.defeatedCount));
    target.captures = Math.max(target.captures, count(record.boundCount));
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
      event.type === "interaction" ? `interaction:${event.locationId ?? "unknown"}` : event.type;
    next.counters[key] = Math.min(Number.MAX_SAFE_INTEGER, (next.counters[key] ?? 0) + amount);
  }
  return next;
}

export function isChronicleState(value: unknown): value is ChronicleState {
  if (!value || typeof value !== "object") return false;
  const state = value as ChronicleState;
  if (state.version !== 1 || !state.lineages || typeof state.lineages !== "object" || !state.totals || !state.counters || !state.merchants || !state.merchantItems || typeof state.displayTitle !== "string") return false;
  const validCounts = (counts: unknown) => !!counts && typeof counts === "object" && Object.values(counts).every((n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0);
  return validCounts(state.totals) && Object.values(state.lineages).every(validCounts) &&
    [state.counters, state.merchants, state.merchantItems].every((map) => Object.values(map).every((n) => Number.isSafeInteger(n) && n >= 0));
}

export function getLineageDamageBonus(state: ChronicleState, lineageId: string): number {
  const defeats = state.lineages[lineageId]?.defeats ?? 0;
  return defeats >= 50 ? 0.03 : defeats >= 30 ? 0.02 : defeats >= 10 ? 0.01 : 0;
}
export function getLineageDamageMultiplier(state: ChronicleState, lineageId: string): number {
  return 1 + getLineageDamageBonus(state, lineageId);
}

/** Small earned movement bonus; diminishing returns stay bounded without a hard cap. */
export function getMovementBonus(state: ChronicleState): number {
  const steps = state.counters.movement ?? 0;
  return 0.08 * (steps / (steps + 100));
}
/** Loyalty improves gradually with recorded captures, approaching (never exceeding) 10%. */
export function getMerchantLoyaltyBonus(state: ChronicleState): number {
  const trades = Object.values(state.merchants).reduce((a, b) => a + b, 0);
  return 0.1 * (trades / (trades + 50));
}
export function getLineageCompanionBonus(state: ChronicleState, lineageId: string): number {
  return Math.min(Number.MAX_SAFE_INTEGER, state.lineages[lineageId]?.defeats ?? 0) * 0.001;
}
export function getLineageCaptureBonus(state: ChronicleState, lineageId: string): number {
  return Math.min(0.25, (state.lineages[lineageId]?.knowledge ?? 0) * 0.002);
}
export function getLineageEscapeBonus(state: ChronicleState, lineageId: string): number {
  return Math.min(0.1, (state.lineages[lineageId]?.escapes ?? 0) * 0.002);
}
/** Buy prices improve up to 10%; resale discounts only improve up to 2%. */
export function getMerchantPriceMultiplier(state: ChronicleState, merchantId: string, itemId: string, side: "buy" | "sell"): number {
  const n = state.merchants[merchantId] ?? 0;
  const familiarity = n / (n + 40);
  const itemTrades = state.merchantItems[`${merchantId}:${itemId}:${side === "buy" ? "purchase" : "sale"}`] ?? 0;
  const itemFamiliarity = itemTrades / (itemTrades + 20);
  return side === "buy" ? 1 - 0.1 * familiarity - 0.02 * itemFamiliarity : 1 - 0.02 * familiarity - 0.005 * itemFamiliarity;
}
export function getChronicleAnalytics(state: ChronicleState) {
  return { lineageCount: Object.keys(state.lineages).length, ...state.totals };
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
