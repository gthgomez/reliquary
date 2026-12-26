import { currentStats, healFull, ITEMS, setLineageStatBonus, SPECIES } from "../content.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import type {
  BattleReward,
  Beast,
  ElementId,
  ExperienceAward,
  SpeciesRecord,
  Stats,
} from "../types.ts";
import {
  getLineageCompanionBonus,
  getRootLineageId,
  reduceChronicle,
  type ChronicleEvent,
  type ChronicleState,
} from "./chronicle.ts";
import { awardBond, recordAttributeTraining, recordCompanionDeed } from "./companion-development.ts";
import {
  describeMorphology,
  recordSpeciesBind,
  recordSpeciesDefeat,
  recordSpeciesEncounter,
} from "./morphology.ts";
import {
  awardExperience,
  creatureIdentity,
} from "./progression.ts";

export interface BattleSettlementDraft {
  kind: "wild" | "warden" | "trial" | "fixed";
  encounterId?: string;
  party: Beast[];
  box: Beast[];
  playerIndex: number;
  foes: Beast[];
  foeIndex: number;
  inventory: Record<string, number>;
  gold: number;
  flags: Record<string, boolean>;
  seen: Record<string, boolean>;
  caught: Record<string, boolean>;
  habitats: Record<string, string[]>;
  records: Record<string, SpeciesRecord>;
  milestones: Record<string, boolean>;
  chronicle: ChronicleState;
  participants: string[];
  battleExp: Map<string, number>;
  battleAffinities: Set<ElementId>;
  battleLastHitBy: Map<string, string>;
  battleDiscoveryBaseline: Record<string, boolean>;
  pendingCaptureNameUid: string | null;
  reward: BattleReward | null;
}

export interface DefeatRecoveryInfo {
  destination: "elderhall" | "thornkeep";
  name: string;
  goldAfter: number;
  crownsLost: number;
}

export function firstPactFlag(uid: string): string {
  return `first_pact_uid:${uid}`;
}

export function nameOfferFlag(kind: "starter" | "tame", uid: string): string {
  return `name_offer_${kind}:${uid}`;
}

export function computeDefeatRecovery(gold: number, destination: DefeatRecoveryInfo["destination"] = "elderhall"): DefeatRecoveryInfo {
  const goldAfter = Math.max(0, Math.floor(gold * 0.85));
  return {
    destination,
    name: MAPS[destination]!.name,
    goldAfter,
    crownsLost: gold - goldAfter,
  };
}

export function refreshBeastLineageStats(beast: Beast, chronicle: ChronicleState): void {
  const previous = currentStats(beast);
  setLineageStatBonus(beast, getLineageCompanionBonus(chronicle, getRootLineageId(beast.speciesId)));
  const next = currentStats(beast);
  if (beast.hp > 0) beast.hp = Math.min(next.hp, beast.hp + (next.hp - previous.hp));
  beast.mp = Math.min(next.mp, beast.mp + (next.mp - previous.mp));
}

export function applyDraftChronicle(draft: BattleSettlementDraft, event: ChronicleEvent): void {
  const previous = draft.chronicle;
  draft.chronicle = reduceChronicle(previous, event);
  if (!("lineageId" in event) || !event.lineageId || draft.chronicle === previous) return;
  const before = getLineageCompanionBonus(previous, event.lineageId);
  const after = getLineageCompanionBonus(draft.chronicle, event.lineageId);
  if (before === after) return;
  for (const beast of [...draft.party, ...draft.box]) {
    if (getRootLineageId(beast.speciesId) !== event.lineageId) continue;
    refreshBeastLineageStats(beast, draft.chronicle);
  }
}

export function applyDraftTrainingMark(beast: Beast, attribute: keyof Stats, marks = 1): boolean {
  const changesResources = attribute === "hp" || attribute === "mp";
  const before = changesResources ? currentStats(beast) : null;
  if (!recordAttributeTraining(beast, attribute, marks)) return false;
  if (before) {
    const after = currentStats(beast);
    if (beast.hp > 0) beast.hp = Math.min(after.hp, beast.hp + (after.hp - before.hp));
    beast.mp = Math.min(after.mp, beast.mp + (after.mp - before.mp));
  }
  return true;
}

export function giveDraftItem(inventory: Record<string, number>, id: string, n: number): number {
  const previous = inventory[id] ?? 0;
  inventory[id] = Math.min(Number.MAX_SAFE_INTEGER, previous + n);
  return inventory[id] - previous;
}

export function recordDraftSeenBeast(
  draft: BattleSettlementDraft,
  beast: Beast,
  wildMapName?: string,
  entersBattle = true,
): void {
  draft.seen[beast.speciesId] = true;
  if (entersBattle) {
    applyDraftChronicle(draft, {
      type: "sightings",
      committed: true,
      lineageId: getRootLineageId(beast.speciesId),
    });
  }
  const sp = SPECIES[beast.speciesId];
  if (sp) {
    if (entersBattle) {
      applyDraftChronicle(draft, {
        type: "specimenSighted",
        committed: true,
        rarity: sp.rarity,
        classification: sp.classification,
      });
    }
    const sizeCm = describeMorphology(beast, sp).sizeCm;
    draft.records = recordSpeciesEncounter(draft.records, beast.speciesId, sizeCm);
  }
  if (wildMapName) {
    const existing = draft.habitats[beast.speciesId] ?? [];
    if (!existing.includes(wildMapName)) {
      draft.habitats = { ...draft.habitats, [beast.speciesId]: [...existing, wildMapName] };
    }
  }
}

export function recordDraftBoundBeast(draft: BattleSettlementDraft, beast: Beast): string[] {
  const lineageId = getRootLineageId(beast.speciesId);
  applyDraftChronicle(draft, { type: "captures", committed: true, lineageId });
  applyDraftChronicle(draft, { type: "knowledge", committed: true, lineageId });
  const species = SPECIES[beast.speciesId]!;
  applyDraftChronicle(draft, {
    type: "specimenBound",
    committed: true,
    rarity: species.rarity,
    classification: species.classification,
  });
  for (const affinity of species.elements) {
    applyDraftChronicle(draft, { type: "affinityResearch", committed: true, affinityId: affinity });
  }
  refreshBeastLineageStats(beast, draft.chronicle);
  draft.caught[beast.speciesId] = true;
  draft.seen[beast.speciesId] = true;
  const sp = SPECIES[beast.speciesId];
  if (sp) draft.records = recordSpeciesBind(draft.records, beast, sp);

  // Collection milestones
  const notices: string[] = [];
  const boundCount = Object.keys(draft.caught).filter(
    (id) => draft.caught[id] && SPECIES[id]?.collection !== "legend",
  ).length;
  const rewards: { key: string; count: number; item: string; qty: number; gold: number; label: string }[] = [
    { key: "bound_5", count: 5, item: "thorn_sigil", qty: 1, gold: 40, label: "5 pacts kept — gained 1 Thorn Sigil and 40 crowns!" },
    { key: "bound_10", count: 10, item: "relic_sigil", qty: 1, gold: 90, label: "10 pacts kept — gained 1 Relic Sigil and 90 crowns!" },
    { key: "bound_15", count: 15, item: "etherdrop", qty: 2, gold: 140, label: "15 pacts kept — gained 2 Etherdrops and 140 crowns!" },
  ];
  for (const r of rewards) {
    if (boundCount >= r.count && !draft.milestones[r.key]) {
      draft.milestones[r.key] = true;
      giveDraftItem(draft.inventory, r.item, r.qty);
      draft.gold = Math.min(Number.MAX_SAFE_INTEGER, draft.gold + r.gold);
      notices.push(r.label);
    }
  }
  return notices;
}

export function distributeDraftBattleExp(
  draft: Pick<BattleSettlementDraft, "party" | "box" | "caught" | "playerIndex" | "participants" | "flags" | "battleExp">,
  foe: Beast,
  outcome: "victory" | "bound",
): void {
  const sp = SPECIES[foe.speciesId];
  if (!sp) return;
  // Both battle drivers call this before storing a capture. Older saves may lack a Codex entry.
  const repeat = outcome === "bound" && (draft.caught[foe.speciesId] ||
    [...draft.party, ...draft.box].some((beast) =>
      beast.speciesId === foe.speciesId || beast.evolutionHistory?.includes(foe.speciesId)));
  const shareMultiplier = outcome === "victory" ? 1 : repeat ? 0.75 : 1.25;
  const baseXp = Math.max(1, Math.floor((sp.expYield * foe.level * shareMultiplier) / 5));
  const active = draft.party[draft.playerIndex];
  const participants = new Set(draft.participants);
  if (active?.uid) participants.add(active.uid);
  // No catch-up from farming weak enemies or parking a high-level beast in reserve.
  const strongestParticipant = Math.max(0, ...draft.party
    .filter((beast) => beast.hp > 0 && participants.has(beast.uid))
    .map((beast) => beast.level));
  const target = Math.min(foe.level, strongestParticipant);
  const grant = (beast: Beast, share: number) => {
    const gap = Math.max(0, Math.min(5, target - beast.level));
    const adjusted = Math.floor(share * (10 + gap) / 10);
    draft.battleExp.set(beast.uid, (draft.battleExp.get(beast.uid) ?? 0) + adjusted);
  };
  const reserves: Beast[] = [];
  const recipients: { beast: Beast; weight: number }[] = [];
  for (let i = 0; i < draft.party.length; i += 1) {
    const beast = draft.party[i]!;
    if (beast.hp <= 0) continue;
    const isActive = i === draft.playerIndex;
    const participated = participants.has(beast.uid);
    if (!isActive && !participated) {
      if (draft.flags.party_exp_share !== false) reserves.push(beast);
      continue;
    }
    recipients.push({ beast, weight: isActive ? 1.5 : 1 });
  }
  if (!recipients.length) return;
  const pool = Math.max(
    1,
    Math.round(baseXp * (1 + Math.min(0.25, 0.1 * (recipients.length - 1)))),
  );
  const totalWeight = recipients.reduce((sum, item) => sum + item.weight, 0);
  for (const { beast, weight } of recipients) {
    const share = recipients.length === 1
      ? baseXp
      : Math.max(1, Math.round((pool * weight) / totalWeight));
    grant(beast, share);
  }
  // Keep participants first in the reward presentation.
  for (const beast of reserves) grant(beast, Math.max(1, Math.floor(baseXp * 3 / 10)));
}

export function findDraftCreature(draft: BattleSettlementDraft, uid: string): Beast | undefined {
  return draft.party.find((b) => b.uid === uid) ?? draft.box.find((b) => b.uid === uid);
}

/** Opening growth applies to both drivers at settlement, never to paid training or bosses. */
export function awardBattleGrowth(beast: Beast, amount: number, wild: boolean): ExperienceAward {
  const reward = awardExperience(beast, wild && beast.level < 10 ? Math.floor(amount * 1.5) : amount);
  // Level gains already applied. Only report the extra rest actually received.
  const { hp, mp, status, statusTurns } = beast;
  if (wild && beast.hp > 0 && beast.level <= 12) {
    const stats = currentStats(beast);
    beast.hp = Math.min(stats.hp, beast.hp + Math.ceil(stats.hp / 5));
    beast.mp = Math.min(stats.mp, beast.mp + Math.ceil(stats.mp / 5));
  }
  if (beast.hp > 0 && (status || beast.hp > hp || beast.mp > mp)) {
    reward.recovery = { hp: beast.hp - hp, mp: beast.mp - mp, status, turns: status ? statusTurns : 0 };
  }
  return reward;
}

export function settleDraftBattleReward(
  draft: BattleSettlementDraft,
  outcome: "victory" | "bound",
  opponent: Beast,
  gold: number,
  items: Record<string, number>,
): BattleReward {
  if (draft.reward) return draft.reward;
  const experience: ExperienceAward[] = [];
  if (outcome === "victory") {
    for (const affinityId of draft.battleAffinities) {
      applyDraftChronicle(draft, { type: "affinityVictory", committed: true, affinityId });
    }
    if (draft.participants.some((uid) => draft.flags[firstPactFlag(uid)])) {
      applyDraftChronicle(draft, { type: "firstPactVictory", committed: true });
    }
  }
  for (const uid of draft.participants) {
    const beast = findDraftCreature(draft, uid);
    if (beast && beast.hp > 0) {
      recordCompanionDeed(beast);
      applyDraftTrainingMark(beast, outcome === "bound" ? "lck" : "hp");
    }
  }
  for (const [uid, amount] of draft.battleExp) {
    const beast = findDraftCreature(draft, uid);
    if (!beast) continue;
    if (draft.participants.includes(uid)) awardBond(beast, outcome === "bound" ? 2 : 3);
    const reward = awardBattleGrowth(beast, amount, draft.kind === "wild");
    experience.push(reward);
  }
  const discoveries = Object.keys(draft.caught).filter(
    (id) => draft.caught[id] && !draft.battleDiscoveryBaseline[id],
  );
  draft.reward = {
    outcome,
    opponent: creatureIdentity(opponent),
    gold,
    items,
    experience,
    discoveries,
  };
  return draft.reward;
}

export function settleVictoryOutcome(draft: BattleSettlementDraft, foe: Beast): BattleReward {
  const gold = draft.kind === "fixed" && draft.encounterId
    ? FIXED_ENCOUNTERS[draft.encounterId]?.rewards.gold ?? 0
    : 8 + foe.level * 3 + (draft.kind === "trial" ? 80 : 0);
  const goldBefore = draft.gold;
  draft.gold = Math.min(Number.MAX_SAFE_INTEGER, draft.gold + gold);
  let items: Record<string, number> = {};
  if (draft.kind === "trial") {
    draft.flags.trial = true;
    draft.flags.ending = true;
    applyDraftChronicle(draft, { type: "questComplete", committed: true });
    items = { thorn_sigil: 3, greater_tonic: 2 };
  } else if (draft.kind === "fixed" && draft.encounterId) {
    const def = FIXED_ENCOUNTERS[draft.encounterId];
    if (def) {
      items = { ...def.rewards.items };
      if (!draft.flags[def.onceFlag]) {
        draft.flags[def.onceFlag] = true;
        applyDraftChronicle(draft, { type: "questComplete", committed: true });
        for (const [id, count] of Object.entries(def.firstWinItems ?? {})) {
          items[id] = (items[id] ?? 0) + count;
        }
      }
    }
  }
  const grantedItems: Record<string, number> = {};
  for (const [id, count] of Object.entries(items)) {
    if (!ITEMS[id]) continue;
    const granted = giveDraftItem(draft.inventory, id, count);
    if (granted > 0) grantedItems[id] = granted;
  }
  return settleDraftBattleReward(draft, "victory", foe, draft.gold - goldBefore, grantedItems);
}

export function applyDefeatWakeToDraft(draft: BattleSettlementDraft, atShrine = false): DefeatRecoveryInfo {
  const shrine = atShrine && draft.kind === "trial" && draft.flags.restedThornkeep;
  const recovery = computeDefeatRecovery(draft.gold, shrine ? "thornkeep" : "elderhall");
  draft.pendingCaptureNameUid = null;
  applyDraftChronicle(draft, { type: "battleLost", committed: true });
  draft.party.forEach(healFull);
  draft.gold = recovery.goldAfter;
  return recovery;
}

export function recordDraftFoeDefeat(draft: BattleSettlementDraft, foe: Beast): void {
  draft.records = recordSpeciesDefeat(draft.records, foe.speciesId);
  applyDraftChronicle(draft, {
    type: "defeats",
    committed: true,
    lineageId: getRootLineageId(foe.speciesId),
  });
  const species = SPECIES[foe.speciesId]!;
  applyDraftChronicle(draft, {
    type: "specimenDefeated",
    committed: true,
    rarity: species.rarity,
    classification: species.classification,
  });
  const finisherUid = draft.battleLastHitBy.get(foe.uid);
  const finisher = finisherUid ? findDraftCreature(draft, finisherUid) : undefined;
  if (finisher && SPECIES[getRootLineageId(finisher.speciesId)]?.rarity === "common") {
    if (species.rarity === "legendary" || species.rarity === "mythic") {
      applyDraftChronicle(draft, { type: "commonLegendaryVictory", committed: true });
    }
    if (species.elements.includes("celestial")) {
      applyDraftChronicle(draft, { type: "commonCelestialVictory", committed: true });
    }
  }
}
