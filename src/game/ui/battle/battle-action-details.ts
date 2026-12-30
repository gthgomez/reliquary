import { currentStats, ELEMENTS, ITEMS, SKILLS, SPECIES } from "../../content.ts";
import { elementalReaction } from "../../systems/affinity-reactions.ts";
import { sharedWardTurns } from "../../systems/battle-ward.ts";
import { reactionOption } from "./battle-tactics.ts";
import { basicStrike } from "../../systems/battle-engine.ts";
import { formatMatchupRatio, isDamagingTechnique, type MatchupView } from "../../systems/combat-knowledge.ts";
import { canApplyOwnSkillStatus, STATUS_EFFECTS, STATUS_NAMES } from "../../systems/status.ts";
import { skillMpHint } from "../ui-chrome.ts";
import type { Beast, BattleState, ItemDef, Skill, SkillKind } from "../../types.ts";
import type { BattleCommand } from "../../world/encounters.ts";
import { battleCommandLabel } from "./battle-commands.ts";

export type ActionDetailMeta = { label: string; value: string };

export type ActionAvailability = "ready" | "unavailable" | "insufficient-mp" | "no-effect";

export type ActionDetails = {
  title: string;
  description: string;
  meta: ActionDetailMeta[];
  chips: string[];
  availability: ActionAvailability;
  note: string | null;
  ariaLabel: string;
};

function matchupValue(view: MatchupView | undefined): string {
  if (!view || view.kind === "none") return "—";
  // Battle surfaces always say Unknown; "Retest required" belongs to the
  // public Codex entry after a chart revision, not the pre-hit battle readout.
  if (view.kind === "unknown") return "Unknown";
  return `${view.label} ${formatMatchupRatio(view.ratio)}${view.pending ? " · Recorded for this battle" : ""}`;
}

function matchupAriaPhrase(view: MatchupView | undefined): string {
  if (!view || view.kind === "none") return "";
  if (view.kind === "unknown") return "Unknown matchup";
  const multText = formatMatchupRatio(view.ratio).replace("×", "");
  return `${view.label}, ${multText} times elemental damage`;
}

export type BattleDetailsInput = {
  phase: BattleState["phase"];
  /** Root command currently focused. */
  command: BattleCommand;
  canBind: boolean;
  canFlee: boolean;
  playerIndex: number;
  party: Beast[];
  inventory: Record<string, number>;
  skillIds: string[];
  foe?: Beast;
  intent?: Skill;
  usableItemIds: string[];
  bindIds: string[];
  bindChance?: (id: string) => number | null;
  menuIndex: number;
  /** Optional engine-owned eligibility for battle items. */
  itemEligible?: (id: string) => boolean;
  /** Optional live hit chance; null means the engine has no estimate. */
  skillAccuracy?: (id: string) => number | null;
  /** Observed matchup selectors (zero pre-hit target leakage). */
  strikeMatchup?: MatchupView;
  skillMatchup?: (id: string) => MatchupView;
};

const SKILL_KIND_LABEL: Record<SkillKind, string> = {
  strike: "Physical",
  spell: "Spell",
  ward: "Ward",
  hex: "Hex",
  heal: "Restoration",
};

const ITEM_KIND_LABEL: Record<ItemDef["kind"], string> = {
  heal: "Healing",
  ether: "Ether",
  status: "Remedy",
  revive: "Revive",
  sigil: "Binding sigil",
  key: "Key item",
  field: "Field item",
};

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function skillDetails(
  skillId: string,
  currentMp: number,
  matchupView?: MatchupView,
  accuracyOverride?: number | null,
  participants?: { active: Beast; foe: Beast },
): ActionDetails {
  const skill: Skill | undefined = SKILLS[skillId];
  if (!skill) {
    return {
      title: "Unknown technique",
      description: "This technique is no longer in the record.",
      meta: [],
      chips: [],
      availability: "unavailable",
      note: null,
      ariaLabel: "Unknown technique",
    };
  }
  const affordable = currentMp >= skill.mp;
  const selfBlocked = skill.kind === "ward" && participants && !canApplyOwnSkillStatus(participants.active, skill);
  const reaction = participants && elementalReaction(participants.active, participants.foe, skill);
  const damaging = isDamagingTechnique(skill);
  const observedView: MatchupView | undefined = damaging ? (matchupView ?? { kind: "unknown", historic: false }) : undefined;
  const elementName = ELEMENTS[skill.element]?.name ?? titleCase(skill.element);
  const description = skill.desc;
  const meta: ActionDetailMeta[] = [
    { label: "Type", value: SKILL_KIND_LABEL[skill.kind] ?? titleCase(skill.kind) },
    { label: "Element", value: elementName },
  ];
  if (skill.power > 0) meta.push({ label: "Power", value: String(skill.power) });
  if (observedView && observedView.kind !== "none") {
    meta.push({ label: "Matchup", value: matchupValue(observedView) });
  }
  const accuracy = accuracyOverride === undefined ? skill.accuracy : accuracyOverride;
  if (accuracy != null && accuracy < 100) meta.push({ label: "Accuracy", value: `${Number(accuracy.toFixed(1))}%` });
  if (reaction) {
    const visibleStatusName = STATUS_NAMES[reaction.condition];
    meta.push({
      label: "Reaction on hit",
      value: `${reaction.name} · Can trigger on a hit against ${visibleStatusName}. ${reaction.description}`,
    });
  } else if (selfBlocked) {
    meta.push({ label: "Condition", value: "Clear the adverse condition before taking this stance." });
  } else if (skill.status) {
    const chance = skill.statusChance != null ? ` · ${skill.statusChance}% on hit` : "";
    meta.push({ label: "Status", value: `${STATUS_NAMES[skill.status]}${chance}` });
    meta.push({ label: "Condition effect", value: STATUS_EFFECTS[skill.status] });
  }
  if (skill.id === "brace" && !selfBlocked) {
    meta.push({ label: "Tactic", value: "Pass Ward by switching" });
    meta.push({ label: "Ward", value: "A switch passes the remaining protection to an ally with no condition. The switch costs one turn." });
  }
  if (skill.penetration) meta.push({ label: "Penetration", value: `${Math.round(skill.penetration * 100)}% of ${skill.kind === "strike" ? "defense" : "resistance"}` });
  if (skill.drain) meta.push({ label: "Life steal", value: `${Math.round(skill.drain * 100)}% of damage, before recovery modifiers` });
  if (skill.mpDrain) meta.push({ label: "Mana drained", value: `Up to ${skill.mpDrain} MP on hit` });
  if (skill.priority) meta.push({ label: "Priority", value: "Acts before the foe’s regular attack" });
  if (skill.cleanse) meta.push({ label: "Purify", value: "Clears the user’s adverse condition on success" });
  meta.push({ label: "Cost", value: skill.mp > 0 ? `${skill.mp} MP` : "—" });
  const matchupPhrase = observedView ? matchupAriaPhrase(observedView) : "";
  const costAria = `${skill.mp} mana`;
  const ariaParts = [skill.name, elementName, costAria];
  if (matchupPhrase) ariaParts.push(matchupPhrase);
  return {
    title: skill.name,
    description,
    meta,
    chips: [elementName, SKILL_KIND_LABEL[skill.kind] ?? titleCase(skill.kind)],
    availability: affordable ? (selfBlocked ? "no-effect" : "ready") : "insufficient-mp",
    note: affordable ? (selfBlocked ? "An adverse condition prevents the stance." : null) : `${skillMpHint(currentMp, skill.mp)} — inspecting does not spend MP.`,
    ariaLabel: ariaParts.join(", "),
  };
}

export function itemDetails(
  itemId: string,
  inventory: Record<string, number>,
  eligible = true,
): ActionDetails {
  const item = ITEMS[itemId];
  if (!item) {
    return {
      title: "Unknown item",
      description: "This item is no longer in the pack.",
      meta: [],
      chips: [],
      availability: "unavailable",
      note: null,
      ariaLabel: "Unknown item",
    };
  }
  const owned = inventory[itemId] ?? 0;
  const effectLabel = item.kind === "heal" || item.kind === "ether"
    ? "Restores"
    : item.kind === "status"
      ? "Clears"
      : item.kind === "revive"
        ? "Revives"
        : item.kind === "field"
          ? "Duration"
          : "Effect";
  return {
    title: item.name,
    description: item.desc,
    meta: [
      { label: "Type", value: ITEM_KIND_LABEL[item.kind] ?? titleCase(item.kind) },
      { label: "Own", value: `×${owned}` },
      ...(item.restoreFull ? [{ label: effectLabel, value: "All missing HP" }] :
        item.power != null && item.kind !== "sigil" ? [{ label: effectLabel, value: String(item.power) }] : []),
    ],
    chips: [ITEM_KIND_LABEL[item.kind] ?? titleCase(item.kind)],
    availability: eligible ? "ready" : "no-effect",
    note: eligible ? null : "That item would have no effect right now.",
    ariaLabel: `${item.name}. ${item.desc} Owned ${owned}.`,
  };
}

export function bindDetails(itemId: string, inventory: Record<string, number>, chance?: number | null): ActionDetails {
  const item = ITEMS[itemId];
  const owned = inventory[itemId] ?? 0;
  if (!item) {
    return {
      title: "Binding sigil",
      description: "No sigil is selected.",
      meta: [],
      chips: [],
      availability: "unavailable",
      note: "There are no binding sigils in the pack.",
      ariaLabel: "No binding sigil selected",
    };
  }
  return {
    title: item.name,
    description: item.desc,
    meta: [
      { label: "Type", value: "Binding sigil" },
      { label: "Own", value: `×${owned}` },
      ...(chance == null ? [] : [{ label: "Chance", value: `${Math.round(chance * 100)}%` }]),
    ],
    chips: ["Binding"],
    availability: "ready",
    note: "Lower HP, an active status and stronger sigils improve the odds.",
    ariaLabel: `${item.name}. ${item.desc} Owned ${owned}.`,
  };
}

export function partyDetails(
  index: number,
  party: Beast[],
  playerIndex: number,
  foe?: Beast,
  intent?: Skill,
): ActionDetails {
  const beast = party[index];
  if (!beast) {
    return {
      title: "Companions",
      description: party.length ? "Choose who steps forward." : "No companion answers the call.",
      meta: [],
      chips: [],
      availability: party.length ? "ready" : "unavailable",
      note: null,
      ariaLabel: "Companions",
    };
  }
  const stats = currentStats(beast);
  const species = SPECIES[beast.speciesId];
  const fainted = beast.hp <= 0;
  const active = index === playerIndex;
  const lead = party[playerIndex];
  const pass = lead ? sharedWardTurns(lead, beast) : 0;
  const forced = !!lead && lead.hp <= 0;
  const chain = foe && !active ? reactionOption(beast, foe, !forced) : null;
  const prepared = intent && intent.power > 0 && intent.kind !== "heal" && intent.kind !== "ward";
  return {
    title: beast.nickname,
    description: `${species?.epithet ?? "Companion"} · Lv ${beast.level}`,
    meta: [
      { label: "HP", value: `${beast.hp}/${stats.hp}` },
      { label: "MP", value: `${beast.mp}/${stats.mp}` },
      ...(species?.combatRole ? [{ label: "Role", value: species.combatRole }] : []),
      { label: "Defense", value: String(stats.def) },
      { label: "Resistance", value: String(stats.res) },
      ...(pass ? [{ label: "Pass Ward", value: `${pass} ${pass === 1 ? "turn" : "turns"} including switch` }] : []),
      ...(chain ? [{ label: "Follow-up", value: `${chain.skill.name} → ${chain.name} if conditions hold` }] : []),
      ...(!active && !fainted && !forced && prepared ? [{
        label: "On entry",
        value: `${intent.name} · ${ELEMENTS[intent.element].name} against ${intent.kind === "strike" ? "Defense" : "Resistance"}. The incoming ally faces the attack.`,
      }] : []),
      { label: "Elements", value: (species?.elements ?? []).map((e) => ELEMENTS[e]?.name ?? titleCase(e)).join(" / ") || "—" },
    ],
    chips: (species?.elements ?? []).map((e) => ELEMENTS[e]?.name ?? titleCase(e)),
    availability: fainted ? "unavailable" : active ? "no-effect" : "ready",
    note: fainted ? "Fainted — cannot take the field." : active ? "Already in battle." : null,
    ariaLabel: `${beast.nickname}, level ${beast.level}. ${beast.hp} of ${stats.hp} health. ${
      fainted ? "Fainted." : active ? "Already in battle." : "Ready to step in."
    }`,
  };
}

export function commandDetails(command: BattleCommand, input: BattleDetailsInput): ActionDetails {
  const active = input.party[input.playerIndex];
  switch (command) {
    case "Strike": {
      const skill = active && basicStrike(active);
      const strikeMatchup: MatchupView | undefined = input.foe
        ? (input.strikeMatchup ?? { kind: "unknown", historic: false })
        : input.strikeMatchup;
      const reaction = skill && input.foe && elementalReaction(active, input.foe, skill);
      return {
        title: "Strike",
        description: "A basic physical attack.",
        meta: [
          { label: "Type", value: "Physical" },
          ...(skill ? [{ label: "Element", value: ELEMENTS[skill.element].name }] : []),
          ...(strikeMatchup && strikeMatchup.kind !== "none" ? [{ label: "Matchup", value: matchupValue(strikeMatchup) }] : []),
          { label: "Cost", value: "—" },
          ...(reaction ? [{ label: "Reaction on hit", value: `${reaction.name} · Can trigger on a hit against ${STATUS_NAMES[reaction.condition]}. ${reaction.description}` }] : []),
        ],
        chips: skill ? [ELEMENTS[skill.element].name, "Physical"] : ["Physical"],
        availability: "ready",
        note: null,
        ariaLabel: `Strike${skill ? `, ${ELEMENTS[skill.element].name}` : ""}${strikeMatchup ? `, ${matchupAriaPhrase(strikeMatchup)}` : ""}.`,
      };
    }
    case "Skill": {
      const count = input.skillIds.length;
      return {
        title: battleCommandLabel(command),
        description: count
          ? "Spend MP on a learned technique."
          : "No techniques have been learned yet.",
        meta: [
          { label: "Techniques", value: String(count) },
          { label: "MP", value: active ? `${active.mp}/${currentStats(active).mp}` : "—" },
        ],
        chips: count ? ["Technique"] : [],
        availability: count ? "ready" : "no-effect",
        note: count ? null : "Skills are learned as your companions grow.",
        ariaLabel: count ? `Skill. ${count} techniques learned.` : "Skill. No techniques learned yet.",
      };
    }
    case "Item": {
      const count = input.usableItemIds.length;
      return {
        title: battleCommandLabel(command),
        description: count
          ? "Use something from the pack."
          : "The pack holds nothing usable in battle.",
        meta: [{ label: "Usable", value: String(count) }],
        chips: count ? ["Pack"] : [],
        availability: count ? "ready" : "no-effect",
        note: count ? null : "Field items and revive ash are used outside battle.",
        ariaLabel: count ? `Item. ${count} usable items.` : "Item. No usable items in the pack.",
      };
    }
    case "Bind": {
      if (!input.canBind) {
        return {
          title: "Bind",
          description: "This encounter does not permit binding.",
          meta: [{ label: "Type", value: "Binding" }],
          chips: ["Binding"],
          availability: "unavailable",
          note: "Only eligible wild creatures can be bound.",
          ariaLabel: "Bind. Not permitted in this encounter.",
        };
      }
      const count = input.bindIds.reduce((total, id) => total + (input.inventory[id] ?? 0), 0);
      return {
        title: "Bind",
        description: count ? "Weaken a wild beast, then cast a sigil." : "You need a binding sigil.",
        meta: [
          { label: "Type", value: "Binding" },
          { label: "Sigils", value: String(count) },
        ],
        chips: ["Binding"],
        availability: count ? "ready" : "no-effect",
        note: count ? "Weaken the foe first; a full-health beast resists." : "No binding sigils in the pack.",
        ariaLabel: count ? `Bind. ${count} binding sigils available.` : "Bind. No binding sigils available.",
      };
    }
    case "Party": {
      const able = input.party.filter((beast) => beast.hp > 0).length;
      const forced = !!active && active.hp <= 0;
      return {
        title: "Party",
        description: forced ? "Your active companion has fallen. Choose who steps in." : "Send in another companion.",
        meta: [
          { label: "Able", value: `${able}/${input.party.length}` },
          { label: "Switch", value: forced ? "Required" : "Voluntary" },
        ],
        chips: [forced ? "Forced switch" : "Companions"],
        availability: able > 1 || forced ? "ready" : "no-effect",
        note: able > 1 || forced ? (forced ? "This choice cannot be cancelled." : null) : "No other companion can step in.",
        ariaLabel: forced
          ? "Party. A forced switch is required."
          : `Party. ${able} of ${input.party.length} companions able.`,
      };
    }
    case "Flee": {
      if (!input.canFlee) {
        return {
          title: "Flee",
          description: "There is no way out of this battle.",
          meta: [{ label: "Type", value: "Escape" }],
          chips: ["Escape"],
          availability: "unavailable",
          note: "Fixed encounters and trials must be seen through.",
          ariaLabel: "Flee. This encounter cannot be escaped.",
        };
      }
      return {
        title: "Flee",
        description: "Break away from the battle. A swift foe may cut off the path.",
        meta: [
          { label: "Type", value: "Escape" },
          { label: "Cost", value: "—" },
        ],
        chips: ["Escape"],
        availability: "ready",
        note: "Bound companions cannot flee.",
        ariaLabel: "Flee. Attempt to leave the battle.",
      };
    }
    default:
      return {
        title: command,
        description: "Choose an action.",
        meta: [],
        chips: [],
        availability: "ready",
        note: null,
        ariaLabel: command,
      };
  }
}

/**
 * Pure information resolver for the right-hand panel. Reads real definitions
 * and engine state; never resolves combat or advances a turn.
 */
export function resolveBattleActionDetails(input: BattleDetailsInput): ActionDetails {
  if (input.phase === "command") return commandDetails(input.command, input);
  if (input.phase === "skills") {
    const active = input.party[input.playerIndex];
    const skillId = input.skillIds[input.menuIndex];
    if (!active) return commandDetails("Skill", input);
    if (!skillId) {
      return {
        title: "Skills",
        description: "No techniques have been learned yet.",
        meta: [],
        chips: [],
        availability: "unavailable",
        note: null,
        ariaLabel: "No techniques learned",
      };
    }
    const accuracy = input.skillAccuracy ? input.skillAccuracy(skillId) : undefined;
    const matchupView = input.skillMatchup ? input.skillMatchup(skillId) : undefined;
    return skillDetails(skillId, active.mp, matchupView, accuracy, input.foe ? { active, foe: input.foe } : undefined);
  }
  if (input.phase === "items") {
    const itemId = input.usableItemIds[input.menuIndex];
    if (!itemId) {
      return {
        title: "Pack",
        description: "No usable items in the pack.",
        meta: [],
        chips: [],
        availability: "unavailable",
        note: null,
        ariaLabel: "No usable items",
      };
    }
    return itemDetails(itemId, input.inventory, input.itemEligible ? input.itemEligible(itemId) : true);
  }
  if (input.phase === "bind") {
    const itemId = input.bindIds[input.menuIndex];
    if (!itemId) {
      return {
        title: "Binding sigils",
        description: "No binding sigils in the pack.",
        meta: [],
        chips: ["Binding"],
        availability: "unavailable",
        note: null,
        ariaLabel: "No binding sigils",
      };
    }
    const result = bindDetails(itemId, input.inventory, input.bindChance?.(itemId));
    if (input.foe) {
      const half = Math.floor(currentStats(input.foe).hp / 2);
      result.meta.push({ label: "Half health", value: input.foe.hp <= half
        ? "Already at or below half health. Another attack could end the battle."
        : `${half} HP or less. A critical hit can defeat the creature first.` });
    }
    return result;
  }
  if (input.phase === "party") {
    return partyDetails(input.menuIndex, input.party, input.playerIndex, input.foe, input.intent);
  }
  return {
    title: input.phase === "win" ? "Victory" : input.phase === "lose" ? "Defeat" : "Battle",
    description: "The outcome is being recorded.",
    meta: [],
    chips: [],
    availability: "ready",
    note: null,
    ariaLabel: "Battle outcome",
  };
}
