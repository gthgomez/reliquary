export type ElementId = keyof typeof DEFINITIONS;

interface Affinity<Id extends string = ElementId> {
  name: string;
  color: string;
  family: "Natural" | "Physical and biological" | "Mystical" | "Exalted";
  aliases: readonly string[];
  description: string;
  discovery: string;
  strong: readonly Id[];
  weak: readonly Id[];
}

const DEFINITIONS = {
  ember: {
    name: "Fire", color: "#ef8b6a", family: "Natural", aliases: ["Ember"],
    description: "Aggressive heat that burns and spreads on exposed fuel.", discovery: "Starter pacts and hearth beasts.",
    strong: ["verdant", "steel", "ice"], weak: ["tide", "stone", "dragon"],
  },
  tide: {
    name: "Water", color: "#79bcdc", family: "Natural", aliases: ["Tide"],
    description: "Sustaining currents that soak foes and set up reactions.", discovery: "Starter pacts and Crownpool.",
    strong: ["ember", "stone"], weak: ["verdant", "gale", "ice"],
  },
  verdant: {
    name: "Grass", color: "#95bf79", family: "Natural", aliases: ["Verdant"],
    description: "Living roots that restrict movement and mend wounds.", discovery: "Starter pacts, road verges, and the marsh.",
    strong: ["tide", "stone"], weak: ["ember", "umbra", "poison"],
  },
  stone: {
    name: "Earth", color: "#c5a584", family: "Natural", aliases: ["Stone"],
    description: "Grounding and fortification, with heavy blows that can shatter ice.", discovery: "Stone-backed companions and caves.",
    strong: ["ember", "gale", "lightning"], weak: ["tide", "verdant"],
  },
  gale: {
    name: "Wind", color: "#a6c8b8", family: "Natural", aliases: ["Gale"],
    description: "Quick movement, evasive footwork, and attacks that feed open flames.", discovery: "Road wildlife and nocturnal hunters.",
    strong: ["verdant", "umbra", "poison"], weak: ["stone", "steel", "ice"],
  },
  lightning: {
    name: "Lightning", color: "#f1cb65", family: "Natural", aliases: [],
    description: "Sudden bursts that conduct through soaked targets.", discovery: "Galeskip learns Stormprong.",
    strong: ["tide", "gale", "steel"], weak: ["stone", "verdant"],
  },
  ice: {
    name: "Ice", color: "#a4d6ed", family: "Natural", aliases: [],
    description: "Cold that interrupts actions or prepares a target for Shatter.", discovery: "Riverguard learns Rime Needle.",
    strong: ["gale", "verdant", "dragon"], weak: ["ember", "steel"],
  },
  neutral: {
    name: "Neutral", color: "#d6cabb", family: "Physical and biological", aliases: [],
    description: "Ordinary bites, claws, and other versatile physical techniques.", discovery: "Road and cellar wildlife.",
    strong: [], weak: ["steel", "spirit"],
  },
  steel: {
    name: "Metal", color: "#c7c3af", family: "Physical and biological", aliases: ["Steel"],
    description: "Armor and sharp edges that can cut through defenses.", discovery: "Ironnewts and ironworks.",
    strong: ["stone", "gale", "ice"], weak: ["ember", "light", "lightning"],
  },
  poison: {
    name: "Poison", color: "#c3a0d5", family: "Physical and biological", aliases: [],
    description: "Toxins that weaken living targets over time.", discovery: "Blighted hounds and Crownpool silt.",
    strong: ["verdant", "blood", "neutral"], weak: ["steel", "stone", "spirit"],
  },
  blood: {
    name: "Blood", color: "#f089a3", family: "Physical and biological", aliases: [],
    description: "Vital magic that restores its user by drawing on another's strength.", discovery: "Gravegnaw learns Marrow Claim.",
    strong: ["neutral", "dragon"], weak: ["poison", "spirit", "steel"],
  },
  light: {
    name: "Light", color: "#f2dfad", family: "Mystical", aliases: [],
    description: "Purification, wards, and illumination that counters curses.", discovery: "Lantern moths and chapel guardians.",
    strong: ["umbra", "steel", "spirit"], weak: ["celestial"],
  },
  umbra: {
    name: "Dark", color: "#c1abdb", family: "Mystical", aliases: ["Umbra"],
    description: "Curses and doubt that weaken or disrupt the opponent.", discovery: "Cellars, grave hounds, and Elderhall after dusk.",
    strong: ["light", "verdant", "arcane"], weak: ["gale", "spirit"],
  },
  spirit: {
    name: "Spirit", color: "#abe0cb", family: "Mystical", aliases: [],
    description: "Magic of the departed, capable of slipping past the living.", discovery: "Hollowowl after the Elderhall revisit.",
    strong: ["neutral", "blood", "umbra"], weak: ["light", "arcane"],
  },
  arcane: {
    name: "Arcane", color: "#d3a7ef", family: "Mystical", aliases: [],
    description: "Spellwork that interferes with an opponent's mana.", discovery: "Fenwitch learns Fenwork.",
    strong: ["spirit", "stone"], weak: ["umbra", "void"],
  },
  void: {
    name: "Void", color: "#b5abec", family: "Mystical", aliases: [],
    description: "The absence of magic, used to disrupt casts and dissolve wards.", discovery: "An optional secret beyond Crownpool.",
    strong: ["arcane", "celestial"], weak: ["spirit", "dragon"],
  },
  dragon: {
    name: "Dragon", color: "#e1a26f", family: "Exalted", aliases: [],
    description: "Primordial breath and pressure that can exploit fire already on a target.", discovery: "An optional trial beyond the first chapter.",
    strong: ["ember", "steel", "void"], weak: ["ice", "blood", "celestial"],
  },
  celestial: {
    name: "Celestial", color: "#dfcaff", family: "Exalted", aliases: [],
    description: "Astral blessings and star magic, vulnerable to Void disruption.", discovery: "A hidden optional encounter revealed by sanctuary clues.",
    strong: ["dragon", "light", "poison"], weak: ["void", "arcane"],
  },
} as const satisfies Record<string, Affinity<string>>;

export const ELEMENTS: Readonly<Record<ElementId, Affinity>> = DEFINITIONS;

export const ELEMENT_LIST = Object.keys(ELEMENTS) as ElementId[];

export function typeMod(attack: ElementId, defenders: readonly ElementId[]): number {
  const affinity: Affinity = ELEMENTS[attack];
  let multiplier = 1;
  for (const defender of defenders) {
    if (affinity.strong.includes(defender)) multiplier *= 1.75;
    else if (affinity.weak.includes(defender)) multiplier *= 0.5;
  }
  return multiplier;
}
