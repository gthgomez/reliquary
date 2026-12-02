import { ELEMENTS, SKILLS, SPECIES } from "../content.ts";
import type { ElementId, Skill, Species } from "../types.ts";
import { AFFINITY_REACTIONS, type ElementalReactionId } from "./affinity-reactions.ts";

export type ObservationKey = readonly [
  defenderFormId: string,
  techniqueId: string,
  resolvedAffinity: ElementId,
];

export type MatchupRatio = Readonly<{ n: number; d: number }>;

export type MatchupRecord = Readonly<{
  defender: string;
  technique: string;
  affinity: ElementId;
  revision: string;
  n: number;
  d: number;
}>;

export type ReactionRecord = Readonly<{
  defender: string;
  reaction: ElementalReactionId;
  revision: string;
}>;

export type CombatResearchV1 = Readonly<{
  schema: 1;
  matchups: readonly MatchupRecord[];
  reactions: readonly ReactionRecord[];
}>;

export type ObservationCandidate =
  | Readonly<{ kind: "matchup"; row: MatchupRecord }>
  | Readonly<{ kind: "reaction"; row: ReactionRecord }>;

export type PendingResearch = Readonly<{
  appliedActionIds: ReadonlySet<string>;
  matchups: ReadonlyMap<string, MatchupRecord>;
  reactions: ReadonlyMap<string, ReactionRecord>;
}>;

export type MatchupLabel =
  | "Neutral"
  | "Effective"
  | "Strongly effective"
  | "Resisted"
  | "Strongly resisted";

export type MatchupView =
  | { kind: "none" }
  | { kind: "unknown"; historic: boolean }
  | { kind: "observed"; label: MatchupLabel; ratio: MatchupRatio; pending: boolean };

export type ObservedMoveRow = Readonly<{
  techniqueId: string;
  techniqueName: string;
  identified: boolean;
  affinity: ElementId;
  label: MatchupLabel;
  ratio: MatchupRatio;
  historic: boolean;
  pending: boolean;
}>;

export type ObservedAffinitySummary = Readonly<{
  affinity: ElementId;
  label: MatchupLabel | "Varies by technique";
  ratio: MatchupRatio | null;
  confirmedCount: number;
}>;

export type ObservedReactionNote = Readonly<{
  reaction: ElementalReactionId;
  name: string;
  description: string;
  historic: boolean;
}>;

export type ResearchView = Readonly<{
  defenderId: string;
  eligible: boolean;
  rows: readonly ObservedMoveRow[];
  affinitySummaries: readonly ObservedAffinitySummary[];
  reactions: readonly ObservedReactionNote[];
  testedCount: number;
  untestedCount: number;
}>;

export type DisclosureContext = Readonly<{
  isKnown: boolean;
  knownTechniqueIds?: ReadonlySet<string>;
  equippedTechniqueIds?: ReadonlySet<string>;
  availableStrikeAffinities?: readonly ElementId[];
  pending?: PendingResearch;
  filterMyTechniques?: boolean;
}>;

export const COMBAT_RESEARCH_FORMULA_VERSION = 1;
export const MAX_MATCHUP_ROWS = 16_384;
export const MAX_REACTION_ROWS = 4_096;
export const MAX_RESEARCH_UTF8_BYTES = 1536 * 1024;

const ID_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const MATCHUP_TOKEN_PATTERN = /^[1-9]\d{0,2}:[0-9a-f]{16}:[0-9a-f]{16}:[0-9a-f]{16}$/;
const REACTION_TOKEN_PATTERN = /^[0-9a-f]{16}$/;
const ASCII_CMP = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Standard FIPS 180-4 SHA-256 (synchronous, zero Node/WebCrypto async boundary).
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const UTF8 = new TextEncoder();

export function sha256Hex16(input: string): string {
  const bytes = UTF8.encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[];
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e!, 6) ^ rotr(e!, 11) ^ rotr(e!, 25);
      const ch = (e! & f!) ^ (~e! & g!);
      const temp1 = (hh! + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a!, 2) ^ rotr(a!, 13) ^ rotr(a!, 22);
      const maj = (a! & b!) ^ (a! & c!) ^ (b! & c!);
      const temp2 = (S0 + maj) >>> 0;
      hh = g!;
      g = f!;
      f = e!;
      e = (d! + temp1) >>> 0;
      d = c!;
      c = b!;
      b = a!;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0]! + a!) >>> 0;
    h[1] = (h[1]! + b!) >>> 0;
    h[2] = (h[2]! + c!) >>> 0;
    h[3] = (h[3]! + d!) >>> 0;
    h[4] = (h[4]! + e!) >>> 0;
    h[5] = (h[5]! + f!) >>> 0;
    h[6] = (h[6]! + g!) >>> 0;
    h[7] = (h[7]! + hh!) >>> 0;
  }

  let out = "";
  for (let i = 0; i < 2; i += 1) {
    out += h[i]!.toString(16).padStart(8, "0");
  }
  return out;
}

export function isDamagingTechnique(skill: Pick<Skill, "kind" | "power">): boolean {
  return skill.power > 0 && skill.kind !== "heal" && skill.kind !== "ward";
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function reduceRatio(n: number, d: number): MatchupRatio {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || n <= 0 || d <= 0) {
    throw new Error(`Invalid matchup ratio ${n}/${d}`);
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export function typeModRatio(
  attack: ElementId,
  defenders: readonly ElementId[],
  elementsTable: typeof ELEMENTS = ELEMENTS,
): MatchupRatio {
  const affinity = elementsTable[attack];
  let n = 1;
  let d = 1;
  for (const defender of defenders) {
    if (affinity.strong.includes(defender)) {
      n *= 7;
      d *= 4;
    } else if (affinity.weak.includes(defender)) {
      d *= 2;
    }
  }
  return reduceRatio(n, d);
}

export function ratioFromMultiplier(multiplier: number): MatchupRatio {
  if (multiplier === 0.25) return { n: 1, d: 4 };
  if (multiplier === 0.5) return { n: 1, d: 2 };
  if (multiplier === 0.875) return { n: 7, d: 8 };
  if (multiplier === 1) return { n: 1, d: 1 };
  if (multiplier === 1.75) return { n: 7, d: 4 };
  if (multiplier === 3.0625) return { n: 49, d: 16 };
  // Exact decimal fallback up to 4 fractional digits (e.g. 16 = 2^4)
  const scaled = Math.round(multiplier * 10_000);
  if (scaled > 0 && Math.abs(scaled / 10_000 - multiplier) < 1e-12) {
    return reduceRatio(scaled, 10_000);
  }
  throw new Error(`Unsupported matchup multiplier ${multiplier}`);
}

export function formatMatchupRatio(ratio: MatchupRatio): string {
  const value = ratio.n / ratio.d;
  const fixed = value.toFixed(4).replace(/\.?0+$/, "");
  return `×${fixed}`;
}

export function matchupLabelForRatio(ratio: MatchupRatio): MatchupLabel {
  const value = ratio.n / ratio.d;
  if (value >= 49 / 16) return "Strongly effective";
  if (value > 1) return "Effective";
  if (value === 1) return "Neutral";
  if (value > 1 / 4) return "Resisted";
  return "Strongly resisted";
}

export function defenderToken(speciesId: string, speciesTable: Record<string, Species> = SPECIES): string | null {
  const sp = Object.hasOwn(speciesTable, speciesId) ? speciesTable[speciesId] : undefined;
  if (!sp) return null;
  return sha256Hex16(JSON.stringify([...sp.elements].sort(ASCII_CMP)));
}

export function affinityToken(affinityId: ElementId, elementsTable: typeof ELEMENTS = ELEMENTS): string | null {
  const el = Object.hasOwn(elementsTable, affinityId) ? elementsTable[affinityId] : undefined;
  if (!el) return null;
  return sha256Hex16(JSON.stringify([[...el.strong].sort(ASCII_CMP), [...el.weak].sort(ASCII_CMP)]));
}

export function techniqueToken(
  techniqueId: string,
  skillsTable: Record<string, Skill> = SKILLS,
): string | null {
  if (techniqueId === "strike") {
    return sha256Hex16(JSON.stringify([true, "dynamic-primary"]));
  }
  const sk = Object.hasOwn(skillsTable, techniqueId) ? skillsTable[techniqueId] : undefined;
  if (!sk) return null;
  return sha256Hex16(JSON.stringify([isDamagingTechnique(sk), sk.element]));
}

export function currentMatchupToken(
  defenderFormId: string,
  techniqueId: string,
  resolvedAffinity: ElementId,
  tables?: {
    species?: Record<string, Species>;
    skills?: Record<string, Skill>;
    elements?: typeof ELEMENTS;
  },
): string | null {
  const speciesTable = tables?.species ?? SPECIES;
  const skillsTable = tables?.skills ?? SKILLS;
  const elementsTable = tables?.elements ?? ELEMENTS;
  if (techniqueId !== "strike") {
    const sk = Object.hasOwn(skillsTable, techniqueId) ? skillsTable[techniqueId] : undefined;
    if (!sk || sk.element !== resolvedAffinity || !isDamagingTechnique(sk)) return null;
  } else if (!Object.hasOwn(elementsTable, resolvedAffinity)) {
    return null;
  }
  const dTok = defenderToken(defenderFormId, speciesTable);
  const aTok = affinityToken(resolvedAffinity, elementsTable);
  const tTok = techniqueToken(techniqueId, skillsTable);
  if (!dTok || !aTok || !tTok) return null;
  return `${COMBAT_RESEARCH_FORMULA_VERSION}:${dTok}:${aTok}:${tTok}`;
}

export function currentReactionToken(reactionId: ElementalReactionId): string | null {
  if (!Object.hasOwn(AFFINITY_REACTIONS, reactionId)) return null;
  const rule = AFFINITY_REACTIONS[reactionId] as {
    element: ElementId;
    condition: string;
    target: string;
    damageMultiplier?: number;
    removeBeforeDamage?: boolean;
    replacement?: { status: string; turns: number };
  };
  return sha256Hex16(JSON.stringify([
    rule.element,
    rule.condition,
    rule.target,
    rule.damageMultiplier ?? 1,
    Boolean(rule.removeBeforeDamage),
    rule.replacement?.status ?? null,
    rule.replacement?.turns ?? 0,
  ]));
}

// Precomputed current-content revision caches for fast synchronous lookup.
const DEFENDER_TOKENS = new Map<string, string>();
for (const id of Object.keys(SPECIES)) {
  const tok = defenderToken(id);
  if (tok) DEFENDER_TOKENS.set(id, tok);
}
const AFFINITY_TOKENS = new Map<ElementId, string>();
for (const id of Object.keys(ELEMENTS) as ElementId[]) {
  const tok = affinityToken(id);
  if (tok) AFFINITY_TOKENS.set(id, tok);
}
const TECHNIQUE_TOKENS = new Map<string, string>();
TECHNIQUE_TOKENS.set("strike", techniqueToken("strike")!);
for (const id of Object.keys(SKILLS)) {
  const tok = techniqueToken(id);
  if (tok) TECHNIQUE_TOKENS.set(id, tok);
}
const REACTION_TOKENS = new Map<ElementalReactionId, string>();
for (const id of Object.keys(AFFINITY_REACTIONS) as ElementalReactionId[]) {
  const tok = currentReactionToken(id);
  if (tok) REACTION_TOKENS.set(id, tok);
}

export function getCachedMatchupToken(
  defenderFormId: string,
  techniqueId: string,
  resolvedAffinity: ElementId,
): string | null {
  if (techniqueId !== "strike") {
    const sk = Object.hasOwn(SKILLS, techniqueId) ? SKILLS[techniqueId] : undefined;
    if (!sk || sk.element !== resolvedAffinity || !isDamagingTechnique(sk)) return null;
  }
  const dTok = DEFENDER_TOKENS.get(defenderFormId);
  const aTok = AFFINITY_TOKENS.get(resolvedAffinity);
  const tTok = TECHNIQUE_TOKENS.get(techniqueId);
  if (!dTok || !aTok || !tTok) return null;
  return `${COMBAT_RESEARCH_FORMULA_VERSION}:${dTok}:${aTok}:${tTok}`;
}

export function getCachedReactionToken(reactionId: ElementalReactionId): string | null {
  return REACTION_TOKENS.get(reactionId) ?? null;
}

export function observationKeyString(defender: string, technique: string, affinity: string): string {
  return JSON.stringify([defender, technique, affinity]);
}

export function reactionKeyString(defender: string, reaction: string): string {
  return JSON.stringify([defender, reaction]);
}

export function emptyCombatResearch(): CombatResearchV1 {
  return { schema: 1, matchups: [], reactions: [] };
}

export function emptyPendingResearch(): PendingResearch {
  return {
    appliedActionIds: new Set(),
    matchups: new Map(),
    reactions: new Map(),
  };
}

export function candidateFromResolved(
  action: {
    side: "player" | "foe";
    defenderFormId: string;
    skill: Pick<Skill, "id" | "element" | "kind" | "power">;
  },
  resolverEvent: {
    kind: string;
    multiplier?: number;
    reaction?: ElementalReactionId;
  },
): readonly ObservationCandidate[] {
  if (action.side !== "player") return [];
  const candidates: ObservationCandidate[] = [];
  if (resolverEvent.kind === "damage" && isDamagingTechnique(action.skill)) {
    const token = getCachedMatchupToken(action.defenderFormId, action.skill.id, action.skill.element);
    if (token && resolverEvent.multiplier !== undefined) {
      const ratio = ratioFromMultiplier(resolverEvent.multiplier);
      candidates.push({
        kind: "matchup",
        row: {
          defender: action.defenderFormId,
          technique: action.skill.id,
          affinity: action.skill.element,
          revision: token,
          n: ratio.n,
          d: ratio.d,
        },
      });
    }
  }
  if (resolverEvent.kind !== "miss" && resolverEvent.reaction) {
    const token = getCachedReactionToken(resolverEvent.reaction);
    if (token) {
      candidates.push({
        kind: "reaction",
        row: {
          defender: action.defenderFormId,
          reaction: resolverEvent.reaction,
          revision: token,
        },
      });
    }
  }
  return candidates;
}

export function observeAtImpact(
  pending: PendingResearch,
  presentedActionId: string,
  candidates: readonly ObservationCandidate[],
): PendingResearch {
  if (!presentedActionId || pending.appliedActionIds.has(presentedActionId)) {
    return pending;
  }
  const appliedActionIds = new Set(pending.appliedActionIds);
  appliedActionIds.add(presentedActionId);
  if (candidates.length === 0) {
    return { ...pending, appliedActionIds };
  }
  const matchups = new Map(pending.matchups);
  const reactions = new Map(pending.reactions);
  for (const candidate of candidates) {
    if (candidate.kind === "matchup") {
      const key = observationKeyString(candidate.row.defender, candidate.row.technique, candidate.row.affinity);
      const existing = matchups.get(key);
      if (
        existing &&
        existing.revision === candidate.row.revision &&
        (existing.n !== candidate.row.n || existing.d !== candidate.row.d)
      ) {
        throw new Error(`Contradictory pending observation for ${key} under same revision ${existing.revision}`);
      }
      if (!existing || existing.revision !== candidate.row.revision) {
        matchups.set(key, candidate.row);
      }
    } else {
      const key = reactionKeyString(candidate.row.defender, candidate.row.reaction);
      const existing = reactions.get(key);
      if (!existing || existing.revision !== candidate.row.revision) {
        reactions.set(key, candidate.row);
      }
    }
  }
  return { appliedActionIds, matchups, reactions };
}

function compareMatchupRows(a: MatchupRecord, b: MatchupRecord): number {
  return ASCII_CMP(a.defender, b.defender) ||
    ASCII_CMP(a.technique, b.technique) ||
    ASCII_CMP(a.affinity, b.affinity);
}

function compareReactionRows(a: ReactionRecord, b: ReactionRecord): number {
  return ASCII_CMP(a.defender, b.defender) || ASCII_CMP(a.reaction, b.reaction);
}

export function normalizeCombatResearch(raw: unknown): CombatResearchV1 | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== 3 || obj.schema !== 1 || !Array.isArray(obj.matchups) || !Array.isArray(obj.reactions)) {
    return null;
  }
  const matchupMap = new Map<string, MatchupRecord>();
  for (const item of obj.matchups) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (Object.keys(row).length !== 6) return null;
    const { defender, technique, affinity, revision, n, d } = row;
    if (
      typeof defender !== "string" || !ID_PATTERN.test(defender) ||
      typeof technique !== "string" || !ID_PATTERN.test(technique) ||
      typeof affinity !== "string" || !ID_PATTERN.test(affinity) ||
      typeof revision !== "string" || !MATCHUP_TOKEN_PATTERN.test(revision) ||
      !Number.isSafeInteger(n) || (n as number) <= 0 ||
      !Number.isSafeInteger(d) || (d as number) <= 0
    ) {
      return null;
    }
    const reduced = reduceRatio(n as number, d as number);
    if (reduced.n !== n || reduced.d !== d) return null;
    // Historic content keeps its original value. A row claiming today's
    // revision must agree with the same affinity chart that produced it.
    if (getCachedMatchupToken(defender, technique, affinity as ElementId) === revision) {
      const expected = typeModRatio(affinity as ElementId, SPECIES[defender]!.elements);
      if (n !== expected.n || d !== expected.d) return null;
    }
    const normalized: MatchupRecord = {
      defender,
      technique,
      affinity: affinity as ElementId,
      revision,
      n: reduced.n,
      d: reduced.d,
    };
    const key = observationKeyString(defender, technique, affinity);
    const existing = matchupMap.get(key);
    if (existing) {
      if (existing.revision !== normalized.revision || existing.n !== normalized.n || existing.d !== normalized.d) {
        return null;
      }
      continue;
    }
    matchupMap.set(key, normalized);
  }
  if (matchupMap.size > MAX_MATCHUP_ROWS) return null;

  const reactionMap = new Map<string, ReactionRecord>();
  for (const item of obj.reactions) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (Object.keys(row).length !== 3) return null;
    const { defender, reaction, revision } = row;
    if (
      typeof defender !== "string" || !ID_PATTERN.test(defender) ||
      typeof reaction !== "string" || !ID_PATTERN.test(reaction) ||
      typeof revision !== "string" || !REACTION_TOKEN_PATTERN.test(revision)
    ) {
      return null;
    }
    const normalized: ReactionRecord = {
      defender,
      reaction: reaction as ElementalReactionId,
      revision,
    };
    const key = reactionKeyString(defender, reaction);
    const existing = reactionMap.get(key);
    if (existing) {
      if (existing.revision !== normalized.revision) return null;
      continue;
    }
    reactionMap.set(key, normalized);
  }
  if (reactionMap.size > MAX_REACTION_ROWS) return null;

  const out: CombatResearchV1 = {
    schema: 1,
    matchups: [...matchupMap.values()].sort(compareMatchupRows),
    reactions: [...reactionMap.values()].sort(compareReactionRows),
  };
  if (UTF8.encode(JSON.stringify(out)).length > MAX_RESEARCH_UTF8_BYTES) return null;
  return out;
}

export function mergeForCheckpoint(
  confirmed: CombatResearchV1,
  pending: PendingResearch,
  onCapacity?: (unrecorded: number) => void,
): CombatResearchV1 {
  if (!pending.matchups.size && !pending.reactions.size) return confirmed;
  const size = (record: unknown) => UTF8.encode(JSON.stringify(record)).length;
  let remaining = MAX_RESEARCH_UTF8_BYTES - size(confirmed);
  let unrecorded = 0;
  // Existing entries stay intact when an imported historical journal is full.
  // Charge only the JSON row and its comma; canonical sorting preserves size.
  function record<T extends MatchupRecord | ReactionRecord>(map: Map<string, T>, key: string, row: T, limit: number) {
    const previous = map.get(key);
    const cost = previous ? size(row) - size(previous) : size(row) + Number(map.size > 0);
    if ((!previous && map.size >= limit) || cost > remaining) {
      unrecorded++;
      return;
    }
    remaining -= cost;
    map.set(key, row);
  }
  const matchupMap = new Map<string, MatchupRecord>();
  for (const row of confirmed.matchups) {
    matchupMap.set(observationKeyString(row.defender, row.technique, row.affinity), row);
  }
  for (const [key, row] of pending.matchups.entries()) {
    const existing = matchupMap.get(key);
    if (
      existing &&
      existing.revision === row.revision &&
      (existing.n !== row.n || existing.d !== row.d)
    ) {
      throw new Error(`Contradictory confirmed/pending matchup for ${key}`);
    }
    record(matchupMap, key, row, MAX_MATCHUP_ROWS);
  }

  const reactionMap = new Map<string, ReactionRecord>();
  for (const row of confirmed.reactions) {
    reactionMap.set(reactionKeyString(row.defender, row.reaction), row);
  }
  for (const [key, row] of pending.reactions.entries()) {
    record(reactionMap, key, row, MAX_REACTION_ROWS);
  }

  const merged: CombatResearchV1 = {
    schema: 1,
    matchups: [...matchupMap.values()].sort(compareMatchupRows),
    reactions: [...reactionMap.values()].sort(compareReactionRows),
  };
  if (unrecorded) onCapacity?.(unrecorded);
  return merged;
}

export function selectMatchup(
  confirmed: CombatResearchV1,
  pending: PendingResearch | null,
  publicTargetIdentity: { speciesId: string },
  resolvedTechnique: Pick<Skill, "id" | "element" | "kind" | "power">,
): MatchupView {
  if (!isDamagingTechnique(resolvedTechnique)) return { kind: "none" };
  const expectedToken = getCachedMatchupToken(
    publicTargetIdentity.speciesId,
    resolvedTechnique.id,
    resolvedTechnique.element,
  );
  if (!expectedToken) return { kind: "none" };
  const key = observationKeyString(
    publicTargetIdentity.speciesId,
    resolvedTechnique.id,
    resolvedTechnique.element,
  );
  const pendingRow = pending?.matchups.get(key);
  if (pendingRow && pendingRow.revision === expectedToken) {
    const ratio = { n: pendingRow.n, d: pendingRow.d };
    return {
      kind: "observed",
      label: matchupLabelForRatio(ratio),
      ratio,
      pending: true,
    };
  }
  const confirmedRow = confirmed.matchups.find(
    (row) =>
      row.defender === publicTargetIdentity.speciesId &&
      row.technique === resolvedTechnique.id &&
      row.affinity === resolvedTechnique.element,
  );
  if (!confirmedRow) return { kind: "unknown", historic: false };
  if (confirmedRow.revision !== expectedToken) return { kind: "unknown", historic: true };
  const ratio = { n: confirmedRow.n, d: confirmedRow.d };
  return {
    kind: "observed",
    label: matchupLabelForRatio(ratio),
    ratio,
    pending: false,
  };
}

export function selectResearch(
  confirmed: CombatResearchV1,
  publicSpeciesIdentity: { speciesId: string },
  disclosureContext: DisclosureContext,
): ResearchView {
  const defenderId = publicSpeciesIdentity.speciesId;
  if (!disclosureContext.isKnown || !Object.hasOwn(SPECIES, defenderId)) {
    return {
      defenderId,
      eligible: false,
      rows: [],
      affinitySummaries: [],
      reactions: [],
      testedCount: 0,
      untestedCount: 0,
    };
  }

  const combinedMatchups = new Map<string, { row: MatchupRecord; pending: boolean }>();
  for (const row of confirmed.matchups) {
    if (row.defender !== defenderId) continue;
    combinedMatchups.set(observationKeyString(row.defender, row.technique, row.affinity), { row, pending: false });
  }
  if (disclosureContext.pending) {
    for (const [key, row] of disclosureContext.pending.matchups.entries()) {
      if (row.defender !== defenderId) continue;
      combinedMatchups.set(key, { row, pending: true });
    }
  }

  const rows: ObservedMoveRow[] = [];
  for (const { row, pending } of combinedMatchups.values()) {
    const currentToken = getCachedMatchupToken(defenderId, row.technique, row.affinity);
    if (row.technique !== "strike") {
      const sk = Object.hasOwn(SKILLS, row.technique) ? SKILLS[row.technique] : undefined;
      if (!sk || !isDamagingTechnique(sk)) continue;
      if (sk.element !== row.affinity) {
        // Technique changed affinity; preserve as historic if current affinity key not tested.
      }
    } else if (!Object.hasOwn(ELEMENTS, row.affinity)) {
      continue;
    }

    const isKnownTech =
      row.technique === "strike" ||
      Boolean(disclosureContext.knownTechniqueIds?.has(row.technique)) ||
      (Object.hasOwn(SKILLS, row.technique) && isPubliclyDisclosedSkill(row.technique, defenderId));

    const techniqueName = row.technique === "strike"
      ? `Strike (${ELEMENTS[row.affinity]?.name ?? row.affinity})`
      : isKnownTech && Object.hasOwn(SKILLS, row.technique)
        ? SKILLS[row.technique]!.name
        : "Technique not yet identified";

    if (disclosureContext.filterMyTechniques) {
      if (row.technique === "strike") {
        if (!disclosureContext.availableStrikeAffinities?.includes(row.affinity)) continue;
      } else if (!disclosureContext.equippedTechniqueIds?.has(row.technique)) {
        continue;
      }
    }

    const ratio = { n: row.n, d: row.d };
    rows.push({
      techniqueId: row.technique,
      techniqueName,
      identified: row.technique === "strike" || isKnownTech,
      affinity: row.affinity,
      label: matchupLabelForRatio(ratio),
      ratio,
      historic: !currentToken || row.revision !== currentToken,
      pending,
    });
  }

  rows.sort((a, b) =>
    ASCII_CMP(a.affinity, b.affinity) ||
    ASCII_CMP(a.techniqueName, b.techniqueName) ||
    ASCII_CMP(a.techniqueId, b.techniqueId),
  );

  // Observed affinity summaries group current (non-historic) rows by attack affinity.
  const byAffinity = new Map<ElementId, ObservedMoveRow[]>();
  for (const row of rows) {
    if (row.historic) continue;
    const list = byAffinity.get(row.affinity) ?? [];
    list.push(row);
    byAffinity.set(row.affinity, list);
  }
  const affinitySummaries: ObservedAffinitySummary[] = [];
  for (const affinity of [...byAffinity.keys()].sort(ASCII_CMP)) {
    const group = byAffinity.get(affinity)!;
    const first = group[0]!;
    const allSame = group.every((r) => r.ratio.n === first.ratio.n && r.ratio.d === first.ratio.d);
    affinitySummaries.push({
      affinity,
      label: allSame ? first.label : "Varies by technique",
      ratio: allSame ? first.ratio : null,
      confirmedCount: group.length,
    });
  }

  const combinedReactions = new Map<string, ReactionRecord>();
  for (const row of confirmed.reactions) {
    if (row.defender !== defenderId) continue;
    combinedReactions.set(reactionKeyString(row.defender, row.reaction), row);
  }
  if (disclosureContext.pending) {
    for (const [key, row] of disclosureContext.pending.reactions.entries()) {
      if (row.defender !== defenderId) continue;
      combinedReactions.set(key, row);
    }
  }
  const reactions: ObservedReactionNote[] = [];
  for (const row of combinedReactions.values()) {
    if (!Object.hasOwn(AFFINITY_REACTIONS, row.reaction)) continue;
    const def = AFFINITY_REACTIONS[row.reaction];
    const currentTok = getCachedReactionToken(row.reaction);
    reactions.push({
      reaction: row.reaction,
      name: def.name,
      description: def.description,
      historic: !currentTok || row.revision !== currentTok,
    });
  }
  reactions.sort((a, b) => ASCII_CMP(a.name, b.name) || ASCII_CMP(a.reaction, b.reaction));

  const currentObservedCount = rows.filter((r) => !r.historic).length;
  let totalCandidatePool = 0;
  if (disclosureContext.filterMyTechniques) {
    const strikeCount = disclosureContext.availableStrikeAffinities?.length ?? 0;
    const equippedDamaging = [...(disclosureContext.equippedTechniqueIds ?? [])].filter((id) => {
      const sk = Object.hasOwn(SKILLS, id) ? SKILLS[id] : undefined;
      return sk && isDamagingTechnique(sk);
    }).length;
    totalCandidatePool = strikeCount + equippedDamaging;
  } else {
    const knownDamaging = [...(disclosureContext.knownTechniqueIds ?? [])].filter((id) => {
      const sk = Object.hasOwn(SKILLS, id) ? SKILLS[id] : undefined;
      return sk && isDamagingTechnique(sk);
    }).length;
    totalCandidatePool = (disclosureContext.availableStrikeAffinities?.length ?? 0) + knownDamaging;
  }

  return {
    defenderId,
    eligible: true,
    rows,
    affinitySummaries,
    reactions,
    testedCount: currentObservedCount,
    untestedCount: Math.max(0, totalCandidatePool - currentObservedCount),
  };
}

function isPubliclyDisclosedSkill(skillId: string, _defenderId: string): boolean {
  // Generic common/non-signature techniques are public if not exclusive to a sealed species;
  // signature moves remain gated unless known by the journey or owned by a bound species.
  const EXCLUSIVE_SIGNATURES = new Set(["cairn-breath", "star-decree", "star_shelter", "crownfire", "deepcurrent", "elderwrath"]);
  return !EXCLUSIVE_SIGNATURES.has(skillId);
}

export function legitimateResearchMetrics(
  confirmed: CombatResearchV1,
  isSpeciesValid: (speciesId: string) => boolean = (id) => Object.hasOwn(SPECIES, id),
): { speciesCount: number; affinityCount: number } {
  const species = new Set<string>();
  const affinities = new Set<ElementId>();
  for (const row of confirmed.matchups) {
    if (!isSpeciesValid(row.defender)) continue;
    const currentTok = getCachedMatchupToken(row.defender, row.technique, row.affinity);
    if (!currentTok || row.revision !== currentTok) continue;
    species.add(row.defender);
    affinities.add(row.affinity);
  }
  return { speciesCount: species.size, affinityCount: affinities.size };
}
