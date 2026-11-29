import type { CreatureClassification, NaturalRarity } from "./types.ts";

export const RARITIES: Record<NaturalRarity, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  mythic: "Mythic",
};

export const CLASSIFICATIONS: Record<CreatureClassification, string> = {
  beast: "Beast",
  dragon: "Dragon",
  insect: "Insect",
  plant: "Plant",
  aquatic: "Aquatic",
  avian: "Avian",
  undead: "Undead",
  construct: "Construct",
  demon: "Demon",
  celestial: "Celestial being",
};
