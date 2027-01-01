import {
  currentStats,
  ELEMENTS,
  expToNext,
  getLineageStatBonus,
  healFull,
  ITEMS,
  MAX_LEVEL,
  setLineageStatBonus,
  SKILLS,
  SPECIES,
} from "../content.ts";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { type RandomSource } from "../rng.ts";
import type {
  BattleBg,
  BattleReward,
  Beast,
  ElementId,
  Skill,
  SpeciesRecord,
  Stats,
  StatusId,
} from "../types.ts";
import { BATTLE_SIGILS, type BattleCommand as RootBattleCommandName } from "../world/encounters.ts";
import {
  applySkillEvents,
  basicStrike,
  resolveSkillUse,
} from "./battle-engine.ts";
import { passWard } from "./battle-ward.ts";
import { selectFoePlan, type FoePlan } from "./battle-ai.ts";
import {
  applyDefeatWakeToDraft,
  applyDraftChronicle,
  applyDraftTrainingMark,
  computeDefeatRecovery,
  distributeDraftBattleExp,
  giveDraftItem,
  recordDraftBoundBeast,
  recordDraftFoeDefeat,
  recordDraftSeenBeast,
  settleDraftBattleReward,
  settleVictoryOutcome,
  type BattleSettlementDraft,
  type DefeatRecoveryInfo,
} from "./battle-rewards.ts";
import { captureChance, storeCapturedBeast } from "./capture.ts";
import {
  getAdverseStatusDuration,
  getAffinityProgress,
  getLegendaryFeatDamageBonus,
  getLineageCaptureBonus,
  getLineageCompanionBonus,
  getLineageDamageMultiplier,
  getLineageEscapeBonus,
  getRootLineageId,
  grantResearchAchievements,
  type ChronicleState,
} from "./chronicle.ts";
import {
  combatantName,
  publicCombatEventMessage,
  type PublicActorRef,
  type PublicCombatEvent,
  type PublicCombatEventPayload,
} from "./combat-events.ts";
import {
  candidateFromResolved,
  emptyCombatResearch,
  emptyPendingResearch,
  formatMatchupRatio,
  matchupLabelForRatio,
  mergeForCheckpoint,
  observeAtImpact,
  ratioFromMultiplier,
  selectMatchup,
  type CombatResearchV1,
  type MatchupView,
  type ObservationCandidate,
  type PendingResearch,
} from "./combat-knowledge.ts";
import {
  ascensionDamageTakenMultiplier,
  ascensionHealingMultiplier,
  ascensionPhysicalMultiplier,
  bondAccuracyBonus,
  bondPowerBonus,
  recordSkillUse,
  skillMasteryAccuracyBonus,
  skillMasteryPowerBonus,
} from "./companion-development.ts";
import { healBeast, playerActsFirst, spendSkillMp } from "./combat.ts";
import { describeMorphology } from "./morphology.ts";
import { creatureIdentity } from "./progression.ts";
import {
  canApplyOwnSkillStatus,
  conditionStopsAction,
  isAdverseStatus,
  tickStatus as tickBeastStatus,
} from "./status.ts";

export type Side = "player" | "foe";
export type BattleId = string;
export type ActorKey = Readonly<{ side: Side; uid: string; speciesId: string }>;
export type Decision = Readonly<{ battleId: BattleId; revision: number }>;

export type BattleCommand =
  | { kind: "strike" }
  | { kind: "skill"; techniqueId: string }
  | { kind: "item"; itemId: string }
  | { kind: "bind"; sigilId: string }
  | { kind: "switch"; uid: string }
  | { kind: "flee" };

export type Reject =
  | "stale"
  | "busy"
  | "wrong-phase"
  | "unavailable"
  | "no-mana"
  | "no-effect";

export type ActorView = Readonly<
  ActorKey & {
    name: string;
    level: number;
    hp: number;
    hpMax: number;
    mp: number;
    mpMax: number;
    lineageBonus: number;
    training?: Readonly<Partial<Stats>>;
    exp: Readonly<{ current: number; next: number }> | null;
    affinities: readonly ElementId[];
    condition: Readonly<{ id: StatusId; turns: number }> | null;
    palette: "standard" | "moonlit";
    visualScale: number;
  }
>;

export type PresentedSnapshot = Readonly<{
  player: ActorView;
  foe: ActorView;
  reserves: readonly ActorView[];
  inventory: Readonly<Record<string, number>>;
}>;

export type ActionId = string;

export type ActionKind =
  | "technique"
  | "item"
  | "bind"
  | "flee"
  | "switch-out"
  | "switch-in"
  | "condition-tick"
  | "interrupt"
  | "knockout"
  | "entry"
  | "outcome";

export type ActionResultKind =
  | "hit"
  | "miss"
  | "support"
  | "blocked"
  | "success"
  | "failure"
  | "none";

export type ActionResult = Readonly<{
  id: ActionId;
  actor: ActorKey | null;
  target: ActorKey | null;
  action: ActionKind;
  technique?: Readonly<{ id: string; element: ElementId }>;
  result: ActionResultKind;
  before: PresentedSnapshot;
  after: PresentedSnapshot;
  announce: readonly PublicCombatEvent[];
  impact: readonly PublicCombatEvent[];
  observations: readonly ObservationCandidate[];
  profileId: string;
  bindChance?: number;
  bindShakes?: number;
  critical?: boolean;
  sfx?: "hit" | "crit" | "heal" | "menu" | "fail" | "faint" | "catch" | "confirm";
  soundGainScale?: number;
  statusApplied?: StatusId | null;
  reaction?: string;
}>;

export type BatchNext =
  | "command"
  | "forced-switch"
  | "victory"
  | "bound"
  | "fled"
  | "defeat";

export type Batch = Readonly<{
  decision: Decision;
  actions: readonly ActionResult[];
  next: BatchNext;
}>;

export type PublicCommandOption = Readonly<{
  id: RootBattleCommandName;
  kind: BattleCommand["kind"];
  label: string;
  enabled: boolean;
  reason: string | null;
  resolvedAffinity?: ElementId;
  matchup?: MatchupView;
}>;

export type PublicIntent = Readonly<{
  actorUid: string;
  skillId: string;
  skillName: string;
  kind: "signature" | "stance";
  label: string;
}>;

export type PublicOutcome = Readonly<{
  kind: "victory" | "bound" | "fled" | "defeat";
  reward: BattleReward | null;
  recovery: DefeatRecoveryInfo | null;
  pendingCaptureNameUid: string | null;
}>;

export type BattleView = Readonly<{
  decision: Decision;
  phase: "entry" | "command" | "playing" | "forced-switch" | "outcome";
  actors: PresentedSnapshot;
  commands: readonly PublicCommandOption[];
  intent: PublicIntent | null;
  history: readonly PublicCombatEvent[];
  outcome: PublicOutcome | null;
}>;

export interface BattleDraft extends BattleSettlementDraft {
  bg: BattleBg;
  trainerName?: string;
  wildMapName?: string;
  canFlee: boolean;
  canBind: boolean;
  escaped: boolean;
  turn: number;
  foeEnteredAfterTurn: number;
  outcomeKind: "victory" | "bound" | "fled" | "defeat" | null;
  recovery: DefeatRecoveryInfo | null;
  milestoneNotices: string[];
  /** Per-appearance authored support and stance budgets for profiled foes. */
  foeSupportUsed: Map<string, number>;
  foeStanceUsed: Set<string>;
  /** The plan shown in the command phase, locked for honest telegraphs. */
  foePlan: FoePlan | null;
}

export interface CreateBattleSessionInput {
  battleId: BattleId;
  kind: BattleDraft["kind"];
  bg: BattleBg;
  encounterId?: string;
  trainerName?: string;
  wildMapName?: string;
  canFlee: boolean;
  canBind: boolean;
  party: readonly Beast[];
  box: readonly Beast[];
  foes: readonly Beast[];
  playerIndex: number;
  inventory: Readonly<Record<string, number>>;
  gold: number;
  flags: Readonly<Record<string, boolean>>;
  seen: Readonly<Record<string, boolean>>;
  caught: Readonly<Record<string, boolean>>;
  habitats: Readonly<Record<string, readonly string[]>>;
  records: Readonly<Record<string, SpeciesRecord>>;
  milestones: Readonly<Record<string, boolean>>;
  chronicle: ChronicleState;
  confirmedResearch?: CombatResearchV1;
  random: RandomSource;
  introLines?: readonly string[];
  /** The world owner may have already recorded the active foe sighting. */
  recordInitialSighting?: boolean;
}

const MAX_ACTIONS_PER_BATCH = 12;
const MAX_EVENTS_PER_ACTION = 24;
const MAX_HISTORY_EVENTS = 512;

function toActorKey(beast: Beast, side: Side): ActorKey {
  return { side, uid: beast.uid, speciesId: beast.speciesId };
}

function toActorRef(beast: Beast, side: Side, trainerName?: string): PublicActorRef {
  const sp = SPECIES[beast.speciesId];
  return {
    side,
    uid: beast.uid,
    speciesId: beast.speciesId,
    name: side === "foe" ? (sp?.name ?? beast.nickname) : beast.nickname,
    title: side === "player" ? "Your" : trainerName ? `${trainerName}’s` : "Wild",
  };
}

function toActorView(beast: Beast, side: Side): ActorView {
  const sp = SPECIES[beast.speciesId]!;
  const stats = currentStats(beast);
  const scale = describeMorphology(beast, sp).size;
  return {
    side,
    uid: beast.uid,
    speciesId: beast.speciesId,
    name: side === "foe" ? sp.name : beast.nickname,
    level: beast.level,
    hp: beast.hp,
    hpMax: stats.hp,
    mp: beast.mp,
    mpMax: stats.mp,
    lineageBonus: getLineageStatBonus(beast),
    training: beast.training ? { ...beast.training } : undefined,
    exp: side === "player" && beast.level < MAX_LEVEL
      ? { current: beast.exp, next: expToNext(beast.level) }
      : null,
    affinities: [...sp.elements],
    condition: beast.status ? { id: beast.status, turns: beast.statusTurns } : null,
    palette: beast.palette ?? "standard",
    visualScale: scale,
  };
}

export function snapshotDraft(draft: Pick<BattleDraft, "party" | "playerIndex" | "foes" | "foeIndex" | "inventory">): PresentedSnapshot {
  const activePlayer = draft.party[draft.playerIndex]!;
  const activeFoe = draft.foes[draft.foeIndex]!;
  return {
    player: toActorView(activePlayer, "player"),
    foe: toActorView(activeFoe, "foe"),
    reserves: draft.party.map((beast) => toActorView(beast, "player")),
    inventory: { ...draft.inventory },
  };
}

function cloneCompanions(roster: readonly Beast[], chronicle: ChronicleState): Beast[] {
  const copies = structuredClone([...roster]);
  // Lineage mastery is derived from the journey and keyed by beast identity.
  // A copy needs its modifier reattached without healing it a second time.
  for (const beast of copies) {
    setLineageStatBonus(beast, getLineageCompanionBonus(chronicle, getRootLineageId(beast.speciesId)));
  }
  return copies;
}

function cloneDraft(draft: BattleDraft): BattleDraft {
  return {
    ...draft,
    party: cloneCompanions(draft.party, draft.chronicle),
    box: cloneCompanions(draft.box, draft.chronicle),
    foes: structuredClone(draft.foes),
    inventory: { ...draft.inventory },
    flags: { ...draft.flags },
    seen: { ...draft.seen },
    caught: { ...draft.caught },
    habitats: structuredClone(draft.habitats),
    records: structuredClone(draft.records),
    milestones: { ...draft.milestones },
    chronicle: structuredClone(draft.chronicle),
    participants: [...draft.participants],
    battleExp: new Map(draft.battleExp),
    battleAffinities: new Set(draft.battleAffinities),
    battleLastHitBy: new Map(draft.battleLastHitBy),
    battleDiscoveryBaseline: { ...draft.battleDiscoveryBaseline },
    reward: draft.reward ? structuredClone(draft.reward) : null,
    recovery: draft.recovery ? { ...draft.recovery } : null,
    milestoneNotices: [...draft.milestoneNotices],
    foeSupportUsed: new Map(draft.foeSupportUsed),
    foeStanceUsed: new Set(draft.foeStanceUsed),
    foePlan: draft.foePlan,
  };
}

function usableBattleItems(inventory: Readonly<Record<string, number>>): string[] {
  return Object.keys(inventory).filter((id) => {
    if ((inventory[id] ?? 0) <= 0) return false;
    const def = ITEMS[id];
    if (!def) return false;
    return def.kind !== "sigil" && def.kind !== "key" && def.kind !== "field" && def.kind !== "revive";
  });
}

function itemHasBattleEffect(id: string, target: Beast): boolean {
  const def = ITEMS[id];
  if (!def || target.hp <= 0) return false;
  if (def.kind === "heal") return target.hp < currentStats(target).hp;
  if (def.kind === "ether") return target.mp < currentStats(target).mp;
  if (def.kind === "status") return isAdverseStatus(target.status);
  return false;
}

export function legalSkillIdsForDraft(draft: Pick<BattleDraft, "party" | "playerIndex" | "flags" | "canBind">): string[] {
  const active = draft.party[draft.playerIndex];
  if (!active) return [];
  const options = [...active.skills];
  if (draft.flags.starter && SKILLS.brace && !options.includes("brace")) options.push("brace");
  if (draft.canBind && draft.flags.hollowmereLanternFound && SKILLS.restrain && !options.includes("restrain")) {
    options.push("restrain");
  }
  return options;
}

export function captureChanceForDraft(draft: Pick<BattleDraft, "chronicle">, foe: Beast, sigilId: string): number {
  const bonus = ITEMS[sigilId]?.stone;
  const sp = SPECIES[foe.speciesId];
  if (!bonus || !sp) return 0;
  const knowledge = getLineageCaptureBonus(draft.chronicle, getRootLineageId(foe.speciesId));
  return captureChance(foe, sp.catchRate, bonus, knowledge);
}

class EventBuilder {
  private ordinal = 0;
  readonly announce: PublicCombatEvent[] = [];
  readonly impact: PublicCombatEvent[] = [];
  private readonly actionId: string;
  private readonly turn: number;

  constructor(actionId: string, turn: number) {
    this.actionId = actionId;
    this.turn = turn;
  }

  addAnnounce(payload: PublicCombatEventPayload): void {
    if (this.announce.length + this.impact.length >= MAX_EVENTS_PER_ACTION) return;
    this.announce.push({
      actionId: this.actionId,
      ordinal: this.ordinal++,
      turn: this.turn,
      stage: "announce",
      ...payload,
    });
  }

  addImpact(payload: PublicCombatEventPayload): void {
    if (this.announce.length + this.impact.length >= MAX_EVENTS_PER_ACTION) return;
    this.impact.push({
      actionId: this.actionId,
      ordinal: this.ordinal++,
      turn: this.turn,
      stage: "impact",
      ...payload,
    });
  }
}

export class BattleSession {
  readonly battleId: BattleId;
  readonly rng: RandomSource;
  readonly confirmedResearch: CombatResearchV1;

  private draft: BattleDraft;
  private revision = 1;
  private phase: BattleView["phase"] = "entry";
  private presented: PresentedSnapshot;
  private pendingResearch: PendingResearch = emptyPendingResearch();
  private readonly appliedPresentations = new Set<string>();
  private readonly announcedActions = new Set<string>();
  private history: PublicCombatEvent[] = [];
  private readonly introLines: readonly string[];

  constructor(input: CreateBattleSessionInput) {
    this.battleId = input.battleId;
    this.rng = input.random;
    this.confirmedResearch = input.confirmedResearch ?? emptyCombatResearch();
    this.introLines = input.introLines ?? [];
    const lead = input.party[input.playerIndex];
    const participants = lead ? [lead.uid] : [];
    const copiedHabitats: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(input.habitats)) copiedHabitats[k] = [...v];
    this.draft = {
      kind: input.kind,
      bg: input.bg,
      encounterId: input.encounterId,
      trainerName: input.trainerName,
      wildMapName: input.wildMapName,
      canFlee: input.canFlee,
      canBind: input.canBind,
      escaped: false,
      party: cloneCompanions(input.party, input.chronicle),
      box: cloneCompanions(input.box, input.chronicle),
      foes: structuredClone([...input.foes]),
      playerIndex: input.playerIndex,
      foeIndex: 0,
      inventory: { ...input.inventory },
      gold: input.gold,
      flags: { ...input.flags },
      seen: { ...input.seen },
      caught: { ...input.caught },
      habitats: copiedHabitats,
      records: structuredClone(input.records),
      milestones: { ...input.milestones },
      chronicle: structuredClone(input.chronicle),
      participants,
      battleExp: new Map(),
      battleAffinities: new Set(),
      battleLastHitBy: new Map(),
      battleDiscoveryBaseline: { ...input.caught },
      pendingCaptureNameUid: null,
      reward: null,
      turn: 0,
      foeEnteredAfterTurn: 0,
      outcomeKind: null,
      recovery: null,
      milestoneNotices: [],
      foeSupportUsed: new Map(),
      foeStanceUsed: new Set(),
      foePlan: null,
    };
    // Record ONLY the initial active foe sighting (never unseen reserves!).
    const firstFoe = this.draft.foes[0];
    if (firstFoe && input.recordInitialSighting !== false) {
      recordDraftSeenBeast(
        this.draft,
        firstFoe,
        this.draft.kind === "wild" || this.draft.canBind ? this.draft.wildMapName : undefined,
        true,
      );
    }
    this.presented = snapshotDraft(this.draft);
  }

  decision(): Decision {
    return { battleId: this.battleId, revision: this.revision };
  }

  getDraftSnapshot(): BattleDraft {
    return cloneDraft(this.draft);
  }

  getPendingResearch(): PendingResearch {
    return this.pendingResearch;
  }

  createEntryBatch(): Batch {
    const decision = this.decision();
    const actionId = `${this.battleId}/${decision.revision}/0`;
    const events = new EventBuilder(actionId, 0);
    const foe = this.draft.foes[this.draft.foeIndex]!;
    const foeRef = toActorRef(foe, "foe", this.draft.trainerName);
    const intro = this.introLines[0];
    events.addAnnounce({ kind: "encounter", opponent: foeRef, intro });
    const snap = this.presented;
    return {
      decision,
      actions: [{
        id: actionId,
        actor: toActorKey(foe, "foe"),
        target: null,
        action: "entry",
        result: "none",
        before: snap,
        after: snap,
        announce: events.announce,
        impact: events.impact,
        observations: [],
        profileId: "entry",
      }],
      next: "command",
    };
  }

  finishEntryImmediate(): void {
    if (this.phase !== "entry") return;
    const batch = this.createEntryBatch();
    for (const action of batch.actions) {
      this.announceOnce(action.id, action.announce);
      this.presentOnce(action.id, action.after, action.impact, action.observations);
    }
    this.releaseNextDecisionOrFinalize(batch.next);
  }

  private planFoe(draft: BattleDraft, round = draft.turn - draft.foeEnteredAfterTurn): FoePlan | null {
    const foe = draft.foes[draft.foeIndex];
    const me = draft.party[draft.playerIndex];
    if (!foe || !me || foe.hp <= 0 || me.hp <= 0 || draft.escaped) return null;
    return selectFoePlan({
      foe,
      target: me,
      round,
      encounterId: draft.encounterId,
      trial: draft.kind === "trial",
      supportUsed: draft.foeSupportUsed.get(foe.uid) ?? 0,
      stanceUsed: draft.foeStanceUsed.has(foe.uid),
    });
  }

  view(): BattleView {
    const foe = this.presented.foe;
    const activeBeast = this.draft.party[this.draft.playerIndex]!;
    const activeFoe = this.draft.foes[this.draft.foeIndex]!;
    const commands = this.phase === "command" || this.phase === "forced-switch"
      ? this.buildCommandOptions(activeBeast, foe) : [];
    const canTelegraph = activeFoe.hp > 0 && activeFoe.status !== "freeze";
    const plan = (this.phase === "entry" || this.phase === "command") && canTelegraph
      ? (this.draft.foePlan ??= this.planFoe(this.draft, this.draft.turn - this.draft.foeEnteredAfterTurn + 1))
      : null;
    const intent: PublicIntent | null = plan?.intent
      ? {
          actorUid: foe.uid,
          skillId: plan.intent.skillId,
          skillName: plan.intent.skillName,
          kind: plan.intent.kind,
          label: plan.intent.label,
        }
      : null;

    let outcome: PublicOutcome | null = null;
    if (this.phase === "outcome" && this.draft.outcomeKind) {
      outcome = {
        kind: this.draft.outcomeKind,
        reward: this.draft.reward ? structuredClone(this.draft.reward) : null,
        recovery: this.draft.recovery ? { ...this.draft.recovery } : null,
        pendingCaptureNameUid: this.draft.pendingCaptureNameUid,
      };
    }

    return {
      decision: this.decision(),
      phase: this.phase,
      actors: this.presented,
      commands,
      intent,
      history: [...this.history],
      outcome,
    };
  }

  private buildCommandOptions(activeBeast: Beast, foe: ActorView): readonly PublicCommandOption[] {
    const strike = basicStrike(activeBeast);
    const strikeMatchup = selectMatchup(this.confirmedResearch, this.pendingResearch, foe, strike);
    const skillIds = legalSkillIdsForDraft(this.draft);
    const usableItems = usableBattleItems(this.presented.inventory);
    const sigilCount = BATTLE_SIGILS.reduce((n, id) => n + (this.presented.inventory[id] ?? 0), 0);
    const livingOthers = this.presented.reserves.filter((b) => b.uid !== activeBeast.uid && b.hp > 0).length;
    const forced = this.phase === "forced-switch";

    return [
      {
        id: "Strike",
        kind: "strike",
        label: "Strike",
        enabled: !forced && activeBeast.hp > 0,
        reason: forced ? "Choose a companion to step forward." : null,
        resolvedAffinity: strike.element,
        matchup: strikeMatchup,
      },
      {
        id: "Skill",
        kind: "skill",
        label: "Skills",
        enabled: !forced && skillIds.length > 0,
        reason: skillIds.length > 0 ? null : "No techniques learned yet.",
      },
      {
        id: "Item",
        kind: "item",
        label: "Bag",
        enabled: !forced && usableItems.length > 0,
        reason: usableItems.length > 0 ? null : "The pack holds nothing usable in battle.",
      },
      {
        id: "Bind",
        kind: "bind",
        label: "Bind",
        enabled: !forced && this.draft.canBind && sigilCount > 0,
        reason: !this.draft.canBind
          ? (this.draft.trainerName ? "Cannot bind a Warden's companion." : "This encounter does not permit binding.")
          : sigilCount > 0 ? null : "No binding sigils in the pack.",
      },
      {
        id: "Party",
        kind: "switch",
        label: "Party",
        enabled: livingOthers > 0,
        reason: livingOthers > 0 ? null : "No other companion can step in.",
      },
      {
        id: "Flee",
        kind: "flee",
        label: "Flee",
        enabled: !forced && this.draft.canFlee,
        reason: this.draft.canFlee ? null : "There is no way out of this battle.",
      },
    ];
  }

  validate(decision: Decision, command: BattleCommand): Reject | null {
    if (decision.battleId !== this.battleId || decision.revision !== this.revision) {
      return "stale";
    }
    if (this.phase === "playing") return "busy";
    if (this.phase === "entry" || this.phase === "outcome") return "wrong-phase";
    if (this.phase === "forced-switch") {
      if (command.kind !== "switch") return "wrong-phase";
      const target = this.draft.party.find((b) => b.uid === command.uid);
      const active = this.draft.party[this.draft.playerIndex];
      if (!target || target.hp <= 0 || target.uid === active?.uid) return "unavailable";
      return null;
    }
    if (this.phase !== "command") return "wrong-phase";
    const me = this.draft.party[this.draft.playerIndex];
    if (!me || me.hp <= 0) return "wrong-phase";

    switch (command.kind) {
      case "strike":
        return null;
      case "skill": {
        const legal = legalSkillIdsForDraft(this.draft);
        if (!legal.includes(command.techniqueId)) return "unavailable";
        const sk = SKILLS[command.techniqueId];
        if (!sk) return "unavailable";
        if (me.mp < sk.mp) return "no-mana";
        if (sk.kind === "ward" && !canApplyOwnSkillStatus(me, sk)) return "no-effect";
        return null;
      }
      case "item": {
        const usable = usableBattleItems(this.draft.inventory);
        if (!usable.includes(command.itemId)) return "unavailable";
        if (!itemHasBattleEffect(command.itemId, me)) return "no-effect";
        return null;
      }
      case "bind": {
        if (!this.draft.canBind) return "unavailable";
        const def = ITEMS[command.sigilId];
        if (!def || def.kind !== "sigil" || (this.draft.inventory[command.sigilId] ?? 0) <= 0) {
          return "unavailable";
        }
        return null;
      }
      case "switch": {
        const target = this.draft.party.find((b) => b.uid === command.uid);
        if (!target || target.hp <= 0 || target.uid === me.uid) return "unavailable";
        return null;
      }
      case "flee": {
        if (!this.draft.canFlee) return "unavailable";
        return null;
      }
    }
  }

  submit(input: { decision: Decision; command: BattleCommand }):
    | { ok: false; reason: Reject }
    | { ok: true; batch: Batch } {
    const rejection = this.validate(input.decision, input.command);
    if (rejection) return { ok: false, reason: rejection };

    // Resolve synchronously in a private draft clone. If an internal invariant fails,
    // the active session draft remains untouched.
    const working = cloneDraft(this.draft);
    const batch = this.resolveInDraft(working, input.decision, input.command);
    if (batch.actions.length > MAX_ACTIONS_PER_BATCH) {
      throw new Error(`Batch exceeded max action cap (${batch.actions.length})`);
    }
    this.draft = working;
    this.revision += 1;
    this.phase = "playing";
    return { ok: true, batch };
  }

  announceOnce(actionId: ActionId, announceEvents: readonly PublicCombatEvent[]): boolean {
    if (this.announcedActions.has(actionId)) return false;
    this.announcedActions.add(actionId);
    this.appendHistory(announceEvents);
    return true;
  }

  presentOnce(
    actionId: ActionId,
    after: PresentedSnapshot,
    impactEvents: readonly PublicCombatEvent[],
    observations: readonly ObservationCandidate[],
  ): boolean {
    if (this.appliedPresentations.has(actionId)) return false;
    this.appliedPresentations.add(actionId);
    this.presented = after;
    this.appendHistory(impactEvents);
    this.pendingResearch = observeAtImpact(this.pendingResearch, actionId, observations);
    return true;
  }

  releaseNextDecisionOrFinalize(next: BatchNext): void {
    this.revision += 1;
    // The opening tell belongs to the first playable turn, including an input that skips entry.
    if (this.phase !== "entry") this.draft.foePlan = null;
    if (next === "command") {
      this.phase = "command";
    } else if (next === "forced-switch") {
      this.phase = "forced-switch";
    } else {
      this.phase = "outcome";
    }
  }

  /** Convenience helper for headless/Instant resolution. */
  submitAndDrainInstant(input: { decision: Decision; command: BattleCommand }):
    | { ok: false; reason: Reject }
    | { ok: true; batch: Batch; view: BattleView } {
    const res = this.submit(input);
    if (!res.ok) return res;
    for (const action of res.batch.actions) {
      this.announceOnce(action.id, action.announce);
      this.presentOnce(action.id, action.after, action.impact, action.observations);
    }
    this.releaseNextDecisionOrFinalize(res.batch.next);
    return { ok: true, batch: res.batch, view: this.view() };
  }

  /** Apply defeat Wake recovery to the draft (explicit user Wake only). */
  applyDefeatWake(atShrine = false): DefeatRecoveryInfo {
    const recovery = applyDefeatWakeToDraft(this.draft, atShrine);
    this.draft.recovery = recovery;
    return recovery;
  }

  private appendHistory(events: readonly PublicCombatEvent[]): void {
    for (const event of events) {
      if (publicCombatEventMessage(event)) {
        this.history.push(event);
      }
    }
    if (this.history.length > MAX_HISTORY_EVENTS) {
      this.history.splice(0, this.history.length - MAX_HISTORY_EVENTS);
    }
  }

  private resolveInDraft(draft: BattleDraft, decision: Decision, command: BattleCommand): Batch {
    const actions: ActionResult[] = [];
    let ordinal = 0;
    const nextActionId = () => `${decision.battleId}/${decision.revision}/${ordinal++}`;
    let currentSnap = snapshotDraft(draft);

    // Forced replacement path: no turn increment, no retaliation, no ticks.
    if (this.phase === "forced-switch" && command.kind === "switch") {
      const idx = draft.party.findIndex((b) => b.uid === command.uid);
      if (idx < 0) throw new Error(`Invalid forced-switch UID ${command.uid}`);
      const oldBeast = draft.party[draft.playerIndex]!;
      draft.playerIndex = idx;
      if (!draft.participants.includes(command.uid)) draft.participants.push(command.uid);
      const newBeast = draft.party[draft.playerIndex]!;
      const after = snapshotDraft(draft);
      const id = nextActionId();
      const eb = new EventBuilder(id, draft.turn);
      const newRef = toActorRef(newBeast, "player", draft.trainerName);
      eb.addAnnounce({ kind: "switch-in", actor: newRef });
      actions.push({
        id,
        actor: toActorKey(newBeast, "player"),
        target: toActorKey(oldBeast, "player"),
        action: "switch-in",
        result: "success",
        before: currentSnap,
        after,
        announce: eb.announce,
        impact: eb.impact,
        observations: [],
        profileId: "switch-in",
      });
      return { decision, actions, next: "command" };
    }

    draft.turn += 1;
    // Lock the plan that the command phase displayed. The player's action may
    // drain mana or change status; resolution must retract explicitly rather
    // than silently choose a different technique.
    if (!draft.foePlan) draft.foePlan = this.planFoe(draft);

    // Flee path: preserves exact legacy RNG (0 draws if bound, 1 draw otherwise).
    if (command.kind === "flee") {
      const me = draft.party[draft.playerIndex]!;
      const foe = draft.foes[draft.foeIndex]!;
      const meRef = toActorRef(me, "player", draft.trainerName);
      const id = nextActionId();
      const eb = new EventBuilder(id, draft.turn);
      eb.addAnnounce({ kind: "action", actor: meRef, action: "Flee" });

      if (me.status === "bind") {
        eb.addImpact({ kind: "flee", actor: meRef, outcome: "blocked", text: "Roots hold fast — no escape." });
        const afterFlee = snapshotDraft(draft);
        actions.push({
          id,
          actor: toActorKey(me, "player"),
          target: toActorKey(foe, "foe"),
          action: "flee",
          result: "blocked",
          before: currentSnap,
          after: afterFlee,
          announce: eb.announce,
          impact: eb.impact,
          observations: [],
          profileId: "flee",
          sfx: "fail",
        });
        currentSnap = afterFlee;
      } else {
        const meStats = currentStats(me);
        const foeStats = currentStats(foe);
        const lineageId = getRootLineageId(foe.speciesId);
        const baseChance = Math.min(0.95, Math.max(0.05, 0.4 + (meStats.spd - foeStats.spd) / 200));
        const chance = Math.min(1, baseChance + getLineageEscapeBonus(draft.chronicle, lineageId));
        if (this.rng() < chance) {
          applyDraftChronicle(draft, { type: "escapes", committed: true, lineageId });
          draft.escaped = true;
          draft.outcomeKind = "fled";
          eb.addImpact({ kind: "flee", actor: meRef, outcome: "success", text: "You break from the grass." });
          eb.addImpact({ kind: "completed", outcome: "fled" });
          const afterFlee = snapshotDraft(draft);
          actions.push({
            id,
            actor: toActorKey(me, "player"),
            target: null,
            action: "flee",
            result: "success",
            before: currentSnap,
            after: afterFlee,
            announce: eb.announce,
            impact: eb.impact,
            observations: [],
            profileId: "flee",
            sfx: "confirm",
          });
          return { decision, actions, next: "fled" };
        }
        eb.addImpact({ kind: "flee", actor: meRef, outcome: "failure", text: "The beast cuts off the path." });
        const afterFlee = snapshotDraft(draft);
        actions.push({
          id,
          actor: toActorKey(me, "player"),
          target: toActorKey(foe, "foe"),
          action: "flee",
          result: "failure",
          before: currentSnap,
          after: afterFlee,
          announce: eb.announce,
          impact: eb.impact,
          observations: [],
          profileId: "flee",
          sfx: "fail",
        });
        currentSnap = afterFlee;
      }

      // Failed/blocked flee triggers foe retaliation + survivor ticks + player KO check.
      if (foe.hp > 0 && me.hp > 0) {
        currentSnap = this.resolveFoeAction(draft, foe, me, currentSnap, actions, nextActionId);
      }
      currentSnap = this.resolveSurvivorTicks(draft, currentSnap, actions, nextActionId);
      return this.finalizeTurnOutcome(draft, currentSnap, actions, decision, nextActionId);
    }

    // Standard turn commands: call playerActsFirst in exact legacy order!
    let me = draft.party[draft.playerIndex]!;
    const foe = draft.foes[draft.foeIndex]!;
    const actPriority = command.kind === "skill" && Boolean(SKILLS[command.techniqueId]?.priority);
    const playerFirst =
      playerActsFirst(me, foe, this.rng) ||
      command.kind === "item" ||
      command.kind === "switch" ||
      command.kind === "bind" ||
      Boolean(me.status !== "bind" && actPriority);

    let bindSucceeded = false;

    const runPlayerStep = () => {
      me = draft.party[draft.playerIndex]!;
      if (me.hp <= 0) return;

      if (command.kind === "strike" || command.kind === "skill") {
        const skill = command.kind === "strike" ? basicStrike(me) : SKILLS[command.techniqueId]!;
        const interrupted = conditionStopsAction(me, this.rng);
        const lacksMana = !interrupted && command.kind === "skill" && !spendSkillMp(me, skill);
        if (interrupted || lacksMana) {
          const id = nextActionId();
          const eb = new EventBuilder(id, draft.turn);
          const meRef = toActorRef(me, "player", draft.trainerName);
          const reason = lacksMana ? "mana" : me.status === "freeze" ? "freeze" : "daze";
          const name = combatantName({ ...creatureIdentity(me), side: "player", title: "Your" });
          const text = {
            mana: `${name} no longer has enough Mana for ${skill.name}.`,
            freeze: `${name} is frozen and cannot use ${skill.name}.`,
            daze: `${name}'s ${skill.name} falters — it cannot find its bearings.`,
          }[reason];
          eb.addAnnounce({ kind: "action", actor: meRef, action: skill.name, techniqueId: skill.id, element: skill.element });
          eb.addImpact({ kind: "interrupt", actor: meRef, action: skill.name, reason, text });
          actions.push({
            id,
            actor: toActorKey(me, "player"),
            target: null,
            action: "interrupt",
            technique: { id: skill.id, element: skill.element },
            result: "blocked",
            before: currentSnap,
            after: currentSnap,
            announce: eb.announce,
            impact: eb.impact,
            observations: [],
            profileId: "interrupt",
            sfx: "fail",
          });
          return;
        }
        currentSnap = this.resolveSkillExecution(draft, me, foe, false, skill, currentSnap, actions, nextActionId);
        return;
      }

      if (command.kind === "item") {
        const def = ITEMS[command.itemId]!;
        applyDraftChronicle(draft, { type: "itemUse", committed: true, itemId: def.id });
        draft.inventory[def.id] = Math.max(0, (draft.inventory[def.id] ?? 0) - 1);
        const st = currentStats(me);
        const hpBefore = me.hp;
        const mpBefore = me.mp;
        const statusBefore = me.status;
        if (def.kind === "heal") {
          healBeast(me, def.restoreFull ? st.hp : (def.power ?? 40));
        } else if (def.kind === "ether") {
          me.mp = Math.min(st.mp, me.mp + (def.power ?? 30));
        } else if (def.kind === "status") {
          me.status = null;
          me.statusTurns = 0;
        }
        const after = snapshotDraft(draft);
        const id = nextActionId();
        const eb = new EventBuilder(id, draft.turn);
        const meRef = toActorRef(me, "player", draft.trainerName);
        eb.addAnnounce({ kind: "action", actor: meRef, action: def.name });
        if (def.kind === "heal") {
          eb.addImpact({ kind: "healing", target: meRef, amount: me.hp - hpBefore, source: def.name });
        } else if (def.kind === "ether") {
          eb.addImpact({ kind: "mp", target: meRef, delta: me.mp - mpBefore, source: def.name });
        } else if (def.kind === "status" && statusBefore) {
          eb.addImpact({
            kind: "condition",
            target: meRef,
            from: statusBefore,
            to: null,
            turns: 0,
            reason: "cleansed",
          });
        }
        actions.push({
          id,
          actor: toActorKey(me, "player"),
          target: toActorKey(me, "player"),
          action: "item",
          result: "support",
          before: currentSnap,
          after,
          announce: eb.announce,
          impact: eb.impact,
          observations: [],
          profileId: "item",
          sfx: def.kind === "heal" || def.kind === "ether" ? "heal" : "menu",
        });
        currentSnap = after;
        return;
      }

      if (command.kind === "switch") {
        const idx = draft.party.findIndex((b) => b.uid === command.uid);
        if (idx < 0) throw new Error(`Invalid switch UID ${command.uid}`);
        const oldBeast = draft.party[draft.playerIndex]!;
        const oldRef = toActorRef(oldBeast, "player", draft.trainerName);
        const outId = nextActionId();
        const outEb = new EventBuilder(outId, draft.turn);
        outEb.addAnnounce({ kind: "switch-out", actor: oldRef });
        actions.push({
          id: outId,
          actor: toActorKey(oldBeast, "player"),
          target: null,
          action: "switch-out",
          result: "success",
          before: currentSnap,
          after: currentSnap,
          announce: outEb.announce,
          impact: outEb.impact,
          observations: [],
          profileId: "switch-out",
        });

        draft.playerIndex = idx;
        if (!draft.participants.includes(command.uid)) draft.participants.push(command.uid);
        me = draft.party[draft.playerIndex]!;
        const newRef = toActorRef(me, "player", draft.trainerName);
        // Resolve on the handover, before retaliation. A forced replacement
        // takes a separate path and cannot inherit a fallen ally's Ward.
        const wardTurns = passWard(oldBeast, me);
        const after = snapshotDraft(draft);
        const inId = nextActionId();
        const inEb = new EventBuilder(inId, draft.turn);
        inEb.addAnnounce({
          kind: "switch-in", actor: newRef,
          ...(wardTurns ? { text: `Your ${oldBeast.nickname} passed Ward to ${me.nickname}.` } : {}),
        });
        if (wardTurns) {
          inEb.addImpact({ kind: "condition", target: oldRef, from: "ward", to: null, turns: 0, reason: "consumed" });
          inEb.addImpact({ kind: "condition", target: newRef, from: null, to: "ward", turns: wardTurns, reason: "applied" });
        }
        actions.push({
          id: inId,
          actor: toActorKey(me, "player"),
          target: toActorKey(oldBeast, "player"),
          action: "switch-in",
          result: "success",
          before: currentSnap,
          after,
          announce: inEb.announce,
          impact: inEb.impact,
          observations: [],
          profileId: "switch-in",
        });
        currentSnap = after;
        return;
      }

      if (command.kind === "bind") {
        const sigilId = command.sigilId;
        const sigil = ITEMS[sigilId]!;
        draft.inventory[sigilId] = Math.max(0, (draft.inventory[sigilId] ?? 0) - 1);
        const chance = captureChanceForDraft(draft, foe, sigilId);
        const shakes = chance > 0.7 ? 3 : chance > 0.4 ? 2 : 1;
        const succeed = this.rng() < chance;
        applyDraftChronicle(draft, { type: "itemUse", committed: true, itemId: sigilId });
        if (!succeed) {
          applyDraftChronicle(draft, {
            type: "bindingFailure",
            committed: true,
            lineageId: getRootLineageId(foe.speciesId),
          });
        }
        const id = nextActionId();
        const eb = new EventBuilder(id, draft.turn);
        const foeRef = toActorRef(foe, "foe", draft.trainerName);
        const meRef = toActorRef(me, "player", draft.trainerName);
        eb.addAnnounce({ kind: "bind-attempt", target: foeRef, sigil: sigil.name });

        if (succeed) {
          bindSucceeded = true;
          distributeDraftBattleExp(draft, foe, "bound");
          const goldBefore = draft.gold;
          const inventoryBefore = { ...draft.inventory };
          // Captured copy is stored & healed in party/box, leaving presented stage foe HP intact.
          const capturedCopy = structuredClone(foe);
          const stored = storeCapturedBeast(draft.party, draft.box, capturedCopy);
          draft.party = stored.party;
          draft.box = stored.box;
          draft.pendingCaptureNameUid = capturedCopy.uid;
          draft.flags[`name_offer_tame:${capturedCopy.uid}`] = true;
          const notices = recordDraftBoundBeast(draft, capturedCopy);
          draft.milestoneNotices.push(...notices);
          const fixed = draft.encounterId ? FIXED_ENCOUNTERS[draft.encounterId] : undefined;
          if (fixed && !draft.flags[fixed.onceFlag]) {
            draft.flags[fixed.onceFlag] = true;
            applyDraftChronicle(draft, { type: "questComplete", committed: true });
            for (const [itemId, count] of Object.entries(fixed.firstWinItems ?? {})) {
              if (ITEMS[itemId]) giveDraftItem(draft.inventory, itemId, count);
            }
          }
          healFull(capturedCopy);
          const grantedItems = Object.fromEntries(
            Object.entries(draft.inventory)
              .map(([itemId, count]) => [itemId, count - (inventoryBefore[itemId] ?? 0)] as const)
              .filter(([, count]) => count > 0),
          );
          const reward = settleDraftBattleReward(draft, "bound", capturedCopy, draft.gold - goldBefore, grantedItems);
          draft.outcomeKind = "bound";
          eb.addImpact({ kind: "bind-result", target: foeRef, success: true });
          for (const award of reward.experience) {
            const ident = { uid: award.uid, speciesId: award.speciesId, nickname: award.nickname };
            eb.addImpact({ kind: "experience", award });
            for (const growth of award.levels) eb.addImpact({ kind: "level", growth });
            for (const skillId of award.learnedSkills) {
              eb.addImpact({ kind: "skill-learned", creature: ident, skillId });
            }
            if (award.evolutionReady) {
              eb.addImpact({ kind: "evolution-ready", creature: ident });
            }
          }
          eb.addImpact({ kind: "reward", reward });
          eb.addImpact({ kind: "completed", outcome: "bound" });

          // Update inventory & reserves in snapshot without changing visible foe HP.
          const after = snapshotDraft(draft);
          actions.push({
            id,
            actor: toActorKey(me, "player"),
            target: toActorKey(foe, "foe"),
            action: "bind",
            result: "success",
            before: currentSnap,
            after,
            announce: eb.announce,
            impact: eb.impact,
            observations: [],
            profileId: "bind",
            bindChance: chance,
            bindShakes: shakes,
            sfx: "catch",
          });
          currentSnap = after;
        } else {
          eb.addImpact({ kind: "bind-result", target: foeRef, success: false });
          const after = snapshotDraft(draft);
          actions.push({
            id,
            actor: toActorKey(me, "player"),
            target: toActorKey(foe, "foe"),
            action: "bind",
            result: "failure",
            before: currentSnap,
            after,
            announce: eb.announce,
            impact: eb.impact,
            observations: [],
            profileId: "bind",
            bindChance: chance,
            bindShakes: shakes,
            sfx: "fail",
          });
          currentSnap = after;
        }
        void meRef;
      }
    };

    if (playerFirst) {
      runPlayerStep();
      if (bindSucceeded) {
        return { decision, actions, next: "bound" };
      }
      if (foe.hp > 0) {
        const currentPlayer = draft.party[draft.playerIndex]!;
        currentSnap = this.resolveFoeAction(draft, foe, currentPlayer, currentSnap, actions, nextActionId);
      }
    } else {
      currentSnap = this.resolveFoeAction(draft, foe, me, currentSnap, actions, nextActionId);
      const currentPlayer = draft.party[draft.playerIndex]!;
      if (currentPlayer.hp > 0) {
        runPlayerStep();
        if (bindSucceeded) {
          return { decision, actions, next: "bound" };
        }
      }
    }

    currentSnap = this.resolveSurvivorTicks(draft, currentSnap, actions, nextActionId);
    return this.finalizeTurnOutcome(draft, currentSnap, actions, decision, nextActionId);
  }

  private resolveFoeAction(
    draft: BattleDraft,
    foe: Beast,
    me: Beast,
    currentSnap: PresentedSnapshot,
    actions: ActionResult[],
    nextActionId: () => ActionId,
  ): PresentedSnapshot {
    if (foe.hp <= 0 || me.hp <= 0 || draft.escaped) return currentSnap;
    const round = draft.turn - draft.foeEnteredAfterTurn;
    const plan = draft.foePlan ?? this.planFoe(draft, round) ?? selectFoePlan({
      foe,
      target: me,
      round,
      encounterId: draft.encounterId,
      trial: draft.kind === "trial",
      supportUsed: draft.foeSupportUsed.get(foe.uid) ?? 0,
      stanceUsed: draft.foeStanceUsed.has(foe.uid),
    });
    const announcedName = plan.intent?.skillName ?? "Attack";
    if (conditionStopsAction(foe, this.rng)) {
      const id = nextActionId();
      const eb = new EventBuilder(id, draft.turn);
      const foeRef = toActorRef(foe, "foe", draft.trainerName);
      const reason = foe.status === "freeze" ? "freeze" : "daze";
      const text = reason === "freeze"
        ? `${combatantName({ ...creatureIdentity(foe), side: "foe", title: draft.trainerName ? `${draft.trainerName}’s` : "Wild" })} is frozen and cannot act.`
        : `${combatantName({ ...creatureIdentity(foe), side: "foe", title: draft.trainerName ? `${draft.trainerName}’s` : "Wild" })}'s grip fumbles — it cannot find its line.`;
      if (plan.intent) {
        eb.addAnnounce({ kind: "intent-retracted", actor: foeRef, skillName: plan.intent.skillName, reason: "condition" });
      }
      eb.addAnnounce({ kind: "action", actor: foeRef, action: announcedName });
      eb.addImpact({ kind: "interrupt", actor: foeRef, action: announcedName, reason, text });
      actions.push({
        id,
        actor: toActorKey(foe, "foe"),
        target: null,
        action: "interrupt",
        result: "blocked",
        before: currentSnap,
        after: currentSnap,
        announce: eb.announce,
        impact: eb.impact,
        observations: [],
        profileId: "interrupt",
        sfx: "fail",
      });
      return currentSnap;
    }

    let executing = plan;
    let invalidation: "mana" | "status" | null = null;
    if (executing.skill.mp > foe.mp) invalidation = "mana";
    else if (executing.skill.kind === "heal" && foe.hp >= currentStats(foe).hp * 0.36) invalidation = "status";
    else if (executing.skill.kind === "ward" && isAdverseStatus(foe.status) && !executing.skill.cleanse) invalidation = "status";
    else if (executing.stance) {
      const fallback = this.planFoe(draft, round);
      if (!fallback?.stance || fallback.skill.id !== executing.skill.id) invalidation = "status";
    }
    if (invalidation) {
      executing = this.planFoe(draft, round) ?? executing;
    }
    const best = executing.skill;
    const retraction = invalidation && plan.intent
      ? { skillName: plan.intent.skillName, reason: invalidation }
      : undefined;
    if (executing.support) draft.foeSupportUsed.set(foe.uid, (draft.foeSupportUsed.get(foe.uid) ?? 0) + 1);
    if (executing.stance) draft.foeStanceUsed.add(foe.uid);
    if (best.mp) foe.mp = Math.max(0, foe.mp - best.mp);
    const target = best.kind === "heal" || best.kind === "ward" ? foe : me;
    return this.resolveSkillExecution(draft, foe, target, true, best, currentSnap, actions, nextActionId, retraction);
  }

  private resolveSkillExecution(
    draft: BattleDraft,
    atk: Beast,
    def: Beast,
    foeSide: boolean,
    skill: Skill,
    currentSnap: PresentedSnapshot,
    actions: ActionResult[],
    nextActionId: () => ActionId,
    retraction?: { skillName: string; reason: "mana" | "status" | "condition" },
  ): PresentedSnapshot {
    const id = nextActionId();
    const eb = new EventBuilder(id, draft.turn);
    const atkSide: Side = foeSide ? "foe" : "player";
    const defSide: Side = atk.uid === def.uid ? atkSide : (foeSide ? "player" : "foe");
    const atkRef = toActorRef(atk, atkSide, draft.trainerName);
    const defRef = toActorRef(def, defSide, draft.trainerName);

    if (retraction) {
      eb.addAnnounce({
        kind: "intent-retracted",
        actor: atkRef,
        skillName: retraction.skillName,
        reason: retraction.reason,
      });
    }
    eb.addAnnounce({ kind: "action", actor: atkRef, action: skill.name, techniqueId: skill.id, element: skill.element });

    const hpBefore = atk.hp;
    const defHpBefore = def.hp;
    const defMpBefore = def.mp;
    const atkMpBefore = currentSnap[atkSide].mp;
    const prevDefStatus = def.status;
    const prevAtkStatus = atk.status;

    const accuracyBonus = foeSide
      ? 0
      : bondAccuracyBonus(atk.bond ?? 0) + skillMasteryAccuracyBonus(atk.skillUses?.[skill.id] ?? 0);
    const affinityPower = foeSide ? 0 : getAffinityProgress(draft.chronicle, skill.element).bonus;
    const practicedPower = 1 + bondPowerBonus(atk.bond) + skillMasteryPowerBonus(atk.skillUses?.[skill.id]);
    const damageMultiplier = foeSide
      ? 1
      : getLineageDamageMultiplier(draft.chronicle, getRootLineageId(def.speciesId)) *
        practicedPower *
        (1 + affinityPower) *
        (1 + getLegendaryFeatDamageBonus(draft.chronicle)) *
        (skill.kind === "strike" ? ascensionPhysicalMultiplier(atk) : 1);

    const events = resolveSkillUse(atk, def, skill, this.rng, {
      accuracyBonus,
      damageMultiplier,
      defenseMultiplier: foeSide ? ascensionDamageTakenMultiplier(def) : 1,
      healMultiplier: foeSide ? 1 : ascensionHealingMultiplier(atk) * practicedPower * (1 + affinityPower),
      statusDuration: (status, nominal) => {
        if (!foeSide) return nominal;
        const learned = getAdverseStatusDuration(draft.chronicle, status, getRootLineageId(atk.speciesId));
        return learned === 0 ? 0 : Math.max(0, nominal - (3 - learned));
      },
    });
    const event = events[0]!;

    if (!foeSide) {
      recordSkillUse(atk, skill.id);
      applyDraftChronicle(draft, { type: "skillUse", committed: true, skillId: skill.id });
      applyDraftChronicle(draft, { type: "affinityUse", committed: true, affinityId: skill.element });
      if (event.kind === "miss") {
        applyDraftChronicle(draft, { type: "skillMiss", committed: true });
      }
    }

    applySkillEvents(atk, def, skill, events);

    const mpSpent = atk.mp - atkMpBefore;
    if (mpSpent !== 0) {
      eb.addImpact({ kind: "mp", target: atkRef, delta: mpSpent, source: skill.name });
    }

    let resultKind: ActionResultKind = "hit";
    let observations: readonly ObservationCandidate[] = [];
    let critical = false;
    let statusApplied: StatusId | null = null;
    let reactionName: string | undefined;

    if (event.kind === "miss") {
      resultKind = "miss";
      eb.addImpact({ kind: "miss", actor: atkRef, action: skill.name });
    } else {
      let training: keyof Stats | undefined;
      if (event.kind === "heal") {
        resultKind = "support";
        const restored = atk.hp - hpBefore;
        eb.addImpact({ kind: "healing", target: atkRef, amount: restored, source: skill.name });
        if (restored > 0) {
          training = "mp";
          if (!foeSide) {
            applyDraftChronicle(draft, { type: "healing", committed: true, amount: restored });
          }
        }
      } else if (event.kind === "status-only") {
        resultKind = "support";
      } else if (event.kind === "damage") {
        resultKind = "hit";
        critical = event.critical;
        const actualDamage = defHpBefore - def.hp;
        const restrained = Boolean(skill.nonlethal && def.hp === 1 && actualDamage === 0);
        eb.addImpact({
          kind: "damage",
          target: defRef,
          amount: actualDamage,
          element: skill.element,
          source: skill.name,
          nonlethalRestrained: restrained,
        });
        if (!foeSide && actualDamage > 0) {
          applyDraftChronicle(draft, { type: "damage", committed: true, amount: actualDamage });
        }
        if (event.critical) {
          eb.addImpact({ kind: "critical", actor: atkRef });
        }
        const drained = def.mp - defMpBefore;
        if (drained < 0) {
          eb.addImpact({ kind: "mp", target: defRef, delta: drained, source: skill.name });
        }
        const restored = atk.hp - hpBefore;
        if (restored > 0) {
          eb.addImpact({ kind: "healing", target: atkRef, amount: restored, source: skill.name });
          if (!foeSide) {
            applyDraftChronicle(draft, { type: "healing", committed: true, amount: restored });
          }
        }
        if (actualDamage > 0) {
          training = skill.kind === "strike" ? "atk" : "mag";
          if (!foeSide) draft.battleLastHitBy.set(def.uid, atk.uid);
        }
      }

      if (event.reaction) {
        reactionName = event.reaction;
        const reactionTargetRef = event.consumes === "attacker" ? atkRef : defRef;
        eb.addImpact({
          kind: "reaction",
          actor: atkRef,
          target: reactionTargetRef,
          reaction: event.reaction,
        });
        if (!foeSide) {
          applyDraftChronicle(draft, { type: "reaction", committed: true, reactionId: event.reaction });
        }
      }

      if (event.status) {
        statusApplied = event.status;
        const self = event.statusSide === "attacker" || (event.kind === "status-only" && event.side === "attacker");
        const previous = self ? prevAtkStatus : prevDefStatus;
        const recipient = self ? atk : def;
        const recipientRef = self ? atkRef : defRef;
        eb.addImpact({
          kind: "condition",
          target: recipientRef,
          from: previous,
          to: recipient.status,
          turns: recipient.statusTurns,
          reason: previous ? "changed" : "applied",
        });
        if (!self && foeSide && isAdverseStatus(event.status)) {
          applyDraftChronicle(draft, {
            type: "statusTaken",
            committed: true,
            statusId: event.status,
            lineageId: getRootLineageId(atk.speciesId),
          });
        }
        if (!training) training = self ? (event.status === "ward" ? "def" : "res") : "lck";
      } else if (event.cleanse && prevAtkStatus) {
        eb.addImpact({
          kind: "condition",
          target: atkRef,
          from: prevAtkStatus,
          to: atk.status,
          turns: atk.statusTurns,
          reason: "cleansed",
        });
      }

      if (event.resistedStatus) {
        eb.addImpact({
          kind: "condition",
          target: defRef,
          from: prevDefStatus,
          to: def.status,
          turns: def.statusTurns,
          reason: "resisted",
          status: event.resistedStatus,
          actionName: skill.name,
        });
      }

      if (!foeSide && training) {
        applyDraftTrainingMark(atk, training);
        draft.battleAffinities.add(skill.element);
      }

      // Compute observation candidates ONLY for player-side actions, matching resolver multiplier.
      if (!foeSide) {
        const activeFoe = draft.foes[draft.foeIndex]!;
        observations = candidateFromResolved(
          { side: "player", defenderFormId: activeFoe.speciesId, skill },
          event,
        );
        for (const cand of observations) {
          if (cand.kind === "matchup") {
            const ratio = ratioFromMultiplier(event.kind === "damage" ? event.multiplier : 1);
            const label = `${matchupLabelForRatio(ratio)} ${formatMatchupRatio(ratio)}`;
            eb.addImpact({ kind: "matchup", target: defRef, n: ratio.n, d: ratio.d, label });
          }
        }
      }
    }

    const after = snapshotDraft(draft);
    actions.push({
      id,
      actor: toActorKey(atk, atkSide),
      target: toActorKey(def, defSide),
      action: "technique",
      technique: { id: skill.id, element: skill.element },
      result: resultKind,
      before: currentSnap,
      after,
      announce: eb.announce,
      impact: eb.impact,
      observations,
      profileId: skill.id,
      critical,
      sfx: event.sfx,
      statusApplied,
      reaction: reactionName,
    });
    return after;
  }

  private resolveSurvivorTicks(
    draft: BattleDraft,
    currentSnap: PresentedSnapshot,
    actions: ActionResult[],
    nextActionId: () => ActionId,
  ): PresentedSnapshot {
    let snap = currentSnap;
    const me = draft.party[draft.playerIndex]!;
    const foe = draft.foes[draft.foeIndex]!;
    const targets: { beast: Beast; side: Side }[] = [
      { beast: me, side: "player" },
      { beast: foe, side: "foe" },
    ];
    for (const { beast, side } of targets) {
      if (beast.hp <= 0 || !beast.status) continue;
      const prevStatus = beast.status;
      const prevHp = beast.hp;
      const prevMp = beast.mp;
      tickBeastStatus(beast);
      const after = snapshotDraft(draft);
      const id = nextActionId();
      const eb = new EventBuilder(id, draft.turn);
      const ref = toActorRef(beast, side, draft.trainerName);
      if (beast.hp < prevHp) {
        const dmg = prevHp - beast.hp;
        eb.addImpact({ kind: "damage", target: ref, amount: dmg, source: prevStatus });
        if (side === "foe" && dmg > 0) {
          applyDraftChronicle(draft, { type: "damage", committed: true, amount: dmg });
        }
      }
      if (beast.mp < prevMp) {
        eb.addImpact({ kind: "mp", target: ref, delta: beast.mp - prevMp, source: prevStatus });
      }
      if (!beast.status) {
        eb.addImpact({
          kind: "condition",
          target: ref,
          from: prevStatus,
          to: null,
          turns: 0,
          reason: "expired",
        });
      }
      actions.push({
        id,
        actor: toActorKey(beast, side),
        target: toActorKey(beast, side),
        action: "condition-tick",
        result: "none",
        before: snap,
        after,
        announce: eb.announce,
        impact: eb.impact,
        observations: [],
        profileId: "condition-tick",
      });
      snap = after;
    }
    return snap;
  }

  private finalizeTurnOutcome(
    draft: BattleDraft,
    currentSnap: PresentedSnapshot,
    actions: ActionResult[],
    decision: Decision,
    nextActionId: () => ActionId,
  ): Batch {
    const foe = draft.foes[draft.foeIndex]!;
    const me = draft.party[draft.playerIndex]!;
    let snap = currentSnap;

    if (foe.hp <= 0) {
      const foeRef = toActorRef(foe, "foe", draft.trainerName);
      const koId = nextActionId();
      const koEb = new EventBuilder(koId, draft.turn);
      koEb.addImpact({ kind: "ko", actor: foeRef });
      recordDraftFoeDefeat(draft, foe);
      distributeDraftBattleExp(draft, foe, "victory");

      const nextFoeIdx = draft.foes.findIndex((f, i) => i > draft.foeIndex && f.hp > 0);
      if (nextFoeIdx >= 0) {
        actions.push({
          id: koId,
          actor: toActorKey(foe, "foe"),
          target: toActorKey(foe, "foe"),
          action: "knockout",
          result: "success",
          before: snap,
          after: snap,
          announce: koEb.announce,
          impact: koEb.impact,
          observations: [],
          profileId: "knockout",
          sfx: "faint",
        });

        draft.foeIndex = nextFoeIdx;
        draft.foeEnteredAfterTurn = draft.turn;
        const nextFoe = draft.foes[nextFoeIdx]!;
        recordDraftSeenBeast(draft, nextFoe, draft.wildMapName, true);
        const afterSwitch = snapshotDraft(draft);
        const switchId = nextActionId();
        const switchEb = new EventBuilder(switchId, draft.turn);
        const nextFoeRef = toActorRef(nextFoe, "foe", draft.trainerName);
        switchEb.addAnnounce({ kind: "switch-in", actor: nextFoeRef });
        actions.push({
          id: switchId,
          actor: toActorKey(nextFoe, "foe"),
          target: toActorKey(foe, "foe"),
          action: "switch-in",
          result: "success",
          before: snap,
          after: afterSwitch,
          announce: switchEb.announce,
          impact: switchEb.impact,
          observations: [],
          profileId: "switch-in",
        });
        snap = afterSwitch;
        // A survivor tick can knock out both actives. The reserve foe still
        // enters, but the player must reach the forced-switch branch rather
        // than a command phase that rejects every command at 0 HP.
        if (me.hp > 0) return { decision, actions, next: "command" };
      } else {
        // Final foe defeated -> Victory settlement!
        const reward = settleVictoryOutcome(draft, foe);
        draft.outcomeKind = "victory";
        for (const award of reward.experience) {
          const ident = { uid: award.uid, speciesId: award.speciesId, nickname: award.nickname };
          koEb.addImpact({ kind: "experience", award });
          for (const growth of award.levels) koEb.addImpact({ kind: "level", growth });
          for (const skillId of award.learnedSkills) {
            koEb.addImpact({ kind: "skill-learned", creature: ident, skillId });
          }
          if (award.evolutionReady) {
            koEb.addImpact({ kind: "evolution-ready", creature: ident });
          }
        }
        koEb.addImpact({ kind: "reward", reward });
        koEb.addImpact({ kind: "completed", outcome: "victory" });
        actions.push({
          id: koId,
          actor: toActorKey(foe, "foe"),
          target: toActorKey(foe, "foe"),
          action: "knockout",
          result: "success",
          before: snap,
          after: snapshotDraft(draft),
          announce: koEb.announce,
          impact: koEb.impact,
          observations: [],
          profileId: "knockout",
          sfx: "faint",
        });
        return { decision, actions, next: "victory" };
      }
    }

    if (me.hp <= 0) {
      const meRef = toActorRef(me, "player", draft.trainerName);
      const koId = nextActionId();
      const koEb = new EventBuilder(koId, draft.turn);
      koEb.addImpact({ kind: "ko", actor: meRef });
      const hasReplacement = draft.party.some((p) => p.hp > 0);
      if (!hasReplacement) {
        draft.outcomeKind = "defeat";
        draft.recovery = computeDefeatRecovery(draft.gold);
        koEb.addImpact({ kind: "completed", outcome: "defeat", text: "The lantern goes out." });
      }
      actions.push({
        id: koId,
        actor: toActorKey(me, "player"),
        target: toActorKey(me, "player"),
        action: "knockout",
        result: "success",
        before: snap,
        after: snap,
        announce: koEb.announce,
        impact: koEb.impact,
        observations: [],
        profileId: "knockout",
        sfx: "faint",
      });
      return { decision, actions, next: hasReplacement ? "forced-switch" : "defeat" };
    }

    return { decision, actions, next: "command" };
  }

  /** Lookup active Strike matchup from confirmed + pending battle research. */
  selectStrikeMatchup(): MatchupView {
    const active = this.draft.party.find(beast => beast.uid === this.presented.player.uid);
    const foe = this.presented.foe;
    if (!active) return { kind: "none" };
    return selectMatchup(this.confirmedResearch, this.pendingResearch, foe, basicStrike(active));
  }

  /** Lookup a learned skill matchup from confirmed + pending battle research. */
  selectSkillMatchup(techniqueId: string): MatchupView {
    const skill = SKILLS[techniqueId];
    if (!skill) return { kind: "none" };
    return selectMatchup(this.confirmedResearch, this.pendingResearch, this.presented.foe, skill);
  }

  /**
   * Build the immutable post-battle world fields with pending research folded into
   * confirmed combatResearch and atomic Chronicle research achievements awarded.
   */
  buildSettledOutcome(): {
    party: Beast[];
    box: Beast[];
    inventory: Record<string, number>;
    gold: number;
    flags: Record<string, boolean>;
    seen: Record<string, boolean>;
    caught: Record<string, boolean>;
    habitats: Record<string, string[]>;
    records: Record<string, SpeciesRecord>;
    milestones: Record<string, boolean>;
    chronicle: ChronicleState;
    combatResearch: CombatResearchV1;
    unrecordedResearch: number;
    pendingCaptureNameUid: string | null;
    reward: BattleReward | null;
    outcomeKind: BattleDraft["outcomeKind"];
    recovery: DefeatRecoveryInfo | null;
  } {
    let unrecordedResearch = 0;
    const combatResearch = mergeForCheckpoint(this.confirmedResearch, this.pendingResearch, count => { unrecordedResearch = count; });
    const chronicle = grantResearchAchievements(structuredClone(this.draft.chronicle), combatResearch);
    const copiedHabitats: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(this.draft.habitats)) copiedHabitats[k] = [...v];
    return {
      party: cloneCompanions(this.draft.party, chronicle),
      box: cloneCompanions(this.draft.box, chronicle),
      inventory: { ...this.draft.inventory },
      gold: this.draft.gold,
      flags: { ...this.draft.flags },
      seen: { ...this.draft.seen },
      caught: { ...this.draft.caught },
      habitats: copiedHabitats,
      records: structuredClone(this.draft.records),
      milestones: { ...this.draft.milestones },
      chronicle,
      combatResearch,
      unrecordedResearch,
      pendingCaptureNameUid: this.draft.pendingCaptureNameUid,
      reward: this.draft.reward ? structuredClone(this.draft.reward) : null,
      outcomeKind: this.draft.outcomeKind,
      recovery: this.draft.recovery ? { ...this.draft.recovery } : null,
    };
  }
}

export function formatObservedMatchupSummary(view: MatchupView): string {
  if (view.kind === "none") return "";
  if (view.kind === "unknown") return "Unknown";
  return `${view.label} ${formatMatchupRatio(view.ratio)}`;
}

export function elementDisplayName(id: ElementId): string {
  return ELEMENTS[id]?.name ?? id;
}
