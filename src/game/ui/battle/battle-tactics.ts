// Advice uses only the visible field, the player's own team and the selected
// sigil's live odds. It never computes an unobserved attack multiplier.
import { currentStats, ITEMS, SKILLS, SPECIES } from "../../content.ts";
import { elementalReaction } from "../../systems/affinity-reactions.ts";
import { basicStrike } from "../../systems/battle-engine.ts";
import { sharedWardTurns } from "../../systems/battle-ward.ts";
import { canApplyOwnSkillStatus } from "../../systems/status.ts";
import type { BattleState, Beast, Skill } from "../../types.ts";
import type { BattleCommand } from "../../world/encounters.ts";

export type BattleCue = {
  command: BattleCommand;
  tag: string;
  line: string;
  skillId?: string;
  brief?: string;
};

/** A transfer costs a turn. An effect with only one tick left will have
 * expired before a newly switched ally can use a follow-up. */
export function reactionOption(ally: Beast, foe: Beast, switching: boolean) {
  if (ally.hp <= 0 || foe.hp <= 0 || ally.status === "freeze") return null;
  for (const skill of [basicStrike(ally), ...ally.skills.map(id => SKILLS[id])]) {
    if (!skill || skill.mp > ally.mp) continue;
    const reaction = elementalReaction(ally, foe, skill);
    if (!reaction) continue;
    const subject = reaction.target === "attacker" ? ally : foe;
    if (switching && subject.statusTurns <= 1) continue;
    return { name: reaction.name, skill };
  }
  return null;
}

type TacticsInput = {
  battle: BattleState;
  party: Beast[];
  intent?: Skill;
  skillIds: readonly string[];
  sigilId?: string;
  chance?: number | null;
};

export function commandCue({ battle, party, intent, skillIds, sigilId, chance }: TacticsInput): BattleCue | null {
  const ally = party[battle.playerIndex];
  const foe = battle.foes[battle.foeIndex];
  if ((battle.phase !== "command" && battle.phase !== "skills") || !ally || ally.hp <= 0 || !foe || foe.hp <= 0) return null;
  if (battle.phase === "command" && battle.canBind && sigilId && ITEMS[sigilId]?.stone && chance != null &&
      chance >= .8 && foe.hp * 2 <= currentStats(foe).hp) {
    const tag = Math.round(chance * 100) + "%";
    return { command: "Bind", tag, brief: "Bind now. Another hit may end the fight.", line: `${ITEMS[sigilId]!.name} has a ${tag} chance now. Another hit may end the encounter.` };
  }
  if (battle.kind === "trial" && foe.speciesId === "ironnewt" && intent?.id === "ram" &&
      !ally.status && skillIds.includes("brace") &&
      party.some(next => next.uid !== ally.uid && next.hp > 0 && !next.status)) {
    return { command: "Skill", tag: "Brace", skillId: "brace",
      brief: "Brace first. Ironnewt can mirror it.",
      line: "Brace before Ram. Ironnewt can copy your stance, giving you a turn to switch and pass Ward." };
  }
  if (intent?.id === "ironbite" && !ally.status && skillIds.includes("brace")) {
    return { command: "Skill", tag: "Brace", skillId: "brace",
      brief: "Brace protects against Ironbite.",
      line: "Ironbite cuts through part of your defense. Brace acts first and wards against damage." };
  }
  const combo = reactionOption(ally, foe, false);
  if (combo && (combo.skill.id === "strike" ? battle.phase === "command" : skillIds.includes(combo.skill.id))) {
    return { command: combo.skill.id === "strike" ? "Strike" : "Skill", tag: "Combo", skillId: combo.skill.id,
      line: `${combo.skill.name} can trigger ${combo.name} on hit if the condition holds.` };
  }
  if (battle.phase !== "command") return null;
  const turns = Math.max(0, ...party.map(next => sharedWardTurns(ally, next)));
  if (turns) {
    const copyWarning = battle.kind === "trial" && foe.speciesId === "ironnewt" && intent?.id === "brace"
      ? " Ironnewt is copying your stance."
      : "";
    return { command: "Party", tag: "Ward",
      brief: (copyWarning ? "Mirrored. " : "") + `Pass ${turns} ${turns === 1 ? "turn" : "turns"} including switch.`,
      line: `Switch to pass Ward for ${turns} ${turns === 1 ? "turn" : "turns"}, including the switch turn. Choose an ally without a condition.${copyWarning}` };
  }
  for (const next of party) {
    if (next.uid === ally.uid) continue;
    const chain = reactionOption(next, foe, true);
    if (chain) return { command: "Party", tag: "Combo",
      line: `Switch to ${next.nickname} for ${chain.skill.name} next turn. It can trigger ${chain.name} if the condition lasts.` };
  }
  if (intent?.id === "ironbite" && canApplyOwnSkillStatus(ally, SKILLS.brace!) === false &&
      party.some(b => b.hp > 0 && b.uid !== ally.uid)) {
    return { command: "Party", tag: "Cover", line: "A condition blocks Brace. A reserve can take the incoming hit instead." };
  }
  return null;
}

/** Lessons stay separate from the action record and do not grant progress. */
export function fieldLesson(battle: BattleState, party: Beast[], cue: BattleCue | null): string | null {
  if (cue) return cue.line;
  const foe = battle.foes[battle.foeIndex];
  if (!foe || battle.kind !== "trial" || battle.wakeApplied) return null;
  if (battle.phase === "win" && battle.reward?.outcome === "victory") {
    const named = party.filter(b => battle.participants?.includes(b.uid)).map(b => b.nickname);
    if (!named.length) return null;
    return `Thorn Mark · ${new Intl.ListFormat("en").format(named)} took the field. ${battle.foes.filter(b => b.hp <= 0).length} foes defeated.`;
  }
  if (battle.phase !== "lose" && battle.phase !== "command") return null;
  const prefix = battle.phase === "lose" ? `Stopped at ${SPECIES[foe.speciesId]!.name}. ` : "";
  switch (foe.speciesId) {
    case "ironnewt": return prefix + "A warded ally can pass protection by switching. Ironnewt can copy your stance once.";
    case "chapelite": return prefix + "Gleam tests resistance. Ram tests defense. Keep a rested ally for the last duel.";
    case "keepdrake": return prefix + "Ironbite can follow Cinder. Light resists Metal. Burn blocks Brace, so keep a rested ally in reserve.";
    default: return null;
  }
}
