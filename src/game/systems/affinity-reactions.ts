import type { Beast, ElementId, Skill, StatusId } from "../types.ts";

type ReactionTarget = "attacker" | "defender";
type ReactionDefinition = {
  name: string;
  element: ElementId;
  condition: StatusId;
  target: ReactionTarget;
  damageMultiplier?: number;
  removeBeforeDamage?: boolean;
  replacement?: { status: StatusId; turns: number };
  description: string;
};

/** The first matching rule resolves once against the condition present before the hit. */
export const AFFINITY_REACTIONS = {
  conduct: { name: "Conduct", element: "lightning", condition: "soak", target: "defender", damageMultiplier: 1.4, replacement: { status: "daze", turns: 2 }, description: "Lightning consumes Soak for 40% more damage and 2 turns of Daze." },
  freeze: { name: "Freeze", element: "ice", condition: "soak", target: "defender", damageMultiplier: 1.15, replacement: { status: "freeze", turns: 2 }, description: "Ice consumes Soak for 15% more damage and prevents attacks for up to 2 turns." },
  ignite: { name: "Ignite", element: "ember", condition: "bind", target: "defender", damageMultiplier: 1.25, replacement: { status: "burn", turns: 4 }, description: "Fire consumes Bind for 25% more damage and 4 turns of Burn." },
  shatter: { name: "Shatter", element: "stone", condition: "freeze", target: "defender", damageMultiplier: 1.6, replacement: { status: "exposed", turns: 2 }, description: "Earth breaks Freeze for 60% more damage and 2 turns of Exposed." },
  wildfire: { name: "Wildfire", element: "gale", condition: "burn", target: "defender", damageMultiplier: 1.25, replacement: { status: "burn", turns: 4 }, description: "Wind fans a Burn for 25% more damage and resets its duration to 4 turns." },
  bloodrot: { name: "Bloodrot", element: "blood", condition: "poison", target: "defender", damageMultiplier: 1.2, replacement: { status: "curse", turns: 3 }, description: "Blood consumes Poison for 20% more damage and 3 turns of Curse, reducing recovery." },
  corrosion: { name: "Corrosion", element: "steel", condition: "soak", target: "defender", damageMultiplier: 1.2, replacement: { status: "exposed", turns: 3 }, description: "Metal consumes Soak for 20% more damage and 3 turns of Exposed." },
  eclipse: { name: "Eclipse", element: "light", condition: "curse", target: "defender", damageMultiplier: 1.3, description: "A Light attack consumes Curse for 30% more damage." },
  resonance: { name: "Resonance", element: "arcane", condition: "phase", target: "defender", damageMultiplier: 1.25, description: "An Arcane hit breaks Phase and deals 25% more damage." },
  unravel: { name: "Unravel", element: "void", condition: "ward", target: "defender", damageMultiplier: 1.25, removeBeforeDamage: true, description: "Void removes Ward before damage and hits 25% harder." },
  dragonflame: { name: "Dragonflame", element: "dragon", condition: "burn", target: "defender", damageMultiplier: 1.4, replacement: { status: "burn", turns: 5 }, description: "Dragon stokes a Burn for 40% more damage and resets its duration to 5 turns." },
  singularity: { name: "Singularity", element: "celestial", condition: "exposed", target: "defender", damageMultiplier: 1.8, removeBeforeDamage: true, description: "A Celestial attack consumes Exposed for 80% more damage." },
  "astral-concord": { name: "Astral Concord", element: "celestial", condition: "bless", target: "attacker", replacement: { status: "ward", turns: 4 }, description: "A Celestial technique converts the user's Bless into 4 turns of Ward after resolving the technique." },
} as const satisfies Record<string, ReactionDefinition>;

export type ElementalReactionId = keyof typeof AFFINITY_REACTIONS;
const RULES = Object.entries<ReactionDefinition>(AFFINITY_REACTIONS) as [ElementalReactionId, ReactionDefinition][];

export function elementalReaction(attacker: Beast, defender: Beast, skill: Skill) {
  const damaging = skill.power > 0 && skill.kind !== "heal" && skill.kind !== "ward";
  const match = RULES.find(([, rule]) =>
    rule.element === skill.element && (rule.target === "attacker" ? attacker.status : damaging && defender.status) === rule.condition);
  return match ? { id: match[0], ...match[1] } : undefined;
}
