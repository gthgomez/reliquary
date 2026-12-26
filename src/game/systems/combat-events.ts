import { SKILLS } from "../content.ts";
import type { BattleReward, Beast, CreatureIdentity, ElementId, ExperienceAward, LevelGrowth, StatusId } from "../types.ts";
import { creatureIdentity } from "./progression.ts";
import { STATUS_NAMES } from "./status.ts";
import { AFFINITY_REACTIONS, type ElementalReactionId } from "./affinity-reactions.ts";

export function recoverySummary({ recovery }: ExperienceAward): string {
  if (!recovery) return "";
  const { hp, mp, status, turns } = recovery;
  return [
    hp && `+${hp} HP`,
    mp && `+${mp} MP`,
    status && `${STATUS_NAMES[status]} · ${turns} ${turns === 1 ? "turn" : "turns"} left`,
  ].filter(Boolean).join(" · ");
}

function experienceMessage(award: ExperienceAward): string | null {
  const summary = recoverySummary(award);
  if (!award.amount && !summary) return null;
  return `Your ${award.nickname} gained ${award.amount} EXP.${summary ? " " + summary : ""}`;
}

export type Combatant = CreatureIdentity & { side: "player" | "foe"; title: string };
export function combatant(beast: Beast, side: Combatant["side"], trainer?: string): Combatant {
  return { ...creatureIdentity(beast), side, title: side === "player" ? "Your" : trainer ? `${trainer}’s` : "Wild" };
}
export function combatantName(actor: Combatant): string {
  return `${actor.title} ${actor.nickname}`;
}

export type CombatEvent =
  | { kind: "encounter"; opponent: Combatant }
  | { kind: "turn"; turn: number }
  | { kind: "action"; actor: Combatant; action: string }
  | { kind: "damage"; target: Combatant; amount: number; element?: ElementId }
  | { kind: "healing"; target: Combatant; amount: number }
  | { kind: "critical" | "miss" | "switch" | "defeat"; actor: Combatant }
  | { kind: "effectiveness"; target: Combatant; multiplier: number }
  | { kind: "reaction"; actor: Combatant; target: Combatant; reaction: ElementalReactionId }
  | { kind: "status"; target: Combatant; source?: Combatant; status: StatusId; turns: number; changed: "applied" | "changed" | "expired" }
  | { kind: "bind-attempt"; target: Combatant; sigil: string }
  | { kind: "bind-result"; target: Combatant; success: boolean }
  | { kind: "experience"; award: ExperienceAward }
  | { kind: "level"; growth: LevelGrowth }
  | { kind: "skill-learned"; creature: CreatureIdentity; skillId: string }
  | { kind: "evolution-ready"; creature: CreatureIdentity }
  | { kind: "evolution-completed"; creature: CreatureIdentity; previousSpeciesId: string }
  | { kind: "discovery"; creature: CreatureIdentity }
  | { kind: "completed"; outcome: "victory" | "bound" | "defeat" | "fled"; reward?: BattleReward };

// The log keeps the original application, even after the turn clock ticks.
function conditionApplied(target: string, status: StatusId, turns: number): string {
  return `${target} gained ${STATUS_NAMES[status]} for ${turns} ${turns === 1 ? "turn" : "turns"}.`;
}

export function combatEventMessage(event: CombatEvent): string | null {
  switch (event.kind) {
    case "action": return `${combatantName(event.actor)} used ${event.action}.`;
    case "damage": return `${combatantName(event.target)} took ${event.amount} damage.`;
    case "healing": return `${combatantName(event.target)} recovered ${event.amount} HP.`;
    case "critical": return "Critical hit!";
    case "miss": return `${combatantName(event.actor)} missed.`;
    case "effectiveness": return event.multiplier > 1 ? "It was effective." : "It was resisted.";
    case "reaction": return `${combatantName(event.actor)} triggered ${AFFINITY_REACTIONS[event.reaction].name}.`;
    case "status": return event.changed === "expired"
      ? `${combatantName(event.target)} recovered from ${STATUS_NAMES[event.status]}.`
      : conditionApplied(combatantName(event.target), event.status, event.turns);
    case "switch": return `${combatantName(event.actor)} stepped forward.`;
    case "defeat": return `${combatantName(event.actor)} was defeated.`;
    case "bind-attempt": return `You cast ${event.sigil} at ${combatantName(event.target)}.`;
    case "bind-result": return event.success ? `${combatantName(event.target)} accepted the compact.` : `${combatantName(event.target)} broke the sigil.`;
    case "experience": return experienceMessage(event.award);
    case "level": return `Your ${event.growth.nickname} reached Lv ${event.growth.newLevel}.`;
    case "skill-learned": return `Your ${event.creature.nickname} learned ${SKILLS[event.skillId]!.name}.`;
    case "evolution-ready": return `Your ${event.creature.nickname} is Evolution Ready.`;
    default: return null;
  }
}

export type PublicEventStage = "announce" | "impact";

export type PublicActorRef = Readonly<{
  side: "player" | "foe";
  uid: string;
  speciesId: string;
  name: string;
  title: string;
}>;

export type PublicCombatEventPayload =
  | { kind: "encounter"; opponent: PublicActorRef; intro?: string }
  | { kind: "action"; actor: PublicActorRef; action: string; techniqueId?: string; element?: ElementId }
  | { kind: "miss"; actor: PublicActorRef; action: string }
  | { kind: "interrupt"; actor: PublicActorRef; action: string; reason: "freeze" | "daze" | "mana"; text: string }
  | { kind: "damage"; target: PublicActorRef; amount: number; element?: ElementId; source: string; nonlethalRestrained?: boolean }
  | { kind: "healing"; target: PublicActorRef; amount: number; source: string }
  | { kind: "mp"; target: PublicActorRef; delta: number; source: string }
  | { kind: "critical"; actor: PublicActorRef }
  | { kind: "matchup"; target: PublicActorRef; n: number; d: number; label: string }
  | { kind: "reaction"; actor: PublicActorRef; target: PublicActorRef; reaction: ElementalReactionId }
  | { kind: "condition"; target: PublicActorRef; from: StatusId | null; to: StatusId | null; turns: number; reason: "applied" | "changed" | "expired" | "cleansed" | "consumed" | "resisted"; status?: StatusId; actionName?: string }
  | { kind: "ko"; actor: PublicActorRef }
  | { kind: "switch-out"; actor: PublicActorRef }
  | { kind: "switch-in"; actor: PublicActorRef; text?: string }
  | { kind: "bind-attempt"; target: PublicActorRef; sigil: string }
  | { kind: "bind-result"; target: PublicActorRef; success: boolean }
  | { kind: "flee"; actor: PublicActorRef; outcome: "success" | "failure" | "blocked"; text: string }
  | { kind: "intent-retracted"; actor: PublicActorRef; skillName: string; reason: "mana" | "condition" | "status" }
  | { kind: "experience"; award: ExperienceAward }
  | { kind: "level"; growth: LevelGrowth }
  | { kind: "skill-learned"; creature: CreatureIdentity; skillId: string }
  | { kind: "evolution-ready"; creature: CreatureIdentity }
  | { kind: "reward"; reward: BattleReward }
  | { kind: "completed"; outcome: "victory" | "bound" | "defeat" | "fled"; text?: string };

export type PublicCombatEvent = Readonly<{
  actionId: string;
  ordinal: number;
  turn: number;
  stage: PublicEventStage;
}> & PublicCombatEventPayload;

export function publicActorDisplay(actor: PublicActorRef): string {
  return `${actor.title} ${actor.name}`;
}

/** The command footer describes the next choice. History keeps the original
 * application duration and action messages, even when a later hit replaces them. */
export function dazeDecisionMessage(history: readonly PublicCombatEvent[], active: Beast): string | null {
  const last = history.at(-1);
  if (!last) return null;
  const turns = active.status === "daze" ? active.statusTurns : 0;
  const status = turns ? `Daze · ${turns} ${turns === 1 ? "turn" : "turns"} left.` : "Daze ended.";
  for (let i = history.length - 1; i >= 0 && history[i]!.turn === last.turn; i--) {
    const event = history[i]!;
    if (event.kind === "interrupt" && event.reason === "daze" &&
        event.actor.side === "player" && event.actor.uid === active.uid) {
      return `Your ${event.action} faltered. ${status}`;
    }
  }
  if (last.kind === "condition" && last.target.side === "player" && last.target.uid === active.uid &&
      last.to === "daze" && (last.reason === "applied" || last.reason === "changed")) {
    return turns ? `${status} Attacks may fail.` : status;
  }
  return null;
}

export function publicCombatEventMessage(event: PublicCombatEvent): string | null {
  switch (event.kind) {
    case "encounter":
      return event.intro ?? `${publicActorDisplay(event.opponent)} appears.`;
    case "action":
      return `${publicActorDisplay(event.actor)} used ${event.action}.`;
    case "miss":
      return `${publicActorDisplay(event.actor)}'s ${event.action} missed.`;
    case "interrupt":
      return event.text;
    case "damage":
      return event.nonlethalRestrained
        ? `${publicActorDisplay(event.target)} took ${event.amount} damage. Restrained · 1 HP left.`
        : `${publicActorDisplay(event.target)} took ${event.amount} damage.`;
    case "healing":
      return `${publicActorDisplay(event.target)} recovered ${event.amount} HP.`;
    case "mp":
      return event.delta < 0
        ? `${publicActorDisplay(event.target)} lost ${-event.delta} MP.`
        : event.delta > 0
          ? `${publicActorDisplay(event.target)} recovered ${event.delta} MP.`
          : null;
    case "critical":
      return "Critical hit!";
    case "matchup":
      return `${event.label}.`;
    case "reaction":
      return `${publicActorDisplay(event.actor)} triggered ${AFFINITY_REACTIONS[event.reaction].name}.`;
    case "condition":
      if (event.reason === "resisted" && event.status) {
        return `${publicActorDisplay(event.target)} resisted ${event.actionName ?? STATUS_NAMES[event.status]}.`;
      }
      if (event.reason === "expired" && event.from) {
        return `${publicActorDisplay(event.target)} recovered from ${STATUS_NAMES[event.from]}.`;
      }
      if (event.reason === "cleansed" && event.from) {
        return `${publicActorDisplay(event.target)}'s ${STATUS_NAMES[event.from]} cleared.`;
      }
      if (event.to) {
        return conditionApplied(publicActorDisplay(event.target), event.to, event.turns);
      }
      return null;
    case "ko":
      return `${publicActorDisplay(event.actor)} was defeated.`;
    case "switch-out":
      return `${publicActorDisplay(event.actor)} stepped back.`;
    case "switch-in":
      return event.text ?? `${publicActorDisplay(event.actor)} stepped forward.`;
    case "bind-attempt":
      return `You cast ${event.sigil} at ${publicActorDisplay(event.target)}.`;
    case "bind-result":
      return event.success
        ? `${publicActorDisplay(event.target)} accepted the compact.`
        : `${publicActorDisplay(event.target)} broke the sigil.`;
    case "flee":
      return event.text;
    case "intent-retracted":
      return `${event.skillName} lost · ${event.reason === "mana" ? "insufficient mana" : event.reason === "status" ? "the battle changed" : "interrupted"}.`;
    case "experience":
      return experienceMessage(event.award);
    case "level":
      return `Your ${event.growth.nickname} reached Lv ${event.growth.newLevel}.`;
    case "skill-learned":
      return `Your ${event.creature.nickname} learned ${SKILLS[event.skillId]?.name ?? event.skillId}.`;
    case "evolution-ready":
      return `Your ${event.creature.nickname} is Evolution Ready.`;
    case "completed":
      return event.text ?? null;
    default:
      return null;
  }
}
