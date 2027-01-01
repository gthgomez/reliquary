import type { ChronicleState } from "./systems/chronicle.ts";
import type { CombatEvent } from "./systems/combat-events.ts";
import type { CombatResearchV1 } from "./systems/combat-knowledge.ts";
import type { PortraitKey } from "./portraits.ts";

import type { ElementId } from "./affinities.ts";
export type { ElementId } from "./affinities.ts";

export type NaturalRarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";
export type CreatureClassification = "beast" | "dragon" | "insect" | "plant" | "aquatic" | "avian" | "undead" | "construct" | "demon" | "celestial";

export type SkillKind = "strike" | "spell" | "ward" | "hex" | "heal";

export type StatusId = "burn" | "soak" | "bind" | "daze" | "ward" | "bless" | "freeze" | "poison" | "exposed" | "phase" | "curse";

export type Temperament =
  | "fierce"
  | "warding"
  | "keen"
  | "sage"
  | "stalwart"
  | "lucid"
  | "wild"
  | "calm";

export type Dir = 0 | 1 | 2 | 3; // down, left, right, up

export type Mode =
  | "boot"
  | "title"
  | "starter"
  | "world"
  | "dialog"
  | "menu"
  | "battle"
  | "shop"
  | "inn"
  | "party"
  | "reliquary"
  | "items"
  | "beast"
  | "victory";

export type BattleBg = "grass" | "forest" | "cave" | "marsh" | "keep";

export interface Stats {
  hp: number;
  mp: number;
  atk: number;
  def: number;
  mag: number;
  res: number;
  spd: number;
  lck: number;
}

export interface Skill {
  id: string;
  name: string;
  element: ElementId;
  kind: SkillKind;
  power: number;
  accuracy: number;
  mp: number;
  desc: string;
  status?: StatusId;
  statusChance?: number;
  drain?: number;
  nonlethal?: boolean;
  penetration?: number;
  mpDrain?: number;
  cleanse?: boolean;
  priority?: boolean;
}

export type MeasurementKind = "height" | "length";

export type CombatRole =
  | "Striker"
  | "Bulwark"
  | "Mystic"
  | "Support"
  | "Controller"
  | "Swift attacker"
  | "Balanced companion";

export interface SpeciesDimensions {
  measurement: MeasurementKind;
  typicalSizeCm: number;
  typicalWeightKg: number;
}

export interface CreatureMorphology {
  /** Relative length/height ratio around 1.0 (typical ~0.90-1.10, extremes ~0.78-1.24). */
  size: number;
  /** Relative mass/weight ratio around 1.0, correlated with size^2.5. */
  mass: number;
}

export interface SpeciesRecord {
  smallestCm?: number;
  largestCm?: number;
  lightestKg?: number;
  heaviestKg?: number;
  encounteredMinCm?: number;
  encounteredMaxCm?: number;
  boundCount?: number;
  defeatedCount?: number;
}

export interface EvolutionNotice {
  uid: string;
  nickname: string;
  fromSpeciesId: string;
  toSpeciesId: string;
  level: number;
  beforeStats: Stats;
  afterStats: Stats;
  learnedSkills: string[];
  beforeSizeCm: number;
  afterSizeCm: number;
  beforeWeightKg: number;
  afterWeightKg: number;
  unlockedReliquary: boolean;
}

export interface CreatureIdentity {
  uid: string;
  speciesId: string;
  nickname: string;
}

export interface LevelGrowth extends CreatureIdentity {
  previousLevel: number;
  newLevel: number;
  previousExp: number;
  consumedExp: number;
  remainingExp: number;
  beforeStats: Stats;
  afterStats: Stats;
  learnedSkills: string[];
}

export interface ExperienceAward extends CreatureIdentity {
  recovery?: { hp: number; mp: number; status: StatusId | null; turns: number };
  previousLevel: number;
  previousExp: number;
  level: number;
  exp: number;
  amount: number;
  levels: LevelGrowth[];
  learnedSkills: string[];
  evolutionReady: boolean;
}

export type EvolutionPresentation =
  | { phase: "accepted"; creature: CreatureIdentity; toSpeciesId: string }
  | { phase: "applied"; notice: EvolutionNotice };

export type BattleSpeed = "normal" | "fast" | "instant";

export interface BattleReward {
  outcome: "victory" | "bound" | "training";
  opponent?: CreatureIdentity;
  gold: number;
  items: Record<string, number>;
  experience: ExperienceAward[];
  discoveries: string[];
}

export interface Species {
  id: string;
  name: string;
  epithet: string;
  collectionNumber: number;
  combatRole: CombatRole;
  rarity: NaturalRarity;
  classification: CreatureClassification;
  dimensions: SpeciesDimensions;
  elements: ElementId[];
  base: Stats;
  catchRate: number;
  expYield: number;
  description: string;
  learnset: { level: number; skill: string }[];
  evolves?: { level: number; into: string };
  /** Regional or corrupted form linked to a canonical base species. */
  variantOf?: string;
  /** Explicit progression role exception for non-legend boss/rare aces (e.g. Keepdrake). */
  progressionRole?: "exceptional";
  /** Seen-only legends do not count toward bind completion. */
  collection?: "pact" | "legend";
}

export interface Beast {
  uid: string;
  speciesId: string;
  nickname: string;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  ivs: Stats;
  temperament: Temperament;
  morphology?: CreatureMorphology;
  skills: string[];
  knownSkills?: string[];
  nicknameCustomized?: boolean;
  bond?: number;
  skillUses?: Record<string, number>;
  training?: Partial<Stats>;
  ascension?: import("./systems/companion-development.ts").AscensionPath;
  deeds?: number;
  palette?: "standard" | "moonlit";
  evolutionHistory?: string[];
  pendingSkills?: string[];
  status: StatusId | null;
  statusTurns: number;
}

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  price: number;
  kind: "heal" | "ether" | "status" | "revive" | "sigil" | "key" | "field";
  power?: number;
  stone?: number;
  restoreFull?: boolean;
}

export interface MapObj {
  id: string;
  sprite: string;
  x: number;
  y: number;
  w: number;
  h: number;
  foot: number;
  solid: boolean;
  interact?: string;
  /** Tile footprint (relative to x/y) that accepts A/interact; defaults to the full object bounds. */
  interactZone?: { x: number; y: number; w: number; h: number };
  /** Walking into the interact zone uses its warp. Signs, hatches, and caves leave this unset. */
  autoEnter?: boolean;
  /** Optional player-facing directions accepted by this interaction (for example, a front-only door). */
  interactDirections?: Dir[];
  /** Optional solid rectangles relative to x/y; defaults to the foot rows. */
  collision?: { x: number; y: number; w: number; h: number }[];
  /** Optional art geometry in tile units; gameplay uses x/y/w/h/foot above. */
  visual?: {
    width: number;
    height: number;
    /** Ground-contact point as a fraction of the source image. */
    anchorX: number;
    anchorY: number;
    /** Ground-contact point relative to the logical object's top-left, in tiles. */
    groundX: number;
    groundY: number;
  };
}

export interface MapNpc {
  id: string;
  sprite: string;
  x: number;
  y: number;
  name: string;
  talk: string;
  /** Shared character identity across separately placed world encounters. */
  characterId?: string;
  requiredFlags?: readonly string[];
  excludedFlags?: readonly string[];
  animation?: string;
}

export interface MapWarp {
  x: number;
  y: number;
  to: string;
  tx: number;
  ty: number;
  dir?: Dir;
}

export interface Encounter {
  species: string;
  min: number;
  max: number;
  w: number;
  /**
   * Explicit exception allowing an evolved species below its evolution threshold
   * in a single rare habitat (must stay within `maxShare <= 0.01` of table weight).
   */
  exceptionalUnderLevel?: {
    reason: string;
    maxShare: number;
  };
}

export interface EncounterRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tiles: string[];
  rate: number;
  encounters: Encounter[];
}

export interface Decoration {
  sprite: string;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: "ground" | "canopy";
}

export interface MapDef {
  id: string;
  name: string;
  region: string;
  ground: string[];
  /** Optional visual treatment for dirt paths; does not change collision. */
  terrainPathStyle?: "soft";
  /** Decorative path edging; never changes walkability. */
  roadBorder?: "stone";
  /** Draw a trail under these tall-grass tiles; encounters remain unchanged. */
  overgrownPaths?: { x: number; y: number }[];
  battleBg: BattleBg;
  encounterRate: number;
  encounters: Encounter[];
  encounterTiles?: string[];
  encounterRegions?: EncounterRegion[];
  decorations?: Decoration[];
  objects: MapObj[];
  npcs: MapNpc[];
  warps: MapWarp[];
  spawn: { x: number; y: number };
}

export interface FixedEncounterDef {
  id: string;
  kind: "warden" | "boss";
  mapId: string;
  foes: { speciesId: string; level: number }[];
  canBind: boolean;
  canFlee: boolean;
  requiredFlags: string[];
  onceFlag: string;
  repeatable?: boolean;
  uniqueBinding?: boolean;
  requiresNight?: boolean;
  guideAffinities?: ElementId[];
  trainerName?: string;
  firstWinItems?: Record<string, number>;
  rewards: { gold: number; items: Record<string, number> };
  intro: string[];
}

export interface BattleState {
  kind: "wild" | "warden" | "trial" | "fixed";
  bg: BattleBg;
  playerIndex: number;
  foes: Beast[];
  foeIndex: number;
  trainerName?: string;
  log: string[];
  /**
   * Bounded, ordered recap of the current turn (and the ending summary):
   * later log lines replace the display log, so this keeps both actions,
   * statuses, failed binds and rewards inspectable (S06). Capped by engine.
   */
  recap: string[];
  history?: string[];
  events?: CombatEvent[];
  reward?: BattleReward;
  phase:
    | "intro"
    | "command"
    | "skills"
    | "items"
    | "party"
    | "bind"
    | "anim"
    | "win"
    | "lose"
    | "catch";
  menuIndex: number;
  shake: number;
  /** Cosmetic strike animation; combat resolves before this plays. */
  animCue: { skillId: string; attacker: "player" | "foe"; hit: boolean } | null;
  animElapsedMs: number;
  catchStone: string | null;
  escaped: boolean;
  wakeApplied?: boolean;
  canFlee: boolean;
  canBind: boolean;
  encounterId?: string;
  /** Party beast UIDs that took the field and qualify for shared experience. */
  participants?: string[];
}

export interface GameSave {
  version: number;
  worldRevision?: number;
  playerName: string;
  mapId: string;
  x: number;
  y: number;
  dir: Dir;
  gold: number;
  playTime: number;
  party: Beast[];
  box: Beast[];
  inventory: Record<string, number>;
  flags: Record<string, boolean>;
  seen: Record<string, boolean>;
  caught: Record<string, boolean>;
  /** Map names where each species has been legitimately encountered. */
  habitats?: Record<string, string[]>;
  /** Collection physical & encounter/bind records keyed by speciesId. */
  records?: Record<string, SpeciesRecord>;
  /** Claimed Reliquary collection milestones. */
  milestones?: Record<string, boolean>;
  progressionReward?: BattleReward;
  evolutionPresentation?: EvolutionPresentation;
  chronicle?: ChronicleState;
  combatResearch?: CombatResearchV1;
  worldMinutes?: number;
  journeySeed?: number;
  encounterSteps?: number;
}

export interface DialogView {
  /** Changes when the rendered page changes or the dialogue is replaced. */
  revision: number;
  kind?: "first-pact-confirmation" | "capture-name" | "sign" | "chest" | "field-choice";
  /** Presentation only. Inventory and the chest flag settle before this view. */
  treasure?: { item: string; count: number };
  speaker: string;
  text: string;
  /** One-based page position and total pages in the active conversation. */
  page: number;
  pageCount: number;
  last: boolean;
  /** Stable MapNpc.id of the speaker when the dialog came from a placed NPC. */
  npcId: string | null;
  /** Resolved portrait key (named art or a generic role); null means text-only. */
  portraitKey: PortraitKey | null;
  /**
   * Label for the final page's action when it commits a choice (S13);
   * null keeps the generic "Close".
   */
  doneLabel: string | null;
  primaryLabel: string;
  secondaryLabel: "Back" | "Close" | "Cancel" | "Leave" | "No" | "Keep name" | null;
  /** The shipped sprite used when inspecting a companion. */
  speciesId: string | null;
  /**
   * True when the final action commits a choice (starter pact, inn stay,
   * trial offer…). Used to defer forced reloads while the offer is open.
   */
  commits: boolean;
}

export interface LearnMenuView {
  uid: string;
  nickname: string;
  skill: string;
}

export interface PackTargetOption {
  uid: string;
  nickname: string;
  hp: string;
  note: string;
}

export interface PackTargetView {
  item: string;
  targets: PackTargetOption[];
}

export interface CardMenuView {
  uid: string;
  nickname: string;
  actions: string[];
}

/** Naming card shown after a pact is already kept. Cancel leaves the species name. */
export interface NamePromptView {
  uid: string;
  speciesId: string;
  speciesName: string;
  kind: "starter" | "tame";
  draft: string;
}

export interface SceneArtStatus {
  total: number;
  ready: number;
  failed: boolean;
  recovering: boolean;
  remaining: import("./asset-scheduler.ts").AssetDiagnostic[];
}

export interface WorldInteraction {
  key: string;
  verb: string;
  label: string;
}

export type LocationDiscoveryKind = "settlement" | "route" | "region" | "hidden";

export interface LocationArrival {
  sequence: number;
  mapId: string;
  name: string;
  region: string;
  discoveryKind?: LocationDiscoveryKind;
  initial: boolean;
}

export interface Snapshot {
  mode: Mode;
  titleArt: (SceneArtStatus & { kind: "new" | "saved"; location: string }) | null;
  transitionArt: (SceneArtStatus & { label: string; canCancel: boolean }) | null;
  viewW: number;
  viewH: number;
  clearEdge?: "north" | "south";
  cssW: number;
  cssH: number;
  mapName: string;
  region: string;
  locationArrival?: LocationArrival;
  locationDiscoveries: readonly LocationArrival[];
  objective: string | null;
  interaction: WorldInteraction | null;
  gold: number;
  party: Beast[];
  box: Beast[];
  inventory: Record<string, number>;
  flags: Record<string, boolean>;
  seen: Record<string, boolean>;
  caught: Record<string, boolean>;
  dialog: DialogView | null;
  learnMenu: LearnMenuView | null;
  packTarget: PackTargetView | null;
  cardMenu: CardMenuView | null;
  menu: string | null;
  menuIndex: number;
  battle: BattleState | null;
  /** Flee asks for explicit consent before spending the turn. */
  battleFleeConfirm: boolean;
  toast: string | null;
  saveIssue: "storage" | "read-only" | "conflict" | null;
  namePrompt: NamePromptView | null;
  evolutionNotice: EvolutionNotice | null;
  evolutionPresentation: EvolutionPresentation | null;
  progressionReward: BattleReward | null;
  progressionSaved: boolean;
  saveSessionOnly?: boolean;
  chronicle: ChronicleState;
  combatResearch?: CombatResearchV1;
  worldMinutes: number;
  journeySeed: number | null;
  merchantId: string;
  battleSpeed: BattleSpeed;
  selectedUid: string | null;
  shopIndex: number;
  shopMode: "buy" | "sell";
  shopStock: string[];
  playTime: number;
  habitats: Record<string, string[]>;
  records: Record<string, SpeciesRecord>;
  milestones: Record<string, boolean>;
  hasSave: boolean;
  importTicket: number;
  /** True when the in-game sound control has muted output (S16). */
  soundOff: boolean;
  items: Record<string, ItemDef>;
}

export interface ReliquaryHandle {
  confirm: () => void;
  cancel: () => void;
  startNew: () => void;
  openMenu?: () => void;
  canWriteSave?: () => boolean;
  /** Browser regression hooks (omitted from production bundles). */
  openShop?: () => void;
  getEconomy?: () => { gold: number; inventory: Record<string, number> };
  setGold?: (gold: number) => void;
}

declare global {
  interface Window {
    __controlsTest?: {
      assetMemory?: () => (ReturnType<import("./asset-scheduler.ts").AssetScheduler["memoryProfile"]> & { ambient: boolean; studyBytes: number }) | null;
      getYaw: () => number;
      getSpeed: () => number;
      setKeys?: (codes: string[]) => void;
      setSteer?: (v: number) => void;
      getPos?: () => { map: string; x: number; y: number; mode: string; dialog: boolean };
      warp?: (map: string, x: number, y: number) => void | Promise<void>;
      startWild?: () => void | Promise<void>;
    };
    __reliquary?: ReliquaryHandle;
  }
}
