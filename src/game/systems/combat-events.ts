import { SKILLS } from "../content.ts";
import type { BattleReward, Beast, CreatureIdentity, ElementId, ExperienceAward, LevelGrowth, StatusId } from "../types.ts";
import { creatureIdentity } from "./progression.ts";
import { STATUS_NAMES } from "./status.ts";
import { AFFINITY_REACTIONS, type ElementalReactionId } from "./affinity-reactions.ts";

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
      : `${combatantName(event.target)} has ${STATUS_NAMES[event.status]} (${event.turns} turns).`;
    case "switch": return `${combatantName(event.actor)} stepped forward.`;
    case "defeat": return `${combatantName(event.actor)} was defeated.`;
    case "bind-attempt": return `You cast ${event.sigil} at ${combatantName(event.target)}.`;
    case "bind-result": return event.success ? `${combatantName(event.target)} accepted the compact.` : `${combatantName(event.target)} broke the sigil.`;
    case "experience": return event.award.amount ? `Your ${event.award.nickname} gained ${event.award.amount} EXP.` : null;
    case "level": return `Your ${event.growth.nickname} reached Lv ${event.growth.newLevel}.`;
    case "skill-learned": return `Your ${event.creature.nickname} learned ${SKILLS[event.skillId]!.name}.`;
    case "evolution-ready": return `Your ${event.creature.nickname} is Evolution Ready.`;
    default: return null;
  }
}
