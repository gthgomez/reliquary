import type {
  Beast,
  CombatRole,
  CreatureMorphology,
  CreatureClassification,
  NaturalRarity,
  ElementId,
  ItemDef,
  Skill,
  Species,
  SpeciesDimensions,
  Stats,
  Temperament,
} from "./types.ts";
import { mathRandom, type RandomSource } from "./rng.ts";
import { applyEarnedAttributes } from "./systems/companion-development.ts";
import { NEUTRAL_MORPHOLOGY, generateMorphology, morphologyStatMultipliers } from "./systems/morphology.ts";

/** Progression/economy tunables — single source for engine, UI copy, validation, and save schema. */
export const MAX_LEVEL = 40;
export const PRACTICE_COST = 45;
export const PRACTICE_LORE = 80;
export const STARTING_GOLD = 180;

export { ELEMENTS, ELEMENT_LIST, typeMod } from "./affinities.ts";

export const TEMPERAMENTS: Record<
  Temperament,
  { name: string; up: keyof Stats; down: keyof Stats }
> = {
  fierce: { name: "Fierce", up: "atk", down: "def" },
  warding: { name: "Warding", up: "def", down: "spd" },
  keen: { name: "Keen", up: "spd", down: "atk" },
  sage: { name: "Sage", up: "mag", down: "atk" },
  stalwart: { name: "Stalwart", up: "hp", down: "mag" },
  lucid: { name: "Lucid", up: "res", down: "atk" },
  wild: { name: "Wild", up: "lck", down: "def" },
  calm: { name: "Calm", up: "mp", down: "spd" },
};

export const SKILLS: Record<string, Skill> = {
  restrain: { id: "restrain", name: "Restrain", element: "neutral", kind: "strike", power: 32, accuracy: 100, mp: 2, nonlethal: true, desc: "A measured strike that leaves the wild creature with at least 1 HP." },
  nip: { id: "nip", name: "Nip", element: "neutral", kind: "strike", power: 40, accuracy: 100, mp: 0, desc: "A quick bite." },
  slash: { id: "slash", name: "Slash", element: "neutral", kind: "strike", power: 55, accuracy: 100, mp: 0, desc: "A clean claw." },
  ram: { id: "ram", name: "Ram", element: "neutral", kind: "strike", power: 50, accuracy: 95, mp: 0, desc: "A heavy shoulder." },
  thornlash: { id: "thornlash", name: "Thornlash", element: "verdant", kind: "strike", power: 65, accuracy: 95, mp: 8, desc: "Briars whip the foe." },
  ironbite: { id: "ironbite", name: "Ironbite", element: "steel", kind: "strike", penetration: 0.2, power: 80, accuracy: 90, mp: 12, desc: "Jaws like a portcullis." },
  stonefist: { id: "stonefist", name: "Stonefist", element: "stone", kind: "strike", power: 75, accuracy: 90, mp: 10, desc: "A cobble-hard blow." },
  galepeck: { id: "galepeck", name: "Galepeck", element: "gale", kind: "strike", power: 60, accuracy: 100, mp: 6, desc: "A wind-carried strike." },
  shadowclaw: { id: "shadowclaw", name: "Shadowclaw", element: "umbra", kind: "strike", power: 70, accuracy: 95, mp: 10, desc: "A claw from nowhere." },
  cinder: { id: "cinder", name: "Cinder", element: "ember", kind: "spell", power: 45, accuracy: 100, mp: 6, desc: "A spit of live coal.", status: "burn", statusChance: 10 },
  flare: { id: "flare", name: "Flare", element: "ember", kind: "spell", power: 80, accuracy: 95, mp: 14, desc: "A blooming of flame.", status: "burn", statusChance: 20 },
  crownfire: { id: "crownfire", name: "Crownfire", element: "ember", kind: "spell", power: 110, accuracy: 85, mp: 22, desc: "Horn-flame, then ruin." },
  torrent: { id: "torrent", name: "Torrent", element: "tide", kind: "spell", power: 45, accuracy: 100, mp: 6, desc: "A jet of cold water.", status: "soak", statusChance: 10 },
  tideburst: { id: "tideburst", name: "Tideburst", element: "tide", kind: "spell", power: 85, accuracy: 95, mp: 14, desc: "A breaking wave." },
  deepcurrent: { id: "deepcurrent", name: "Deepcurrent", element: "tide", kind: "spell", power: 105, accuracy: 85, mp: 22, desc: "The river remembers." },
  rootgrasp: { id: "rootgrasp", name: "Rootgrasp", element: "verdant", kind: "hex", power: 35, accuracy: 90, mp: 8, desc: "Roots hold fast.", status: "bind", statusChance: 80 },
  bloom: { id: "bloom", name: "Bloom", element: "verdant", kind: "spell", power: 75, accuracy: 100, mp: 12, desc: "Thorns burst into flower and spear." },
  elderwrath: { id: "elderwrath", name: "Elderwrath", element: "verdant", kind: "spell", power: 100, accuracy: 90, mp: 20, desc: "The thicket answers." },
  pebble: { id: "pebble", name: "Pebble", element: "stone", kind: "spell", power: 40, accuracy: 100, mp: 5, desc: "A flung cobble." },
  quake: { id: "quake", name: "Quake", element: "stone", kind: "spell", power: 90, accuracy: 90, mp: 16, desc: "The keep-floor complains." },
  gust: { id: "gust", name: "Gust", element: "gale", kind: "spell", power: 40, accuracy: 100, mp: 5, desc: "A cutting wind." },
  tempest: { id: "tempest", name: "Tempest", element: "gale", kind: "spell", power: 90, accuracy: 90, mp: 16, desc: "A small storm, well aimed." },
  gleam: { id: "gleam", name: "Gleam", element: "light", kind: "spell", power: 45, accuracy: 100, mp: 6, desc: "A lantern-flash." },
  hallow: { id: "hallow", name: "Hallow", element: "light", kind: "spell", cleanse: true, power: 85, accuracy: 95, mp: 14, desc: "Chapel-light, hard-edged." },
  shade: { id: "shade", name: "Shade", element: "umbra", kind: "spell", power: 50, accuracy: 100, mp: 8, desc: "A mouth of dark.", status: "daze", statusChance: 15 },
  voidhowl: { id: "voidhowl", name: "Voidhowl", element: "spirit", kind: "spell", power: 90, accuracy: 90, mp: 16, desc: "A grave-song." },
  sparksteel: { id: "sparksteel", name: "Sparksteel", element: "steel", kind: "spell", power: 70, accuracy: 95, mp: 12, desc: "Metal sings and cuts." },
  keepfire: { id: "keepfire", name: "Keepfire", element: "ember", kind: "spell", power: 95, accuracy: 90, mp: 18, desc: "Hearth-fire from a wyrm's throat." },
  mossmend: { id: "mossmend", name: "Mossmend", element: "verdant", kind: "heal", power: 50, accuracy: 100, mp: 10, desc: "Moss knits a wound." },
  lumen: { id: "lumen", name: "Lumen", element: "light", kind: "heal", power: 70, accuracy: 100, mp: 14, desc: "A quiet chapel glow." },
  lickwounds: { id: "lickwounds", name: "Lick Wounds", element: "neutral", kind: "heal", power: 40, accuracy: 100, mp: 8, desc: "A careful tending." },
  drowse: { id: "drowse", name: "Drowse", element: "umbra", kind: "hex", power: 0, accuracy: 75, mp: 8, desc: "Heavy lids.", status: "daze", statusChance: 100 },
  scorch: { id: "scorch", name: "Scorch", element: "ember", kind: "hex", power: 20, accuracy: 90, mp: 8, desc: "A clinging heat.", status: "burn", statusChance: 100 },
  soak: { id: "soak", name: "Soak", element: "tide", kind: "hex", power: 20, accuracy: 90, mp: 8, desc: "Water in the lungs.", status: "soak", statusChance: 100 },
  wardveil: { id: "wardveil", name: "Wardveil", element: "light", kind: "ward", power: 0, accuracy: 100, mp: 10, desc: "A veil of old compact.", status: "ward", statusChance: 100 },
  shutterglow: { id: "shutterglow", name: "Shutterglow", element: "light", kind: "ward", power: 0, accuracy: 100, mp: 8, cleanse: true, status: "ward", statusChance: 100, desc: "Close the lantern shutters to clear a harmful condition and gain Ward." },
  lockwake: { id: "lockwake", name: "Lockwake", element: "tide", kind: "spell", power: 58, accuracy: 95, mp: 10, status: "soak", statusChance: 65, desc: "Split the current in two. The returning wake can Soak the target." },
  wake_dust: { id: "wake_dust", name: "Wake Dust", element: "spirit", kind: "hex", power: 26, accuracy: 95, mp: 8, status: "curse", statusChance: 85, desc: "Shake loose the dust of an old wake. It can Curse the target and weaken its attacks." },
  bellflight: { id: "bellflight", name: "Bellflight", element: "gale", kind: "spell", power: 62, accuracy: 95, mp: 11, mpDrain: 6, desc: "An updraft carries a tolling note through the foe, draining 6 Mana on a hit." },
  bless: { id: "bless", name: "Bless", element: "light", kind: "ward", power: 0, accuracy: 100, mp: 10, desc: "The road favors you.", status: "bless", statusChance: 100 },
  howl: { id: "howl", name: "Howl", element: "gale", kind: "hex", power: 0, accuracy: 100, mp: 6, desc: "A warning that cuts true.", status: "daze", statusChance: 40 },
  fenwork: { id: "fenwork", name: "Fenwork", element: "arcane", kind: "spell", power: 80, accuracy: 95, mp: 14, desc: "Marsh-witchery.", status: "bind", statusChance: 30 },
  sunlance: { id: "sunlance", name: "Sunlance", element: "light", kind: "spell", power: 95, accuracy: 90, mp: 16, desc: "Antler-light, thrown." },
  brace: { id: "brace", name: "Brace", element: "neutral", kind: "ward", power: 0, accuracy: 100, mp: 0, priority: true, status: "ward", statusChance: 100, desc: "Guard before ordinary attacks and reduce incoming damage." },
  flickerspark: { id: "flickerspark", name: "Flickerspark", element: "lightning", kind: "spell", power: 60, accuracy: 100, mp: 6, desc: "A quick spark. Strong against Steel. A soaked foe takes extra damage and is dazed." },
  stormprong: { id: "stormprong", name: "Stormprong", element: "lightning", kind: "spell", power: 72, accuracy: 93, mp: 12, status: "daze", statusChance: 25, desc: "A fork of lightning that can daze its target." },
  rime_needle: { id: "rime_needle", name: "Rime Needle", element: "ice", kind: "spell", power: 65, accuracy: 95, mp: 11, status: "freeze", statusChance: 20, desc: "A needle of river ice that can interrupt the next action." },
  mire_venom: { id: "mire_venom", name: "Mire Venom", element: "poison", kind: "hex", power: 33, accuracy: 92, mp: 8, status: "poison", statusChance: 90, desc: "Relic silt carries a lingering toxin." },
  marrow_claim: { id: "marrow_claim", name: "Marrow Claim", element: "blood", kind: "strike", power: 65, accuracy: 95, mp: 10, drain: 0.35, desc: "Restore health from a portion of the damage dealt." },
  veilstep: { id: "veilstep", name: "Veilstep", element: "spirit", kind: "ward", power: 0, accuracy: 100, mp: 9, status: "phase", statusChance: 100, desc: "Slip between worlds to evade incoming attacks." },
  burial_chant: { id: "burial_chant", name: "Burial Chant", element: "umbra", kind: "hex", power: 20, accuracy: 92, mp: 8, status: "curse", statusChance: 100, desc: "A forgotten name weakens the foe’s attacks." },
  rune_siphon: { id: "rune_siphon", name: "Rune Siphon", element: "arcane", kind: "spell", power: 54, accuracy: 95, mp: 10, mpDrain: 8, desc: "A folded rune drains enemy mana on a hit." },
  hollow_arc: { id: "hollow_arc", name: "Hollow Arc", element: "void", kind: "spell", power: 68, accuracy: 95, mp: 12, mpDrain: 6, status: "exposed", statusChance: 55, desc: "A tear in the air drains mana and can expose the target." },
  "cairn-breath": { id: "cairn-breath", name: "Cairn Breath", element: "dragon", kind: "spell", power: 98, accuracy: 90, mp: 19, penetration: 0.15, desc: "Primordial breath punches through part of the target’s resistance." },
  "star-decree": { id: "star-decree", name: "Star Decree", element: "celestial", kind: "spell", power: 105, accuracy: 90, mp: 23, status: "exposed", statusChance: 40, desc: "A falling star can leave the target exposed." },
  star_shelter: { id: "star_shelter", name: "Star Shelter", element: "celestial", kind: "ward", power: 0, accuracy: 100, mp: 13, status: "bless", statusChance: 100, cleanse: true, desc: "Astral light cleanses and empowers the companion." },
};

const S = (
  id: string,
  name: string,
  epithet: string,
  elements: ElementId[],
  base: Stats,
  catchRate: number,
  expYield: number,
  description: string,
  learnset: { level: number; skill: string }[],
  evolves: { level: number; into: string } | undefined,
  meta: {
    collectionNumber: number;
    rarity: NaturalRarity;
    classification: CreatureClassification;
    combatRole: CombatRole;
    dimensions: SpeciesDimensions;
    collection?: "pact" | "legend";
    variantOf?: string;
    progressionRole?: "exceptional";
  },
): Species => {
  const { collectionNumber, combatRole, dimensions, ...extra } = meta;
  return {
    id,
    collectionNumber,
    name,
    epithet,
    elements,
    combatRole,
    dimensions,
    base,
    catchRate,
    expYield,
    description,
    learnset,
    evolves,
    ...extra,
  };
};

export const SPECIES: Record<string, Species> = {
  emberkit: S("emberkit", "Emberkit", "Fox-drake", ["ember"],
    { hp: 41, mp: 43, atk: 48, def: 38, mag: 54, res: 39, spd: 62, lck: 50 },
    45, 64, "A russet fox-drake whose tail holds a coal that never quite dies. Loyal once the pact is spoken.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "cinder" }, { level: 7, skill: "scorch" }, { level: 11, skill: "slash" }, { level: 18, skill: "flare" }, { level: 24, skill: "howl" }, { level: 30, skill: "crownfire" }],
    { level: 14, into: "pyrefox" },
    { collectionNumber: 1, rarity: "common", classification: "beast", combatRole: "Swift attacker", dimensions: { measurement: "height", typicalSizeCm: 48, typicalWeightKg: 8.5 } }),
  pyrefox: S("pyrefox", "Pyrefox", "Ember fox-drake", ["ember"],
    { hp: 60, mp: 56, atk: 66, def: 52, mag: 74, res: 54, spd: 78, lck: 58 },
    24, 142, "The coal along its spine has become a ridge of living fire. It runs the old roads at dusk.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "cinder" }, { level: 7, skill: "scorch" }, { level: 11, skill: "slash" }, { level: 14, skill: "keepfire" }, { level: 18, skill: "flare" }, { level: 24, skill: "howl" }, { level: 30, skill: "crownfire" }],
    { level: 28, into: "crownwyrm" },
    { collectionNumber: 2, rarity: "uncommon", classification: "beast", combatRole: "Swift attacker", dimensions: { measurement: "height", typicalSizeCm: 88, typicalWeightKg: 26 } }),
  crownwyrm: S("crownwyrm", "Crownwyrm", "Horn-flame wyrm", ["ember", "gale"],
    { hp: 78, mp: 70, atk: 84, def: 68, mag: 98, res: 72, spd: 92, lck: 70 },
    8, 240, "A compact wyrm crowned in horn-flame. Old songs say one sat at the Binding King's left hand.",
    [{ level: 1, skill: "flare" }, { level: 1, skill: "slash" }, { level: 24, skill: "howl" }, { level: 28, skill: "tempest" }, { level: 34, skill: "crownfire" }],
    undefined,
    { collectionNumber: 3, rarity: "epic", classification: "dragon", combatRole: "Mystic", dimensions: { measurement: "length", typicalSizeCm: 235, typicalWeightKg: 118 } }),
  mirewhelp: S("mirewhelp", "Mirewhelp", "River-newt", ["tide"],
    { hp: 52, mp: 42, atk: 42, def: 54, mag: 50, res: 52, spd: 40, lck: 42 },
    45, 64, "A river-newt with a lily-pad crest. It drinks from any stream and remembers every crossing.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "torrent" }, { level: 7, skill: "soak" }, { level: 9, skill: "flickerspark" }, { level: 11, skill: "lickwounds" }, { level: 18, skill: "tideburst" }, { level: 24, skill: "wardveil" }, { level: 30, skill: "deepcurrent" }],
    { level: 14, into: "riverguard" },
    { collectionNumber: 4, rarity: "common", classification: "aquatic", combatRole: "Support", dimensions: { measurement: "length", typicalSizeCm: 62, typicalWeightKg: 11 } }),
  riverguard: S("riverguard", "Riverguard", "Stone-backed newt", ["tide", "stone"],
    { hp: 72, mp: 54, atk: 58, def: 80, mag: 66, res: 74, spd: 46, lck: 48 },
    24, 148, "River-stone plates have grown along its back. Ferrymen leave out fish for it still.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "torrent" }, { level: 11, skill: "lickwounds" }, { level: 14, skill: "stonefist" }, { level: 16, skill: "rime_needle" }, { level: 18, skill: "tideburst" }, { level: 24, skill: "wardveil" }, { level: 30, skill: "deepcurrent" }],
    { level: 28, into: "tidemark" },
    { collectionNumber: 5, rarity: "uncommon", classification: "aquatic", combatRole: "Bulwark", dimensions: { measurement: "length", typicalSizeCm: 128, typicalWeightKg: 58 } }),
  tidemark: S("tidemark", "Tidemark", "Wave-crest guardian", ["tide", "stone"],
    { hp: 96, mp: 70, atk: 74, def: 100, mag: 84, res: 96, spd: 52, lck: 56 },
    8, 244, "Where it walks, the waterline follows. A patient, unkillable kindness.",
    [{ level: 1, skill: "tideburst" }, { level: 1, skill: "stonefist" }, { level: 16, skill: "rime_needle" }, { level: 24, skill: "wardveil" }, { level: 28, skill: "quake" }, { level: 34, skill: "deepcurrent" }],
    undefined,
    { collectionNumber: 6, rarity: "epic", classification: "aquatic", combatRole: "Bulwark", dimensions: { measurement: "length", typicalSizeCm: 210, typicalWeightKg: 165 } }),
  briarling: S("briarling", "Briarling", "Thorn-sprite", ["verdant"],
    { hp: 42, mp: 44, atk: 50, def: 44, mag: 50, res: 44, spd: 50, lck: 55 },
    45, 64, "A walking thicket-child. Berry-clusters for hair, and a temper like a bramble patch.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "rootgrasp" }, { level: 8, skill: "thornlash" }, { level: 9, skill: "flickerspark" }, { level: 11, skill: "mossmend" }, { level: 18, skill: "bloom" }, { level: 24, skill: "bless" }, { level: 30, skill: "elderwrath" }],
    { level: 14, into: "thornback" },
    { collectionNumber: 7, rarity: "common", classification: "plant", combatRole: "Controller", dimensions: { measurement: "height", typicalSizeCm: 54, typicalWeightKg: 9.2 } }),
  thornback: S("thornback", "Thornback", "Briar mantle", ["verdant"],
    { hp: 62, mp: 58, atk: 72, def: 64, mag: 68, res: 60, spd: 64, lck: 62 },
    24, 146, "A living mantle of briar. Hedge-wards use their shed thorns as fence-nails.",
    [{ level: 1, skill: "rootgrasp" }, { level: 1, skill: "thornlash" }, { level: 11, skill: "mossmend" }, { level: 14, skill: "shade" }, { level: 18, skill: "bloom" }, { level: 24, skill: "bless" }, { level: 30, skill: "elderwrath" }],
    { level: 28, into: "elderbramble" },
    { collectionNumber: 8, rarity: "uncommon", classification: "plant", combatRole: "Balanced companion", dimensions: { measurement: "height", typicalSizeCm: 108, typicalWeightKg: 41 } }),
  elderbramble: S("elderbramble", "Elderbramble", "Thicket-guardian", ["verdant", "umbra"],
    { hp: 84, mp: 74, atk: 90, def: 86, mag: 88, res: 80, spd: 72, lck: 70 },
    8, 242, "An old walking wood. Villages that keep one never lose a child to the forest.",
    [{ level: 1, skill: "bloom" }, { level: 1, skill: "thornlash" }, { level: 24, skill: "bless" }, { level: 28, skill: "shadowclaw" }, { level: 34, skill: "elderwrath" }],
    undefined,
    { collectionNumber: 9, rarity: "epic", classification: "plant", combatRole: "Balanced companion", dimensions: { measurement: "height", typicalSizeCm: 195, typicalWeightKg: 148 } }),
  mothwisp: S("mothwisp", "Mothwisp", "Lantern moth", ["light"],
    { hp: 56, mp: 76, atk: 34, def: 46, mag: 82, res: 72, spd: 86, lck: 72 },
    58, 76, "A cream-winged moth that lights its own belly. Shepherds follow them home in fog.",
    [{ level: 1, skill: "gleam" }, { level: 1, skill: "gust" }, { level: 9, skill: "lumen" }, { level: 16, skill: "hallow" }, { level: 24, skill: "wardveil" }],
    undefined,
    { collectionNumber: 10, rarity: "rare", classification: "insect", combatRole: "Support", dimensions: { measurement: "height", typicalSizeCm: 42, typicalWeightKg: 3.4 } }),
  gravepup: S("gravepup", "Gravepup", "Bone hound", ["umbra"],
    { hp: 66, mp: 50, atk: 86, def: 56, mag: 64, res: 54, spd: 88, lck: 66 },
    48, 82, "A hound of pale bone and brass grave-charms. It will not cross a threshold uninvited.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "shade" }, { level: 10, skill: "shadowclaw" }, { level: 14, skill: "burial_chant" }, { level: 18, skill: "howl" }, { level: 26, skill: "voidhowl" }],
    undefined,
    { collectionNumber: 11, rarity: "uncommon", classification: "undead", combatRole: "Swift attacker", dimensions: { measurement: "height", typicalSizeCm: 74, typicalWeightKg: 22 } }),
  pebblet: S("pebblet", "Pebblet", "Living cobble", ["stone"],
    { hp: 86, mp: 44, atk: 82, def: 108, mag: 42, res: 82, spd: 34, lck: 46 },
    52, 78, "A dog-sized cobble that decided to walk. Mason-wards leave them in walls as luck.",
    [{ level: 1, skill: "ram" }, { level: 1, skill: "pebble" }, { level: 12, skill: "stonefist" }, { level: 20, skill: "wardveil" }, { level: 28, skill: "quake" }],
    undefined,
    { collectionNumber: 12, rarity: "uncommon", classification: "construct", combatRole: "Bulwark", dimensions: { measurement: "height", typicalSizeCm: 64, typicalWeightKg: 78 } }),
  galeskip: S("galeskip", "Galeskip", "Storm hare", ["gale"],
    { hp: 54, mp: 54, atk: 68, def: 42, mag: 66, res: 50, spd: 104, lck: 88 },
    54, 76, "A hare with storm-grey pinions. It learns Flickerspark at level 7.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "gust" }, { level: 7, skill: "flickerspark" }, { level: 10, skill: "galepeck" }, { level: 16, skill: "stormprong" }, { level: 18, skill: "tempest" }, { level: 26, skill: "howl" }],
    undefined,
    { collectionNumber: 13, rarity: "uncommon", classification: "beast", combatRole: "Swift attacker", dimensions: { measurement: "height", typicalSizeCm: 58, typicalWeightKg: 11.5 } }),
  ironnewt: S("ironnewt", "Ironnewt", "Plate newt", ["steel"],
    { hp: 76, mp: 46, atk: 86, def: 106, mag: 50, res: 76, spd: 46, lck: 50 },
    45, 88, "A newt that grew a smith's leftover iron. Slow, and extremely unwilling to die.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "ram" }, { level: 11, skill: "ironbite" }, { level: 19, skill: "sparksteel" }, { level: 27, skill: "stonefist" }],
    undefined,
    { collectionNumber: 14, rarity: "uncommon", classification: "aquatic", combatRole: "Bulwark", dimensions: { measurement: "length", typicalSizeCm: 115, typicalWeightKg: 84 } }),
  bogwallow: S("bogwallow", "Bogwallow", "Marsh toad", ["tide", "verdant"],
    { hp: 102, mp: 56, atk: 66, def: 76, mag: 72, res: 74, spd: 36, lck: 50 },
    48, 84, "A fat toad of bog-moss and patience. Its croak is a weather-sign in Mirefen.",
    [{ level: 1, skill: "torrent" }, { level: 1, skill: "rootgrasp" }, { level: 12, skill: "soak" }, { level: 20, skill: "tideburst" }, { level: 28, skill: "bloom" }],
    undefined,
    { collectionNumber: 15, rarity: "rare", classification: "aquatic", combatRole: "Bulwark", dimensions: { measurement: "height", typicalSizeCm: 86, typicalWeightKg: 64 } }),
  hollowowl: S("hollowowl", "Hollowowl", "Regret listener", ["spirit", "gale"],
    { hp: 62, mp: 68, atk: 54, def: 52, mag: 88, res: 68, spd: 88, lck: 58 },
    42, 92, "An owl with a hollow where a heart should be. It hunts by listening to regrets.",
    [{ level: 1, skill: "gust" }, { level: 1, skill: "shade" }, { level: 12, skill: "galepeck" }, { level: 16, skill: "veilstep" }, { level: 20, skill: "drowse" }, { level: 28, skill: "voidhowl" }],
    undefined,
    { collectionNumber: 16, rarity: "rare", classification: "avian", combatRole: "Mystic", dimensions: { measurement: "height", typicalSizeCm: 72, typicalWeightKg: 14.2 } }),
  chapelite: S("chapelite", "Chapelite", "Glass gargoyle", ["light", "steel"],
    { hp: 74, mp: 64, atk: 66, def: 86, mag: 82, res: 90, spd: 44, lck: 42 },
    36, 102, "A small gargoyle of chapel glass. Sun through it becomes a weapon.",
    [{ level: 1, skill: "gleam" }, { level: 1, skill: "ram" }, { level: 12, skill: "sparksteel" }, { level: 20, skill: "hallow" }, { level: 28, skill: "lumen" }],
    undefined,
    { collectionNumber: 17, rarity: "rare", classification: "construct", combatRole: "Bulwark", dimensions: { measurement: "height", typicalSizeCm: 105, typicalWeightKg: 72 } }),
  rootwight: S("rootwight", "Rootwight", "Knotted wood", ["verdant", "umbra"],
    { hp: 84, mp: 62, atk: 88, def: 80, mag: 78, res: 68, spd: 42, lck: 42 },
    38, 96, "Black wood and pale fungi. It walks when the compact is broken, and sits when it is kept.",
    [{ level: 1, skill: "rootgrasp" }, { level: 1, skill: "shade" }, { level: 12, skill: "thornlash" }, { level: 20, skill: "bloom" }, { level: 28, skill: "voidhowl" }],
    undefined,
    { collectionNumber: 18, rarity: "rare", classification: "plant", combatRole: "Striker", dimensions: { measurement: "height", typicalSizeCm: 155, typicalWeightKg: 92 } }),
  keepdrake: S("keepdrake", "Keepdrake", "Castle wyrm", ["steel", "ember"],
    { hp: 82, mp: 62, atk: 90, def: 84, mag: 82, res: 74, spd: 60, lck: 48 },
    10, 200, "A keep given a pulse. Ember runs in the seams of its iron-grey hide. Warden-beasts of the old crown.",
    [{ level: 1, skill: "ironbite" }, { level: 1, skill: "cinder" }, { level: 14, skill: "sparksteel" }, { level: 20, skill: "keepfire" }, { level: 28, skill: "flare" }, { level: 36, skill: "quake" }],
    undefined,
    { collectionNumber: 19, rarity: "epic", classification: "dragon", combatRole: "Striker", dimensions: { measurement: "length", typicalSizeCm: 275, typicalWeightKg: 220 }, progressionRole: "exceptional" }),
  sunhart: S("sunhart", "Sunhart", "Lantern stag", ["light", "verdant"],
    { hp: 72, mp: 64, atk: 64, def: 58, mag: 88, res: 74, spd: 76, lck: 64 },
    22, 165, "A woodland stag with a lantern caught between its antlers. Rare, and unwilling to be hurried.",
    [{ level: 1, skill: "gleam" }, { level: 1, skill: "ram" }, { level: 12, skill: "bloom" }, { level: 20, skill: "sunlance" }, { level: 28, skill: "bless" }],
    undefined,
    { collectionNumber: 20, rarity: "rare", classification: "beast", combatRole: "Mystic", dimensions: { measurement: "height", typicalSizeCm: 162, typicalWeightKg: 88 } }),
  fenwitch: S("fenwitch", "Fenwitch", "Marsh spirit", ["tide", "umbra"],
    { hp: 62, mp: 88, atk: 42, def: 50, mag: 102, res: 82, spd: 72, lck: 58 },
    24, 165, "Peat-dark water walking. Reed-hair and two pale lantern eyes. It bargains, then it binds.",
    [{ level: 1, skill: "torrent" }, { level: 1, skill: "shade" }, { level: 12, skill: "soak" }, { level: 16, skill: "rune_siphon" }, { level: 20, skill: "fenwork" }, { level: 28, skill: "drowse" }],
    undefined,
    { collectionNumber: 21, rarity: "rare", classification: "undead", combatRole: "Controller", dimensions: { measurement: "height", typicalSizeCm: 138, typicalWeightKg: 34 } }),
  dewslime: S("dewslime", "Dewslime", "Roadside ooze", ["tide"],
    { hp: 46, mp: 42, atk: 38, def: 44, mag: 46, res: 44, spd: 32, lck: 38 },
    135, 52, "A bead of marsh-water that learned to hop after rain. At level 8 it can grow into Bogslime.",
    [{ level: 1, skill: "soak" }, { level: 5, skill: "rootgrasp" }, { level: 8, skill: "torrent" }, { level: 12, skill: "tideburst" }],
    { level: 8, into: "bogslime" },
    { collectionNumber: 22, rarity: "common", classification: "aquatic", combatRole: "Controller", dimensions: { measurement: "height", typicalSizeCm: 36, typicalWeightKg: 6.8 } }),
  bogslime: S("bogslime", "Bogslime", "Basin ooze", ["tide", "verdant"],
    { hp: 82, mp: 58, atk: 60, def: 74, mag: 72, res: 68, spd: 42, lck: 48 },
    45, 118, "Crownpool slime grown heavy with relic silt and lily roots.",
    [{ level: 1, skill: "torrent" }, { level: 1, skill: "soak" }, { level: 12, skill: "tideburst" }, { level: 18, skill: "bloom" }],
    undefined,
    { collectionNumber: 23, rarity: "uncommon", classification: "aquatic", combatRole: "Support", dimensions: { measurement: "height", typicalSizeCm: 84, typicalWeightKg: 46 } }),
  slime_king: S("slime_king", "Slime King", "Relic colony", ["tide", "light"],
    { hp: 96, mp: 82, atk: 68, def: 75, mag: 88, res: 84, spd: 44, lck: 55 },
    30, 220, "Many slimes wearing one crown of glass. Seen, not bound.",
    [{ level: 1, skill: "torrent" }, { level: 1, skill: "tideburst" }],
    undefined,
    { collectionNumber: 28, rarity: "epic", classification: "aquatic", combatRole: "Mystic", dimensions: { measurement: "height", typicalSizeCm: 168, typicalWeightKg: 195 }, collection: "legend" }),
  gutterrat: S("gutterrat", "Gutterrat", "Cellar scrapper", ["neutral", "umbra"],
    { hp: 42, mp: 34, atk: 54, def: 38, mag: 34, res: 36, spd: 60, lck: 46 },
    125, 56, "A rat that nests in pact-cellars and gnaws sigil-stones for the salt.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "shade" }, { level: 8, skill: "slash" }, { level: 12, skill: "shadowclaw" }],
    { level: 12, into: "gravegnaw" },
    { collectionNumber: 24, rarity: "common", classification: "beast", combatRole: "Striker", dimensions: { measurement: "length", typicalSizeCm: 52, typicalWeightKg: 5.4 } }),
  gravegnaw: S("gravegnaw", "Gravegnaw", "Bone gnawer", ["neutral", "umbra"],
    { hp: 68, mp: 46, atk: 90, def: 56, mag: 54, res: 54, spd: 84, lck: 56 },
    40, 124, "Brass charms and sharper teeth. Goblin pacts favor it for night work.",
    [{ level: 1, skill: "slash" }, { level: 1, skill: "shadowclaw" }, { level: 14, skill: "ironbite" }, { level: 17, skill: "marrow_claim" }, { level: 20, skill: "voidhowl" }],
    undefined,
    { collectionNumber: 25, rarity: "uncommon", classification: "beast", combatRole: "Striker", dimensions: { measurement: "length", typicalSizeCm: 92, typicalWeightKg: 24.5 } }),
  blighted_gravepup: S("blighted_gravepup", "Blighted Gravepup", "Relic hound", ["umbra", "poison"],
    { hp: 70, mp: 54, atk: 90, def: 60, mag: 76, res: 54, spd: 86, lck: 58 },
    32, 118, "Grave-charms cracked open. Thorn-rot and bone in equal measure.",
    [{ level: 1, skill: "shade" }, { level: 1, skill: "thornlash" }, { level: 12, skill: "shadowclaw" }, { level: 14, skill: "mire_venom" }, { level: 18, skill: "voidhowl" }],
    undefined,
    { collectionNumber: 26, rarity: "rare", classification: "undead", combatRole: "Striker", dimensions: { measurement: "height", typicalSizeCm: 78, typicalWeightKg: 25 }, variantOf: "gravepup" }),
  ashforged_ironnewt: S("ashforged_ironnewt", "Ashforged Ironnewt", "Vitrified newt", ["steel", "ember"],
    { hp: 78, mp: 48, atk: 90, def: 112, mag: 66, res: 80, spd: 36, lck: 42 },
    30, 122, "Ore-pocket heat fused its plates. Slow, and spiteful when cornered.",
    [{ level: 1, skill: "ram" }, { level: 1, skill: "cinder" }, { level: 11, skill: "ironbite" }, { level: 19, skill: "sparksteel" }],
    undefined,
    { collectionNumber: 27, rarity: "rare", classification: "aquatic", combatRole: "Bulwark", dimensions: { measurement: "length", typicalSizeCm: 122, typicalWeightKg: 98 }, variantOf: "ironnewt" }),
  cairnmaw: S("cairnmaw", "Cairnmaw", "Keeper of the buried hearth", ["dragon", "ember"],
    { hp: 112, mp: 86, atk: 118, def: 104, mag: 110, res: 84, spd: 63, lck: 73 },
    36, 270, "Ashenbarrow's builders stacked the first cairns over its sleeping ribs. The old pact grants passage to wardens who leave living names where they found them.",
    [{ level: 1, skill: "stonefist" }, { level: 1, skill: "scorch" }, { level: 1, skill: "cairn-breath" }, { level: 1, skill: "brace" }, { level: 32, skill: "crownfire" }],
    undefined,
    { collectionNumber: 29, rarity: "legendary", classification: "dragon", combatRole: "Striker", dimensions: { measurement: "length", typicalSizeCm: 430, typicalWeightKg: 560 } }),
  vesperion: S("vesperion", "Vesperion", "The star below the water", ["celestial", "void"],
    { hp: 112, mp: 122, atk: 83, def: 87, mag: 132, res: 113, spd: 106, lck: 96 },
    28, 320, "Its star burned out above Hollowmere. The light that remains belongs to the companions who carried its reflection through the dark.",
    [{ level: 1, skill: "gleam" }, { level: 1, skill: "hollow_arc" }, { level: 1, skill: "star-decree" }, { level: 1, skill: "star_shelter" }, { level: 34, skill: "rune_siphon" }],
    undefined,
    { collectionNumber: 30, rarity: "mythic", classification: "celestial", combatRole: "Mystic", dimensions: { measurement: "height", typicalSizeCm: 325, typicalWeightKg: 170 } }),
  lantern_skater: S("lantern_skater", "Lantern Skater", "Reedlight runner", ["tide", "light"],
    { hp: 44, mp: 63, atk: 36, def: 42, mag: 54, res: 58, spd: 74, lck: 52 },
    88, 76, "By dusk it skims the marsh for gnats. It shutters its lamp when footsteps disturb the water.",
    [{ level: 1, skill: "nip" }, { level: 1, skill: "gleam" }, { level: 8, skill: "soak" }, { level: 12, skill: "shutterglow" }],
    { level: 18, into: "lockwarden" },
    { collectionNumber: 31, rarity: "uncommon", classification: "insect", combatRole: "Support", dimensions: { measurement: "length", typicalSizeCm: 32, typicalWeightKg: 1.4 } }),
  lockwarden: S("lockwarden", "Lockwarden", "Living lock lantern", ["tide", "light"],
    { hp: 68, mp: 77, atk: 48, def: 72, mag: 75, res: 82, spd: 87, lck: 66 },
    45, 132, "Its lacquered shell opens like a lock gate. The Reed-cutter reads the twin wakes to find a safe crossing.",
    [{ level: 1, skill: "gleam" }, { level: 8, skill: "soak" }, { level: 12, skill: "shutterglow" }, { level: 18, skill: "lockwake" }, { level: 28, skill: "lumen" }],
    undefined,
    { collectionNumber: 32, rarity: "uncommon", classification: "insect", combatRole: "Controller", dimensions: { measurement: "length", typicalSizeCm: 86, typicalWeightKg: 14 } }),
  sootmantle: S("sootmantle", "Sootmantle", "Moth beneath the eaves", ["spirit", "gale"],
    { hp: 52, mp: 68, atk: 34, def: 43, mag: 64, res: 61, spd: 75, lck: 63 },
    57, 91, "Ashvale’s moths fold their wings like scorched leaves. They feed on dust under the manor eaves, where the house’s oldest notes are still audible.",
    [{ level: 1, skill: "gust" }, { level: 1, skill: "nip" }, { level: 12, skill: "wake_dust" }, { level: 19, skill: "veilstep" }],
    { level: 24, into: "bellmantle" },
    { collectionNumber: 33, rarity: "rare", classification: "insect", combatRole: "Controller", dimensions: { measurement: "height", typicalSizeCm: 35, typicalWeightKg: 2.4 } }),
  bellmantle: S("bellmantle", "Bellmantle", "Rafter bell", ["spirit", "gale"],
    { hp: 67, mp: 92, atk: 39, def: 54, mag: 86, res: 83, spd: 91, lck: 72 },
    22, 144, "Its stained-glass wings ring when it crosses a draft. In Ashvale, opening a shutter used to be an invitation for the moths to carry a guest’s name indoors.",
    [{ level: 1, skill: "gust" }, { level: 12, skill: "wake_dust" }, { level: 19, skill: "veilstep" }, { level: 24, skill: "bellflight" }, { level: 32, skill: "tempest" }],
    undefined,
    { collectionNumber: 34, rarity: "epic", classification: "insect", combatRole: "Controller", dimensions: { measurement: "height", typicalSizeCm: 69, typicalWeightKg: 9.6 } }),
};

export const ITEMS: Record<string, ItemDef> = {
  tonic: { id: "tonic", name: "Field Tonic", desc: "Restores 40 HP.", price: 20, kind: "heal", power: 40 },
  greater_tonic: { id: "greater_tonic", name: "Greater Tonic", desc: "Restores 120 HP.", price: 60, kind: "heal", power: 120 },
  panacea: { id: "panacea", name: "Panacea", desc: "Fully restores HP.", price: 180, kind: "heal", restoreFull: true },
  etherdrop: { id: "etherdrop", name: "Etherdrop", desc: "Restores 30 MP.", price: 50, kind: "ether", power: 30 },
  salve: { id: "salve", name: "Salve", desc: "Clears harmful battle conditions.", price: 25, kind: "status" },
  phoenix_ash: { id: "phoenix_ash", name: "Phoenix Ash", desc: "Revives a fallen pact-beast with half HP. Use from the pack on the road — not during a battle.", price: 220, kind: "revive", power: 50 },
  common_sigil: { id: "common_sigil", name: "Common Sigil", desc: "A plain binding stone. Cast it to pact a weakened wild beast.", price: 30, kind: "sigil", stone: 1 },
  thorn_sigil: { id: "thorn_sigil", name: "Thorn Sigil", desc: "A briar-cut stone. Binds more surely.", price: 90, kind: "sigil", stone: 1.7 },
  relic_sigil: { id: "relic_sigil", name: "Relic Sigil", desc: "An old compact, recut. Few beasts refuse it.", price: 280, kind: "sigil", stone: 2.6 },
  quiet_bell: { id: "quiet_bell", name: "Quiet Bell", desc: "Still the grass for a hundred steps.", price: 80, kind: "field", power: 100 },
};

export const SHOP_STOCK = [
  "tonic",
  "greater_tonic",
  "etherdrop",
  "salve",
  "common_sigil",
  "thorn_sigil",
  "quiet_bell",
  "phoenix_ash",
];

export const STAT_KEYS: (keyof Stats)[] = ["hp", "mp", "atk", "def", "mag", "res", "spd", "lck"];

let uidSeq = 1;
export function nextUid(): string {
  uidSeq += 1;
  return `b${Date.now().toString(36)}${uidSeq}`;
}

export function rollIvs(random: RandomSource = mathRandom): Stats {
  const r = () => 1 + Math.floor(random() * 15);
  return { hp: r(), mp: r(), atk: r(), def: r(), mag: r(), res: r(), spd: r(), lck: r() };
}

export function randomTemperament(random: RandomSource = mathRandom): Temperament {
  const keys = Object.keys(TEMPERAMENTS) as Temperament[];
  return keys[Math.floor(random() * keys.length)]!;
}

export function calcStats(
  species: Species,
  level: number,
  ivs: Stats,
  temperament: Temperament,
  morphology?: CreatureMorphology,
): Stats {
  const t = TEMPERAMENTS[temperament];
  const m: Partial<Record<keyof Stats, number>> = morphologyStatMultipliers(morphology ?? NEUTRAL_MORPHOLOGY);
  const out = {} as Stats;
  for (const k of STAT_KEYS) {
    const base = species.base[k];
    const iv = ivs[k];
    let v: number;
    if (k === "hp") v = Math.floor(((base + iv) * 2 * level) / 50) + level + 10;
    else if (k === "mp") v = Math.floor(((base + iv) * 2 * level) / 55) + 8;
    else v = Math.floor(((base + iv) * 2 * level) / 50) + 5;
    if (k === t.up) v = Math.floor(v * 1.12);
    if (k === t.down) v = Math.floor(v * 0.9);
    const morphMul = m[k];
    if (morphMul !== undefined) v = Math.floor(v * morphMul);
    out[k] = Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, v));
  }
  return out;
}

export function expToNext(level: number): number {
  return Math.floor(0.11 * level * level * level + 2 * level * level) + 8;
}

export function skillsForLevel(species: Species, level: number): string[] {
  const learned = species.learnset.filter((l) => l.level <= level).map((l) => l.skill);
  return learned.slice(-4);
}

export function makeBeast(
  speciesId: string,
  level: number,
  opts?: {
    temperament?: Temperament;
    ivs?: Stats;
    nickname?: string;
    morphology?: CreatureMorphology;
    random?: RandomSource;
  },
): Beast {
  const sp = SPECIES[speciesId];
  if (!sp) throw new Error(`Unknown species ${speciesId}`);
  const random = opts?.random ?? mathRandom;
  const ivs = opts?.ivs ?? rollIvs(random);
  const temperament = opts?.temperament ?? randomTemperament(random);
  const morphology = opts?.morphology ?? generateMorphology(random);
  const stats = calcStats(sp, level, ivs, temperament, morphology);
  const knownSkills = [...new Set(sp.learnset.filter((entry) => entry.level <= level).map((entry) => entry.skill))];
  return {
    uid: nextUid(),
    speciesId,
    nickname: opts?.nickname ?? sp.name,
    level,
    exp: 0,
    hp: stats.hp,
    mp: stats.mp,
    ivs,
    temperament,
    morphology,
    skills: skillsForLevel(sp, level),
    knownSkills,
    nicknameCustomized: opts?.nickname !== undefined && opts.nickname !== sp.name,
    status: null,
    statusTurns: 0,
  };
}

// The Chronicle owns the earned state. This projection follows the live creature
// object so wild enemies never inherit bonuses for an owned lineage.
const lineageStatBonus = new WeakMap<Beast, number>();

export function getLineageStatBonus(beast: Beast): number {
  return lineageStatBonus.get(beast) ?? 0;
}

export function setLineageStatBonus(beast: Beast, bonus: number): void {
  if (bonus > 0) lineageStatBonus.set(beast, bonus);
  else lineageStatBonus.delete(beast);
}

export function currentStats(b: Beast): Stats {
  const natural = calcStats(SPECIES[b.speciesId]!, b.level, b.ivs, b.temperament, b.morphology);
  const lineage = getLineageStatBonus(b);
  return lineage || b.training || b.ascension ? applyEarnedAttributes(b, natural, lineage) : natural;
}

export function companionStatBreakdown(b: Beast) {
  const natural = calcStats(SPECIES[b.speciesId]!, b.level, b.ivs, b.temperament, b.morphology);
  const breakdown = { lineage: { ...natural }, training: { ...natural }, ascension: { ...natural } };
  const final = applyEarnedAttributes(b, { ...natural }, getLineageStatBonus(b), breakdown);
  return { natural, ...breakdown, final };
}

export function healFull(b: Beast): void {
  const s = currentStats(b);
  b.hp = s.hp;
  b.mp = s.mp;
  b.status = null;
  b.statusTurns = 0;
}
