import { crossed } from "./render/road-script.ts";
import { canSkipFieldPaint, fieldControls } from "./ui/field-controls.ts";
import { trailInterest } from "./world/trail-interest.ts";
import { PactTrail, queuePactFollower } from "./render/pact-companion.ts";
import { walkingPartner, observePactStep, groveGreeting, shareCamp } from "./world/pact-companion.ts";
import { offerRoadStory, roadAction, pactGesture } from "./world/road-story.ts";
import { paintRoadLife } from "./render/road-life.ts";
import { activeMarks, studyBytes, drawStudyFlags, studyGateRegions, studyPlacement, studySteps } from "./render/study-walk.ts";
import { paintPactDetails } from "./render/pact-details.ts";
import {
  currentStats,
  setLineageStatBonus,
  ELEMENTS,
  healFull,
  ITEMS,
  makeBeast,
  MAX_LEVEL,
  PRACTICE_COST,
  PRACTICE_LORE,
  SHOP_STOCK,
  SKILLS,
  skillsForLevel,
  SPECIES,
	STARTING_GOLD,
} from "./content.ts";
import { paintTreasure } from "./render/treasure.ts";
import { MAPS } from "./maps.ts";
import { bramblePortraitKey, resolveNpcPortrait, type PortraitKey } from "./portraits.ts";
import { CROWNPOOL_REMATCH } from "./world/crownpool-rematch.ts";
import { LOCATION_DISCOVERIES } from "./world/location-discoveries.ts";
import { journeyEncounterRandom, MAX_JOURNEY_SEED_VALUE } from "./world/journey-seed.ts";
import { FIXED_ENCOUNTERS } from "./encounters.ts";
import { isInteriorRoom, paintInteriorRoom } from "./render/room-visual.ts";
import { sfxPlay, startMusic, stopMusic, unlockAudio, isMuted, setMuted, playRoadCue, playBattleActionCue, stopBattleVoices } from "./audio.ts";
import { setSoundMutedStored } from "./ui/ui-chrome.ts";
import { hasSave, findArchivedSave, findNewerSave, loadSave, loadSaveRecord, parseSave, readNameDraft, readPrimarySave, SAVE_RESUMED_MESSAGE, SAVE_VERSION, serializeSave, WORLD_REVISION, writeNameDraft, writeSerializedSave, type SaveStorage, type SaveWriteHistory } from "./save.ts";
import { landscapeKeys, paintLandscape } from "./render/landscape.ts";
import { oldRoad } from "./ui/old-road.ts";
import { fieldPortrait, fieldStride, playerPose, residentPose } from "./render/field-cast.ts";
import { strideCel, stridePhase } from "./render/rowan-gait.ts";
import { bindingCut, bindingOakSheet, paintGroveLane, paintOakLights, paintPactSparks, revealBindingFollower } from "./render/binding-oak.ts";
import { hasRoadLandmarks, paintWaymarks, waymarkSheet } from "./render/first-road.ts";
import { actionPose, registeredAtlas, battleCreature, creatureUrl, familyKeys, fieldCreature, portraitLook, poseFrame, poseUrl, townPose } from "./render/pose-art.ts";
import { alignRoomExterior, partBoughs, paintNorthEdge, paintCottagePath, paintBriarWell, panoramaFor, campLookAhead, clearingCameraX, springHeadroom, elderhallLookAhead, groveLookAhead, paintPlaced, paintSceneLights, paintWaterLight, readyDrawing, sceneLightSheet, sceneNight, sceneObject, shadeDistance, surroundFor } from "./render/scene-art.ts";
import { retroSettings } from "./retro-profile.ts";
import { FieldDetail } from "./render/field-detail.ts";
import { ShoreRipples } from "./render/shore-ripples.ts";
import { paintAtmosphere } from "./render/atmosphere.ts";
import { paintCinematicStage } from "./render/cinematic-stage.ts";
import { warmRowan } from "./render/rowan-motion.ts";
import { loadRoad33 } from "./render/road-pack33.ts";
import { warmBriar33 } from "./render/stage33.ts";
import { warmOpeningStage } from "./render/opening-stage.ts";
import { warmBattleRigs } from "./render/duel-rig.ts";
import { ROAD_CAMERAS, adjacentScenes, battleArtKeys, battleAssetKeys, collectGameAssets, encounterAssetKeys, isElderhallCandidateBuild, sceneAssetKeys, sceneEntranceArtKeys, sceneGroundArt, sceneNpcDetailKeys, sceneOptionalArtKeys } from "./assets.ts";
import { AssetPriority, AssetScheduler, type LoadImage } from "./asset-scheduler.ts";
import type { BattlePreview } from "./preview/battle-preview.ts";
import { mathRandom, type RandomSource } from "./rng.ts";
import { BATTLE_SIGILS, battleCommands, encounterAt, pickWeightedEncounter, rollEncounter, type BattleCommand } from "./world/encounters.ts";
import { isOccupied } from "./world/movement.ts";
import { pickInteractObject, selectInteractionTarget } from "./world/interaction.ts";
import { brambleDepartureFlag, getBrambleDialogue, isBrambleDialogueId, type BrambleExpression, type BrambleMemory, withBrambleInnAtNight } from "./world/bramble.ts";
import { NPC_ANIMATIONS } from "./world/npc-animation-registry.ts";
import { npcAnimationBounds, npcAnimationFrame } from "./world/npc-animation.ts";
import { isNpcPresent } from "./world/npc-presence.ts";
import { chosenStarter, starterPactFlag, visibleObjects } from "./world/object-state.ts";
import {
	CHEST_LOOT,
	NPC_DIALOGS,
	WARDEN_TRIAL_TEAM,
	SIGN_TEXTS,
	SPECIAL_INTERACTIONS,
	WARP_TABLE,
	wardenPages,
	wardenTeamLevels,
	type SpecialInteraction,
} from "./world/interactions.ts";
import { bakeMapTerrain } from "./world/terrain.ts";
import {
  computeBattleLayout,
  drawBattleFoeSprite,
  drawBattlePlayerSprite,
  paintBattleBackdrop,
  stableBattleUiReserveTop,
} from "./render/battle-scene.ts";
import {
  battlePresentation,
  battleViewportForStage,
} from "./render/battle-viewport.ts";
import { measureSpriteAlphaBounds } from "./render/sprite-bounds.ts";
import {
  battleAnimDurationMs,
  hasAnimationProfile,
  paintBattleProfileVisual,
  paintGustProjectile,
  sampleBattleAnim,
  sampleBattleIdle,
  shouldPlayBattleAnim,
  type BattleAnimCue,
  type BattleAnimSide,
} from "./render/battle-creature-anim.ts";
import {
  computeBattleStageGeometry,
  reportBattleStageGeometry,
} from "./render/battle-stage-geometry.ts";
import { isReliquaryBrowserTestBuild, shouldExposeControlsTestOnWindow } from "./render/render-report-gate.ts";
import {
  adjustCamYForHudInset,
  readUiSafeTopCanvas,
  reportWorldCameraGeometry,
  resetWorldCamRelief,
  type WorldCamReliefState,
} from "./render/world-camera-safe.ts";
import { clipSoftPath, clipStoneTransition, drawAtlasTile, paintCottageFloor, paintCottageRug, paintOrganicStoneRoadBorder, paintStoneRoadBorder, paintTileAccent, tileAtlasQuadrant } from "./render/tile-surface.ts";
import { paintDirtPathJunctions } from "./render/road-junctions.ts";
import { chapterRouteRows, drawChapterRouteMaterial, drawWoodlandMaterial, drawWoodlandUndergrowth, drawWoodlandVerge, woodlandPalette } from "./render/terrain-atlas.ts";
import { snapWorldCameraForPlayer, type WorldCameraSnapState } from "./render/world-transform.ts";
import { compareWorldDepth, paintActorBehindPost, paintPropWithLocalFade, paintWorldActorShadow, paintWorldPropShadow, PLAYER_HEIGHT_TILES, playerHeadCanvasYForCamera, resolvePlayerDrawFootprint, resolvePlayerScreenFootprint, resolveWorldPropLayout, shouldFadePropForPlayer, worldPropCullBounds, worldPropOverhang } from "./render/world-actors.ts";
import { elderhallCandidateObject, elderhallGateRenderRegions, elderhallTerrainAtlas, paintCandidateGateFallback, paintCandidateBenchFallback, paintCandidateTerrainJunctions } from "./render/elderhall-visual.ts";
import { awardBattleGrowth, computeDefeatRecovery, distributeDraftBattleExp } from "./systems/battle-rewards.ts";
import { captureChance, storeCapturedBeast } from "./systems/capture.ts";
import { healBeast, playerActsFirst, skillHitChance, spendSkillMp } from "./systems/combat.ts";
import { applySkillEvents, basicStrike, chooseFoeSkill, plannedFoeSkill, resolveSkillUse } from "./systems/battle-engine.ts";
import {
  BattleSession,
  legalSkillIdsForDraft,
  type ActionResult,
  type ActorView,
  type Batch,
  type BatchNext,
  type BattleCommand as SessionBattleCommand,
} from "./systems/battle-session.ts";
import {
  BattlePresentationController,
  type ScaledActionTiming,
} from "./render/battle-presentation.ts";
import {
  combatant,
  combatantName,
  combatEventMessage,
  publicCombatEventMessage,
  dazeDecisionMessage,
  type CombatEvent,
} from "./systems/combat-events.ts";
import {
  candidateFromResolved,
  emptyCombatResearch,
  emptyPendingResearch,
  mergeForCheckpoint,
  observeAtImpact,
  selectMatchup,
  type CombatResearchV1,
  type MatchupView,
  type PendingResearch,
} from "./systems/combat-knowledge.ts";
import { buildRecoveryExport, commitFinalizedCheckpoint, continueCheckpointSessionOnly, prepareFinalizedCheckpoint, type FinalizedCheckpoint } from "./systems/save-checkpoint.ts";
import {
  describeMorphology,
  discoveryKnowledgeLevel,
  morphologyVisualScale,
  recordSpeciesBind,
  recordSpeciesDefeat,
  recordSpeciesEncounter,
  recordSpeciesHabitat,
} from "./systems/morphology.ts";

import { purchaseItem, quoteTrade, sellItem } from "./systems/economy.ts";
import {
  createChronicleState, getAdverseStatusDuration, getLineageCaptureBonus, getLineageCompanionBonus, getLineageDamageMultiplier,
  getAffinityProgress, getLegendaryFeatDamageBonus, getLineageEscapeBonus, getMerchantPriceMultiplier, getMovementMultiplier, getRootLineageId,
  grantResearchAchievements, reduceChronicle, selectChronicleTitle, type ChronicleEvent,
} from "./systems/chronicle.ts";
import { isJourneySlotId, journeySlotStorage, listJourneySlots, type JourneySlotId } from "./systems/journeys.ts";
import {
  ascendCompanion, ASCENSION_PATHS, ascensionDamageTakenMultiplier, ascensionHealingMultiplier, ascensionPhysicalMultiplier,
  awardBond, bondAccuracyBonus, bondPowerBonus, paletteForEncounter, recordAttributeTraining, recordCompanionDeed,
  recordSkillUse, skillMasteryAccuracyBonus, skillMasteryPowerBonus, TRAINING_ATTRIBUTES, TRAINING_MARKS_PER_POINT, type AscensionPath,
} from "./systems/companion-development.ts";
import {
  advanceWorldMinutes, INITIAL_WORLD_MINUTES, isNight, nightWashAlpha, restUntil, worldClockLabel,
} from "./world/world-time.ts";
import { BRIAR_SURVEY, BRIAR_SITES, briarObservation, briarSite, briarSurvey, settleBriarSurvey, startBriarSurvey, withBriarHabitats } from "./world/briar-habitats.ts";
import { withMirefenLanterns } from "./world/mirefen-lanterns.ts";
import { elderhallNightEncounterAt, HOLLOWMERE_LANTERN_ID, HOLLOWMERE_LANTERN_OBJECT_ID, inspectHollowmereLantern, withElderhallRevisited } from "./world/elderhall-revisited.ts";
import { drawHollowmereBuildingLights, drawHollowmereLantern, drawHollowmereNightMotes, drawTallowHandLantern, paintHollowmereNightWash } from "./render/elderhall-revisited-art.ts";
import { applyEvolution, awardExperience, creatureIdentity, equipKnownSkill, evolutionTarget, knownSkillIds } from "./systems/progression.ts";
import { moveToLead, renameCreature, transferBeast } from "./systems/party.ts";
import { currentObjective, marenLandmark } from "./systems/objective.ts";
import { canApplyOwnSkillStatus, conditionStopsAction, isAdverseStatus, tickStatus as tickBeastStatus } from "./systems/status.ts";
import type {
  BattleBg,
  BattleState,
  Beast,
  ElementId,
  Dir,
  BattleReward,
  BattleSpeed,
  EvolutionPresentation,
  ExperienceAward,
  GameSave,
  LocationArrival,
  MapDef,
  Mode,
  Skill,
  DialogView,
  NamePromptView,
  SceneArtStatus,
  Snapshot,
  SpeciesRecord,
  Stats,
  WorldInteraction,
} from "./types.ts";

export const TILE = 32;
export const STARTER_PACT_REWARD = { sigils: 3, crowns: 40 } as const;
const STARTER_PACT_LEVEL = 5;
const FIELD_STEP_MINUTES = 1;
// A single duration flag keeps existing v12 readers compatible. It lives only
// in the serialized journey so an expired effect cannot return on the next save.
const QUIET_BELL_PREFIX = "quiet_bell_remaining:";

function nameOfferFlag(kind: NamePromptView["kind"], uid: string): string {
	return `name_offer_${kind}:${uid}`;
}
function pendingNameOffer({ party, box, flags }: Pick<GameSave, "party" | "box" | "flags">): { beast: Beast; kind: NamePromptView["kind"] } | undefined {
	if (!flags.starter) return;
	for (const beast of party.concat(box)) {
		if (SPECIES[beast.speciesId]?.name !== beast.nickname) continue;
		if (flags[nameOfferFlag("starter", beast.uid)] && flags[starterPactFlag(beast.speciesId)]) return { beast, kind: "starter" };
		if (flags[nameOfferFlag("tame", beast.uid)]) return { beast, kind: "tame" };
	}
}
function firstPactFlag(uid: string): string { return `first_pact_uid:${uid}`; }
export const VIEW_W = 12;
export const VIEW_H = 9;
export const VIEW_W_PORT = 10;
export const VIEW_H_PORT = 16;
export const ROOT_MENU = [
	"Party", "Pack", "Reliquary", "Chronicle",
	"Save", "Settings", "Close",
] as const;
const ROOT_MENU_SECTIONS = {
	Party: "party",
	Pack: "items",
	Reliquary: "reliquary",
	Chronicle: "chronicle",
	Settings: "settings",
} as const;
type RootMenuDestination = keyof typeof ROOT_MENU_SECTIONS;

type ChestReveal = { id: string; item: string; count: number; startedAt: number };
type Dialog = {
	treasure?: ChestReveal;
	kind?: DialogView["kind"];
	speaker: string;
	pages: string[];
	index: number;
	onDone?: () => void;
	onCancel?: (atLastPage: boolean) => void;
	/** Label for the final page's action when it commits a choice (S13). */
	doneLabel?: string;
	npcId: string | null;
	portraitKey: PortraitKey | null;
	speciesId?: string;
	animation?: { clip: string; startedAt: number };
};

function dialogSecondaryLabel(dialog: Dialog): DialogView["secondaryLabel"] {
	if (dialog.kind === "first-pact-confirmation") return "No";
	if (dialog.kind === "field-choice") return "Leave";
	if (dialog.kind === "capture-name") return "Keep name";
	const last = dialog.index === dialog.pages.length - 1;
	if (dialog.onDone && (dialog.index === 0 || last)) return "Cancel";
	if (dialog.pages.length === 1) return "Close";
	return dialog.index > 0 ? "Back" : null;
}

/** Placed-NPC identity threaded from the map into dialog state (stable id, never the display name). */
type DialogSpeaker = {
	npcId: string;
	sprite: string;
	portrait?: PortraitKey;
	animation?: string;
};

const DIRS: Record<Dir, { x: number; y: number; name: string }> = {
	0: {
		x: 0,
		y: 1,
		name: "down"
	},
	1: {
		x: -1,
		y: 0,
		name: "left"
	},
	2: {
		x: 1,
		y: 0,
		name: "right"
	},
	3: {
		x: 0,
		y: -1,
		name: "up"
	}
};
const YAW: Record<Dir, number> = {
	0: 0,
	1: Math.PI / 2,
	2: -Math.PI / 2,
	3: Math.PI
};
const WALK_MS = 160;
const ACTIVE_JOURNEY_KEY = "reliquary.journey.active";
const MOVEMENT_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"]);
const CONTROL_KEYS = new Set([...MOVEMENT_KEYS, "KeyZ", "KeyX", "KeyC", "KeyM", "Enter", "Space", "Escape", "ShiftLeft"]);
type TitleArt = { kind: "new" | "saved"; mapId: string; keys: string[] };
type SceneTransition = { label: string; keys: string[]; optional: string[]; enter: () => void; loading: boolean; canCancel: boolean; run: number };

type NoticePosition = (head: number, feet: number, residents: readonly NoticeActor[]) => void;
/** Fractions of the current canvas, before CSS fitting. */
export type NoticeActor = { x: number; y: number; w: number; h: number };

export class ReliquaryGame {
	mode: Mode = "title";
	playerName = "Rowan";
	mapId = "elderhall";
	tx = 12;
	ty = 14;
	px = 12 * TILE;
	py = 14 * TILE;
	dir: Dir = 0;
	moving = false;
	fromX = 0;
	fromY = 0;
	toX = 0;
	toY = 0;
	moveT = 0;
	walkFrame = 0;
	private leadFoot: 1 | 3 = 1;
	private fieldCycle: number | null = null;
	private dialogueStartedAt = 0;
	walkPhase = 0;
	gold = STARTING_GOLD;
	playTime = 0;
	party: Beast[] = [];
	box: Beast[] = [];
	inventory: Record<string, number> = {
		tonic: 3,
		common_sigil: 5,
		salve: 1
	};
	flags: Record<string, boolean> = {};
	seen: Record<string, boolean> = {};
	caught: Record<string, boolean> = {};
	habitats: Record<string, string[]> = {};
	records: Record<string, SpeciesRecord> = {};
	milestones: Record<string, boolean> = {};
	chronicle = createChronicleState();
	combatResearch: CombatResearchV1 = emptyCombatResearch();
	protected saveSessionOnly = false;
	protected finalizedCheckpoint: FinalizedCheckpoint | null = null;
	worldMinutes = INITIAL_WORLD_MINUTES;
	private journeySeed: number | null = null;
	private encounterSteps = 0;
	private merchantId = "elderhall:calder";
	private blockedStep: string | null = null;
	private locationArrival?: LocationArrival;
	private positionArrival?: NoticePosition;
	private locationArrivalSequence = 0;
	private initialLocation?: string;
	private pendingLocationDiscoveries: LocationArrival[] = [];
	private locationDiscoveries: readonly LocationArrival[] = [];
	private evolutionPresentation: EvolutionPresentation | null = null;
	private progressionReward: BattleReward | null = null;
	private progressionSaved = true;
	private battleVictoryAt = 0;
	private battleSpeed: BattleSpeed = "normal";
	private battleExp = new Map<string, number>();
	private battleTurn = 0;
	private foeEnteredAfterTurn = 0;
	private battleAffinities = new Set<ElementId>();
	private battleLastHitBy = new Map<string, string>();
	private battleDefeats: Partial<Record<BattleAnimSide, { uid: string; at: number }>> = {};
	private battleNumbers: { target: "player" | "foe"; value: string; color: string; at: number }[] = [];
	private battleDiscoveryBaseline: Record<string, boolean> = {};
	private battlePendingResearch: PendingResearch = emptyPendingResearch();
	private battleObservationSeq = 0;
	private battleFleeConfirm = false;
	private battleSession: BattleSession | null = null;
	private battlePresentation: BattlePresentationController | null = null;
	private battleSequence = 0;
	dialog: Dialog | null = null;
	private dialogRevision = 0;
	menu: string | null = null;
	learnMenu: { uid: string; skill: string } | null = null;
	packTarget: { item: string; uids: string[] } | null = null;
	cardAction: { uid: string } | null = null;
	private learnOrigin: "party" | "storage" = "party";
	/** Set by the browser shell to hand the player a save file; null means no downloads here. */
	exportFile: ((name: string, text: string) => boolean) | null = null;
	/** Bumped to ask the shell to open a file picker; the shell watches this value. */
	importTicket = 0;
	menuIndex = 0;
	battle: BattleState | null = null;
	toast: string | null = null;
	toastT = 0;
	quietBell = 0;
	selectedUid: string | null = null;
	/** Distinguishes returning from menu via Cancel/Close vs Save/Export/Import or M-toggle. */
	menuCloseKind: "dismiss" | "action" | "toggle" = "dismiss";
	shopIndex = 0;
	shopMode: "buy" | "sell" = "buy";
	images: Record<string, HTMLImageElement> = {};
	private keyboardMovement = new Set<string>();
	private pendingKeyStep: Dir | null = null;
	private touchMovement = new Set<string>();
	private inputOrientation: MediaQueryList | undefined;
	injected: string[] | null = null;
	canvas: HTMLCanvasElement | null = null;
	viewW = VIEW_W;
	viewH = VIEW_H;
	cssW = VIEW_W * TILE;
	cssH = VIEW_H * TILE;
	listeners = new Set<() => void>();
	snap: Snapshot;
	lastTs = 0;
	raf = 0;
	animWait = 0;
	animFn: (() => void) | null = null;
	encounterLock = false;
	hasSave = false;
	private settledSteps = 0;
	/** After a warp, doorway auto-entry waits until the movement keys are released. */
	private autoEnterLatch = false;
	/** Set once a pact is kept, before the player types a name. */
	namePrompt: NamePromptView | null = null;
	/** Wild compact waiting for the post-battle naming offer. */
	private pendingCaptureNameUid: string | null = null;
	private primaryRaw: string | null | undefined;
	private saveWriteHistory: SaveWriteHistory = { advance: true };
	private importWriteHistory: SaveWriteHistory & { priorNameDraft?: string } = {};
	private saveWriteAllowed = true;
	private saveIssue: Snapshot["saveIssue"] = null;
	private readonly readOnlySaveSource?: Pick<SaveStorage, "getItem">;
	journeySlot: JourneySlotId = "main";
	private slotStorage: SaveStorage | undefined;
	private openingJourney = false;
	lifecycle: "constructed" | "booted" | "stopped" = "constructed";
	private readonly random: RandomSource;
	private bootToken = 0;
	private art: AssetScheduler | null = null;
	titleRoad = oldRoad(null);
	private titleArt: TitleArt | null = null;
	private transition: SceneTransition | null = null;
	private lastPrefetch = "";
	private terrain: { movingFlags: boolean; map: MapDef; canvas: HTMLCanvasElement; painting?: HTMLImageElement } | null = null;
	private visibilityHandler = (): void => {
		this.battlePresentation?.setVisible(document.visibilityState !== "hidden");
		if (document.visibilityState === "hidden") {
			this.releaseMovement();
			this.injected = null;
			this.art?.retainSpeculation([]);
			this.lastPrefetch = "";
			if (this.mode === "battle") return;
			if (this.mode !== "title" && this.mode !== "boot") this.persist();
		} else this.prepareNearby();
	};
	private probe: NonNullable<Window["__controlsTest"]> | null = null;
	private battleStableReserve: number | null = null;
	private battleDockLeftRatio: number | null = null;
	private battleStatusBottomRatio: number | null = null;
	private battleCommandTopRatio: number | null = null;
	private battleLayoutCanvasKey: string | null = null;
	private battleIdlePhase = 0;
	battlePreview: BattlePreview | null = null;
	private readonly ripples = new ShoreRipples();
	private readonly pactTrail = new PactTrail();
	private fieldPartner?: ReturnType<typeof queuePactFollower>;
	private readonly retro = retroSettings(isReliquaryBrowserTestBuild() && typeof window !== "undefined" ? window.location?.search : "");
	private readonly detail = this.retro.adaptive
		? new FieldDetail() : undefined;
	private reducedMotion = false;
	private motionPreference?: MediaQueryList;
	private onMotionPreference = (event: MediaQueryListEvent): void => {
		this.reducedMotion = event.matches;
		if (this.reducedMotion) this.ripples.clear();
		this.prepareNearby();
	};
	private npcGesture: { npcId: string; clip: string; startedAt: number; endsAt: number } | null = null;
	private worldCamRelief: WorldCamReliefState = { relief: 0, contentPanY: 0 };
	private worldCameraSnap: { x: WorldCameraSnapState; y: WorldCameraSnapState } = { x: {}, y: {} };
	private readonly legacyBattleForTests: boolean;
	constructor(options: {
		random?: RandomSource;
		readOnlySaveSource?: Pick<SaveStorage, "getItem">;
		/** Keeps the private-resolver fixtures on the pre-session path. Production never sets this. */
		legacyBattleForTests?: boolean;
	} = {}) {
		this.random = options.random ?? mathRandom;
		this.readOnlySaveSource = options.readOnlySaveSource;
		this.legacyBattleForTests = options.legacyBattleForTests === true;
		if (!this.readOnlySaveSource) {
			try {
				const recent = localStorage.getItem(ACTIVE_JOURNEY_KEY);
				if (recent && isJourneySlotId(recent)) {
					this.journeySlot = recent;
					this.slotStorage = journeySlotStorage(localStorage, recent);
				}
			} catch { /* Use the original slot when preferences are unavailable. */ }
		}
		this.saveWriteAllowed = !this.readOnlySaveSource;
		this.primaryRaw = readPrimarySave(this.saveSource) ?? null;
		this.snap = this.buildSnap();
		this.hasSave = hasSave(this.saveSource);
	}
	subscribe = (fn: () => void): (() => void) => {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	};
	/** Single exploration notice slot. Follow Rowan without moving the camera. */
	trackArrival(position: NoticePosition): () => void {
		this.positionArrival = position;
		return () => {
			if (this.positionArrival === position) this.positionArrival = undefined;
		};
	}
	getSnapshot = (): Snapshot => this.snap;
	private emit(): void {
		if (this.started && this.mode !== "title" && this.mode !== "boot") startMusic(this.mapId, this.battle?.kind);
		if (!this.canMoveInWorld()) this.releaseMovement();
		this.snap = this.buildSnap();
		this.listeners.forEach((f) => f());
	}
	private buildSnap(): Snapshot {
		return {
			mode: this.mode,
			titleArt: this.titleArt ? {
				...this.artStatus(this.titleArt.keys),
				kind: this.titleArt.kind,
				location: MAPS[this.titleArt.mapId]!.name,
			} : null,
			transitionArt: this.transition ? {
				...this.artStatus(this.transition.keys),
				label: this.transition.label,
				canCancel: this.transition.canCancel,
			} : null,
			viewW: this.viewW,
			viewH: this.viewH,
			clearEdge: this.clearEdge(),
			cssW: this.cssW,
			cssH: this.cssH,
			mapName: MAPS[this.mapId]?.name ?? "",
			region: MAPS[this.mapId]?.region ?? "",
			locationArrival: this.locationArrival,
			locationDiscoveries: this.locationDiscoveries,
			objective: currentObjective(this.flags),
			interaction: this.currentInteraction(),
			gold: this.gold,
			playTime: this.playTime,
			party: this.party,
			box: this.box,
			inventory: this.inventory,
			flags: this.flags,
			seen: this.seen,
			caught: this.caught,
			habitats: this.habitats,
			records: this.records,
			milestones: this.milestones,
			chronicle: this.chronicle,
			combatResearch: this.combatResearch,
			worldMinutes: this.worldMinutes,
			journeySeed: this.journeySeed,
			merchantId: this.merchantId,
			evolutionNotice: this.evolutionPresentation?.phase === "applied" ? this.evolutionPresentation.notice : null,
			evolutionPresentation: this.evolutionPresentation,
			progressionReward: this.progressionReward,
			progressionSaved: this.progressionSaved,
			saveSessionOnly: this.saveSessionOnly,
			saveIssue: this.saveIssue,
			battleSpeed: this.battleSpeed,
			dialog: this.dialog ? {
				revision: this.dialogRevision,
				kind: this.dialog.kind,
				...(this.dialog.treasure ? { treasure: { item: this.dialog.treasure.item, count: this.dialog.treasure.count } } : {}),
				speaker: this.dialog.speaker,
				text: this.dialog.pages[this.dialog.index] ?? "",
				page: this.dialog.index + 1,
				pageCount: this.dialog.pages.length,
				last: this.dialog.index >= this.dialog.pages.length - 1,
				npcId: this.dialog.npcId,
				portraitKey: this.dialog.portraitKey,
				doneLabel: this.dialog.doneLabel ?? null,
				primaryLabel: this.dialog.index < this.dialog.pages.length - 1 ? "Next" : this.dialog.doneLabel ?? "Close",
				secondaryLabel: dialogSecondaryLabel(this.dialog),
				speciesId: this.dialog.speciesId ?? null,
				commits: Boolean(this.dialog.onDone),
			} : null,
			learnMenu:
				this.menu === "learn" && this.learnMenu
					? (() => {
						const beast = this.party.find((item) => item.uid === this.learnMenu!.uid);
						return beast ? { uid: beast.uid, nickname: beast.nickname, skill: this.learnMenu!.skill } : null;
					})()
					: null,
			packTarget:
				this.menu === "itemTarget" && this.packTarget
					? {
						item: this.packTarget.item,
						targets: this.packTarget.uids
							.map((uid) => this.party.find((beast) => beast.uid === uid))
							.filter((beast): beast is Beast => Boolean(beast))
							.map((beast) => {
								const st = currentStats(beast);
								const def = ITEMS[this.packTarget!.item]!;
								const note = def.kind === "heal"
									? (def.restoreFull ? "restores all missing HP" : `restores up to ${def.power ?? 40} HP`)
									: def.kind === "ether"
										? `restores up to ${def.power ?? 30} MP`
										: def.kind === "status"
											? `soothes ${beast.status ?? "an ailment"}`
											: "wakes the fallen";
								return {
									uid: beast.uid,
									nickname: beast.nickname,
									hp: `${beast.hp}/${st.hp}`,
									note,
								};
							}),
					}
					: null,
			cardMenu:
				(this.menu === "party" || this.menu === "storage") && this.cardAction
					? (() => {
						const beast = this.party.concat(this.box).find((item) => item.uid === this.cardAction!.uid);
						return beast ? { uid: beast.uid, nickname: beast.nickname, actions: this.cardActions() } : null;
					})()
					: null,
			menu: this.menu,
			menuIndex: this.menuIndex,
			battle: this.battle,
			battleFleeConfirm: this.battleFleeConfirm,
			toast: this.toast,
			namePrompt: this.namePrompt,
			selectedUid: this.selectedUid,
			shopIndex: this.shopIndex,
			shopMode: this.shopMode,
			shopStock: SHOP_STOCK,
			hasSave: this.hasSave,
			importTicket: this.importTicket,
			soundOff: isMuted(),
			items: ITEMS
		};
	}
	get started(): boolean {
		return this.lifecycle === "booted";
	}
	private artStatus(keys: readonly string[]): SceneArtStatus {
		const diagnostics = this.art?.diagnostics(keys) ?? [];
		const remaining = diagnostics.filter(({ phase }) => phase !== "ready");
		return {
			total: diagnostics.length,
			ready: diagnostics.length - remaining.length,
			recovering: remaining.some(({ phase }) => phase === "recovering"),
			failed: remaining.some(({ phase }) => phase === "failed"),
			remaining,
		};
	}
	imageSource(key: string): string | undefined {
		if (isElderhallCandidateBuild() && key.startsWith("headpiece_")) {
			return poseUrl(poseFrame(this.images, "headpieces", key.slice(10)));
		}
		if (isElderhallCandidateBuild() && key.startsWith("icon_")) {
			const id = key.slice(5);
			return poseUrl(poseFrame(this.images, "goods", id) ?? poseFrame(this.images, "marks", id));
		}
		if (isElderhallCandidateBuild() && key.startsWith("product_")) {
			return poseUrl(poseFrame(this.images, "shopgoods", key.slice(8)));
		}
		if (isElderhallCandidateBuild() && key.startsWith("likeness_")) {
			return creatureUrl(this.images, key.slice(9), false);
		}
		if (isElderhallCandidateBuild() && key.startsWith("sprite_")) {
			return creatureUrl(this.images, key.slice(7), true) ?? this.art?.source(key);
		}
		if (key.startsWith("cameo_") && isElderhallCandidateBuild()) {
			return fieldPortrait(this.images, key.slice(6)) ?? portraitLook(this.images, key.slice(6));
		}
		return this.art?.source(key);
	}
	async recoverTitleArtwork(): Promise<string | undefined> {
		const art = this.art;
		// The title is already visible. Recover it even when every speculative
		// request is stalled, without adding it to any entry's readiness keys.
		if (art && await art.prepare(["title"], AssetPriority.Scene, true)) return art.source("title");
	}
	async seedOfflineArtwork(): Promise<void> {
		if (!this.art || typeof caches === "undefined") return;
		const cache = await caches.open(`workbox-precache-v2-${new URL("/", window.location.href).href}`);
		const assets = new Map(collectGameAssets().map((asset) => [asset.url, asset]));
		for (const { url, key, integrity } of assets.values()) {
			const source = this.art?.source(key);
			if (!source || !integrity) continue;
			const cacheKey = new URL(url, window.location.href);
			cacheKey.searchParams.set("__WB_REVISION__", integrity);
			if (!(await cache.match(cacheKey))) {
				// The scheduler already checked these exact bytes and decoded the image.
				const blob = await (await fetch(source)).blob();
				await cache.put(cacheKey, new Response(blob));
			}
		}
	}
	private prepareTitle(save: GameSave | null, retry = false): Promise<boolean> {
		const art = this.art;
		if (!art || this.mode !== "title") return Promise.resolve(false);
		const keys = this.saveSceneArt(save);
		this.titleRoad = oldRoad(save);
		const previous = this.titleArt;
		this.titleArt = { mapId: save?.mapId ?? "home", kind: save ? "saved" : "new", keys };
		art.cancel(previous?.keys.filter((key) => !keys.includes(key)) ?? []);
		const ready = art.prepare(keys, AssetPriority.Startup, retry);
		if (isElderhallCandidateBuild()) {
			const optional = sceneEntranceArtKeys(this.savedMap(save));
			// Warm the opening camera before an immediate step from a road save.
			if (save?.mapId === "briar_road") {
				optional.unshift(...ROAD_CAMERAS);
				void loadRoad33();
				warmBattleRigs(["emberkit", "gutterrat"]);
			}
			art.retainSpeculation(optional);
			void art.prepare(optional, AssetPriority.Encounter, retry).then(() => {
				if (save?.mapId === "briar_road") this.scheduleRoadWarmup();
			});
		}
		this.emit();
		return ready;
	}
	prepareNewGame(): void {
		void this.prepareTitle(null);
	}
	prepareContinue(): void {
		void this.prepareTitle(loadSave(this.saveSource));
	}
	refreshPactArt(): void { this.prepareNearby(); }
	// An immediate step after Continue may leave no idle world frames. Use
	// the title's speculative load too, without holding up the Continue button.
	private scheduleRoadWarmup(): void {
		if (this.reducedMotion || typeof requestIdleCallback !== "function") return;
		const idle = () => !this.reducedMotion && (
			(this.mode === "title" && this.titleArt?.mapId === "briar_road") ||
			(this.mode === "world" && this.mapId === "briar_road" && !this.moving)
		);
		requestIdleCallback((deadline) => {
			if (deadline.timeRemaining() <= 4 || !idle()) return;
			if (this.party.some(beast=>beast.speciesId==="emberkit") || this.mode==="title") {
				warmBattleRigs(["emberkit","gutterrat"]);
				if (warmBriar33(this.images)) return;
			}
			warmOpeningStage(this.images["cinema_briar-road"]);
			requestIdleCallback((next) => {
				if (next.timeRemaining() > 4 && idle())
					warmRowan({ c: this.images.cinema_rowan_commands, p: this.images.cinema_rowan_pact });
			});
		});
	}
	private prepareNearby(): void {
		if (!this.art || this.mode !== "world" || this.transition) return;
		const map = this.map();
		// Timed residents can arrive while the player is already in the scene.
		const required = sceneAssetKeys(map, this.flags);
		if (!this.art.isReady(required)) {
			this.enterWhenReady(required, map.name, () => {}, false);
			return;
		}
		const nearby = adjacentScenes(map, this.flags, this.tx, this.ty).slice(0, 2);
		const encounters = encounterAssetKeys(map, this.flags, this.party, this.worldMinutes);
		if (isElderhallCandidateBuild() && map.id === "briar_road" && this.party.length) {
			warmBattleRigs([...this.party.map(b => b.speciesId), "gutterrat"]);
			void Promise.all([this.art.prepare(ROAD_CAMERAS, AssetPriority.Encounter), loadRoad33()]).then(([ready]) => {
				if (ready) this.scheduleRoadWarmup();
			});
		}
		const optional = sceneOptionalArtKeys(map, this.reducedMotion);
		// Keep the current map ready for sunset. On a daylight trip,
		// warm only the parts of nearby scenes that can already show.
		const includeLights = nightWashAlpha(this.worldMinutes) > 0;
		const keys = [...new Set(nearby.flatMap((id) => {
			const neighbor = this.map(id);
			return [...sceneAssetKeys(neighbor, this.flags), ...sceneOptionalArtKeys(neighbor, this.reducedMotion, includeLights)];
		}))];
		const npcDetails = sceneNpcDetailKeys(map, this.flags, this.reducedMotion);
		const companion = walkingPartner(this.party, this.flags);
		if (companion) {
			npcDetails.push("sprite_" + companion.speciesId);
			if (isElderhallCandidateBuild()) npcDetails.push(...familyKeys("field", [companion.speciesId]));
		}
		if (isElderhallCandidateBuild()) {
			// The cottage has its own HUD row above the canvas. Only warm a
			// panorama for the current map, never for a speculative destination.
			if (hasRoadLandmarks(map.id)) npcDetails.push("first_road");
			if (map.id !== "home") npcDetails.push("surround_" + panoramaFor(map.id));
			// The field guide is empty in a new cottage. Only warm volumes
			// with something to show, including partners in older saves.
			const known = Object.keys(SPECIES).filter(id =>
				discoveryKnowledgeLevel(id, this.seen, this.caught, this.records, SPECIES[id]) !== "undiscovered");
			for (const group of [this.party, this.box]) for (const beast of group) known.push(beast.speciesId);
			for (const object of map.objects) if (SPECIES[object.sprite]) known.push(object.sprite);
			npcDetails.push(...familyKeys("likeness", known), ...familyKeys("folio", known));
			if (map.id === "grove") encounters.push("pose_battle_kindreds");
		}
		const signature = JSON.stringify([map.id, nearby, encounters, keys, npcDetails, optional]);
		if (signature === this.lastPrefetch) return;
		this.lastPrefetch = signature;
		const workingSet = [...encounters, ...keys, ...npcDetails, ...optional];
		this.art.retainSpeculation(workingSet);
		// Protect every alias for required or anticipated scenes. Only
		// speculative resources may be discarded, never the offline cache.
		for (const key of this.art.releaseScene(Object.keys(this.images), required, workingSet, isElderhallCandidateBuild())) {
			delete this.images[key];
		}
		// On the first step out of the cottage the destination is certain.
		// Start its painting ahead of the Pack and the village fallback.
		// Keep the work speculative so entering the village can retry it.
		const exit = isElderhallCandidateBuild() && map.id === "home" ? nearby[0] : undefined;
		if (exit) void this.art.prepare(sceneEntranceArtKeys(this.map(exit), includeLights), AssetPriority.Prefetch);
		void this.art.prepare(optional, exit ? AssetPriority.Prefetch : AssetPriority.Encounter);
		void this.art.prepare(npcDetails, AssetPriority.Prefetch);
		void this.art.prepare(encounters, AssetPriority.Encounter);
		void this.art.prepare(keys, AssetPriority.Prefetch);
	}
	private enterWhenReady(keys: string[], label: string, enter: () => void, canCancel = true, optional: string[] = []): boolean {
		if (this.transition) return false;
		if (!this.art || this.art.isReady(keys)) {
			if (optional.length) void this.art?.prepare(optional, AssetPriority.Encounter);
			enter();
			return true;
		}
		const transition = { keys, optional, label, enter, canCancel, loading: true, run: 0 };
		this.transition = transition;
		this.releaseMovement();
		this.injected = null;
		this.emit();
		void this.loadTransition(transition);
		return true;
	}
	private async loadTransition(transition: SceneTransition, retry = false): Promise<void> {
		if (!this.art || this.transition !== transition) return;
		transition.loading = true;
		const run = ++transition.run;
		const prepared = this.art.prepare(transition.keys, AssetPriority.Scene, retry);
		this.art.retainSpeculation(transition.optional);
		if (transition.optional.length) void this.art.prepare(transition.optional, AssetPriority.Encounter, retry);
		// An interrupted atlas still belongs to this map after a cancelled
		// transition or battle. The previous request list is no longer live.
		this.lastPrefetch = "";
		if (retry) this.emit();
		const ready = await prepared;
		if (this.transition !== transition || transition.run !== run) return;
		transition.loading = false;
		if (ready) {
			this.transition = null;
			transition.enter();
			this.prepareNearby();
		}
		this.emit();
	}
	cancelSceneTransition(): void {
		if (!this.transition?.canCancel) return;
		const keys = this.transition.keys;
		this.transition = null;
		this.art?.cancel(keys);
		this.releaseMovement();
		this.injected = null;
		this.prepareNearby();
		this.emit();
	}
	async boot(canvas: HTMLCanvasElement, loadImage?: LoadImage): Promise<void> {
		if (this.lifecycle === "booted") return;
		const token = ++this.bootToken;
		this.canvas = canvas;
		canvas.width = this.viewW * TILE;
		canvas.height = this.viewH * TILE;
		this.lifecycle = "booted";
		this.lastTs = 0;
		this.mode = "title";
		const inventory = collectGameAssets();
		const aliases = new Map<string, string[]>();
		for (const { url, key } of inventory) aliases.set(url, [...aliases.get(url) ?? [], key]);
		this.art = new AssetScheduler(inventory, ({ url, phase }) => {
			if (token !== this.bootToken || !this.art) return;
			if (phase === "ready") {
				for (const key of aliases.get(url) ?? []) this.images[key] = this.art.image(key)!;
				if ((this.menu || this.dialog || this.mode === "shop") && url.startsWith("/game/poses/")) this.emit();
			}
			const keys = (this.transition ?? this.titleArt)?.keys;
			if (keys && phase !== "loading" && this.art.diagnostics(keys).some((asset) => asset.url === url)) this.emit();
		}, loadImage, undefined, this.retro);
		this.emit();
		this.raf = requestAnimationFrame(this.loop);
		this.bindInput();
		// The controls probe is a QA cheat: ship it only to dev servers and
		// browser-test bundles (VITE_RELIQUARY_BROWSER_TEST=1), never to production.
		// The controls probe is a QA cheat: dev servers and browser-test bundles
		// only. Direct member reads (never bind import.meta.env to a variable) so
		// Vite's per-key define replacement prevents env serialization in the
		// production bundle. Node test runs have no import.meta.env at all and
		// drive battles through the probe, so they keep it unconditionally.
		let devServer = false;
		try {
			devServer = import.meta.env.DEV === true;
		} catch {
			/* node: import.meta.env is undefined */
		}
		const inNode = typeof process !== "undefined" && Boolean(process.versions?.node);
		if (devServer || inNode || shouldExposeControlsTestOnWindow()) this.installProbe();
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			try {
				const speed = localStorage.getItem("reliquary.battle-speed");
				if (speed === "normal" || speed === "fast" || speed === "instant") this.battleSpeed = speed;
			} catch { /* use the default if storage is unavailable */ }
			this.motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
			this.reducedMotion = this.motionPreference.matches;
			this.motionPreference.addEventListener?.("change", this.onMotionPreference);
		}
		const save = loadSave(this.saveSource);
		this.hasSave = Boolean(save);
		await this.prepareTitle(save);
	}
	async retryWorldAssets(): Promise<void> {
		const transition = this.transition;
		if (transition) {
			if (this.artStatus(transition.keys).failed) await this.loadTransition(transition, true);
			return;
		}
		if (this.mode !== "title" || !this.titleArt || !this.artStatus(this.titleArt.keys).failed) return;
		await this.prepareTitle(this.titleArt.kind === "saved" ? loadSave(this.saveSource) : null, true);
	}
	destroy(): void {
		this.bootToken += 1;
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.art?.dispose();
		this.art = null;
		this.titleArt = null;
		this.transition = null;
		this.images = {};
		this.lastPrefetch = "";
		if (this.lifecycle === "booted") {
			cancelAnimationFrame(this.raf);
			this.raf = 0;
			window.removeEventListener("keydown", this.onKeyDown);
			window.removeEventListener("keyup", this.onKeyUp);
			window.removeEventListener("blur", this.releaseMovement);
			this.inputOrientation?.removeEventListener?.("change", this.releaseMovement);
			this.inputOrientation = undefined;
			this.motionPreference?.removeEventListener?.("change", this.onMotionPreference);
			this.motionPreference = undefined;
			document.removeEventListener("visibilitychange", this.visibilityHandler);
			if (window.__controlsTest === this.probe) delete window.__controlsTest;
		}
		this.lifecycle = "stopped";
		stopMusic();
		this.releaseMovement();
		this.injected = null;
		this.lastTs = 0;
		this.detail?.reset();
		this.ripples.clear();
		this.animWait = 0;
		this.animFn = null;
		this.canvas = null;
		this.terrain = null;
		this.npcGesture = null;
	}
	cw(): number {
		return this.viewW * TILE;
	}
	ch(): number {
		return this.viewH * TILE;
	}
	layout(stageW: number, stageH: number, devicePortrait = false, frameCottage = false, wideWorld = false): void {
		// Battles own their stage (16:9 at the reference size, fitted rows/columns
		// for other aspect ratios) so the composition is not squeezed into the
		// exploration camera. Exploration adapts the visible tile count to the map.
		const inBattle = this.mode === "battle";
		const presentation = inBattle ? battlePresentation(stageW, stageH, devicePortrait) : null;
		const portrait = presentation === "portrait" ||
			(!inBattle && stageW > 0 && stageH > stageW * 1.05 && stageW < 920);
		const battleSize = presentation ? battleViewportForStage(presentation, stageW, stageH) : null;
		const room = (this.mode === "world" || this.mode === "shop") && isInteriorRoom(this.mapId) ? this.map() : null;
		// Keep the service room and its exit in frame while a shop is open.
		// The cottage's full-room composition uses the responsive shell flag.
		const framedRoom = room && (this.mapId !== "home" || frameCottage) ? room : null;
		// Eleven phone columns keep both ends of the trading circle or
		// all three companions visible. Wide screens also take in the
		// canopy above the sign and the camp pennant.
		const scenic = this.mode === "world" && isElderhallCandidateBuild() &&
			(this.mapId === "grove" || this.mapId === "elderhall" || this.mapId === "briar_camp");
		const wide = wideWorld && this.mode === "world" && stageH > 0 && !portrait;
		// Ten rows plus 12 pixels retain the branch above the owl. The
		// 512 × 332 view fills 601 px across at 390 px tall, clear of both rails.
		// Fit the guild, north gate and cottage approach on desktop. In the
		// Grove an odd span puts column 8 on axis without moving any actor.
		const desktopScene = wide && scenic && stageW >= 900 && stageH >= 480 && stageW >= stageH * 1.45;
		const town = desktopScene && this.mapId === "elderhall";
		const maxColumns = town ? 24 : desktopScene && this.mapId === "grove" ? 15 : 18;
		const rows = town ? 15 : wide && scenic && stageW >= stageH * 1.45 ? 10 + 12 / TILE : VIEW_H;
		const outdoorColumns = wide
			? Math.max(VIEW_W, Math.min(maxColumns, this.map().ground[0]?.length ?? VIEW_W, Math.floor(stageW / stageH * rows)))
			: VIEW_W;
		const phoneColumns = scenic ? 11 : VIEW_W_PORT;
		// A closer, optional follow shot uses the same world pixels and collision grid.
		const close = this.mode === "world" && isElderhallCandidateBuild() &&
			hasRoadLandmarks(this.mapId) && fieldControls().closeCamera;
		let vw = framedRoom?.ground[0]?.length ?? battleSize?.viewW ?? (portrait ? phoneColumns : outdoorColumns);
		let vh = framedRoom?.ground.length ?? battleSize?.viewH ?? (portrait ? VIEW_H_PORT : rows);
		// The desktop pact has a narrower column beside the conversation.
		// Extend it to both tree lines while keeping the exploration width.
		if (wide && scenic && this.mapId === "grove" && ((this.dialog && !this.readingFieldNote) || this.namePrompt)) {
			vh = this.map().ground.length;
		}
		// Dialogue stays on the exploration view. Snapping back to the short
		// canvas made the playfield jump inward whenever a sign or conversation opened.
		// The Lantern covers this same painting. Reverting to 16 rows there
		// would add transparent rows below a short map before the panel opens.
		if (!framedRoom && portrait && devicePortrait && this.mode === "world" &&
			(!this.menu || (isElderhallCandidateBuild() && this.map().ground.length < VIEW_H_PORT))) {
			const map = this.map();
			if ((map.ground[0]?.length ?? 0) >= VIEW_W_PORT) {
				// Stop the canvas at the edge of a short painting. Let the stage
				// surround occupy the rest without stretching the terrain or controls.
				const framed = isElderhallCandidateBuild();
				const minMapHeight = framed || map.id === "grove" ? 0 : VIEW_H_PORT;
				const maxHeight = Math.min(20, Math.max(minMapHeight, map.ground.length)) * TILE;
				const height = Math.max(framed ? Math.min(maxHeight, 12 * TILE) : 12 * TILE,
					Math.min(maxHeight, Math.floor(stageH / stageW * vw * TILE)));
				vh = height / TILE;
			}
		}
		if (close) {
			vw = portrait ? (this.mapId === "grove" ? 9 : 8) : Math.max(9, Math.round(vw * .74));
			vh = Math.min(vh, portrait ? Math.max(11, Math.floor(stageH / stageW * vw * TILE) / TILE)
				: Math.max(7, Math.floor(vh * .74 * TILE) / TILE));
		}
		// Preserve the logical world grid and give battle close-ups an independent
		// backing store. Bound the cost on small devices and ultra-wide displays.
		if (presentation && !this.battlePreview && isElderhallCandidateBuild()) {
			const density = Math.min(3, Math.max(1, Math.round(Math.min(stageW / (vw * TILE), 1600 / (vw * TILE)))));
			vw *= density;
			vh *= density;
		}
		const ar = vw / vh;
		let cssW = stageW;
		let cssH = stageW / ar;
		if (cssH > stageH) {
			cssH = stageH;
			cssW = stageH * ar;
		}
		cssW = Math.max(1, Math.floor(cssW));
		cssH = Math.max(1, Math.floor(cssH));
		const canvas = this.canvas;
		if (!canvas) return;
		const backingWidth = vw * TILE;
		const backingHeight = vh * TILE;
		const backingChanged = canvas.width !== backingWidth || canvas.height !== backingHeight;
		if (!backingChanged && this.cssW === cssW && this.cssH === cssH) return;
		this.viewW = vw;
		this.viewH = vh;
		this.cssW = cssW;
		this.cssH = cssH;
		this.resetWorldCameraRelief();
		if (this.mode === "battle") {
			this.battleStableReserve = null;
			this.battleLayoutCanvasKey = null;
		}
		if (backingChanged) {
			canvas.width = backingWidth;
			canvas.height = backingHeight;
			// Resizing clears the bitmap. Paint before the browser presents the new stage.
			this.draw(0);
		}
		this.emit();
	}

	private bindInput(): void {
		window.addEventListener("keydown", this.onKeyDown);
		window.addEventListener("keyup", this.onKeyUp);
		window.addEventListener("blur", this.releaseMovement);
		this.inputOrientation = window.matchMedia?.("(orientation: portrait)");
		this.inputOrientation?.addEventListener?.("change", this.releaseMovement);
		document.addEventListener("visibilitychange", this.visibilityHandler);
	}
	private onKeyDown = (e: KeyboardEvent): void => {
		const target = e.target;
		if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) return;
		// Shift+Tab must remain native inside dialogs. Treating its modifier as
		// the legacy cancel shortcut closes the panel before Tab can wrap focus.
		if (e.code === "ShiftLeft" && (this.dialog || this.namePrompt ||
			(target instanceof HTMLElement && target.closest("[role='dialog']")))) return;
		const button = target instanceof HTMLElement ? target.closest("button") : null;
		const worldExploration = this.canMoveInWorld();
		// Restored pointer-opened HUD trigger focus must not hijack Enter into reopening the menu while exploring.
		const yieldPassiveHudEnter = Boolean(
			button && worldExploration && e.code === "Enter" && button.dataset?.hudFocusMode === "passive",
		);
		if (button && (e.code === "Enter" || e.code === "Space") && !yieldPassiveHudEnter) {
			if (e.repeat) e.preventDefault();
			return;
		}
		if (CONTROL_KEYS.has(e.code)) e.preventDefault();
		if (this.battleFleeConfirm &&
			!["KeyZ", "Enter", "Space", "KeyX", "Escape", "ShiftLeft"].includes(e.code)) return;
		if (worldExploration && MOVEMENT_KEYS.has(e.code)) {
			// A hold canceled by input ownership, blur, or rotation needs a fresh key press.
			if (!e.repeat) {
				this.keyboardMovement.add(e.code);
				this.pendingKeyStep = this.wantDir();
			}
			if (button && this.canvas && typeof this.canvas.focus === "function") {
				this.canvas.focus({ preventScroll: true });
			}
		}
		if (e.repeat && ["KeyZ", "Enter", "Space", "KeyX", "Escape", "ShiftLeft", "KeyM", "KeyC"].includes(e.code)) return;
		if (e.code === "KeyZ" || e.code === "Enter" || e.code === "Space") this.confirm();
		if (e.code === "KeyX" || e.code === "Escape" || e.code === "ShiftLeft") this.cancel();
		if (e.code === "KeyM" || e.code === "KeyC") this.toggleMenu();
		const up = e.code === "ArrowUp" || e.code === "KeyW";
		const down = e.code === "ArrowDown" || e.code === "KeyS";
		if (!this.transition && (this.menu || this.battle || this.mode === "shop") && (up || down)) {
			const max = this.menuLen();
			if (max > 0) {
				const direction = up ? -1 : 1;
				this.moveMenu(direction, max);
				const list = target instanceof HTMLElement ? target.closest("ul.cmd, ul.menu-list") : null;
				const rootPanel = this.menu === "root" && target instanceof HTMLElement ? target.closest(".overlay-panel") : null;
				const buttons = rootPanel
					? rootPanel.querySelectorAll<HTMLButtonElement>(".menu-list button, .overlay-panel-close")
					: list?.querySelectorAll<HTMLButtonElement>("button");
				if (buttons?.length === max) {
					for (let i = 0; i < max && buttons[this.menuIndex]?.disabled; i++) this.moveMenu(direction, max);
					buttons[this.menuIndex]?.focus();
				}
			}
		}
	};
	private onKeyUp = (e: KeyboardEvent): void => {
		if (this.keyboardMovement.delete(e.code) && this.wantDir() == null) this.clearAutoEnterLatch();
	};
	private releaseMovement = (): void => {
		this.keyboardMovement.clear();
		this.pendingKeyStep = null;
		this.touchMovement.clear();
	};
	private movementHeld(code: string): boolean {
		return this.injected ? this.injected.includes(code) : this.keyboardMovement.has(code) || this.touchMovement.has(code);
	}
	setKeys(codes: string[]): void {
		this.injected = codes.length ? codes : null;
	}
	private installProbe(): void {
		this.probe = {
			assetMemory: () => {
				if (!this.art) return null;
				const memory = this.art.memoryProfile();
				const local = studyBytes();
				return { ...memory, studyBytes: local, estimatedBytes: memory.estimatedBytes + local, ambient: this.detail?.ambient ?? true };
			},
			getYaw: () => YAW[this.dir],
			getSpeed: () => this.moving ? 1 : this.mode === "world" && this.wantDir() != null ? .5 : 0,
			setKeys: (codes) => this.setKeys(codes),
			setSteer: (v) => {
				if (v > .2) this.setKeys(["KeyA"]);
				else if (v < -.2) this.setKeys(["KeyD"]);
				else this.setKeys([]);
			},
			getPos: () => ({
				map: this.mapId,
				x: this.tx,
				y: this.ty,
				mode: this.mode,
				dialog: !!this.dialog
			}),
			warp: (map, x, y) => {
				this.warp(map, x, y, 0);
				return this.waitForScenePreparation();
			},
			startWild: () => {
				if (!this.party.length) {
					this.party = [makeBeast("emberkit", 5, { random: this.random })];
					this.flags.starter = true;
					this.caught.emberkit = true;
					this.seen.emberkit = true;
				}
				this.warp("briar_road", this.tx, this.ty, 0, () => this.startWild());
				return this.waitForScenePreparation();
			}
		};
		if (shouldExposeControlsTestOnWindow()) window.__controlsTest = this.probe;
	}
	private waitForScenePreparation(): void | Promise<void> {
		if (!this.transition) return;
		return new Promise<void>((resolve) => {
			const unsubscribe = this.subscribe(() => {
				if (this.transition?.loading) return;
				unsubscribe();
				resolve();
			});
		});
	}
	private get saveSource() {
		return this.readOnlySaveSource ?? this.slotStorage;
	}
	get hasNewerSave(): boolean {
		return findNewerSave(this.saveSource) !== null;
	}
	get hasArchivedSave(): boolean {
		return findArchivedSave(this.saveSource) !== null;
	}
	journeySlots() {
		if (this.readOnlySaveSource) return [];
		try { return listJourneySlots(localStorage); } catch { return []; }
	}
	get canOpenJourneys(): boolean {
		return !this.readOnlySaveSource;
	}
	legacySource() {
		if (this.readOnlySaveSource) return null;
		try {
			const source = loadSave(journeySlotStorage(localStorage, this.journeySlot));
			return source?.chronicle ? { title: source.chronicle.displayTitle, detail: "Titles and earned mastery", chronicle: source.chronicle } : null;
		} catch { return null; }
	}
	async openJourney(slot: JourneySlotId, action: "start" | "continue", carry = false, seed?: number): Promise<boolean> {
		if (this.mode !== "title" || this.readOnlySaveSource || this.openingJourney) return false;
		if (seed !== undefined && (!Number.isSafeInteger(seed) || seed < 0 || seed > MAX_JOURNEY_SEED_VALUE)) return false;
		const summary = this.journeySlots().find((item) => item.id === slot);
		if (action === "start" ? summary?.state !== "empty" || !this.saveWriteAllowed : summary?.state !== "occupied") return false;
		const previousSlot = this.journeySlot;
		const previousStorage = this.slotStorage;
		const legacy = carry ? this.legacySource()?.chronicle : undefined;
		this.openingJourney = true;
		try {
			this.journeySlot = slot;
			this.slotStorage = journeySlotStorage(localStorage, slot);
			const save = action === "continue" ? loadSave(this.slotStorage) : null;
			if (action === "continue" && !save) return false;
			if (!await this.prepareTitle(save) || this.mode !== "title") return false;
			if (action === "start" && this.journeySlots().find((item) => item.id === slot)?.state !== "empty") return false;
			this.hasSave = Boolean(save);
			if (action === "start") {
				if (!this.saveWriteAllowed) return false;
				this.startNew(undefined, legacy, seed);
			} else this.continueGame();
			if (this.mode === "title") return false;
			try {
				if (this.saveWriteAllowed) localStorage.setItem(ACTIVE_JOURNEY_KEY, slot);
			} catch { /* The save remains accessible from the slot selector. */ }
			return true;
		} finally {
			this.openingJourney = false;
			if (this.mode === "title") {
				this.journeySlot = previousSlot;
				this.slotStorage = previousStorage;
				this.hasSave = hasSave(this.saveSource);
				void this.prepareTitle(loadSave(this.saveSource));
			}
		}
	}
	startNew(notice?: string, legacy?: GameSave["chronicle"], seed?: number): void {
		if (this.mode !== "title" || !this.art?.isReady(this.saveSceneArt(null))) return;
		if (this.hasSave || this.hasNewerSave || this.hasArchivedSave ||
			this.journeySlots().some((slot) => slot.id === this.journeySlot && slot.state !== "empty")) return;
		this.titleArt = null;
		// After Start the cottage has one exit. Queue both paintings in
		// the same gesture, before audio setup and terrain preparation.
		const exit = MAPS.home!.warps[0]?.to;
		if (isElderhallCandidateBuild() && exit) {
			this.art.prefetchNow(sceneEntranceArtKeys(MAPS[exit]!, false));
		}
		unlockAudio();
		sfxPlay.confirm();
		this.playerName = "Rowan";
		this.playTime = 0;
		this.animWait = 0;
		this.animFn = null;
		this.quietBell = 0;
		this.toast = null;
		this.toastT = 0;
		this.releaseMovement();
		this.injected = null;
		this.ripples.clear();
		this.mapId = "home";
		this.pactTrail.clear();
		this.tx = MAPS.home!.spawn.x;
		this.ty = MAPS.home!.spawn.y;
		this.px = this.tx * TILE;
		this.py = this.ty * TILE;
		this.dir = 0;
		this.gold = STARTING_GOLD;
		this.party = [];
		this.box = [];
		this.inventory = {
			tonic: 3,
			common_sigil: 5,
			salve: 1
		};
		this.flags = {};
		this.seen = {};
		this.caught = {};
		this.habitats = {};
		this.records = {};
		this.milestones = {};
		this.chronicle = legacy ? structuredClone(legacy) : createChronicleState();
		this.combatResearch = emptyCombatResearch();
		this.saveSessionOnly = false;
		this.finalizedCheckpoint = null;
		this.primaryRaw = null;
		this.saveWriteHistory = { advance: true };
		this.importWriteHistory = {};
		this.worldMinutes = INITIAL_WORLD_MINUTES;
		this.journeySeed = seed ?? null;
		this.encounterSteps = 0;
		this.blockedStep = null;
		this.evolutionPresentation = null;
		this.progressionReward = null;
		this.progressionSaved = true;
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.battle = null;
		this.menu = null;
		this.namePrompt = null;
		this.moving = false;
		this.leadFoot = 1;
		this.fieldCycle = null;
		this.walkPhase = 0;
		this.walkFrame = 0;
		this.encounterLock = false;
		this.mode = "world";
		this.presentLocationArrival(true);
		if (this.openingJourney) this.persist();
		this.openDialog("", [
			...(notice ? [notice] : []),
			"A lantern ticks on the sill. Morning in Elderhall smells of peat and bread. On your table lies a folded note in Aunt Lise’s hand.",
			"You are Rowan, newly sworn Pactwarden. The Crown of Binding cracked a generation ago — beasts walk feral on the old roads.",
			`Move with arrows or the D-pad. Face something nearby to reveal its action. Exit south, then go west to Binding Grove. Turn north between tree and cottage. Elder Maren ${marenLandmark(isElderhallCandidateBuild())} can help.`
		]);
		this.prepareNearby();
	}
	continueGame(): void {
		if (this.mode !== "title" || !this.art) return;
		const { save: s, primary } = loadSaveRecord(this.saveSource);
		if (!s) {
			if (!this.hasSave) return;
			this.hasSave = false;
			const notice = "The last lantern fell silent — its story could not be read. This is a new beginning.";
			if (this.art.isReady(this.saveSceneArt(null))) this.startNew(notice);
			else void this.prepareTitle(null).then((ready) => { if (ready) this.startNew(notice); });
			return;
		}
		if (!this.art.isReady(this.saveSceneArt(s))) {
			void this.prepareTitle(s);
			return;
		}
		this.titleArt = null;
		unlockAudio();
		this.applySave(s, primary);
		this.mode = "world";
		if (!this.progressionReward && !this.evolutionPresentation) this.restoreNamePrompt(true);
		this.prepareEvolutionArtwork();
		this.toastMsg(SAVE_RESUMED_MESSAGE);
		this.replayEndingIfOwed();
		this.emit();
		this.prepareNearby();
	}
	private applySave(s: GameSave, primary: string | null | undefined): void {
		this.npcGesture = null;
		this.playerName = s.playerName;
		this.ripples.clear();
		this.mapId = s.mapId;
		this.pactTrail.clear();
		this.tx = s.x;
		this.ty = s.y;
		this.px = s.x * TILE;
		this.py = s.y * TILE;
		this.dir = s.dir;
		this.gold = s.gold;
		this.playTime = s.playTime;
		this.party = s.party;
		this.box = s.box;
		this.inventory = s.inventory;
		this.flags = { ...s.flags };
		this.quietBell = 0;
		for (const key of Object.keys(this.flags)) {
			if (!key.startsWith(QUIET_BELL_PREFIX)) continue;
			delete this.flags[key];
			const steps = Number(key.slice(QUIET_BELL_PREFIX.length));
			if (s.flags[key] && Number.isInteger(steps) && steps > 0 && steps <= (ITEMS.quiet_bell.power ?? 0)) {
				this.quietBell = steps;
			}
		}
		this.seen = s.seen;
		this.caught = s.caught;
		this.habitats = s.habitats ? { ...s.habitats } : {};
		this.records = s.records ? { ...s.records } : {};
		this.milestones = s.milestones ? { ...s.milestones } : {};
		this.chronicle = s.chronicle ?? createChronicleState();
		this.combatResearch = s.combatResearch ?? emptyCombatResearch();
		this.saveSessionOnly = false;
		this.finalizedCheckpoint = null;
		this.primaryRaw = primary;
		this.saveWriteHistory = { advance: true };
		this.importWriteHistory = {};
		this.worldMinutes = s.worldMinutes ?? INITIAL_WORLD_MINUTES;
		this.journeySeed = s.journeySeed ?? null;
		this.encounterSteps = s.encounterSteps ?? 0;
		this.blockedStep = null;
		this.evolutionPresentation = s.evolutionPresentation ?? null;
		this.progressionReward = s.progressionReward ?? null;
		this.progressionSaved = true;
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.presentLocationArrival(true);
	}
	/** The live state as a save. Single source of truth for persisting and exporting. */
	currentSave(): GameSave {
		return {
			version: SAVE_VERSION,
			worldRevision: WORLD_REVISION,
			playerName: this.playerName,
			mapId: this.mapId,
			x: this.tx,
			y: this.ty,
			dir: this.dir,
			gold: this.gold,
			playTime: this.playTime,
			party: this.party,
			box: this.box,
			inventory: this.inventory,
			flags: this.quietBell > 0 ? { ...this.flags, [QUIET_BELL_PREFIX + this.quietBell]: true } : this.flags,
			seen: this.seen,
			caught: this.caught,
			chronicle: this.chronicle,
			combatResearch: this.combatResearch,
			worldMinutes: this.worldMinutes,
			...(this.journeySeed !== null ? { journeySeed: this.journeySeed, encounterSteps: this.encounterSteps } : {}),
			...(Object.keys(this.habitats).length ? { habitats: this.habitats } : {}),
			...(Object.keys(this.records).length ? { records: this.records } : {}),
			...(Object.keys(this.milestones).length ? { milestones: this.milestones } : {}),
			// The live recovery breakdown is presentation only. Older v12 clients
			// reject unknown award fields and could fall back to an earlier save.
			...(this.progressionReward ? { progressionReward: {
				...this.progressionReward,
				experience: this.progressionReward.experience.map(award => {
					if (!award.recovery) return award;
					const saved = { ...award };
					delete saved.recovery;
					return saved;
				}),
			} } : {}),
			...(this.evolutionPresentation ? { evolutionPresentation: this.evolutionPresentation } : {}),
		};
	}
	exportGame(): boolean {
		if (this.mode !== "world") return false;
		if (this.saveSessionOnly) return this.exportRecovery();
		const text = serializeSave(this.currentSave());
		if (text === null) {
			this.toastMsg("The lantern cannot be written as it stands.");
			this.emit();
			return false;
		}
		if (!this.exportFile) {
			this.toastMsg("This browser will not hand out save files.");
			this.emit();
			return false;
		}
		const slug = this.playerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wanderer";
		const written = this.exportFile(`reliquary-${slug}.json`, text);
		this.toastMsg(written ? "The lantern is copied to a file." : "The file could not be written.");
		this.emit();
		return written;
	}
	exportRecovery(): boolean {
		const target = this.finalizedCheckpoint ?? (this.mode !== "title" ? this.currentSave() : null);
		if (!target) return false;
		const artifact = buildRecoveryExport(target, this.playerName, {
			unsavedSession: Boolean(this.saveSessionOnly || this.saveIssue || !this.progressionSaved),
		});
		if (!artifact) {
			this.toastMsg("The lantern cannot be written as it stands.");
			this.emit();
			return false;
		}
		if (!this.exportFile) {
			this.toastMsg("This browser will not hand out save files.");
			this.emit();
			return false;
		}
		const written = this.exportFile(artifact.filename, artifact.text);
		this.toastMsg(written ? `${artifact.label} exported.` : "The file could not be written.");
		this.emit();
		return written;
	}
	continueSessionOnly(): void {
		if (this.progressionSaved || this.saveSessionOnly) return;
		this.saveSessionOnly = true;
		if (this.finalizedCheckpoint) continueCheckpointSessionOnly(this.finalizedCheckpoint);
		this.saveIssue = null;
		this.emit();
	}
	exportRecoverySave(archived = false, slot: JourneySlotId = this.journeySlot): boolean {
		if (this.mode !== "title") return false;
		let source = this.saveSource;
		if (slot !== this.journeySlot) {
			if (this.readOnlySaveSource) return false;
			try { source = journeySlotStorage(localStorage, slot); } catch { return false; }
		}
		const text = archived ? findArchivedSave(source) : findNewerSave(source);
		return text !== null && (this.exportFile?.(archived ? "reliquary-archived-save.json" : "reliquary-newer-save.json", text) ?? false);
	}
	/** Ask the shell to open a file picker; the chosen text comes back to importGame. */
	requestImport(): void {
		if (this.mode !== "world" || this.menu !== "settings" || this.battle || this.dialog || !this.canWriteSave) return;
		this.importTicket += 1;
		this.emit();
	}
	importGame(text: string, { confirm = false }: { confirm?: boolean } = {}): boolean {
		// A file read can finish after the player leaves Settings. Never let
		// the resulting prompt replace a new scene, battle or other decision.
		if (confirm && (this.mode !== "world" || this.menu !== "settings" || this.dialog ||
			this.namePrompt || this.transition || this.progressionReward || this.evolutionPresentation)) return false;
		if (this.battle) {
			this.toastMsg("Not in the middle of a fight.");
			this.emit();
			return false;
		}
		// Engine-boundary authorization: a tab that lost (or has not yet been
		// granted) the save-writer session must not replace durable slots or
		// apply imported live state, even if a caller skips the UI guard.
		if (!this.canWriteSave) {
			this.toastMsg(this.saveSessionOnly ? "This journey is playing for this session only." : "Another window holds your save. This tab is read-only.");
			this.emit();
			return false;
		}
		const save = parseSave(text);
		if (!save) {
			const message = "That file is not a readable Reliquary record. Nothing was changed.";
			if (confirm) this.toastMsg(message);
			else this.openDialog("The lantern", [message]);
			return false;
		}
		const predecessor = readPrimarySave(this.slotStorage);
		if (!confirm) return this.stageImportedSave(save, predecessor);

		this.menu = null;
		this.openDialog("Import backup", [
			`Replace the current journey in this slot with ${save.playerName}’s record from ${MAPS[save.mapId]!.name}?`,
		], () => {
			this.menuCloseKind = "action";
			this.stageImportedSave(save, predecessor);
		}, null, "Replace journey", undefined, () => {
			this.menu = "settings";
		});
		return true;
	}
	private stageImportedSave(save: GameSave, predecessor: string | null | undefined): boolean {
		const keys = this.saveSceneArt(save);
		const apply = () => this.importPreparedSave(save, predecessor);
		if (!this.art || this.art.isReady(keys)) return apply();
		return this.enterWhenReady(keys, MAPS[save.mapId]!.name, apply, true, sceneEntranceArtKeys(this.savedMap(save)));
	}
	private importPreparedSave(save: GameSave, predecessor: string | null | undefined): boolean {
		const raw = serializeSave(save);
		const offer = pendingNameOffer(save);
		const draft = offer && readNameDraft(offer.beast.uid, this.saveSource);
		const history = this.importWriteHistory;
		if (history.unconfirmed?.next !== raw) history.priorNameDraft = draft;
		const result = this.canWriteSave && raw !== null && predecessor !== undefined
			? writeSerializedSave(raw, this.slotStorage, predecessor, history) : "failed";
		if (result !== "verified" && result !== "already-written") {
			this.openDialog("The lantern", [
				result === "conflict" ? "This slot changed. Reopen the journey before replacing its save." : "This browser could not verify the imported record."
			]);
			this.emit();
			return false;
		}
		this.saveIssue = null;
		this.applySave(save, raw);
		// Keep text another writer typed after this import's first attempt.
		this.restoreNamePrompt(result === "already-written" || draft !== history.priorNameDraft, offer);
		this.prepareEvolutionArtwork();
		this.menu = null;
		this.menuIndex = 0;
		this.hasSave = true;
		this.toastMsg(`The lantern takes up ${save.playerName} — ${MAPS[save.mapId]?.name ?? save.mapId}.`);
		this.replayEndingIfOwed();
		this.emit();
		this.prepareNearby();
		return true;
	}
	setSaveWriteAllowed(allowed: boolean, message?: string): void {
		this.saveWriteAllowed = allowed && !this.readOnlySaveSource;
		if (this.saveWriteAllowed && this.saveIssue === "read-only") this.saveIssue = null;
		if (!allowed && message && !this.saveSessionOnly) this.noteSaveIssue("read-only");
		this.emit();
	}
	get canWriteSave(): boolean {
		return this.saveWriteAllowed && !this.saveSessionOnly;
	}
	persist(): boolean {
		if (this.saveSessionOnly) return false;
		if (this.finalizedCheckpoint) return this.commitSettledSave();
		if (this.battleSession) return false;
		if (!this.saveWriteAllowed) {
			this.noteSaveIssue("read-only");
			return false;
		}
		const raw = serializeSave(this.currentSave());
		const result = raw !== null && this.primaryRaw !== undefined
			? writeSerializedSave(raw, this.slotStorage, this.primaryRaw, this.saveWriteHistory) : "failed";
		const saved = result === "verified" || result === "already-written";
		if (saved) {
			this.primaryRaw = raw;
			this.hasSave = true;
			this.saveIssue = null;
			if (this.pendingLocationDiscoveries.length) {
				this.locationDiscoveries = [...this.locationDiscoveries, ...this.pendingLocationDiscoveries];
				this.pendingLocationDiscoveries = [];
			}
			this.emit();
		} else this.noteSaveIssue(result === "conflict" ? "conflict" : "storage");
		return saved;
	}
	private noteSaveIssue(issue: NonNullable<Snapshot["saveIssue"]>): void {
		if (this.saveIssue === issue) return;
		this.saveIssue = issue;
		this.emit();
	}
	retrySaveWrite(): boolean {
		if ((this.mode !== "world" && this.mode !== "shop") || this.battle || this.dialog || this.namePrompt || this.transition ||
			this.progressionReward || this.evolutionPresentation) return false;
		const saved = this.persist();
		if (saved) this.toastMsg("The lantern is written.");
		return saved;
	}
	private recordChronicle(event: ChronicleEvent): void {
		const previous = this.chronicle;
		this.chronicle = reduceChronicle(previous, event);
		if (!("lineageId" in event) || !event.lineageId || this.chronicle === previous) return;
		const before = getLineageCompanionBonus(previous, event.lineageId);
		const after = getLineageCompanionBonus(this.chronicle, event.lineageId);
		if (before === after) return;
		for (const beast of [...this.party, ...this.box]) {
			if (getRootLineageId(beast.speciesId) !== event.lineageId) continue;
			this.refreshLineageStats(beast);
		}
	}
	private refreshLineageStats(beast: Beast): void {
		const previous = currentStats(beast);
		setLineageStatBonus(beast, getLineageCompanionBonus(this.chronicle, getRootLineageId(beast.speciesId)));
		const next = currentStats(beast);
		if (beast.hp > 0) beast.hp = Math.min(next.hp, beast.hp + (next.hp - previous.hp));
		beast.mp = Math.min(next.mp, beast.mp + (next.mp - previous.mp));
	}
	chooseChronicleTitle(titleId: string | null): void {
		if (this.mode !== "world" || this.menu !== "chronicle" || this.battle) return;
		this.chronicle = selectChronicleTitle(this.chronicle, titleId ?? "Wanderer");
		this.persist();
		this.emit();
	}
	canSharePartyExperience(): boolean {
		return this.party.length > 1 || this.box.length > 0;
	}
	setJourneyPreference(key: "party_exp_share" | "traversal_haste", enabled: boolean): void {
		if (this.mode !== "world" || this.menu !== "settings" || this.battle) return;
		if (key === "party_exp_share" && !this.canSharePartyExperience()) return;
		this.flags[key] = enabled;
		this.persist();
		this.emit();
	}
	private map(mapId = this.mapId, flags = this.flags, worldMinutes = this.worldMinutes): MapDef {
		const night = isNight(worldMinutes);
		const map = withElderhallRevisited(MAPS[mapId]!, night);
		const populated = withBrambleInnAtNight(map, night, flags);
		return withMirefenLanterns(withBriarHabitats(populated, worldMinutes), worldMinutes);
	}
	private savedMap(save: GameSave | null): MapDef {
		return this.map(save?.mapId ?? "home", save?.flags ?? {}, save?.worldMinutes ?? INITIAL_WORLD_MINUTES);
	}
	private saveSceneArt(save: GameSave | null): string[] {
		return sceneAssetKeys(this.savedMap(save), save?.flags ?? {}, save?.party);
	}
	private groundAt(x: number, y: number): string {
		const m = this.map();
		if (y < 0 || x < 0 || y >= m.ground.length || x >= (m.ground[0]?.length ?? 0)) return "#";
		return m.ground[y]![x]!;
	}
	private occupied(x: number, y: number): boolean {
		const current = this.map();
		if (isOccupied(current, this.flags, x, y)) return true;
		if (current.id !== "elderhall" && current.id !== "inn_in") return false;
		// The committed step also advances time. A just-arriving NPC must not
		// make the destination invalid for saving.
		const next = this.map(this.mapId, this.flags, advanceWorldMinutes(this.worldMinutes, FIELD_STEP_MINUTES));
		return next !== current && isOccupied(next, this.flags, x, y);
	}
	private persistBattleCheckpoint(): boolean {
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.battleExp.clear();
		this.battleTurn = 0;
		this.foeEnteredAfterTurn = 0;
		this.battleAffinities.clear();
		this.battleLastHitBy.clear();
		this.battleDefeats = {};
		this.battleNumbers = [];
		this.battleDiscoveryBaseline = { ...this.caught };
		this.battlePendingResearch = emptyPendingResearch();
		this.battleObservationSeq = 0;
		this.battleFleeConfirm = false;
		return this.persist();
	}
	private wantDir(): Dir | null {
		if (this.movementHeld("KeyA") || this.movementHeld("ArrowLeft")) return 1 as Dir;
		if (this.movementHeld("KeyD") || this.movementHeld("ArrowRight")) return 2 as Dir;
		if (this.movementHeld("KeyW") || this.movementHeld("ArrowUp")) return 3 as Dir;
		if (this.movementHeld("KeyS") || this.movementHeld("ArrowDown")) return 0 as Dir;
		return null;
	}
	private lastFieldPaint = -1;
	private loop = (ts: number): void => {
		if (this.lifecycle !== "booted") return;
		const dt = Math.min(.1, this.lastTs ? (ts - this.lastTs) / 1e3 : .016);
		if (this.detail) {
			if (this.mode === "world" && !this.transition && !this.reducedMotion &&
				(typeof document === "undefined" || document.visibilityState !== "hidden")) {
				this.detail.beginFrame(this.lastTs ? ts - this.lastTs : 0);
			} else this.detail.reset();
		}
		this.lastTs = ts;
		if (this.mode !== "title" && this.mode !== "boot") this.playTime += dt;
		if (this.toastT > 0) {
			this.toastT -= dt;
			if (this.toastT <= 0) { this.toast = null; this.emit(); }
		}
		if (this.animWait > 0) {
			this.animWait -= dt;
			if (this.animWait <= 0 && this.animFn) {
				const fn = this.animFn;
				this.animFn = null;
				fn();
			}
		}
		if (this.mode === "battle" && this.battle && this.battlePresentation) {
			this.battlePresentation.setSpeed(this.battleSpeed);
			this.battlePresentation.setReducedMotion(this.reducedMotion);
			this.battlePresentation.setVisible(typeof document === "undefined" || document.visibilityState !== "hidden");
			this.advanceBattlePresentation(dt * 1000);
		} else if (this.mode === "battle" && this.battle?.phase === "anim" && this.battle.animCue) {
			// Legacy private-resolver tests and diagnostics still use the old cue
			// adapter. Production battles always own a presentation controller.
			this.battle.animElapsedMs += dt * 1000 / this.battleDelayFactor();
			const duration = battleAnimDurationMs(this.battle.animCue, this.reducedMotion);
			if (this.battle.animElapsedMs >= duration) {
				this.battle.animCue = null;
				this.battle.animElapsedMs = 0;
				this.battle.phase = "command";
				this.battle.menuIndex = 0;
				this.menuIndex = 0;
				this.emit();
			}
		}
		if (this.mode === "battle") this.battleIdlePhase += dt;
		if (!this.transition && this.mode === "world" && (!this.dialog || this.injected) && !this.menu && !this.namePrompt && !this.progressionReward && !this.evolutionPresentation) this.tickMove(dt);
		const active = this.mode !== "world" || this.moving || !!this.transition || !!this.dialog ||
			(this.npcGesture?.endsAt ?? 0) > ts || !!this.toast || !!this.blockedStep;
		if (!canSkipFieldPaint(ts, this.lastFieldPaint, fieldControls().restFrames, active)) {
			this.draw(dt);
			this.lastFieldPaint = active ? -1 : ts;
		}
		this.raf = requestAnimationFrame(this.loop);
	};
	private tickMove(dt: number): void {
		if (this.moving) {
			this.moveT += dt * 1e3;
			const stride = this.flags.traversal_haste ? getMovementMultiplier(this.chronicle) : 1;
			// Fractional rAF deltas can leave an exact pose or landing boundary
			// a fraction of a nanosecond short. Keep the accumulator unrounded.
			const elapsedMs = Math.round(this.moveT * stride * 1e6) / 1e6;
			const t = Math.min(1, elapsedMs / WALK_MS);
			this.px = this.fromX + (this.toX - this.fromX) * t;
			this.py = this.fromY + (this.toY - this.fromY) * t;
			// Rowan's frames 0 and 2 are identical standing poses. Hold one
			// extension over the middle half of a tile, then alternate at landing.
			this.fieldCycle = fieldStride(t, this.leadFoot);
			this.walkPhase = stridePhase(t, this.leadFoot);
			this.walkFrame = t >= .25 && t < .75 ? this.leadFoot : 0;
			if (t >= 1) {
				this.leadFoot = this.leadFoot === 1 ? 3 : 1;
				this.moving = false;
				this.tx = Math.round(this.toX / TILE);
				this.ty = Math.round(this.toY / TILE);
				this.px = this.tx * TILE;
				this.py = this.ty * TILE;
				this.afterStep();
			}
			return;
		}
		this.fieldCycle = null;
		const d = this.wantDir() ?? this.pendingKeyStep;
		this.pendingKeyStep = null;
		if (d == null) {
			this.blockedStep = null;
			this.walkPhase = 0;
			this.walkFrame = 0;
			this.clearAutoEnterLatch();
			return;
		}
		this.dir = d;
		const nx = this.tx + DIRS[d].x;
		const ny = this.ty + DIRS[d].y;
		const warp = this.map().warps.find((w) => w.x === nx && w.y === ny);
		if (warp) {
			if (!this.flags.starter && (warp.to === "briar_road" || this.mapId === "elderhall" && ny <= 0)) {
				this.openDialog("Gateward", ["The Briar Road is no place without a pact-beast. Speak with Elder Maren."], undefined, { npcId: "guard", sprite: "guard" });
				return;
			}
			this.warp(warp.to, warp.tx, warp.ty, warp.dir ?? d);
			return;
		}
		if (!this.autoEnterLatch) {
			const door = this.doorAhead(nx, ny, d);
			if (door) {
				this.handleInteract(door);
				return;
			}
		}
		if (this.occupied(nx, ny)) {
			this.walkPhase = 0;
			const blocked = `${this.mapId}:${nx}:${ny}`;
			if (this.blockedStep !== blocked) {
				this.blockedStep = blocked;
				this.recordChronicle({ type: "blockedStep", committed: true });
			}
			this.refreshInteraction();
			return;
		}
		this.blockedStep = null;
		this.moving = true;
		this.moveT = 0;
		this.fieldCycle = fieldStride(0, this.leadFoot);
		this.walkPhase = stridePhase(0, this.leadFoot);
		this.walkFrame = 0;
		this.fromX = this.px;
		this.fromY = this.py;
		this.toX = nx * TILE;
		this.toY = ny * TILE;
		this.pactTrail.begin(this.mapId, this.tx, this.ty, nx, ny);
		this.refreshInteraction();
	}
	private clearAutoEnterLatch(): void {
		if (!this.autoEnterLatch) return;
		this.autoEnterLatch = false;
		this.refreshInteraction();
	}
	private afterStep(): void {
		const previousHour = Math.floor(this.worldMinutes / 60);
		this.worldMinutes = advanceWorldMinutes(this.worldMinutes, FIELD_STEP_MINUTES);
		observePactStep(this.party, this.flags, this.map(), this.worldMinutes, this.tx, this.ty);
		if (!this.reducedMotion && this.images.pose_ripples) this.ripples.step(this.map(), this.tx, this.ty, this.lastTs);
		this.recordChronicle({ type: "movement", committed: true, amount: 1 });
		if (Math.floor(this.worldMinutes / 60) !== previousHour) this.emit();
		const here = this.map().warps.find((w) => w.x === this.tx && w.y === this.ty);
		if (here) {
			this.warp(here.to, here.tx, here.ty, here.dir ?? this.dir);
			return;
		}
		const protectedStep = this.quietBell > 0;
		if (protectedStep) this.quietBell -= 1;
		const checkpointDue = ++this.settledSteps >= 8;
		if (checkpointDue) {
			this.settledSteps = 0;
			for (const beast of this.party) if (beast.hp > 0) awardBond(beast, 1);
		}
		const def = elderhallNightEncounterAt(this.mapId, this.tx, this.ty, this.worldMinutes) ?? encounterAt(this.map(), this.tx, this.ty);
		if (def && def.rate > 0 && def.encounters.length && this.party.some((beast) => beast.hp > 0) && !protectedStep && !this.encounterLock) {
			const eligibleStep = this.encounterSteps;
			const wildRandom = this.journeySeed === null ? this.random :
				journeyEncounterRandom({ mode: "seeded", runSeed: this.journeySeed, eligibleStep: eligibleStep >>> 0 });
			if (this.journeySeed !== null) this.encounterSteps = Math.min(Number.MAX_SAFE_INTEGER, eligibleStep + 1);
			const rolled = rollEncounter(def, wildRandom);
			if (rolled) {
				// Keep the roll and its RNG consumption. The first road encounter
				// introduces a young local before the ordinary habitat table resumes.
				const intro = this.flags.briar_introduction && this.mapId === "briar_road";
				const young = def.encounters.some((entry) => entry.species === "gutterrat") ? "gutterrat" : "galeskip";
				this.startWildFrom(intro ? young : rolled.species, intro ? 2 : rolled.level, wildRandom);
			}
		}
		if (checkpointDue && !this.battle && !this.transition) this.persist();
		this.refreshInteraction();
		this.prepareNearby();
	}
	private resetWorldCameraRelief(): void {
		resetWorldCamRelief(this.worldCamRelief);
		this.worldCameraSnap = { x: {}, y: {} };
	}
	/** Building door in front of the player, when walking into it should enter. */
	private doorAhead(nx: number, ny: number, facing: Dir): string | null {
		const obj = pickInteractObject(visibleObjects(this.map().objects, this.flags), nx, ny, facing);
		if (!obj?.autoEnter || !obj.interact || !WARP_TABLE[obj.interact]) return null;
		return obj.interact;
	}
	private warp(to: string, x: number, y: number, dir: Dir, arrived?: () => void): void {
		const map = MAPS[to];
		if (!map) return;
		const departure = to !== this.mapId ? brambleDepartureFlag(this.mapId, this.flags) : undefined;
		const arrivalFlags = departure ? { ...this.flags, [departure]: true } : this.flags;
		const destination = this.map(to, arrivalFlags);
		this.enterWhenReady(sceneAssetKeys(destination, arrivalFlags), map.name, () => {
			this.applyWarp(to, x, y, dir, !arrived);
			arrived?.();
			this.prepareNearby();
		}, !arrived, sceneEntranceArtKeys(destination, nightWashAlpha(this.worldMinutes) > 0));
	}
	private applyWarp(to: string, x: number, y: number, dir: Dir, announce = true, saveDeparture = true): void {
		this.pendingKeyStep = null;
		const previousMapId = this.mapId;
		const changedLocation = previousMapId !== to;
		this.autoEnterLatch = true;
		this.npcGesture = null;
		this.resetWorldCameraRelief();
		this.ripples.clear();
		this.mapId = to;
		this.pactTrail.clear();
		this.blockedStep = null;
		this.tx = x;
		this.ty = y;
		this.px = x * TILE;
		this.py = y * TILE;
		this.dir = dir;
		this.moving = false;
		this.leadFoot = 1;
		this.fieldCycle = null;
		this.walkPhase = 0;
		this.walkFrame = 0;
		if (changedLocation) {
			const departure = brambleDepartureFlag(previousMapId, this.flags);
			if (departure) this.flags[departure] = true;
			if (announce) this.presentLocationArrival(false);
			else this.locationArrival = undefined;
			if (departure && saveDeparture) this.persist();
		}
		sfxPlay.step();
		this.emit();
	}
	private presentLocationArrival(initial: boolean): void {
		const { id, name, region } = MAPS[this.mapId]!;
		const arrival = { sequence: ++this.locationArrivalSequence, mapId: id, name, region, initial };
		this.locationArrival = arrival;
		if (initial) {
			this.initialLocation = id;
			this.locationDiscoveries = [];
			this.pendingLocationDiscoveries = [];
			return;
		}
		const arrivalDiscovery = LOCATION_DISCOVERIES[id];
		if (!arrivalDiscovery || id === this.initialLocation || this.flags[arrivalDiscovery.priorEvidenceFlag]) return;
		const { kind } = arrivalDiscovery;
		const discoveryId = kind === "settlement" || kind === "route" ? "first-visit" : "location";
		if (this.chronicle.counters[`discovery:${id}:${discoveryId}`]) return;
		this.recordChronicle({ type: "discovery", committed: true, locationId: id, discoveryId });
		this.pendingLocationDiscoveries.push({ ...arrival, discoveryKind: kind });
		if (this.canWriteSave) this.persist();
	}
	// ---- UI command surface -------------------------------------------------
	// Overlays drive the game through these methods instead of assigning
	// engine fields directly, so engine invariants (index mirroring, emit
	// discipline) stay inside the engine.

	/** Shared menu index; an open battle mirrors it into the battle state. */
	setMenuIndex(i: number): void {
		this.menuIndex = i;
		if (this.battle) this.battle.menuIndex = i;
	}

	/** Select a world-menu item and confirm it. */
	chooseMenu(i: number): void {
		this.menuIndex = i;
		this.menuConfirm();
	}

	/** Select a battle option (index mirrored) and confirm it. */
	chooseBattle(i: number): void {
		this.setMenuIndex(i);
		this.confirm();
	}

	/** Confirm a root command by identity; unavailable commands are inert. */
	chooseBattleCommand(command: BattleCommand): void {
		if (!this.battle || this.battle.phase !== "command") return;
		const index = battleCommands(this.battle).indexOf(command);
		if (index < 0) return;
		this.chooseBattle(index);
	}

	/** Accept the open Flee question. Generic confirm/cancel always stays safe. */
	confirmBattleFlee(): void {
		if (!this.battle || !this.battleFleeConfirm) return;
		this.battleFleeConfirm = false;
		if (this.battleSession) this.startSessionCommand({ kind: "flee" });
		else this.tryFlee();
		this.emit();
	}

	/** Highlight a battle option without committing to it (emits so the HUD updates). */
	previewBattle(i: number): void {
		this.setMenuIndex(i);
		this.emit();
	}

	/** Highlight a root command by identity without executing it. */
	previewBattleCommand(command: BattleCommand): void {
		if (!this.battle || this.battle.phase !== "command") return;
		const index = battleCommands(this.battle).indexOf(command);
		if (index < 0) return;
		this.setMenuIndex(index);
		this.emit();
	}

	/** Battle-item eligibility, shared with the HUD so it can explain greyed rows. */
	battleItemHasEffect(id: string): boolean {
		const battle = this.battle;
		if (!battle) return false;
		const active = this.party[battle.playerIndex];
		if (!active) return false;
		return this.itemHasEffect(id, active, true);
	}

	/** Presentation-only menu tick for pointer/keyboard selection changes. */
	playMenuCue(): void {
		sfxPlay.menu();
	}

	/** Shop tab switch from the UI. */
	setShopTab(mode: "buy" | "sell"): void {
		this.shopMode = mode;
		this.shopIndex = 0;
		this.emitPublic();
	}

	/** Highlight a shop row without purchasing. */
	previewShopRow(i: number): void {
		this.shopIndex = i;
		this.emitPublic();
	}

	/** Victory epilogue dismissal from the UI. */
	dismissVictory(): void {
		this.mode = "world";
		this.emitPublic();
		this.prepareNearby();
	}

	/**
	 * Claim a pending rename request for a beast. Returns true when the
	 * request targeted this beast (and clears + emits it); false otherwise.
	 */
	takeRenameSelection(uid: string): boolean {
		if (this.selectedUid !== uid) return false;
		this.selectedUid = null;
		this.emitPublic();
		return true;
	}

	canMoveInWorld(): boolean {
		return this.mode === "world" && !this.menu && !this.dialog && !this.battle && !this.namePrompt &&
			!this.transition && !this.progressionReward && !this.evolutionPresentation;
	}
	/** Touch and keyboard may hold the same direction independently. */
	holdKey(code: string, down: boolean): void {
		if (down) {
			if (this.canMoveInWorld() && MOVEMENT_KEYS.has(code)) this.touchMovement.add(code);
		} else if (this.touchMovement.delete(code) && this.wantDir() == null) this.clearAutoEnterLatch();
	}

	/** A queued click belongs to the page whose action was rendered under it. */
	activateDialogueAction = (revision: number, action: "confirm" | "cancel" | "acceptFirstPact" | "reviewStarter"): void => {
		if (!this.dialog || revision !== this.dialogRevision) return;
		if (action === "reviewStarter") {
			const { speciesId, onDone, index, pages } = this.dialog;
			if (!speciesId || !onDone || index < 1 || index !== pages.length - 1) return;
			this.dialogRevision += 1;
			this.dialog.index -= 1;
			sfxPlay.cancel();
			this.emit();
		} else if (action === "acceptFirstPact") {
			if (this.dialog.kind !== "first-pact-confirmation") return;
			unlockAudio();
			this.advanceDialogue(this.dialog);
		} else this[action]();
	};

	private advanceDialogue(dialog: Dialog): void {
		this.dialogRevision += 1;
		sfxPlay.confirm();
		if (dialog.index < dialog.pages.length - 1) dialog.index += 1;
		else {
			this.dialog = null;
			if (this.mode === "dialog") this.mode = "world";
			dialog.onDone?.();
		}
		this.emit();
	}

	confirm = (): void => {
		unlockAudio();
		if (this.mode === "title" || this.transition || this.evolutionPresentation || (this.progressionReward && !this.battle && !this.dialog && !this.namePrompt)) return;
		if (this.dialog) {
			if (this.dialog.kind === "first-pact-confirmation") this.cancel();
			else this.advanceDialogue(this.dialog);
			return;
		}
		if (this.namePrompt) return;
		if (this.battle) {
			this.battleConfirm();
			return;
		}
		if (this.mode === "shop") {
			this.shopConfirm();
			return;
		}
		if (this.menu) {
			this.menuConfirm();
			return;
		}
		// A deliberate confirm can enter a facing door while auto-entry is
		// latched. In-motion and modal input still have no world target.
		if (this.canMoveInWorld() && !this.moving) this.interact();
	};
	cancel = (): void => {
		if (this.evolutionPresentation || (this.progressionReward && !this.battle && !this.dialog && !this.namePrompt)) return;
		if (this.transition) {
			this.cancelSceneTransition();
			return;
		}
		if (this.namePrompt && !this.dialog) {
			this.submitCreatureName(null);
			return;
		}
		if (this.cardAction && this.selectedUid === this.cardAction.uid) {
			this.takeRenameSelection(this.selectedUid);
			return;
		}
		if (this.dialog) {
			const secondary = dialogSecondaryLabel(this.dialog);
			if (!secondary) return;
			this.dialogRevision += 1;
			if (secondary === "Back") this.dialog.index -= 1;
			else {
				const onCancel = this.dialog.onCancel;
				const atLastPage = this.dialog.index === this.dialog.pages.length - 1;
				this.dialog = null;
				if (this.mode === "dialog") this.mode = "world";
				onCancel?.(atLastPage);
			}
			sfxPlay.cancel();
			this.emit();
			return;
		}
		if (this.battle) {
			if (this.battleFleeConfirm) {
				this.battleFleeConfirm = false;
				sfxPlay.cancel();
				this.emit();
				return;
			}
			if (this.battle.phase === "party" && this.party[this.battle.playerIndex]!.hp <= 0) return;
			if (this.battle.phase === "skills" || this.battle.phase === "items" || this.battle.phase === "party" || this.battle.phase === "bind") {
				this.battle.phase = "command";
				this.battle.menuIndex = 0;
				sfxPlay.cancel();
				this.emit();
			}
			return;
		}
		if (this.mode === "shop") {
			this.menuCloseKind = "dismiss";
			this.mode = "world";
			sfxPlay.cancel();
			this.emit();
			return;
		}
		if (this.menu) {
			const origin = this.menu;
			if (this.menu === "root" || this.menu === "stoneHall") {
				this.menuCloseKind = "dismiss";
				this.menu = null;
			}
			else if (this.menu === "learn") this.menu = this.learnOrigin;
			else if (this.cardAction && (this.menu === "party" || this.menu === "storage")) {
				const uid = this.cardAction.uid;
				this.cardAction = null;
				this.menuIndex = this.cardIndexOf(uid);
				sfxPlay.cancel();
				this.emit();
				return;
			} else if (this.menu === "itemTarget") {
				this.returnToPack();
				sfxPlay.cancel();
				this.emit();
				return;
			} else if (origin === "storage") {
				this.menu = "party";
			} else {
				this.menu = "root";
				const row = ROOT_MENU.findIndex((label) =>
					label in ROOT_MENU_SECTIONS && ROOT_MENU_SECTIONS[label as RootMenuDestination] === origin,
				);
				this.menuIndex = Math.max(0, row);
				sfxPlay.cancel();
				this.emit();
				return;
			}
			this.menuIndex = 0;
			sfxPlay.cancel();
			this.emit();
		}
	};
	toggleMenu = (): void => {
		if (this.mode !== "world" || this.dialog || this.battle || this.namePrompt || this.transition || this.progressionReward || this.evolutionPresentation) return;
		if (this.menu) {
			this.menuCloseKind = "toggle";
			this.menu = null;
			this.cardAction = null;
			this.learnMenu = null;
			this.packTarget = null;
		} else this.menu = "root";
		this.menuIndex = 0;
		sfxPlay.menu();
		this.emit();
	};
	emitPublic = (): void => {
		this.emit();
	};
	setLead(uid: string): void {
		if (this.mode !== "world" || (this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog) return;
		const party = moveToLead(this.party, uid);
		if (!party) return;
		this.party = party;
		this.refreshPactArt();
		this.persist();
		this.emit();
	}
	updateCreatureNameDraft(value: string): void {
		if (!this.namePrompt || value.length > 40 || value === this.namePrompt.draft) return;
		this.namePrompt = { ...this.namePrompt, draft: value };
		if (this.canWriteSave) writeNameDraft(this.namePrompt.uid, value, this.slotStorage);
	}
	/** Empty, too long, or unchanged text keeps the creature's current name. */
	submitCreatureName(value: string | null): void {
		const prompt = this.namePrompt;
		if (!prompt) return;
		this.namePrompt = null;
		const beast = this.party.concat(this.box).find((item) => item.uid === prompt.uid);
		const renamed = beast && value != null ? renameCreature(beast, value) : null;
		if (renamed && beast) Object.assign(beast, renamed);
		const nickname = renamed?.nickname ?? beast?.nickname ?? prompt.speciesName;
		const saved = this.settleNameOffer(prompt.kind, prompt.uid);
		if (prompt.kind === "starter") {
			this.openDialog("Rowan", [
      `The grove goes still. ${nickname} steps down from the stone and comes to my side. ${pactGesture(prompt.speciesId)} Our first road together.`,
				"East to Elderhall, north to Briar Road. Listen at the cart. Check Skills and Pack. Weaken a wild beast before casting a sigil.",
			], undefined, isElderhallCandidateBuild() ? { npcId: "rowan", sprite: "player" } : undefined, undefined, prompt.speciesId);
			return;
		}
		if (renamed && saved) this.toastMsg(`${renamed.nickname} it is.`);
		this.replayEndingIfOwed();
		this.emit();
	}
	private settleNameOffer(kind: NamePromptView["kind"], uid: string): boolean {
		delete this.flags[nameOfferFlag(kind, uid)];
		const saved = this.persist();
		if (saved) writeNameDraft(uid, null, this.slotStorage);
		return saved;
	}
	renamePartyCreature(uid: string, value: string): void {
		if (this.mode !== "world" || (this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog) return;
		const original = this.party.concat(this.box).find((beast) => beast.uid === uid);
		const renamed = original && renameCreature(original, value);
		if (!renamed || !original) return;
		Object.assign(original, renamed);
		this.persist();
		this.emit();
	}
	openLearnMenu(uid: string): void {
		if (this.mode !== "world" || (this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog) return;
		const beast = this.party.find((item) => item.uid === uid);
		const head = beast?.pendingSkills?.[0];
		if (!beast || !head) return;
		this.learnOrigin = this.menu;
		this.menu = "learn";
		this.menuIndex = beast.skills.length;
		this.learnMenu = { uid, skill: head };
		this.emit();
	}
	trainCreature(uid: string): void {
		if (this.mode !== "world" || (this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog) return;
		const beast = this.party.find((item) => item.uid === uid);
		if (!beast || beast.hp <= 0 || beast.level >= MAX_LEVEL || this.gold < PRACTICE_COST) return;
		if (this.progressionReward || this.evolutionPresentation) return;
		this.gold -= PRACTICE_COST;
		const reward: BattleReward = { outcome: "training", gold: 0, items: {}, experience: [awardExperience(beast, PRACTICE_LORE)], discoveries: [] };
		this.progressionReward = reward;
		this.retryProgressionSave();
		if (reward.experience[0]!.levels.length) sfxPlay.level();
	}
	private applyTrainingMark(beast: Beast, attribute: keyof Stats, marks = 1): boolean {
		const changesResources = attribute === "hp" || attribute === "mp";
		const before = changesResources ? currentStats(beast) : null;
		if (!recordAttributeTraining(beast, attribute, marks)) return false;
		if (before) {
			const after = currentStats(beast);
			if (beast.hp > 0) beast.hp = Math.min(after.hp, beast.hp + (after.hp - before.hp));
			beast.mp = Math.min(after.mp, beast.mp + (after.mp - before.mp));
		}
		return true;
	}
	private developmentTarget(uid: string): Beast | undefined {
		if (this.mode !== "world" || this.cardAction?.uid !== uid ||
			(this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog ||
			this.namePrompt || this.progressionReward || this.evolutionPresentation) return undefined;
		return this.creatureByUid(uid);
	}
	trainCompanionAttribute(uid: string, attribute: keyof Stats): void {
		const beast = this.developmentTarget(uid);
		if (!beast || beast.hp <= 0 || this.gold < PRACTICE_COST || !this.applyTrainingMark(beast, attribute, TRAINING_MARKS_PER_POINT)) return;
		this.gold -= PRACTICE_COST;
		const saved = this.persist();
		this.toastMsg(`${beast.nickname} gained 1 ${TRAINING_ATTRIBUTES[attribute]}.${saved ? "" : " Save again to keep the training."}`);
		this.emit();
	}
	/** A paid Lodge order settles the cost, points and Chronicle receipt together. */
	trainLodgeCompanionAttribute(uid: string, attribute: keyof Stats, lessons = 1): void {
		if (!this.canWriteSave || this.mode !== "world" || this.mapId !== "home" || this.menu !== "lodge" || this.battle || this.dialog ||
			this.namePrompt || this.progressionReward || this.evolutionPresentation || this.transition) return;
		if (!Number.isSafeInteger(lessons) || lessons <= 0 || lessons > Math.floor(this.gold / PRACTICE_COST)) return;
		const beast = this.party.find((item) => item.uid === uid);
		if (!beast || beast.hp <= 0) return;
		const marks = lessons * TRAINING_MARKS_PER_POINT;
		if (marks > Number.MAX_SAFE_INTEGER - (beast.training?.[attribute] ?? 0)) return;
		const before = { hp: beast.hp, mp: beast.mp, training: beast.training };
		const gold = this.gold;
		const chronicle = this.chronicle;
		if (!this.applyTrainingMark(beast, attribute, marks)) return;
		this.gold -= lessons * PRACTICE_COST;
		this.recordChronicle({ type: "lodgeLesson", committed: true, amount: lessons });
		if (this.persist()) {
			this.toastMsg(`${beast.nickname} gained ${lessons.toLocaleString()} ${TRAINING_ATTRIBUTES[attribute]} at the Lodge.`);
		} else {
			Object.assign(beast, before);
			this.gold = gold;
			this.chronicle = chronicle;
			this.toastMsg("Could not save the lessons. Try the purchase again when storage is available.");
		}
		this.emit();
	}
	ascendOwnedCompanion(uid: string, path: AscensionPath): void {
		const beast = this.developmentTarget(uid);
		if (!beast) return;
		const before = currentStats(beast);
		if (!ascendCompanion(beast, path, Boolean(this.flags.trial))) return;
		const after = currentStats(beast);
		beast.hp = Math.min(after.hp, beast.hp + (after.hp - before.hp));
		beast.mp = Math.min(after.mp, beast.mp + (after.mp - before.mp));
		this.recordChronicle({ type: "ascension", committed: true });
		const saved = this.persist();
		sfxPlay.level();
		this.toastMsg(`${beast.nickname} ascended as a ${ASCENSION_PATHS[path].name}.${saved ? "" : " Save again to keep Ascension."}`);
		this.emit();
	}
	equipSkill(uid: string, skillId: string, slot: number): void {
		if (this.mode !== "world" || this.dialog || this.battle || this.evolutionPresentation || this.progressionReward) return;
		const beast = this.creatureByUid(uid);
		if (!beast || !equipKnownSkill(beast, skillId, slot)) return;
		this.persist();
		this.emit();
	}
	toggleGameSound(): void {
		if (this.mode !== "world" || this.menu !== "settings" || this.dialog) return;
		const muted = !isMuted();
		setMuted(muted);
		setSoundMutedStored(muted);
		this.emit();
	}
	setBattleSpeed(speed: BattleSpeed): void {
		if (!["normal", "fast", "instant"].includes(speed)) return;
		this.battleSpeed = speed;
		try { localStorage.setItem("reliquary.battle-speed", speed); } catch { /* preference still applies in this session */ }
		this.emit();
	}
	skipBattleMotion(): void {
		if (this.mode === "battle") this.battlePresentation?.requestSkip();
	}
	private battleDelayFactor(): number {
		return this.battleSpeed === "fast" ? 0.45 : this.battleSpeed === "instant" ? 0.001 : 1;
	}

	transferBeast(uid: string, destination: "party" | "box"): void {
		if (this.mode !== "world" || this.menu !== "storage" || this.battle || this.dialog) return;
		const result = transferBeast(this.party, this.box, uid, destination);
		if (!result) { this.toastMsg("Keep a capable companion and leave room in your party."); return; }
		this.party = result.party;
		this.box = result.box;
		this.refreshPactArt();
		this.menuIndex = this.cardIndexOf(uid);
		this.persist();
		this.emit();
	}
	private menuLen(): number {
		if (this.mode === "shop") {
			if (this.shopMode === "buy") return SHOP_STOCK.length;
			return Object.keys(this.inventory).filter((id) => (this.inventory[id] ?? 0) > 0).length;
		}
		if (this.menu === "root") return ROOT_MENU.length;
		if (this.menu === "items") return this.usableItems().length;
		if (this.menu === "learn") {
			const beast = this.party.find((item) => item.uid === this.learnMenu?.uid);
			return (beast?.skills.length ?? 0) + 1;
		}
		if (this.menu === "itemTarget") return this.packTarget?.uids.length ?? 0;
		if (this.menu === "party" || this.menu === "storage") {
			if (this.cardAction) return this.cardActions().length;
			return this.menu === "party" ? this.party.length : this.party.length + this.box.length;
		}
		const b = this.battle!;
		if (!b) return 0;
		if (b.phase === "command") return battleCommands(b).length;
		if (b.phase === "skills") return this.battleSkillIds().length;
		if (b.phase === "items") return this.usableItems().length;
		if (b.phase === "bind") return BATTLE_SIGILS.filter((s) => (this.inventory[s] ?? 0) > 0).length;
		if (b.phase === "party") return this.party.length;
		return 0;
	}
	moveMenu(delta: number, max: number): void {
		if (max <= 0) return;
		this.menuIndex = (this.menuIndex + delta + max) % max;
		if (this.battle) this.battle.menuIndex = this.menuIndex;
		if (this.mode === "shop") this.shopIndex = this.menuIndex;
		sfxPlay.menu();
		this.emit();
	}
	private facingInteractionTarget() {
		const map = this.map();
		return selectInteractionTarget(
			map.npcs,
			visibleObjects(map.objects, this.flags),
			this.tx + DIRS[this.dir].x,
			this.ty + DIRS[this.dir].y,
			this.dir,
			this.flags,
		);
	}
	private interact(): void {
		const target = this.facingInteractionTarget();
		if (target?.kind === "npc") {
			const map = this.map();
			const npc = map.npcs.find((candidate) => candidate.id === target.id)!;
			this.recordChronicle({ type: "interaction", committed: true, locationId: map.id, npcId: npc.id });
			const speaker = { npcId: npc.id, sprite: npc.sprite };
			if (npc.characterId === "bramble") this.talkBramble(npc.talk, npc.name, speaker);
			else this.talk(npc.talk, npc.name, speaker);
			return;
		}
		if (target?.kind === "object") this.handleInteract(target.object.interact!);
		else {
			const companion = this.nearbyPactFollower();
			if (companion) this.offerFieldCare(companion.uid);
		}
	}
	private nearbyPactFollower() {
		if (!hasRoadLandmarks(this.mapId) || this.autoEnterLatch || !this.flags.starter) return;
		// An empty pact stone stays silent. Do not substitute petting for
		// an invisible starter or for an already resolved encounter.
		const d = DIRS[this.dir];
		if (pickInteractObject(this.map().objects, this.tx + d.x, this.ty + d.y, this.dir)) return;
		const companion = walkingPartner(this.party, this.flags);
		if (!companion || this.moving) return undefined;
		const point = this.pactTrail.sample({ map: this.map(), flags: this.flags, dir: this.dir,
			tx: this.tx, ty: this.ty, px: this.px, py: this.py, moving: false, tile: TILE });
		return point && Math.abs(Math.round(point.x / TILE) - this.tx) + Math.abs(Math.round(point.y / TILE) - this.ty) === 1
			? companion : undefined;
	}
	private offerFieldCare(uid: string): void {
		const care = shareCamp(this.party, this.flags, uid, "pet");
		if (!care) return;
		if (care.fresh) this.persist();
		const partner = this.party.find(b => b.uid === uid);
		const clue = partner && trailInterest(this.mapId, this.tx, this.ty, this.flags, partner);
		this.openDialog("A quiet moment", [clue ? care.line + " " + clue.line : care.line]);
	}
	/** Convert a deliberate tap on the visible sprite to the same validated
	 * command as the action button. Never hit a stale frame or a hidden actor. */
	partnerActionAt(clientX: number, clientY: number): string | undefined {
		const hit = this.fieldPartner;
		const canvas = this.canvas;
		if (!hit || !canvas || hit.map !== this.mapId || hit.tx !== this.tx || hit.ty !== this.ty) return;
		const box = canvas.getBoundingClientRect();
		if (!box.width || !box.height) return;
		const x = (clientX - box.left) * canvas.width / box.width;
		const y = (clientY - box.top) * canvas.height / box.height;
		if (x < hit.left || x >= hit.left + hit.tile || y < hit.top || y >= hit.top + hit.tile) return;
		const action = this.currentInteraction();
		if (action?.verb === "Pet" && walkingPartner(this.party, this.flags)?.uid === hit.uid) return action.key;
	}
	private currentInteraction(): WorldInteraction | null {
		if (!this.canMoveInWorld() || this.moving || this.autoEnterLatch) return null;
		const target = this.facingInteractionTarget();
		if (!target) {
			const companion = this.nearbyPactFollower();
			return companion ? { key: `${this.mapId}:${this.tx}:${this.ty}:${this.dir}:pact:${companion.uid}`,
				verb: "Pet", label: `Pet ${companion.nickname}` } : null;
		}
		const id = target.kind === "npc" ? target.id : target.object.interact!;
		const key = `${this.mapId}:${this.tx}:${this.ty}:${this.dir}:${target.kind}:${id}`;
		const action = (verb: string, label = verb): WorldInteraction => ({ key, verb, label });
		if (target.kind === "npc") {
			const dialog = NPC_DIALOGS[target.talk];
			return dialog?.kind === "action" && dialog.action === "shop"
				? action("Shop", `Shop with ${target.name}`)
				: action("Speak", `Speak with ${target.name}`);
		}
		const road = roadAction(id, this.flags);
		if (road) return action(road.verb, road.label);
		if (id === "living_stair") return action("Inspect", "Inspect split stone");
		if (id === "enter_cellar") return action("Open", "Open cellar hatch");
		if (id === HOLLOWMERE_LANTERN_ID) return action("Inspect", "Inspect Watch Lamp");
		const warp = WARP_TABLE[id];
		if (warp?.gate && !this.flags[warp.gate.flag]) return action("Inspect", `Inspect ${warp.gate.landmark}`);
		if (warp) return action("Enter", `Enter ${MAPS[warp.to]?.name ?? "building"}`);
		if (SIGN_TEXTS[id]) return action("Read", "Read sign");
		if (CHEST_LOOT[id]) return action("Open", "Open chest");
		const special = SPECIAL_INTERACTIONS[id];
		switch (special?.kind) {
			case "starter": {
				const verb = this.flags.starter ? "Observe" : "Inspect";
				return action(verb, `${verb} ${SPECIES[special.speciesId]?.name ?? "creature"}`);
			}
			case "field-sighting": return action("Observe", "Approach the young Gutterrat");
			case "shrine": return action("Rest", "Rest and heal");
			case "rest": return action("Rest");
			case "books": return action("Read", "Read ledger");
			case "habitat": return action("Observe", `Observe ${SPECIES[briarSite(special.siteId)!.speciesId]!.name}`);
			case "world-switch": return action("Inspect", `Inspect ${special.speaker}`);
			case "affinity-inscription": return action("Read", `Read ${special.speaker}`);
			case "wait-for-night": return action("Inspect", "Inspect Meridian Well");
			case "encounter": return action("Inspect", special.speaker ? `Inspect ${special.speaker}` : "Inspect the pool");
			default: return action("Interact");
		}
	}
	/** Ignore a delayed tap after movement or after another surface took ownership. */
	activateWorldInteraction = (key: string): void => {
		if (this.currentInteraction()?.key !== key) return;
		unlockAudio();
		this.interact();
	};
	private clearEdge(): Snapshot["clearEdge"] {
		if (this.mode !== "world") return;
		// The shell chooses which borders have artwork. Always describe the
		// player's position, even if a different border arrives after a warp.
		return this.ty <= 1 ? "north" : this.ty >= MAPS[this.mapId]!.ground.length - 2 ? "south" : undefined;
	}
	private refreshInteraction(): void {
		const interaction = this.currentInteraction();
		if (interaction?.key !== this.snap.interaction?.key || interaction?.label !== this.snap.interaction?.label ||
			this.clearEdge() !== this.snap.clearEdge) this.emit();
	}
	completeStoneHall(): void {
		if (this.mode !== "world" || this.menu !== "stoneHall" || this.mapId !== "ashenbarrow" || this.flags.hall_lit) return;
		this.flags.hall_lit = true;
		this.recordChronicle({ type: "discovery", committed: true, locationId: this.mapId, discoveryId: "hall_of_wicks" });
		this.persist();
		this.emit();
	}
	private handleInteract(id: string): void {
		if (offerRoadStory(this, id, (x, y) => this.warp(this.mapId, x, y, 0, () => { this.persist(); }), event => this.recordChronicle(event))) return;
		if (id === "living_stair") {
			this.openDialog("Split stone", [
				"A narrow stair opens below the quartz. In the cold air below you can smell woodsmoke. Take the lantern down?"
			], () => {
				this.menu = "stoneHall";
				this.menuIndex = 0;
				this.emit();
			}, null, "Descend");
			return;
		}
		if (id === HOLLOWMERE_LANTERN_ID) {
			this.inspectWatchLamp();
			return;
		}
		const warp = WARP_TABLE[id];
		if (warp) {
			if (warp.gate && !this.flags[warp.gate.flag]) {
				this.openDialog(warp.gate.landmark, [warp.gate.line]);
				return;
			}
			this.warp(warp.to, warp.x, warp.y, 3);
			return;
		}
		const sign = SIGN_TEXTS[id];
		if (sign) {
			this.openFieldNote("sign", sign);
			return;
		}
		const loot = CHEST_LOOT[id];
		if (loot) {
			if (this.flags[id]) {
				this.openFieldNote("chest", "Already looted.");
				return;
			}
			// Leave an unopened chest intact if the full stack will not fit.
			if ((this.inventory[loot.item] ?? 0) > Number.MAX_SAFE_INTEGER - loot.count) {
				this.openFieldNote("chest", "Your pack is full. Make room and try again.");
				return;
			}
			this.flags[id] = true;
			const count = this.give(loot.item, loot.count);
			sfxPlay.treasure();
			this.openFieldNote("chest", `Inside: ${ITEMS[loot.item]?.name ?? loot.item} ×${count}.`,
				{ id, item: loot.item, count, startedAt: this.lastTs });
			this.persist();
			return;
		}
		const special = SPECIAL_INTERACTIONS[id];
		if (special) {
			this.runSpecialInteraction(special);
			return;
		}
	}

	private inspectWatchLamp(): void {
		if (!isNight(this.worldMinutes)) {
			this.openDialog("Watch Lamp", ["The shutter is closed. A line of silver wax marks the hinge."]);
			return;
		}
		const discovery = inspectHollowmereLantern(this.mapId, HOLLOWMERE_LANTERN_ID, Boolean(this.flags.hollowmereLanternFound));
		if (!discovery) {
			this.openDialog("Watch Lamp", ["The wardens' old watch burns again."]);
			return;
		}
		this.flags.hollowmereLanternFound = true;
		this.give(discovery.reward.item, discovery.reward.count);
		this.recordChronicle({ type: "discovery", committed: true, locationId: this.mapId, discoveryId: discovery.id });
		const saved = this.persist();
		this.openDialog(discovery.title, [discovery.rumor, `Received a Relic Sigil and learned Restrain. Look for it under Skills when facing a bindable creature.${saved ? "" : " Save again to keep this discovery."}`]);
	}
	private runSpecialInteraction(special: SpecialInteraction): void {
		if (special.kind === "shrine") {
			this.party.forEach(healFull);
			this.flags.restedThornkeep = this.mapId === "thornkeep";
			const saved = this.persist();
			if (saved) sfxPlay.save();
			const hint = this.flags.restedThornkeep && !this.flags.trial ? " Lose to Cael and you can wake here or in Elderhall." : "";
			this.openDialog("Shrine", [saved ? "The old compact holds. Your beasts are whole. The lantern is written." + hint : "Your beasts are whole, but the lantern could not be written. Keep this window open and retry saving."]);
			return;
		}
		if (special.kind === "rest") {
			this.restAtLodge();
			return;
		}
		if (special.kind === "books") {
			const entry = "Pactwardens do not own beasts. They keep them. The Reliquary is a promise, not a cage.";
			const canOpenLodge = this.mapId === "home" && this.flags.starter;
			this.openDialog("Lodge Ledger", [entry], canOpenLodge ? () => this.openMenuSection("lodge") : undefined,
				null, canOpenLodge ? "Open the lodge ledger" : undefined);
			return;
		}
		if (special.kind === "habitat") {
			this.offerBriarObservation(special.siteId);
			return;
		}
		if (special.kind === "starter") {
			this.chooseStarter(special.speciesId);
			return;
		}
		if (special.kind === "field-sighting") {
			if (!this.flags.starter || this.flags[special.flag]) return;
			if (!this.party.some(b => b.hp > 0)) {
				this.openDialog("Briar Road", ["Your companions need rest. The Gutterrat settles back into the ferns."]);
				return;
			}
			this.openDialog("Briar Road", [...special.lines, special.offerLine], () => {
				// Consume the sighting only when the assets are ready. A failed
				// load or Leave must keep both the animal and its hint.
				this.prepareBattle(this.map().battleBg, [special], () => {
					this.flags[special.flag] = true;
					this.beginWild(makeBeast(special.speciesId, special.level, { random: this.random }));
				});
			}, null, "Engage", undefined, undefined, "field-choice");
			return;
		}
		if (special.kind === "wait-for-night") {
			if (isNight(this.worldMinutes)) {
				this.openDialog("Meridian Well", ["The stars are already reflected in the well."]);
				return;
			}
			this.openDialog("Meridian Well", ["Wait for night at the Meridian Well?"], () => {
				this.worldMinutes = restUntil(this.worldMinutes, "dusk");
				const saved = this.persist();
				this.toastMsg(saved ? "The stars rise over the well." : "The stars rise over the well. Save again to keep the time.");
				this.emit();
			}, null, "Wait for night");
			return;
		}
		if (special.kind === "world-switch") {
			if (this.flags[special.flag] || !this.flags[special.needsFlag]) {
				this.openDialog(special.speaker, [this.flags[special.flag] ? special.doneLine : special.gateLine]);
				return;
			}
			this.openDialog(special.speaker, [special.prompt], () => {
				this.flags[special.flag] = true;
				this.recordChronicle({ type: "discovery", committed: true, locationId: this.mapId, discoveryId: special.flag });
				const saved = this.persist();
				this.openDialog(special.speaker, [special.doneLine, ...(saved ? [] : ["Save again to keep this discovery."])]);
			}, null, special.commitLabel);
			return;
		}
		if (special.kind === "affinity-inscription") {
			if (!this.flags[special.needsFlag]) {
				this.openDialog(special.speaker, [special.gateLine]);
				return;
			}
			let saved = true;
			if (!this.flags[special.flag]) {
				this.flags[special.flag] = true;
				this.researchAffinity(special.affinity);
				this.recordChronicle({ type: "discovery", committed: true, locationId: this.mapId, discoveryId: special.flag });
				saved = this.persist();
			}
			this.openDialog(special.speaker, saved ? special.lines : [...special.lines, "Save again to keep this discovery."]);
			return;
		}
		const definition = FIXED_ENCOUNTERS[special.encounterId];
		const done = definition && !definition.repeatable && this.flags[definition.onceFlag];
		if (done) {
			this.openDialog(special.speaker, special.doneLines);
			return;
		}
		if (special.needsStarter && !this.flags.starter) {
			this.openDialog("", [special.gateLine]);
			return;
		}
		if (special.needsFlag && !this.flags[special.needsFlag]) {
			this.openDialog(special.speaker, [special.gateLine]);
			return;
		}
		if (special.needsNight && !isNight(this.worldMinutes)) {
			this.openDialog(special.speaker, [special.nightLine ?? special.gateLine]);
			return;
		}
		if (definition && !this.hasEncounterGuide(definition)) {
			this.openDialog(special.speaker, [special.gateLine]);
			return;
		}
		const lines = special.lines.length ? special.lines : [];
		this.openDialog(special.speaker, lines.length ? [...lines, special.offerLine] : [special.offerLine], () => {
			if (!this.startEncounter(special.encounterId)) this.openDialog(special.speaker, [special.gateLine]);
		}, null, special.commitLabel);
	}
	restAtLodge(): void {
		if (this.mapId !== "home" || this.mode !== "world" || this.dialog || this.battle) return;
		let caredFor = 0;
		for (const beast of this.party) {
			const stats = currentStats(beast);
			if (beast.hp < stats.hp || beast.mp < stats.mp || beast.status) {
				awardBond(beast, 1);
				caredFor += 1;
			}
			healFull(beast);
		}
		this.worldMinutes = restUntil(this.worldMinutes, "dawn");
		this.menu = null;
		const saved = this.persist();
		sfxPlay.heal();
		const care = caredFor === 1 ? " You tended one companion and grew closer." :
			caredFor > 1 ? ` You tended ${caredFor} companions and grew closer.` : "";
		this.openDialog("Rowan's Cottage", [`You rest until dawn.${care}${saved ? "" : " Save again to keep the changes."}`]);
	}
	private talk(id: string, name: string, npc?: DialogSpeaker): void {
		if (id === "lise" && offerRoadStory(this, "road_lise", undefined, event => this.recordChronicle(event))) return;
		const dialog = NPC_DIALOGS[id];
		if (!dialog) return;
		if (dialog.kind === "action") {
			if (dialog.action === "inn") {
				const until = isNight(this.worldMinutes) ? "dawn" : "dusk";
				const rumor = until === "dusk" ? "If you stay till dusk, find Tallow by the old watch lamp on the east verge." : "Tallow is on watch by the lamp on the east verge.";
				const bramble = this.mapId === "inn_in" && this.flags.bramble_complete
					? until === "dusk" ? " Bramble sits by the hearth after dusk." : " Bramble is by the hearth, if you want a song." : "";
				this.openDialog(name, [`Fifteen crowns for a clean bed and a whole lantern. Rest until ${until}. ${rumor}${bramble}`], () => this.offerInn(until, name, npc), npc, "Rest for 15 crowns");
			} else if (dialog.action === "briar-survey") {
				this.offerBriarSurvey(name, npc);
			} else if (dialog.action === "shop") {
				this.mode = "shop";
				this.merchantId = `${this.mapId}:${npc?.npcId ?? id}`;
				this.shopMode = "buy";
				this.shopIndex = 0;
				sfxPlay.menu();
				this.emit();
			} else {
				if (this.flags.trial) {
					this.openDialog(name, ["You already keep the Thorn Mark. Don't make me bored."], undefined, npc);
					return;
				}
				if (!this.flags.starter) {
					this.openDialog(name, ["Come back with a pact, green lantern."], undefined, npc);
					return;
				}
				const strongest = this.party.reduce((max, beast) => Math.max(max, beast.level), 0);
				this.openDialog(name, wardenPages({ flags: this.flags, strongestLevel: strongest }, id === "cael" ? "square" : "hall", this.party),
					() => this.startWarden(), npc, "Begin the trial");
			}
			return;
		}
		const pages = dialog.pages({ flags: this.flags, strongestLevel: this.party.reduce((max, beast) => Math.max(max, beast.level), 0) });
		if (pages.length) this.openDialog(name, pages, undefined, npc);
	}
	private offerBriarObservation(siteId: string): void {
		const site = briarSite(siteId);
		if (!site) return;
		const available = briarObservation(this.flags, this.mapId, siteId, this.worldMinutes);
		const species = SPECIES[site.speciesId]!;
		this.openDialog(site.name, [site.behavior], available ? () => {
			const observation = briarObservation(this.flags, this.mapId, siteId, this.worldMinutes);
			if (!observation) return;
			this.flags = observation.flags;
			let companion: Beast | undefined;
			if (observation.first) {
				this.seen[species.id] = true;
				this.habitats = recordSpeciesHabitat(this.habitats, species.id, this.map().name);
				this.recordChronicle({ type: "sightings", committed: true, lineageId: getRootLineageId(species.id) });
				this.recordChronicle({ type: "specimenSighted", committed: true, rarity: species.rarity, classification: species.classification });
				this.recordChronicle({ type: "discovery", committed: true, locationId: this.mapId, discoveryId: site.id });
				companion = this.party.find((beast) => beast.hp > 0 && SPECIES[beast.speciesId]?.elements.includes(site.affinity));
				if (companion) awardBond(companion, 2);
			}
			const saved = this.persist();
			const note = observation.survey ? "The survey is one observation closer to completion." : "The Reliquary records the habitat.";
			const bond = companion ? ` ${companion.nickname} moved quietly with you and grew closer.` : "";
			this.openDialog(site.name, [`${note}${bond}${saved ? "" : " Save again to keep the observation."}`]);
		} : undefined, null, available ? "Record observation" : undefined, species.id);
	}
	private offerBriarSurvey(name: string, npc?: DialogSpeaker): void {
		if (!this.flags.starter) {
			this.openDialog(name, ["Walk with a companion before you leave the road. The Binding Grove is west of Elderhall."], undefined, npc);
			return;
		}
		const survey = briarSurvey(this.flags);
		const { crowns, item, count } = BRIAR_SURVEY.reward;
		if (survey.state === "active") {
			this.openDialog(name, survey.missing.map((site) => site.hint), undefined, npc);
			return;
		}
		if (survey.state === "ready") {
			this.openDialog(name, ["Both notes are here. Now I know when to keep the cart wheels away from the seep and roots."], () => {
				const flags = settleBriarSurvey(this.flags);
				if (!flags) return;
				this.flags = flags;
				this.gold = Math.min(Number.MAX_SAFE_INTEGER, this.gold + crowns);
				this.give(item, count);
				this.recordChronicle({ type: "contractComplete", committed: true, contractId: BRIAR_SURVEY.id });
				const saved = this.persist();
				this.openDialog(name, [`Received ${crowns} crowns and a Field Tonic. You can take another survey whenever you return.${saved ? "" : " Save again to keep the reward."}`], undefined, npc);
			}, npc, "Hand in survey");
			return;
		}
		const tips = ["Tall grass can hide a fight. Where the path is clear, you can stand close enough to watch without startling anything.",
			...BRIAR_SITES.map((site) => site.hint),
			`Bring me fresh notes on both sites for ${crowns} crowns and a Field Tonic.`];
		this.openDialog(name, tips, () => {
			const flags = startBriarSurvey(this.flags);
			if (!flags) return;
			this.flags = flags;
			const saved = this.persist();
			this.openDialog(name, [`The survey is in your lodge ledger.${saved ? "" : " Save again to keep it."}`], undefined, npc);
		}, npc, "Accept survey");
	}
	private offerInn(until: "dawn" | "dusk", name = "Innmother Cald", npc?: DialogSpeaker): void {
		if (this.gold < 15) {
			this.openDialog(name, ["Crowns first, kindness second. Come back when the purse is less embarrassed."], undefined, npc);
			return;
		}
		this.gold -= 15;
		this.worldMinutes = restUntil(this.worldMinutes, until);
		this.party.forEach(healFull);
		this.persist();
		sfxPlay.heal();
		this.openDialog(name, [`Sleep comes easily. You wake at ${worldClockLabel(this.worldMinutes)} with your companions rested.`], undefined, npc);
		this.prepareNearby();
	}
	private chooseStarter(id: string): void {
		const sp = SPECIES[id];
		if (!sp) return;
		if (this.flags.starter) {
			this.openDialog(sp.name, [`Your pact is already spoken. ${groveGreeting(id, this.party, this.box, this.flags)} ${sp.description}`], undefined, null, undefined, id);
			return;
		}
		const skills = skillsForLevel(sp, STARTER_PACT_LEVEL).map((id) => {
			const skill = SKILLS[id];
			return skill ? `${skill.name} (${skill.mp} MP)` : id;
		}).join(", ");
		const strikeElement = ELEMENTS[sp.elements[0]!];
		const favored = strikeElement?.strong.length ? new Intl.ListFormat("en").format(strikeElement.strong.map((id) => ELEMENTS[id].name)) : "";
		const matchup = favored ? ` ${strikeElement.name} is strong against ${favored}.` : "";
		this.openDialog(sp.name, [
			sp.description,
			`Starting skills: ${skills}.${matchup} Basic Strike uses ${strikeElement.name}, your primary affinity.`,
			`${sp.name} will leave the Grove with you as your first companion.`,
		], () => {
			this.openDialog(sp.name, ["The other two will stay at their stones."], () => this.bindStarter(id),
				null, "Yes", id, undefined, "first-pact-confirmation");
		}, null, `Bind ${sp.name}`, id);
	}
	private bindStarter(id: string): void {
		if (this.flags.starter) return;
		const sp = SPECIES[id];
		if (!sp) return;
		const beast = makeBeast(id, STARTER_PACT_LEVEL, { nickname: sp.name, random: this.random });
		this.party = [beast];
		this.refreshPactArt();
		this.recordSeenBeast(beast);
		this.recordBoundBeast(beast);
		this.flags.starter = true;
		this.flags[starterPactFlag(id)] = true;
		this.flags[firstPactFlag(beast.uid)] = true;
		this.flags.briar_introduction = true;
		this.give("common_sigil", STARTER_PACT_REWARD.sigils);
		this.gold = Math.min(Number.MAX_SAFE_INTEGER, this.gold + STARTER_PACT_REWARD.crowns);
		sfxPlay.catch();
		this.flags[nameOfferFlag("starter", beast.uid)] = true;
		this.showNamePrompt(beast, "starter");
		this.persist();
	}
	private showNamePrompt(beast: Beast, kind: NamePromptView["kind"], draft = beast.nickname): void {
		this.namePrompt = {
			uid: beast.uid, speciesId: beast.speciesId, speciesName: SPECIES[beast.speciesId]?.name ?? beast.nickname, kind, draft
		};
	}
	private restoreNamePrompt(recoverDraft: boolean, offer = pendingNameOffer(this)): void {
		this.namePrompt = null;
		if (!offer) return;
		const { beast, kind } = offer;
		if (!recoverDraft && this.canWriteSave) writeNameDraft(beast.uid, null, this.slotStorage);
		if (this.progressionReward || this.evolutionPresentation) return;
		this.showNamePrompt(beast, kind, recoverDraft ? readNameDraft(beast.uid, this.saveSource) : undefined);
	}
	private offerCapturedName(uid: string): void {
		const beast = this.party.concat(this.box).find((item) => item.uid === uid);
		if (!beast) return;
		const welcome = this.chronicle.totals.captures === 2 && this.flags.party_exp_share !== false
			? `${beast.nickname} accepts the compact. Give them a name or keep theirs. Reserves earn EXP. Use Party to switch.`
			: `${beast.nickname} accepts the compact. Give them a name or keep theirs.`;
		this.openDialog("", [welcome], () => {
			this.showNamePrompt(beast, "tame");
		}, undefined, "Give a name", undefined, () => this.settleNameOffer("tame", uid), "capture-name");
	}
	private give(id: string, n: number): number {
		const previous = this.inventory[id] ?? 0;
		this.inventory[id] = Math.min(Number.MAX_SAFE_INTEGER, previous + n);
		return this.inventory[id] - previous;
	}
	private playNpcGesture(npc: DialogSpeaker, clip: string): void {
		const profile = NPC_ANIMATIONS[npc.sprite];
		const frames = profile?.clips[clip]?.frames;
		if (!frames) return;
		const duration = frames.reduce((total, frame) => total + frame.durationMs, 0);
		this.npcGesture = { npcId: npc.npcId, clip, startedAt: this.lastTs, endsAt: this.lastTs + duration };
	}
	private completeBrambleBeat(flags: readonly string[] = [], memory?: BrambleMemory): void {
		const unseenMemory = memory && !this.chronicle.counters[`discovery:${memory.mapId}:${memory.id}`];
		const newFlags = flags.filter((flag) => !this.flags[flag]);
		if (!unseenMemory && !newFlags.length) return;
		for (const flag of newFlags) this.flags[flag] = true;
		if (unseenMemory) this.recordChronicle({ type: "discovery", committed: true, locationId: memory.mapId, discoveryId: memory.id });
		this.persist();
	}
	private talkBramble(id: string, name: string, npc: DialogSpeaker): void {
		if (!isBrambleDialogueId(id)) return;
		const story = getBrambleDialogue(id, this.flags);
		this.npcGesture = null;
		const speaker = (expression: BrambleExpression, animation = "talk"): DialogSpeaker => ({
			...npc, portrait: bramblePortraitKey(expression), animation,
		});
		const finish = () => {
			this.completeBrambleBeat(story.onCompleteFlags);
			if (story.afterAnimation) this.playNpcGesture(npc, story.afterAnimation);
		};
		const offer = story.offer;
		const confirm = offer ? () => {
			finish();
			const complete = () => {
				this.completeBrambleBeat(offer.flags, offer.memory);
				if (offer.animation) this.playNpcGesture(npc, offer.animation);
			};
			this.openDialog(name, [...offer.pages], complete, speaker(offer.expression), offer.memory ? "Remember" : "Close");
		} : (story.onCompleteFlags?.some((flag) => !this.flags[flag]) || story.afterAnimation ? finish : undefined);
		this.openDialog(name, [...story.pages], confirm, speaker(story.expression, story.animation), offer?.label, undefined, offer ? (atLastPage) => {
			// Declining on the last page still completes the conversation. A
			// cancellation before hearing the offer leaves story progress alone.
			if (atLastPage) finish();
		} : undefined);
	}
	// Keep the existing input lock, dismissal, screen reader and persistence paths.
	private get readingFieldNote(): boolean {
		return this.dialog?.kind === "sign" || this.dialog?.kind === "chest";
	}
	private openFieldNote(kind: "sign" | "chest", text: string, treasure?: ChestReveal): void {
		this.openDialog(kind === "sign" ? "Sign" : "", [text], undefined, null, undefined, undefined, undefined,
			isElderhallCandidateBuild() ? kind : undefined, treasure);
	}
	openDialog(speaker: string, pages: string[], onDone?: () => void, npc?: DialogSpeaker | null, doneLabel?: string, speciesId?: string, onCancel?: (atLastPage: boolean) => void, kind?: Dialog["kind"], treasure?: ChestReveal): void {
		this.dialogRevision += 1;
		this.dialogueStartedAt = this.lastTs;
		this.dialog = {
			kind, treasure,
			speaker,
			pages,
			index: 0,
			onDone,
			onCancel,
			doneLabel,
			speciesId,
			npcId: npc?.npcId ?? null,
			portraitKey: npc ? npc.portrait ?? resolveNpcPortrait(npc.npcId, npc.sprite) : null,
			animation: npc?.animation ? { clip: npc.animation, startedAt: this.lastTs } : undefined,
		};
		this.emit();
	}
	toastMsg(t: string): void {
		this.toast = t;
		this.toastT = 2.2;
		this.emit();
	}
	private firstParticipantList(idx: number): string[] {
		const uid = this.party[idx]?.uid;
		return uid ? [uid] : [];
	}
	private recordParticipant(b: BattleState, idx: number): void {
		const uid = this.party[idx]?.uid;
		if (!uid) return;
		if (!b.participants) b.participants = [uid];
		else if (!b.participants.includes(uid)) b.participants.push(uid);
	}
	private createBattleSession(input: {
		kind: BattleState["kind"];
		bg: BattleBg;
		encounterId?: string;
		trainerName?: string;
		wildMapName?: string;
		canFlee: boolean;
		canBind: boolean;
		foes: readonly Beast[];
		playerIndex: number;
		introLines: readonly string[];
	}): BattleSession {
		return new BattleSession({
			battleId: `battle-${++this.battleSequence}`,
			kind: input.kind,
			bg: input.bg,
			encounterId: input.encounterId,
			trainerName: input.trainerName,
			wildMapName: input.wildMapName,
			canFlee: input.canFlee,
			canBind: input.canBind,
			party: this.party,
			box: this.box,
			foes: input.foes,
			playerIndex: input.playerIndex,
			inventory: this.inventory,
			gold: this.gold,
			flags: this.flags,
			seen: this.seen,
			caught: this.caught,
			habitats: this.habitats,
			records: this.records,
			milestones: this.milestones,
			chronicle: this.chronicle,
			confirmedResearch: this.combatResearch,
			random: this.random,
			introLines: input.introLines,
			recordInitialSighting: false,
		});
	}
	private beginSessionBattle(session: BattleSession, entrance?: "first" | "repeat"): void {
		this.battleSession = session;
		this.battlePresentation?.dispose();
		this.battlePresentation = new BattlePresentationController({
			onAnnounce: (action) => this.onBattleActionAnnounce(action),
			onImpact: (action) => this.onBattleActionImpact(action),
			onComplete: (next) => this.onBattleBatchComplete(next),
			onLaunchCue: (action) => this.onBattleLaunchCue(action),
			onImpactCue: (action, timing) => this.onBattleImpactCue(action, timing),
			onPulse: (action) => {
				if (this.battle && !this.reducedMotion) this.battle.shake += 1;
				playBattleActionCue(action, "pulse");
			},
			onStopVoices: stopBattleVoices,
		}, { speed: this.battleSpeed, reducedMotion: this.reducedMotion,
			cinematic: isElderhallCandidateBuild() && !this.battlePreview, road: this.mapId === "briar_road", entrance });
		this.syncBattleFromSession();
		if (this.battle) {
			this.battle.phase = "command";
			this.battle.menuIndex = 0;
		}
		this.menuIndex = 0;
		if (entrance && this.battle && !this.reducedMotion && this.battleSpeed === "normal")
			this.battle.phase = "intro";
		this.battlePresentation.start(session.createEntryBatch());
	}
	private syncBattleFromSession(): void {
		const session = this.battleSession;
		const b = this.battle;
		if (!session || !b) return;
		const draft = session.getDraftSnapshot();
		this.party = draft.party;
		this.box = draft.box;
		this.inventory = draft.inventory;
		this.gold = draft.gold;
		b.foes = draft.foes;
		b.playerIndex = draft.playerIndex;
		b.foeIndex = draft.foeIndex;
		b.canBind = draft.canBind;
		b.canFlee = draft.canFlee;
		b.escaped = draft.escaped;
		b.participants = [...draft.participants];
		b.reward = draft.reward ?? undefined;
		if (draft.pendingCaptureNameUid) this.pendingCaptureNameUid = draft.pendingCaptureNameUid;
	}
	private cueForAction(action: ActionResult): BattleAnimCue | null {
		const profileId = action.profileId;
		if (!hasAnimationProfile(profileId)) return null;
		return {
			skillId: profileId,
			attacker: action.actor?.side === "foe" ? "foe" : "player",
			hit: action.result === "hit" || action.result === "support" || action.result === "success",
			element: action.technique?.element,
			bindPulses: action.bindShakes,
			bindSuccess: action.action === "bind" && action.result === "success",
		};
	}
	private onBattleActionAnnounce(action: ActionResult): void {
		if (!this.battleSession?.announceOnce(action.id, action.announce)) return;
		if (isElderhallCandidateBuild() && action.action !== "outcome" && action.action !== "knockout") {
			// Retire the last value before its actor moves to a different shot.
			this.battleNumbers = [];
		}
		if (action.action === "entry") return; // The encounter introduction is already in the HUD history.
		for (const event of action.announce) {
			const message = publicCombatEventMessage(event);
			if (message) this.logBattle(message);
		}
		this.emit();
	}
	private onBattleActionImpact(action: ActionResult): void {
		const session = this.battleSession;
		const b = this.battle;
		if (!b || !session?.presentOnce(action.id, action.after, action.impact, action.observations)) return;
		const { player, foe, reserves, inventory } = action.after;
		const present = (beast: Beast, view: ActorView): Beast => {
			const copy = {
				...beast, hp: view.hp, mp: view.mp, level: view.level, exp: view.exp?.current ?? 0,
				training: view.training, status: view.condition?.id ?? null, statusTurns: view.condition?.turns ?? 0,
			};
			setLineageStatBonus(copy, view.lineageBonus);
			return copy;
		};
		// A newly bound reserve already has an on-stage beast with the same UID.
		this.party = reserves.map(view => present(this.party.find(beast => beast.uid === view.uid)
			?? b.foes.find(beast => beast.uid === view.uid)!, view));
		b.playerIndex = this.party.findIndex(beast => beast.uid === player.uid);
		b.foeIndex = b.foes.findIndex(beast => beast.uid === foe.uid);
		b.foes = b.foes.map(beast => beast.uid === foe.uid ? present(beast, foe) : beast);
		this.inventory = { ...inventory };
		for (const event of action.impact) {
			const message = publicCombatEventMessage(event);
			if (message) this.logBattle(message);
			if (event.kind === "damage" && event.amount > 0) {
				const color = event.element ? ELEMENTS[event.element]?.color ?? "#ffd59a" : "#ffd59a";
				this.pushBattleNumber(event.target.side, `-${event.amount}`, color);
			} else if (event.kind === "healing" && event.amount > 0) {
				this.pushBattleNumber(event.target.side, `+${event.amount}`, "#b8f4a0");
			} else if (event.kind === "ko") {
				this.battleDefeats[event.actor.side] = { uid: event.actor.uid, at: performance.now() };
			} else if (event.kind === "reward") {
				b.reward = event.reward;
				this.gold += event.reward.gold;
			}
		}
		this.emit();
	}
	private onBattleLaunchCue(action: ActionResult): void {
		if (!this.battle) return;
		this.battle.animCue = this.cueForAction(action);
		this.battle.animElapsedMs = 0;
		playBattleActionCue(action, "launch");
	}
	/**
	 * Feed the AGES package preview from the same authoritative batch that
	 * drives the Canvas profiles. Cues are registered together, as they were
	 * when the legacy resolver emitted them during turn resolution, so the
	 * preview's own reaction/faint delays stay anchored to the turn start.
	 * The preview only receives resolved results; it never decides accuracy,
	 * damage or defeat.
	 */
	private previewBatch(batch: Batch): void {
		const preview = this.battlePreview;
		const b = this.battle;
		if (!preview || !b || this.battleSpeed === "instant") return;
		for (const action of batch.actions) {
			if (action.action === "knockout") {
				if (action.actor) {
					preview.faint(action.actor.side === "foe" ? "foe" : "player", action.actor.speciesId);
				}
				continue;
			}
			if (action.action !== "technique" || !action.actor || !action.target) continue;
			if (action.result !== "hit" && action.result !== "miss") continue;
			const skill = action.technique ? SKILLS[action.technique.id] : undefined;
			if (skill && (skill.kind === "heal" || skill.power <= 0)) continue;
			const actorSide = action.actor.side === "foe" ? "foe" : "player";
			const targetSide = action.target.side === "foe" ? "foe" : "player";
			preview.attack(b, {
				skillId: action.technique?.id ?? action.profileId,
				side: actorSide,
				speciesId: action.actor.speciesId,
				hit: action.result === "hit",
				targetSide,
				targetSpeciesId: action.target.speciesId,
				kind: skill?.kind ?? "strike",
				element: action.technique?.element ?? SPECIES[action.actor.speciesId]?.elements[0],
			});
			if (action.result === "hit" && action.impact.some((event) => event.kind === "ko")) {
				preview.faint(targetSide, action.target.speciesId);
			}
		}
	}
	private onBattleImpactCue(action: ActionResult, timing: ScaledActionTiming): void {
		playBattleActionCue(action, "impact");
		if (this.battle && timing.screenShake && !this.reducedMotion && action.impact.some(event => event.kind === "damage" && event.amount > 0)) {
			this.battle.shake = Math.max(this.battle.shake, 1);
		}
	}
	private pushBattleNumber(target: "player" | "foe", value: string, color: string): void {
		const now = performance.now();
		this.battleNumbers = this.battleNumbers.filter((number) => now - number.at < 900).slice(-3);
		this.battleNumbers.push({ target, value, color, at: now });
	}
	private onBattleBatchComplete(next: BatchNext): void {
		const session = this.battleSession;
		const b = this.battle;
		if (!session || !b) return;
		const { phase, history } = session.view();
		session.releaseNextDecisionOrFinalize(next);
		this.syncBattleFromSession();
		b.animCue = null;
		b.animElapsedMs = 0;
		b.shake = 0;
		b.catchStone = null;
		this.battleFleeConfirm = false;
		if (next === "command") {
			b.phase = "command";
			if (phase !== "entry") {
				this.setMenuIndex(0);
				const message = dazeDecisionMessage(history, this.party[b.playerIndex]!);
				if (message) b.log = [message];
			}
		} else if (next === "forced-switch") {
			b.phase = "party";
			// The session only offers a forced switch when a healthy reserve exists.
			b.menuIndex = this.menuIndex = this.party.findIndex(beast => beast.hp > 0);
		} else if (next === "defeat") {
			b.phase = "lose";
		} else {
			this.applySessionSettlement(session);
			this.battleVictoryAt = performance.now();
			b.phase = "win";
		}
		this.emit();
	}
	private rejectMessage(reason: string, command: SessionBattleCommand): string | null {
		if (reason === "no-mana") {
			const active = this.party[this.battle?.playerIndex ?? 0];
			return active ? `${active.nickname} doesn't have enough Mana.` : "Not enough Mana.";
		}
		if (reason === "no-effect") {
			if (command.kind === "item") return "That item would have no effect.";
			if (command.kind === "skill" && SKILLS[command.techniqueId]?.kind === "ward") {
				return "Clear the harmful condition before taking this stance.";
			}
			return "That action would have no effect.";
		}
		if (reason === "unavailable") return "That action is not available.";
		return null;
	}
	private startSessionCommand(command: SessionBattleCommand): boolean {
		const session = this.battleSession;
		const b = this.battle;
		if (!session || !b) return false;
		if (this.battlePresentation?.state().playing) return false;
		this.battlePresentation?.setSpeed(this.battleSpeed);
		this.battlePresentation?.setReducedMotion(this.reducedMotion);
		const result = session.submit({ decision: session.decision(), command });
		if (!result.ok) {
			const message = this.rejectMessage(result.reason, command);
			if (message) this.logBattle(message);
			sfxPlay.fail();
			this.emit();
			return false;
		}
		b.recap = [];
		b.menuIndex = 0;
		this.menuIndex = 0;
		b.phase = command.kind === "bind" ? "catch" : "anim";
		b.catchStone = command.kind === "bind" ? command.sigilId : null;
		b.shake = 0;
		this.previewBatch(result.batch);
		this.battlePresentation?.start(result.batch);
		if (this.battleSpeed === "instant") {
			for (let i = 0; i < 24 && this.battlePresentation?.state().playing; i += 1) {
				this.battlePresentation.advance(1_000_000);
			}
		}
		this.emit();
		return true;
	}
	private advanceBattlePresentation(ms: number): void {
		const presentation = this.battlePresentation;
		if (!presentation) return;
		const before = presentation.state();
		presentation.advance(ms);
		const state = presentation.state();
		if (state.activeAction?.action === "entry" && state.activeTiming?.endMs === 5200 &&
			!this.reducedMotion && this.battleSpeed === "normal") {
			for (const [, sound, pan] of crossed(before.localMs, state.localMs)) playRoadCue(sound, pan);
		}
		if (this.battle && state.activeAction && state.playing) {
			const cue = this.cueForAction(state.activeAction);
			this.battle.animCue = cue;
			this.battle.animElapsedMs = cue ? state.actionProgress * battleAnimDurationMs(cue, this.reducedMotion) : 0;
		}
	}
	private applySessionSettlement(session: BattleSession): void {
		if (this.battleSession !== session) return;
		const outcome = session.buildSettledOutcome();
		if (!outcome.outcomeKind) return;
		this.party = outcome.party;
		this.box = outcome.box;
		this.inventory = outcome.inventory;
		this.gold = outcome.gold;
		this.flags = outcome.flags;
		this.seen = outcome.seen;
		this.caught = outcome.caught;
		this.habitats = outcome.habitats;
		this.records = outcome.records;
		this.milestones = outcome.milestones;
		this.chronicle = outcome.chronicle;
		this.combatResearch = outcome.combatResearch;
		this.pendingCaptureNameUid = outcome.pendingCaptureNameUid;
		this.progressionReward = outcome.reward;
		if (this.battle) {
			this.battle.reward = outcome.reward ?? undefined;
			this.battle.escaped = outcome.outcomeKind === "fled";
			this.battle.wakeApplied = outcome.outcomeKind === "defeat";
		}
		if (outcome.recovery) {
			const { destination } = outcome.recovery;
			this.applyWarp(destination, ...this.wakePoint(destination), false, false);
		}
		if (outcome.unrecordedResearch) {
			const notice = "Research journal full. Earlier entries are safe. Some new observations could not be recorded.";
			this.logBattle(notice);
			this.toastMsg(notice);
		}
		this.finalizedCheckpoint = prepareFinalizedCheckpoint({
			battleId: session.battleId, outcome: outcome.outcomeKind,
			predecessorRaw: this.primaryRaw, nextSave: this.currentSave(),
		});
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.commitSettledSave();
	}
	private commitSettledSave(): boolean {
		const checkpoint = this.finalizedCheckpoint!;
		if (this.saveSessionOnly) continueCheckpointSessionOnly(checkpoint);
		const result = commitFinalizedCheckpoint(checkpoint, { writeAllowed: this.canWriteSave, storage: this.slotStorage, history: this.saveWriteHistory });
		this.progressionSaved = result.ok;
		if (result.ok) {
			this.hasSave = true;
			this.primaryRaw = checkpoint.nextRaw;
			this.saveIssue = null;
		} else if (!this.saveSessionOnly) {
			this.saveIssue = result.state === "conflict" || result.state === "read-only" ? result.state : "storage";
		}
		this.emit();
		return result.ok;
	}
	private prepareBattle(bg: BattleBg, opponents: readonly { speciesId: string; level: number }[], enter: () => void): boolean {
		const ids = [...opponents, ...this.party].map(beast => beast.speciesId);
		if (isElderhallCandidateBuild() && !this.battlePreview) warmBattleRigs(ids);
		const keys = battleAssetKeys(this.map(), bg, ids);
		const optional = isElderhallCandidateBuild() ? [...battleArtKeys(this.mapId, bg, ids), ...landscapeKeys(this.mapId, bg), ...familyKeys("battle", ids)] : [];
		return this.enterWhenReady(keys, "encounter", enter, true, optional);
	}
	private startWildFrom(speciesId: string, level: number, random = this.random): void {
		this.prepareBattle(this.map().battleBg, [{ speciesId, level }], () => this.beginWild(makeBeast(speciesId, level, { random })));
	}
	private beginWild(foe: Beast): void {
		if (this.mapId === "briar_road") delete this.flags.briar_introduction;
		this.resetWorldCameraRelief();
		const { speciesId } = foe;
		let opening = `A wild ${SPECIES[speciesId].name} steps from the ${this.map().battleBg}.`;
		if (this.flags.starter && this.mapId === "briar_road" && this.chronicle.totals.captures <= 1) {
			const wins = this.chronicle.totals.defeats;
			if (wins === 0) opening = `Wild ${SPECIES[speciesId].name}! Try Strike.`;
			else if (wins <= 3) opening = `Wild ${SPECIES[speciesId].name}! Try Bind at ½ HP.`;
		}
		const paletteSeed = this.journeySeed === null ?
			`${this.mapId}:${this.tx}:${this.ty}:${this.chronicle.totals.sightings}` :
			`${this.journeySeed}:${this.encounterSteps}`;
		foe.palette = paletteForEncounter(paletteSeed, speciesId);
		const known = this.seen[speciesId];
		this.recordSeenBeast(foe, this.map().name);
		this.encounterLock = true;
		this.persistBattleCheckpoint();
		sfxPlay.encounter();
		const leadIdx = this.firstAble();
		this.battle = {
			kind: "wild",
			bg: this.map().battleBg,
			playerIndex: leadIdx,
			foes: [foe],
			foeIndex: 0,
			log: [opening],
			recap: [],
			phase: "command",
			menuIndex: 0,
			shake: 0,
			animCue: null,
			animElapsedMs: 0,
			catchStone: null,
			escaped: false,
			canFlee: true,
			canBind: SPECIES[speciesId].collection !== "legend",
			participants: this.firstParticipantList(leadIdx),
		};
		this.battle.history = [...this.battle.log];
		this.addCombatEvent({ kind: "encounter", opponent: this.battleActor(this.battle.foes[0]!, "foe") });
		this.mode = "battle";
		this.menuIndex = 0;
		if (!this.legacyBattleForTests) {
			const session = this.createBattleSession({
				kind: "wild",
				bg: this.battle.bg,
				wildMapName: this.map().name,
				canFlee: true,
				canBind: SPECIES[speciesId].collection !== "legend",
				foes: [foe],
				playerIndex: leadIdx,
				introLines: this.battle.log,
			});
			const directed = isElderhallCandidateBuild() && !this.battlePreview && this.mapId === "briar_road"
				&& speciesId === "gutterrat" && this.party[leadIdx]?.speciesId === "emberkit";
			this.beginSessionBattle(session, directed ? (known ? "repeat" : "first") : undefined);
		}
		this.emit();
	}
	private startWild(): void {
		const pick = pickWeightedEncounter(this.map().encounters, this.random);
		if (!pick) return;
		this.startWildFrom(pick.species, pick.level);
	}
	startEncounter(id: string): boolean {
		if (this.mode !== "world" || this.battle) return false;
		if (!this.party.some((beast) => beast.hp > 0)) return false;
		const def = FIXED_ENCOUNTERS[id];
		if (!def || def.mapId !== this.mapId || !this.hasEncounterGuide(def)) return false;
		if (def.requiresNight && !isNight(this.worldMinutes)) return false;
		if (def.requiredFlags.some((flag) => !this.flags[flag])) return false;
		if (!def.repeatable && this.flags[def.onceFlag]) return false;
		return this.prepareBattle(this.map().battleBg, def.foes, () => this.beginFixed(id, def));
	}
	private hasEncounterGuide(def: (typeof FIXED_ENCOUNTERS)[string]): boolean {
		const allowed = def.guideAffinities;
		return !allowed || this.party.some((beast) =>
			beast.hp > 0 && SPECIES[beast.speciesId]?.elements.some((element) => allowed.includes(element)));
	}
	private beginFixed(id: string, def: (typeof FIXED_ENCOUNTERS)[string]): void {
		const foes = def.foes.map((f) => makeBeast(f.speciesId, f.level, { random: this.random }));
		this.recordSeenBeast(foes[0]!, def.canBind ? this.map().name : undefined);
		this.persistBattleCheckpoint();
		sfxPlay.encounter();
		const trainer = def.trainerName ??
			(id === "goblin_scout" ? "Goblin Scout" : id === "goblin_king" ? "Goblin King" : id === CROWNPOOL_REMATCH.id ? "Echo of the Pool" : undefined);
		const leadIdx = this.firstAble();
		this.battle = {
			kind: "fixed",
			bg: this.map().battleBg,
			playerIndex: leadIdx,
			foes,
			foeIndex: 0,
			trainerName: trainer,
			log: [...def.intro, `${SPECIES[foes[0]!.speciesId].name} ${trainer ? "is sent out" : "answers your call"}.`],
			recap: [],
			phase: "command",
			menuIndex: 0,
			shake: 0,
			animCue: null,
			animElapsedMs: 0,
			catchStone: null,
			escaped: false,
			canFlee: def.canFlee,
			canBind: def.canBind && !(def.uniqueBinding && this.caught[foes[0]!.speciesId]),
			encounterId: id,
			participants: this.firstParticipantList(leadIdx),
		};
		this.battle.history = [...this.battle.log];
		this.addCombatEvent({ kind: "encounter", opponent: this.battleActor(this.battle.foes[0]!, "foe") });
		this.mode = "battle";
		this.menuIndex = 0;
		if (!this.legacyBattleForTests) {
			const session = this.createBattleSession({
				kind: "fixed",
				bg: this.battle.bg,
				encounterId: id,
				trainerName: trainer,
				wildMapName: def.canBind ? this.map().name : undefined,
				canFlee: def.canFlee,
				canBind: this.battle.canBind,
				foes,
				playerIndex: leadIdx,
				introLines: this.battle.log,
			});
			this.beginSessionBattle(session);
		}
		this.emit();
	}
	private startWarden(): void {
		const strongest = this.party.reduce((max, beast) => Math.max(max, beast.level), 0);
		const levels = wardenTeamLevels(strongest);
		const team = WARDEN_TRIAL_TEAM.map(({ speciesId }, i) => ({ speciesId, level: levels[i]! }));
		this.prepareBattle("keep", team, () => this.beginWarden(team.map(({ speciesId, level }) => makeBeast(speciesId, level, { random: this.random }))));
	}
	private beginWarden(foes: Beast[]): void {
		this.recordSeenBeast(foes[0]!);
		this.persistBattleCheckpoint();
		sfxPlay.encounter();
		const leadIdx = this.firstAble();
		this.battle = {
			kind: "trial",
			bg: "keep",
			playerIndex: leadIdx,
			foes,
			foeIndex: 0,
			trainerName: "Warden Cael",
			log: [`Warden Cael sends out ${SPECIES[foes[0]!.speciesId].name}.`],
			recap: [],
			phase: "command",
			menuIndex: 0,
			shake: 0,
			animCue: null,
			animElapsedMs: 0,
			catchStone: null,
			escaped: false,
			canFlee: false,
			canBind: false,
			participants: this.firstParticipantList(leadIdx),
		};
		this.battle.history = [...this.battle.log];
		this.addCombatEvent({ kind: "encounter", opponent: this.battleActor(this.battle.foes[0]!, "foe") });
		this.mode = "battle";
		if (!this.legacyBattleForTests) {
			const session = this.createBattleSession({
				kind: "trial",
				bg: "keep",
				trainerName: "Warden Cael",
				canFlee: false,
				canBind: false,
				foes,
				playerIndex: leadIdx,
				introLines: this.battle.log,
			});
			this.beginSessionBattle(session);
		}
		this.emit();
	}
	private firstAble(): number {
		const i = this.party.findIndex((b) => b.hp > 0);
		return i < 0 ? 0 : i;
	}
	private static readonly BATTLE_RECAP_CAP = 8;
	private static readonly BATTLE_HISTORY_CAP = 512;
	/**
	 * Display the latest battle event AND retain a bounded, ordered recap of
	 * the current turn (S06): the one-line log alone replaces each earlier
	 * event, leaving both actions and outcomes uninspectable.
	 */
	private logBattle(...lines: string[]): void {
		const b = this.battle;
		if (!b) return;
		b.log = lines;
		b.history ??= [];
		b.history.push(...lines.filter(Boolean));
		if (b.history.length > ReliquaryGame.BATTLE_HISTORY_CAP) {
			b.history.splice(0, b.history.length - ReliquaryGame.BATTLE_HISTORY_CAP);
		}
		for (const line of lines) {
			if (line) b.recap = [...b.recap, line].slice(-ReliquaryGame.BATTLE_RECAP_CAP);
		}
	}
	private battleActor(beast: Beast, side: "player" | "foe" = this.party.includes(beast) ? "player" : "foe") {
		return combatant(beast, side, this.battle?.trainerName);
	}
	private addCombatEvent(event: CombatEvent): void {
		if (!this.battle) return;
		const events = this.battle.events ??= [];
		events.push(event);
		if (events.length > ReliquaryGame.BATTLE_HISTORY_CAP) events.shift();
		if (event.kind === "damage" && event.target.side === "foe" && event.amount > 0) {
			this.recordChronicle({ type: "damage", committed: true, amount: event.amount });
		} else if (event.kind === "healing" && event.target.side === "player" && event.amount > 0) {
			this.recordChronicle({ type: "healing", committed: true, amount: event.amount });
		} else if (event.kind === "status" && event.target.side === "player" && event.changed !== "expired" &&
			isAdverseStatus(event.status)) {
			this.recordChronicle({ type: "statusTaken", committed: true, statusId: event.status,
				lineageId: event.source?.side === "foe" ? getRootLineageId(event.source.speciesId) : undefined });
		}
		const message = combatEventMessage(event);
		if (message) this.logBattle(message);
		if (this.battleSpeed === "instant") return;
		const now = performance.now();
		if (event.kind === "defeat") this.battleDefeats[event.actor.side] = { uid: event.actor.uid, at: now };
		if (event.kind === "damage" || event.kind === "healing") {
			const color = event.kind === "healing" ? "#b8f4a0" : event.element ? ELEMENTS[event.element].color : "#ffd59a";
			this.battleNumbers = this.battleNumbers.filter((number) => now - number.at < 900).slice(-3);
			this.battleNumbers.push({
				target: event.target.side, color, at: now,
				value: event.kind === "healing" ? `+${event.amount}` : `−${event.amount}`,
			});
		}
	}
	battleSkillIds(): string[] {
		const b = this.battle;
		return b ? legalSkillIdsForDraft({ party: this.party, flags: this.flags, canBind: b.canBind, playerIndex: b.playerIndex }) : [];
	}
	battleSkillAccuracy(id: string): number | null {
		const active = this.battle ? this.party[this.battle.playerIndex] : null;
		const skill = SKILLS[id];
		if (!active || !skill) return null;
		const bonus = bondAccuracyBonus(active.bond) + skillMasteryAccuracyBonus(active.skillUses?.[id]);
		const foe = this.battle?.foes[this.battle.foeIndex];
		return skillHitChance(skill, active, bonus, foe);
	}
	/** Observed matchup for the selected Strike, including this battle's pending hit. */
	battleStrikeMatchup(): MatchupView {
		if (this.battleSession) return this.battleSession.selectStrikeMatchup();
		const battle = this.battle;
		const active = battle ? this.party[battle.playerIndex] : null;
		const foe = battle?.foes[battle.foeIndex];
		if (!battle || !active || !foe) return { kind: "none" };
		return selectMatchup(this.combatResearch, this.battlePendingResearch, foe, basicStrike(active));
	}
	/** Observed matchup for one legal technique, with no pre-hit target leakage. */
	battleSkillMatchup(id: string): MatchupView {
		if (this.battleSession) return this.battleSession.selectSkillMatchup(id);
		const battle = this.battle;
		const foe = battle?.foes[battle.foeIndex];
		const skill = SKILLS[id];
		if (!battle || !foe || !skill) return { kind: "none" };
		return selectMatchup(this.combatResearch, this.battlePendingResearch, foe, skill);
	}
	/**
	 * Fold this battle's pending observations into the journey record exactly
	 * once. Pending rows never reach storage before a legitimate settlement.
	 */
	private commitBattleResearch(): boolean {
		if (this.battlePendingResearch.matchups.size === 0 && this.battlePendingResearch.reactions.size === 0) return true;
		try {
			const merged = mergeForCheckpoint(this.combatResearch, this.battlePendingResearch);
			this.combatResearch = merged;
			this.chronicle = grantResearchAchievements(this.chronicle, merged);
			this.battlePendingResearch = emptyPendingResearch();
			return true;
		} catch (error) {
			console.error("Combat research settlement failed", error);
			return false;
		}
	}
	battleFoeIntent(): Skill | undefined {
		const b = this.battle;
		if (!b || !["command", "skills", "party", "items", "bind"].includes(b.phase)) return undefined;
		const session = this.battleSession;
		if (session) {
			const intent = session.view().intent;
			return intent ? SKILLS[intent.skillId] : undefined;
		}
		const foe = b.foes[b.foeIndex];
		return foe && foe.hp > 0 ? plannedFoeSkill(foe, this.battleTurn - this.foeEnteredAfterTurn + 1, b.encounterId) : undefined;
	}
	private battleConfirm(): void {
		const b = this.battle!;
		if (!b) return;
		if (this.battlePresentation?.state().activeAction?.action === "entry") {
			const skipOnly = b.phase === "intro";
			this.battlePresentation.requestSkip();
			if (skipOnly) return;
		}
		if (this.battleFleeConfirm) {
			// The question owns input. Generic confirm always takes Stay, even if
			// a stray navigation key moved the dormant command selection.
			this.battleFleeConfirm = false;
			sfxPlay.cancel();
			this.emit();
			return;
		}
		if (b.phase === "intro" || b.phase === "anim") return;
		if (b.phase === "win") {
			this.endBattle(true);
			return;
		}
		if (b.phase === "lose") {
			this.whiteOut();
			return;
		}
		if (b.phase === "command") {
			const cmds = battleCommands(b);
			const c = cmds[b.menuIndex % cmds.length];
			// A new command opens a new turn: the recap shown at the next
			// decision describes exactly the turn about to resolve.
			b.recap = [];
			if (c === "Strike") {
				if (this.battleSession) this.startSessionCommand({ kind: "strike" });
				else this.playerAction({ type: "strike" });
			} else if (c === "Skill") {
				b.phase = "skills";
				b.menuIndex = 0;
				this.menuIndex = 0;
			} else if (c === "Item") {
				b.phase = "items";
				b.menuIndex = 0;
				this.menuIndex = 0;
			} else if (c === "Bind") {
				b.phase = "bind";
				b.menuIndex = 0;
				this.menuIndex = 0;
			} else if (c === "Party") {
				b.phase = "party";
				b.menuIndex = 0;
				this.menuIndex = 0;
			} else if (c === "Flee") {
				this.battleFleeConfirm = true;
				sfxPlay.menu();
				this.emit();
				return;
			}
			if (c !== "Strike") sfxPlay.confirm();
			this.emit();
			return;
		}
		if (b.phase === "skills") {
			const me = this.party[b.playerIndex]!;
			const sid = this.battleSkillIds()[b.menuIndex];
			if (!sid) return;
			const sk = SKILLS[sid];
			if (sk && me.mp < sk.mp) {
				this.logBattle(`${me.nickname} doesn't have enough Mana.`);
				sfxPlay.fail();
				this.emit();
				return;
			}
			if (sk?.kind === "ward" && !canApplyOwnSkillStatus(me, sk)) {
				this.logBattle("Clear the harmful condition before taking this stance.");
				sfxPlay.fail();
				this.emit();
				return;
			}
			if (this.battleSession) this.startSessionCommand({ kind: "skill", techniqueId: sid });
			else this.playerAction({ type: "skill", skill: sid });
			return;
		}
		if (b.phase === "items") {
			const it = this.usableItems()[b.menuIndex];
			if (!it) return;
			if (!this.itemHasEffect(it, this.party[b.playerIndex]!, true)) {
				this.logBattle("That item would have no effect.");
				this.emit();
				return;
			}
			if (this.battleSession) this.startSessionCommand({ kind: "item", itemId: it });
			else this.playerAction({ type: "item", item: it });
			return;
		}
		if (b.phase === "bind") {
			const st = BATTLE_SIGILS.filter((s) => (this.inventory[s] ?? 0) > 0)[b.menuIndex];
			if (!st) return;
			if (this.battleSession) this.startSessionCommand({ kind: "bind", sigilId: st });
			else this.playerAction({ type: "bind", item: st });
			return;
		}
		if (b.phase === "party") {
			const idx = b.menuIndex;
			const target = this.party[idx];
			if (!target || target.hp <= 0 || idx === b.playerIndex) return;
			if (this.battleSession) {
				this.startSessionCommand({ kind: "switch", uid: target.uid });
				return;
			}
			if (this.party[b.playerIndex]!.hp <= 0) {
				b.playerIndex = idx;
				this.recordParticipant(b, idx);
				b.phase = "command";
				b.menuIndex = this.menuIndex = 0;
				this.addCombatEvent({ kind: "switch", actor: this.battleActor(this.party[idx]!, "player") });
				this.emit();
				return;
			}
			this.playerAction({ type: "switch", index: idx });
		}
	}
	usableItems(): string[] {
		// In battle the item route always targets the living active beast, so
		// field-only and revive-kind items (which act on a chosen fainted
		// creature outside battle) would be offered as unusable actions.
		const battleExcluded = (kind: string | undefined): boolean => kind === "sigil" || kind === "key" || (!!this.battle && (kind === "field" || kind === "revive"));
		return Object.keys(this.inventory).filter((id) => (this.inventory[id] ?? 0) > 0 && ITEMS[id] && !battleExcluded(ITEMS[id].kind));
	}
	private tryFlee(): void {
		const b = this.battle!;
		this.battleFleeConfirm = false;
		this.addCombatEvent({ kind: "turn", turn: ++this.battleTurn });
		this.addCombatEvent({ kind: "action", actor: this.battleActor(this.party[b.playerIndex]!, "player"), action: "Flee" });
		const me = currentStats(this.party[b.playerIndex]!);
		const foe = currentStats(b.foes[b.foeIndex]!);
		if (this.party[b.playerIndex]!.status === "bind") {
			this.logBattle("Roots hold fast — no escape.");
			this.afterPlayer();
			if (this.battle && this.battle.log[0] !== "Roots hold fast — no escape.") {
				this.battle.log = ["Roots hold fast — no escape.", ...this.battle.log];
			}
			this.emit();
			return;
		}
		// Mirror the capture cap: extreme speed gaps can never make fleeing
		// certain or impossible.
		const lineageId = getRootLineageId(b.foes[b.foeIndex]!.speciesId);
		const baseChance = Math.min(.95, Math.max(.05, .4 + (me.spd - foe.spd) / 200));
		const chance = Math.min(1, baseChance + getLineageEscapeBonus(this.chronicle, lineageId));
		if (this.random() < chance) {
			this.logBattle("You break from the grass.");
			this.addCombatEvent({ kind: "completed", outcome: "fled" });
			this.recordChronicle({ type: "escapes", committed: true, lineageId });
			b.escaped = true;
			b.phase = "win";
			this.commitBattleResearch();
			this.persist();
			sfxPlay.confirm();
		} else {
			this.logBattle("The beast cuts off the path.");
			this.afterPlayer();
		}
		this.emit();
	}
	private playerAction(act: { type: string; skill?: string; item?: string; index?: number }): void {
		const b = this.battle!;
		this.addCombatEvent({ kind: "turn", turn: ++this.battleTurn });
		let me = this.party[b.playerIndex]!;
		const foe = b.foes[b.foeIndex]!;
		const playerFirst = playerActsFirst(me, foe, this.random) || act.type === "item" || act.type === "switch" ||
			act.type === "bind" || Boolean(me.status !== "bind" && act.skill && SKILLS[act.skill]?.priority);
		let fumbleNotice: string | null = null;
		let strikeAnim: BattleAnimCue | null = null;
		const doPlayer = () => {
			if (me.hp <= 0) return;
			if (act.type === "strike" || act.type === "skill") {
				const name = act.type === "skill" ? SKILLS[act.skill!]?.name ?? act.skill : "Strike";
				if (conditionStopsAction(me, this.random)) {
					const actorName = combatantName(this.battleActor(me, "player"));
					fumbleNotice = me.status === "freeze" ? `${actorName} is frozen and cannot use ${name}.` :
						`${actorName}'s ${name} falters — it cannot find its bearings.`;
					this.logBattle(fumbleNotice);
					return;
				}
			}
			if (act.type === "strike") {
				const cue = this.useSkill(me, foe, false, basicStrike(me), true);
				if (cue && (!strikeAnim || shouldPlayBattleAnim(cue.skillId))) strikeAnim = cue;
			} else if (act.type === "skill") {
				const sk = SKILLS[act.skill!];
				if (!sk) return;
				if (!spendSkillMp(me, sk)) {
					this.logBattle(`${me.nickname} doesn't have enough Mana.`);
					return;
				}
				const cue = this.useSkill(me, foe, false, sk, true);
				if (cue && (!strikeAnim || shouldPlayBattleAnim(cue.skillId))) strikeAnim = cue;
			} else if (act.type === "item") this.useItem(act.item!, me, true);
			else if (act.type === "bind") this.tryCatch(act.item!);
			else if (act.type === "switch") {
				b.playerIndex = act.index!;
				this.recordParticipant(b, act.index!);
				me = this.party[b.playerIndex]!;
				this.addCombatEvent({ kind: "switch", actor: this.battleActor(me, "player") });
				b.animCue = null;
				b.animElapsedMs = 0;
			}
		};
		const doFoe = () => {
			if (foe.hp <= 0 || b.phase === "catch" || b.escaped) return;
			const cue = this.foeTurn(foe, me);
			if (cue && (!strikeAnim || shouldPlayBattleAnim(cue.skillId))) strikeAnim = cue;
		};
		if (playerFirst) {
			doPlayer();
			if (act.type === "bind" || b.phase === "catch") return;
			if (foe.hp > 0) doFoe();
		} else {
			doFoe();
			if (me.hp > 0) doPlayer();
			if (b.phase === "catch") return;
		}
		// Resolve the completed turn before a KO handler changes active beasts.
		// Only survivors tick: burn's minimum-HP rule must not revive the fallen.
		if (me.hp > 0) this.tickStatus(me);
		if (foe.hp > 0) this.tickStatus(foe);
		if (foe.hp <= 0) { this.foeDown(); return; }
		if (me.hp <= 0) { this.playerDown(); return; }
		if (b.phase !== "win" && b.phase !== "lose") {
			if (strikeAnim && this.battleSpeed !== "instant") {
				b.animCue = strikeAnim;
				b.animElapsedMs = 0;
				b.phase = "anim";
			} else {
				b.phase = "command";
				b.menuIndex = 0;
				this.menuIndex = 0;
			}
		}
		if (fumbleNotice && !b.log.includes(fumbleNotice)) b.log = [fumbleNotice, ...b.log];
		this.emit();
	}
	private useSkill(atk: Beast, def: Beast, foeSide: boolean, skill: Skill, logIt: boolean): BattleAnimCue | null {
		const b = this.battle!;
		const animSide: BattleAnimCue["attacker"] = foeSide ? "foe" : "player";
		const maybeAnim = (hit: boolean): BattleAnimCue | null =>
			logIt && (shouldPlayBattleAnim(skill.id) || skill.kind === "strike" || skill.kind === "spell") ? { skillId: skill.id, attacker: animSide, hit } : null;
		// Resolution lives in the pure, headless-tested battle core (issue #34
		// stage 1); this method is presentation: apply events, log, sound, anim.
		const actor = this.battleActor(atk, animSide);
		const targetSide: BattleAnimSide = foeSide ? "player" : "foe";
		const target = this.battleActor(def, atk === def ? animSide : targetSide);
		const hpBefore = atk.hp;
		const previousStatus = def.status;
		const attackerStatus = atk.status;
		const accuracyBonus = foeSide ? 0 : bondAccuracyBonus(atk.bond ?? 0) + skillMasteryAccuracyBonus(atk.skillUses?.[skill.id] ?? 0);
		const affinityPower = foeSide ? 0 : getAffinityProgress(this.chronicle, skill.element).bonus;
		const practicedPower = 1 + bondPowerBonus(atk.bond) + skillMasteryPowerBonus(atk.skillUses?.[skill.id]);
		const damageMultiplier = foeSide ? 1 :
			getLineageDamageMultiplier(this.chronicle, getRootLineageId(def.speciesId)) * practicedPower * (1 + affinityPower) *
			(1 + getLegendaryFeatDamageBonus(this.chronicle)) *
			(skill.kind === "strike" ? ascensionPhysicalMultiplier(atk) : 1);
		const events = resolveSkillUse(atk, def, skill, this.random, {
			accuracyBonus,
			damageMultiplier,
			defenseMultiplier: foeSide ? ascensionDamageTakenMultiplier(def) : 1,
			healMultiplier: foeSide ? 1 : ascensionHealingMultiplier(atk) * practicedPower * (1 + affinityPower),
			statusDuration: (status, nominal) => {
				if (!foeSide) return nominal;
				const learned = getAdverseStatusDuration(this.chronicle, status, getRootLineageId(atk.speciesId));
				return learned === 0 ? 0 : Math.max(0, nominal - (3 - learned));
			},
		});
		const event = events[0]!;
		if (!foeSide) {
			recordSkillUse(atk, skill.id);
			this.recordChronicle({ type: "skillUse", committed: true, skillId: skill.id });
			this.recordChronicle({ type: "affinityUse", committed: true, affinityId: skill.element });
			if (event.kind === "miss") this.recordChronicle({ type: "skillMiss", committed: true });
		}
		applySkillEvents(atk, def, skill, events);
		// Publish research at the same impact as HP/status. Enemy actions never
		// teach the player a technique, and support/miss events yield no rows.
		if (!foeSide) {
			const activeFoe = b.foes[b.foeIndex];
			if (activeFoe) {
				this.battleObservationSeq += 1;
				const actionId = `${this.battleTurn}:${this.battleObservationSeq}:${skill.id}`;
				const observations = candidateFromResolved(
					{ side: "player", defenderFormId: activeFoe.speciesId, skill },
					event,
				);
				this.battlePendingResearch = observeAtImpact(this.battlePendingResearch, actionId, observations);
			}
		}
		this.addCombatEvent({ kind: "action", actor, action: skill.name });
		if (event.kind === "miss") this.addCombatEvent({ kind: "miss", actor });
		else {
			let training: keyof Stats | undefined;
			if (event.kind === "heal") {
				const restored = atk.hp - hpBefore;
				this.addCombatEvent({ kind: "healing", target: actor, amount: restored });
				if (restored > 0) training = "mp";
			}
			if (event.kind === "damage") {
				this.addCombatEvent({ kind: "damage", target, amount: event.amount, element: skill.element });
				if (event.critical) this.addCombatEvent({ kind: "critical", actor });
				if (event.multiplier !== 1) this.addCombatEvent({ kind: "effectiveness", target, multiplier: event.multiplier });
				const restored = atk.hp - hpBefore;
				if (restored > 0) this.addCombatEvent({ kind: "healing", target: actor, amount: restored });
				if (event.amount > 0) {
					training = skill.kind === "strike" ? "atk" : "mag";
					if (!foeSide) this.battleLastHitBy.set(def.uid, atk.uid);
				}
			}
			if (event.reaction) {
				this.addCombatEvent({ kind: "reaction", actor, target: event.consumes === "attacker" ? actor : target, reaction: event.reaction });
				if (!foeSide) this.recordChronicle({ type: "reaction", committed: true, reactionId: event.reaction });
			}
			if (event.status) {
				const self = event.statusSide === "attacker" || (event.kind === "status-only" && event.side === "attacker");
				const previous = self ? attackerStatus : previousStatus;
				this.addCombatEvent({
					kind: "status", target: self ? actor : target, source: actor, status: event.status,
					turns: (self ? atk : def).statusTurns, changed: previous ? "changed" : "applied",
				});
				if (!training) training = self ? (event.status === "ward" ? "def" : "res") : "lck";
			}
			if (event.resistedStatus) this.logBattle(`${def.nickname} resisted ${skill.name}.`);
			if (!foeSide && training) {
				this.applyTrainingMark(atk, training);
				this.battleAffinities.add(skill.element);
			}
		}
		if (event.kind === "damage" && !event.reaction && !event.resistedStatus) {
			const outcome = combatEventMessage({ kind: "damage", target, amount: event.amount });
			const modifier = event.multiplier > 1 ? " Effective." : event.multiplier < 1 ? " Resisted." : "";
			b.log = [`${outcome}${event.critical ? " Critical hit!" : ""}${modifier}`];
		}

		if (this.battlePreview && this.battleSpeed !== "instant" && logIt && skill.kind !== "heal" && skill.power > 0 &&
			(event.kind === "damage" || event.kind === "miss")) {
			this.battlePreview.attack(b, {
				skillId: skill.id, side: animSide, speciesId: atk.speciesId,
				targetSide, targetSpeciesId: def.speciesId,
				kind: skill.kind, element: skill.element, hit: event.kind === "damage",
			});
			if (event.kind === "damage" && def.hp <= 0) {
				this.battlePreview.faint(targetSide, def.speciesId);
			}
		}
		if (event.kind === "miss") sfxPlay.fail();
		else if (event.sfx === "heal") sfxPlay.heal();
		else if (event.sfx === "menu") sfxPlay.menu();
		else if (event.sfx === "crit") sfxPlay.crit();
		else if (event.kind === "damage") sfxPlay.hit();
		if (event.kind === "miss") return maybeAnim(false);
		if (event.kind === "damage") return maybeAnim(true);
		return null;
	}
	private foeTurn(foe: Beast, me: Beast): BattleAnimCue | null {
		if (conditionStopsAction(foe, this.random)) {
			const name = combatantName(this.battleActor(foe, "foe"));
			this.logBattle(foe.status === "freeze" ? `${name} is frozen and cannot act.` : `${name}'s grip fumbles — it cannot find its line.`);
			return null;
		}
		const encounterId = this.battle?.encounterId;
		const best = plannedFoeSkill(foe, this.battleTurn - this.foeEnteredAfterTurn, encounterId) ??
			chooseFoeSkill(foe, me, { encounterId });
		if (best.mp) foe.mp = Math.max(0, foe.mp - best.mp);
		return this.useSkill(foe, best.kind === "heal" || best.kind === "ward" ? foe : me, true, best, true);
	}
	private tickStatus(b: Beast): void {
		if (!b.status) return;
		const status = b.status;
		const before = b.hp;
		tickBeastStatus(b);
		const target = this.battleActor(b);
		if (before !== b.hp) this.addCombatEvent({ kind: "damage", target, amount: before - b.hp });
		if (!b.status) this.addCombatEvent({ kind: "status", target, status, turns: 0, changed: "expired" });
	}
	private recordSeenBeast(beast: Beast, wildMapName?: string, entersBattle = true): void {
		this.seen[beast.speciesId] = true;
		if (entersBattle) this.recordChronicle({ type: "sightings", committed: true, lineageId: getRootLineageId(beast.speciesId) });
		const sp = SPECIES[beast.speciesId];
		if (sp) {
			if (entersBattle) this.recordChronicle({ type: "specimenSighted", committed: true, rarity: sp.rarity, classification: sp.classification });
			const sizeCm = describeMorphology(beast, sp).sizeCm;
			this.records = recordSpeciesEncounter(this.records, beast.speciesId, sizeCm);
		}
		if (wildMapName) {
			this.habitats = recordSpeciesHabitat(this.habitats, beast.speciesId, wildMapName);
		}
	}
	private researchAffinity(affinityId: ElementId): void {
		this.recordChronicle({ type: "affinityResearch", committed: true, affinityId });
	}
	private recordBoundBeast(beast: Beast, evolved = false): void {
		if (!evolved) {
			const lineageId = getRootLineageId(beast.speciesId);
			this.recordChronicle({ type: "captures", committed: true, lineageId });
			this.recordChronicle({ type: "knowledge", committed: true, lineageId });
			const species = SPECIES[beast.speciesId]!;
			this.recordChronicle({ type: "specimenBound", committed: true, rarity: species.rarity, classification: species.classification });
			for (const affinity of species.elements) this.researchAffinity(affinity);
		}
		this.refreshLineageStats(beast);
		this.caught[beast.speciesId] = true;
		this.seen[beast.speciesId] = true;
		const sp = SPECIES[beast.speciesId];
		if (sp) this.records = recordSpeciesBind(this.records, beast, sp);
		this.checkCollectionMilestones();
	}
	private checkCollectionMilestones(): void {
		const boundCount = Object.keys(this.caught).filter((id) => this.caught[id] && SPECIES[id]?.collection !== "legend").length;
		const rewards: { key: string; count: number; item: string; qty: number; gold: number; label: string }[] = [
			{ key: "bound_5", count: 5, item: "thorn_sigil", qty: 1, gold: 40, label: "5 pacts kept — gained 1 Thorn Sigil and 40 crowns!" },
			{ key: "bound_10", count: 10, item: "relic_sigil", qty: 1, gold: 90, label: "10 pacts kept — gained 1 Relic Sigil and 90 crowns!" },
			{ key: "bound_15", count: 15, item: "etherdrop", qty: 2, gold: 140, label: "15 pacts kept — gained 2 Etherdrops and 140 crowns!" },
		];
		for (const r of rewards) {
			if (boundCount >= r.count && !this.milestones[r.key]) {
				this.milestones[r.key] = true;
				this.give(r.item, r.qty);
				this.gold = Math.min(Number.MAX_SAFE_INTEGER, this.gold + r.gold);
				this.toastMsg(r.label);
			}
		}
	}
	private creatureByUid(uid: string): Beast | undefined {
		return this.party.concat(this.box).find((beast) => beast.uid === uid);
	}
	private prepareEvolutionArtwork(): void {
		const step = this.evolutionPresentation;
		if (!step || !this.art) return;
		const ids = step.phase === "accepted" ? [step.creature.speciesId, step.toSpeciesId] : [step.notice.fromSpeciesId, step.notice.toSpeciesId];
		void this.art.prepare(ids.map((id) => "sprite_" + id), AssetPriority.Scene).then(() => this.emit());
	}
	requestEvolution(uid: string): void {
		if (this.mode !== "world" || this.battle || this.dialog || this.namePrompt || this.evolutionPresentation) return;
		const beast = this.creatureByUid(uid);
		const target = beast && evolutionTarget(beast);
		if (!beast || !target) return;
		this.progressionReward = null;
		this.evolutionPresentation = { phase: "accepted", creature: creatureIdentity(beast), toSpeciesId: target.id };
		sfxPlay.awaken();
		this.retryProgressionSave();
		this.prepareEvolutionArtwork();
	}
	commitEvolution(): void {
		const step = this.evolutionPresentation;
		if (step?.phase !== "accepted") return;
		const beast = this.creatureByUid(step.creature.uid);
		const growth = beast && beast.speciesId === step.creature.speciesId ? applyEvolution(beast, step.toSpeciesId) : null;
		if (!beast || !growth) {
			this.evolutionPresentation = null;
			this.retryProgressionSave();
			return;
		}
		const unlockedReliquary = !this.caught[step.toSpeciesId];
		this.evolutionPresentation = { phase: "applied", notice: { ...growth, unlockedReliquary } };
		beast.evolutionHistory = [...(beast.evolutionHistory ?? []), growth.fromSpeciesId];
		this.recordBoundBeast(beast, true);
		this.recordChronicle({ type: "evolve", committed: true, lineageId: getRootLineageId(beast.speciesId) });
		this.retryProgressionSave();
		sfxPlay.evolve();
	}
	dismissEvolutionNotice(): void {
		if (this.evolutionPresentation?.phase !== "applied") return;
		this.evolutionPresentation = null;
		this.retryProgressionSave();
		this.restoreNamePrompt(true);
		this.replayEndingIfOwed();
		this.emit();
	}
	dismissProgressionReward(): void {
		if (this.battle || !this.progressionReward) return;
		this.progressionReward = null;
		this.retryProgressionSave();
		this.restoreNamePrompt(true);
		this.replayEndingIfOwed();
		this.emit();
	}
	retryProgressionSave(): void {
		if (this.finalizedCheckpoint) {
			this.commitSettledSave();
			return;
		}
		if (this.battle && !this.battle.reward) return;
		this.progressionSaved = this.persist();
		this.emit();
	}
	private settleBattleReward(outcome: "victory" | "bound", opponent: Beast, gold: number, items: Record<string, number>): void {
		const b = this.battle!;
		if (b.reward) return;
		const experience: ExperienceAward[] = [];
		if (outcome === "victory") {
			for (const affinityId of this.battleAffinities) this.recordChronicle({ type: "affinityVictory", committed: true, affinityId });
			if (b.participants?.some((uid) => this.flags[firstPactFlag(uid)])) this.recordChronicle({ type: "firstPactVictory", committed: true });
		}
		for (const uid of b.participants ?? []) {
			const beast = this.creatureByUid(uid);
			if (beast && beast.hp > 0) {
				recordCompanionDeed(beast);
				this.applyTrainingMark(beast, outcome === "bound" ? "lck" : "hp");
			}
		}
		for (const [uid, amount] of this.battleExp) {
			const beast = this.creatureByUid(uid);
			if (!beast) continue;
			if (b.participants?.includes(uid)) awardBond(beast, outcome === "bound" ? 2 : 3);
			const reward = awardBattleGrowth(beast, amount, b.kind === "wild");
			experience.push(reward);
			this.addCombatEvent({ kind: "experience", award: reward });
			for (const growth of reward.levels) this.addCombatEvent({ kind: "level", growth });
			for (const skillId of reward.learnedSkills) this.addCombatEvent({ kind: "skill-learned", creature: creatureIdentity(beast), skillId });
			if (reward.evolutionReady) this.addCombatEvent({ kind: "evolution-ready", creature: creatureIdentity(beast) });
		}
		const discoveries = Object.keys(this.caught).filter((id) => this.caught[id] && !this.battleDiscoveryBaseline[id]);
		b.reward = { outcome, opponent: creatureIdentity(opponent), gold, items, experience, discoveries };
		this.progressionReward = b.reward;
		this.addCombatEvent({ kind: "completed", outcome, reward: b.reward });
		this.commitBattleResearch();
		this.retryProgressionSave();
		if (experience.some((award) => award.levels.length)) sfxPlay.level();
	}

	private foeDown(): void {
		const b = this.battle!;
		if (b.reward) return;
		const foe = b.foes[b.foeIndex]!;
		this.addCombatEvent({ kind: "defeat", actor: this.battleActor(foe, "foe") });
		this.records = recordSpeciesDefeat(this.records, foe.speciesId);
		this.recordChronicle({ type: "defeats", committed: true, lineageId: getRootLineageId(foe.speciesId) });
		const species = SPECIES[foe.speciesId]!;
		this.recordChronicle({ type: "specimenDefeated", committed: true, rarity: species.rarity, classification: species.classification });
		const finisherUid = this.battleLastHitBy.get(foe.uid);
		const finisher = finisherUid ? this.creatureByUid(finisherUid) : undefined;
		if (finisher && SPECIES[getRootLineageId(finisher.speciesId)]?.rarity === "common") {
			if (species.rarity === "legendary" || species.rarity === "mythic") {
				this.recordChronicle({ type: "commonLegendaryVictory", committed: true });
			}
			if (species.elements.includes("celestial")) this.recordChronicle({ type: "commonCelestialVictory", committed: true });
		}
		sfxPlay.faint();
		this.distributeBattleExp(foe, "victory");
		const next = b.foes.findIndex((f, i) => i > b.foeIndex && f.hp > 0);
		if (next >= 0) {
			b.foeIndex = next;
			this.foeEnteredAfterTurn = this.battleTurn;
			this.recordSeenBeast(b.foes[next]!);
			this.addCombatEvent({ kind: "switch", actor: this.battleActor(b.foes[next]!, "foe") });
			b.animCue = null;
			b.animElapsedMs = 0;
			b.phase = "command";
			this.emit();
			return;
		}
		const gold = b.kind === "fixed" && b.encounterId
			? FIXED_ENCOUNTERS[b.encounterId]?.rewards.gold ?? 0
			: 8 + foe.level * 3 + (b.kind === "trial" ? 80 : 0);
		const goldBefore = this.gold;
		this.gold = Math.min(Number.MAX_SAFE_INTEGER, this.gold + gold);
		b.phase = "win";
		let items: Record<string, number> = {};
		if (b.kind === "trial") {
			this.flags.trial = true;
			this.flags.ending = true;
			this.recordChronicle({ type: "questComplete", committed: true });
			items = { thorn_sigil: 3, greater_tonic: 2 };
		} else if (b.kind === "fixed" && b.encounterId) {
			const def = FIXED_ENCOUNTERS[b.encounterId];
			if (def) {
				items = { ...def.rewards.items };
				if (!this.flags[def.onceFlag]) {
					this.flags[def.onceFlag] = true;
					this.recordChronicle({ type: "questComplete", committed: true });
					for (const [id, count] of Object.entries(def.firstWinItems ?? {})) items[id] = (items[id] ?? 0) + count;
				}
			}
		}
		const grantedItems: Record<string, number> = {};
		for (const [id, count] of Object.entries(items)) {
			const granted = this.give(id, count);
			if (granted > 0) grantedItems[id] = granted;
		}
		this.settleBattleReward("victory", foe, this.gold - goldBefore, grantedItems);
		this.emit();
	}
	private distributeBattleExp(foe: Beast, outcome: "victory" | "bound"): void {
		const b = this.battle;
		if (!b) return;
		distributeDraftBattleExp({
			party: this.party, box: this.box, caught: this.caught, flags: this.flags,
			playerIndex: b.playerIndex, participants: b.participants ?? [], battleExp: this.battleExp,
		}, foe, outcome);
	}

	private playerDown(): void {
		const b = this.battle!;
		sfxPlay.faint();
		this.addCombatEvent({ kind: "defeat", actor: this.battleActor(this.party[b.playerIndex]!, "player") });
		const next = this.party.findIndex((p) => p.hp > 0);
		if (next >= 0) {
			this.logBattle("Choose another companion.");
			b.phase = "party";
			b.menuIndex = this.menuIndex = next;
			this.emit();
			return;
		}
		this.logBattle("The lantern goes out.");
		this.addCombatEvent({ kind: "completed", outcome: "defeat" });
		b.phase = "lose";
		this.emit();
	}

	battleBindChance(stone: string): number | null {
		const b = this.battle;
		const foe = b?.foes[b.foeIndex];
		const bonus = ITEMS[stone]?.stone;
		return b?.canBind && foe && bonus && (this.inventory[stone] ?? 0) > 0
			? this.captureChanceFor(foe, bonus)
			: null;
	}
	private captureChanceFor(foe: Beast, stoneBonus: number): number {
		const knowledge = getLineageCaptureBonus(this.chronicle, getRootLineageId(foe.speciesId));
		return captureChance(foe, SPECIES[foe.speciesId]!.catchRate, stoneBonus, knowledge);
	}
	private tryCatch(stone: string): void {
		const b = this.battle!;
		if (b.reward || b.phase === "catch") return;
		if (!b.canBind) {
			this.logBattle("You cannot bind this foe.");
			b.phase = "command";
			this.emit();
			return;
		}
		if (ITEMS[stone]?.kind !== "sigil" || (this.inventory[stone] ?? 0) <= 0) return;
		this.inventory[stone] -= 1;
		const foe = b.foes[b.foeIndex]!;
		const chance = this.captureChanceFor(foe, ITEMS[stone]?.stone ?? 1);
		sfxPlay.catch();
		b.catchStone = stone;
		b.phase = "catch";
		b.shake = 0;
		this.emit();
		const shakes = chance > .7 ? 3 : chance > .4 ? 2 : 1;
		const succeed = this.random() < chance;
		this.recordChronicle({ type: "itemUse", committed: true, itemId: stone });
		if (!succeed) this.recordChronicle({ type: "bindingFailure", committed: true, lineageId: getRootLineageId(foe.speciesId) });
		const target = this.battleActor(foe, "foe");
		this.addCombatEvent({ kind: "bind-attempt", target, sigil: ITEMS[stone]!.name });
		if (succeed) {
			this.distributeBattleExp(foe, "bound");
			const goldBefore = this.gold;
			const inventoryBefore = { ...this.inventory };
			const stored = storeCapturedBeast(this.party, this.box, foe);
			this.party = stored.party;
			this.box = stored.box;
			this.pendingCaptureNameUid = foe.uid;
			this.flags[nameOfferFlag("tame", foe.uid)] = true;
			this.recordBoundBeast(foe);
			const fixed = b.encounterId ? FIXED_ENCOUNTERS[b.encounterId] : undefined;
			if (fixed && !this.flags[fixed.onceFlag]) {
				this.flags[fixed.onceFlag] = true;
				this.recordChronicle({ type: "questComplete", committed: true });
				for (const [id, count] of Object.entries(fixed.firstWinItems ?? {})) this.give(id, count);
			}
			healFull(foe);
			const items = Object.fromEntries(Object.entries(this.inventory)
				.map(([id, count]) => [id, count - (inventoryBefore[id] ?? 0)] as const)
				.filter(([, count]) => count > 0));
			this.addCombatEvent({ kind: "bind-result", target, success: true });
			if (!this.battleDiscoveryBaseline[foe.speciesId]) this.addCombatEvent({ kind: "discovery", creature: creatureIdentity(foe) });
			this.settleBattleReward("bound", foe, this.gold - goldBefore, items);
		}
		const finish = (): void => {
			if (this.battle !== b) return;
			b.phase = succeed ? "win" : "command";
			if (succeed) sfxPlay.catch();
			else {
				this.addCombatEvent({ kind: "bind-result", target, success: false });
				const message = b.log[0]!;
				sfxPlay.fail();
				this.afterPlayer();
				b.log = [message, ...b.log.filter((line) => line !== message)];
			}
			this.emit();
		};
		if (this.battleSpeed === "instant") { finish(); return; }
		const step = (n: number): void => {
			if (this.battle !== b) return;
			b.shake = n;
			this.emit();
			if (n < shakes) this.after(.45 * this.battleDelayFactor(), () => step(n + 1));
			else finish();
		};
		this.after(.4 * this.battleDelayFactor(), () => step(1));
	}

	private afterPlayer(): void {
		const b = this.battle!;
		if (!b) return;
		const me = this.party[b.playerIndex]!;
		const foe = b.foes[b.foeIndex]!;
		if (foe.hp > 0 && me.hp > 0) this.foeTurn(foe, me);
		// A failed flee or binding attempt completes its turn after retaliation.
		if (me.hp > 0) this.tickStatus(me);
		if (foe.hp > 0) this.tickStatus(foe);
		if (me.hp <= 0) this.playerDown();
	}
	private itemHasEffect(id: string, target: Beast, inBattle: boolean): boolean {
		const def = ITEMS[id];
		if (!def || (this.inventory[id] ?? 0) <= 0) return false;
		if (def.kind === "field") return !inBattle;
		if (def.kind === "revive") return target.hp <= 0;
		if (target.hp <= 0) return false;
		if (def.kind === "heal") return target.hp < currentStats(target).hp;
		if (def.kind === "ether") return target.mp < currentStats(target).mp;
		if (def.kind === "status") return isAdverseStatus(target.status);
		return false;
	}
	private useItem(id: string, target: Beast, inBattle: boolean): void {
		const def = ITEMS[id];
		if (!def || !this.itemHasEffect(id, target, inBattle)) {
			if (inBattle && this.battle) this.logBattle("That item would have no effect.");
			else this.toastMsg("That item would have no effect.");
			return;
		}
		this.recordChronicle({ type: "itemUse", committed: true, itemId: id });
		if (def.kind === "field") {
			this.inventory[id] -= 1;
			this.quietBell = def.power ?? 80;
			this.toastMsg("The grass stills.");
			return;
		}
		this.inventory[id] -= 1;
		const st = currentStats(target);
		const hpBefore = target.hp;
		const previousStatus = target.status;
		if (def.kind === "heal") {
			healBeast(target, def.restoreFull ? st.hp : def.power ?? 40);
			sfxPlay.heal();
		} else if (def.kind === "ether") {
			target.mp = Math.min(st.mp, target.mp + (def.power ?? 30));
			sfxPlay.heal();
		} else if (def.kind === "status") { target.status = null; target.statusTurns = 0; }
		else if (def.kind === "revive") {
			if (target.hp <= 0) target.hp = Math.floor(st.hp * ((def.power ?? 50) / 100));
		}
		if (this.battle) {
			const actor = this.battleActor(target, "player");
			this.addCombatEvent({ kind: "action", actor, action: def.name });
			if (def.kind === "heal" || def.kind === "revive") this.addCombatEvent({ kind: "healing", target: actor, amount: target.hp - hpBefore });
			if (def.kind === "status" && previousStatus) this.addCombatEvent({ kind: "status", target: actor, status: previousStatus, turns: 0, changed: "expired" });
		}
	}
	private endBattle(victory: boolean): void {
		if (this.finalizedCheckpoint && !this.progressionSaved && !this.saveSessionOnly) return;
		this.finalizedCheckpoint = null;
		const wasTrial = this.battle?.kind === "trial";
		const capturedUid = victory ? this.pendingCaptureNameUid : null;
		this.pendingCaptureNameUid = null;
		this.resetWorldCameraRelief();
		this.battlePresentation?.dispose();
		this.battlePresentation = null;
		this.battleSession = null;
		this.battle = null;
		this.battleStableReserve = null;
		this.battleIdlePhase = 0;
		this.battleFleeConfirm = false;
		this.mode = "world";
		this.encounterLock = false;
		if (capturedUid) this.flags[nameOfferFlag("tame", capturedUid)] = true;
		this.progressionReward = null;
		if (wasTrial && victory && this.flags.trial) this.flags.ending = true;
		this.retryProgressionSave();
		if (wasTrial && victory) this.replayEndingIfOwed();
		if (capturedUid && this.mode === "world" && !this.dialog) this.offerCapturedName(capturedUid);
		this.prepareNearby();
		this.emit();
	}
	/**
	 * The victory epilogue is delivery, not rewards: foeDown granted the Thorn
	 * Mark and crowns exactly once before the flag, so re-presenting this
	 * dialog after a cancel/reload never pays out twice.
	 */
	private presentEnding(): void {
		this.openDialog("Warden Cael", [
			"Enough. You keep the compact.",
			"Take the Thorn Mark. The Hollow Crown still sits in rumor, west of the ash. In southern Ashenbarrow, follow the west grate to Sela’s bridge.",
			"Come back when you have more names in the Reliquary. I'll still be here. Unfortunately."
		], () => {
			this.flags.ending_seen = true;
			this.mode = "victory";
			this.persist();
			this.emit();
		}, { npcId: "cael", sprite: "warden" });
	}
	/** A skipped epilogue (cancel/reload mid-dialog) is owed on the next load. */
	private replayEndingIfOwed(): void {
		if (this.flags.ending && !this.flags.ending_seen && !this.battle && !this.dialog && !this.namePrompt && !this.progressionReward && !this.evolutionPresentation) this.presentEnding();
	}

	defeatRecovery() {
		return computeDefeatRecovery(this.gold);
	}

	canWakeAtShrine(): boolean {
		const b = this.battle;
		return b?.phase === "lose" && b.kind === "trial" && !b.wakeApplied && !!this.flags.restedThornkeep;
	}

	wakeAtShrine(): void {
		if (this.canWakeAtShrine() && !this.transition) this.whiteOut(true);
	}

	private wakePoint(destination: "elderhall" | "thornkeep"): [number, number, Dir] {
		return destination === "thornkeep" ? [8, 9, 3] : [12, 14, 0];
	}

	private whiteOut(atShrine = false): void {
		const session = this.battleSession;
		if (this.battle?.wakeApplied) {
			if (this.progressionSaved || this.saveSessionOnly) this.finishWake();
			return;
		}
		const recovery = computeDefeatRecovery(this.gold, atShrine ? "thornkeep" : "elderhall");
		if (session) {
			const map = this.map(recovery.destination);
			this.enterWhenReady(sceneAssetKeys(map, this.flags), map.name, () => {
				if (this.battleSession !== session) return;
				session.applyDefeatWake(atShrine);
				this.applySessionSettlement(session);
				if (this.progressionSaved || this.saveSessionOnly) this.finishWake();
			}, false, sceneEntranceArtKeys(map));
			return;
		}
		this.pendingCaptureNameUid = null;
		this.recordChronicle({ type: "battleLost", committed: true });
		this.party.forEach(healFull);
		this.gold = recovery.goldAfter;
		this.battle = null;
		this.battleStableReserve = null;
		this.battleIdlePhase = 0;
		this.battleFleeConfirm = false;
		this.mode = "world";
		this.encounterLock = false;
		this.warp(recovery.destination, ...this.wakePoint(recovery.destination), () => {
			this.openDialog("", [`You wake in ${recovery.name}. The lantern is dim, but it is still yours.`]);
			this.commitBattleResearch();
			this.persist();
		});
	}
	private finishWake(): void {
		this.finalizedCheckpoint = null;
		this.battle = null;
		this.battleStableReserve = null;
		this.battleIdlePhase = 0;
		this.battleFleeConfirm = false;
		this.mode = "world";
		this.encounterLock = false;
		this.openDialog("", [`You wake in ${this.map().name}. The lantern is dim, but it is still yours.`]);
		this.prepareNearby();
	}
	private after(sec: number, fn: () => void): void {
		this.animWait = sec;
		this.animFn = fn;
	}
	shopQuote(itemId: string, side = this.shopMode) {
		const item = ITEMS[itemId];
		if (!item) return null;
		return quoteTrade(item, side, getMerchantPriceMultiplier(this.chronicle, this.merchantId, itemId, side));
	}
	shopConfirm(): void {
		if (this.shopMode === "buy") {
			const id = SHOP_STOCK[this.shopIndex];
			if (!id) return;
			const it = ITEMS[id]!;
			const result = purchaseItem(this.gold, this.inventory, it, SHOP_STOCK, this.shopQuote(id, "buy")!);
			if (!result.ok) {
				this.toastMsg("Not enough crowns.");
				sfxPlay.fail();
			} else {
				this.gold = result.gold;
				this.inventory = result.inventory;
				this.recordChronicle({ type: "purchase", committed: true, merchantId: this.merchantId, itemId: id });
				sfxPlay.confirm();
				// Checkpoint policy: a completed purchase is an important
				// transaction. Persist it now, through the writer authorization,
				// instead of waiting for the step-cadence checkpoint.
				const saved = this.persist();
				if (saved) this.toastMsg(`Bought ${it.name}. The lantern is written.`);
				else this.toastMsg(`Bought ${it.name}, but the lantern could not be written. Keep this window open and retry Save.`);
			}
		} else {
			const id = Object.keys(this.inventory).filter((id) => (this.inventory[id] ?? 0) > 0 && ITEMS[id])[this.shopIndex];
			if (!id) return;
			const it = ITEMS[id]!;
			const result = sellItem(this.gold, this.inventory, it, this.shopQuote(id, "sell")!);
			if (!result.ok) return;
			this.gold = result.gold;
			this.inventory = result.inventory;
			this.recordChronicle({ type: "sale", committed: true, merchantId: this.merchantId, itemId: id });
			// Keep the selection on a real row after the list shrinks; selling
			// the last owned item lands the selection back on the first row.
			const remaining = Object.keys(this.inventory).filter((k) => (this.inventory[k] ?? 0) > 0 && ITEMS[k]).length;
			this.shopIndex = remaining === 0 ? 0 : Math.min(this.shopIndex, remaining - 1);
			sfxPlay.confirm();
			// Same checkpoint policy as buying: the sale is durable immediately.
			const saved = this.persist();
			if (saved) this.toastMsg(`Sold ${it.name}. The lantern is written.`);
			else this.toastMsg(`Sold ${it.name}, but the lantern could not be written. Keep this window open and retry Save.`);
		}
		this.emit();
	}
	cardIndexOf(uid: string): number {
		if (this.menu === "party") return Math.max(0, this.party.findIndex((beast) => beast.uid === uid));
		return Math.max(0, this.party.concat(this.box).findIndex((beast) => beast.uid === uid));
	}
	private cardActions(): string[] {
		const uid = this.cardAction?.uid;
		if (!uid) return [];
		const partyIndex = this.party.findIndex((beast) => beast.uid === uid);
		const beast = partyIndex >= 0 ? this.party[partyIndex]! : this.box.find((item) => item.uid === uid);
		if (!beast) return [];
		const actions: string[] = [];
		if (this.menu === "storage" && partyIndex >= 0) {
			if (beast.hp > 0 && beast.level < MAX_LEVEL && this.gold >= PRACTICE_COST) actions.push("practice");
			if (beast.pendingSkills?.length) actions.push("learn");
		}
		if (this.menu === "party" && partyIndex >= 0) {
			if (partyIndex > 0 && beast.hp > 0) actions.push("lead");
			if (beast.hp > 0 && beast.level < MAX_LEVEL && this.gold >= PRACTICE_COST) actions.push("practice");
			if (beast.pendingSkills?.length) actions.push("learn");
		}
		if (this.menu === "storage") {
			if (partyIndex >= 0) actions.push("store");
			else if (this.party.length < 4) actions.push("in");
		}
		actions.push("rename");
		return actions;
	}
	openCardMenu(uid: string): void {
		if (this.mode !== "world" || (this.menu !== "party" && this.menu !== "storage") || this.battle || this.dialog) return;
		if (!this.party.concat(this.box).some((item) => item.uid === uid)) return;
		this.cardAction = { uid };
		this.menuIndex = 0;
		sfxPlay.menu();
		this.emit();
	}
	openMenuSection(section: "party" | "storage" | "reliquary" | "items" | "chronicle" | "lodge", cardUid?: string | null): void {
		if (this.mode !== "world" || this.battle || this.dialog || this.namePrompt) return;
		this.menu = section;
		this.cardAction = cardUid ? { uid: cardUid } : null;
		this.menuIndex = cardUid ? 0 : (cardUid === null ? 0 : this.menuIndex);
		sfxPlay.menu();
		this.emit();
	}
	requestRename(uid: string): void {
		this.selectedUid = uid;
		this.emit();
	}
	menuConfirm(): void {
		if (this.menu === "root") {
			const c = ROOT_MENU[this.menuIndex];
			if (!c) return;
			if (c in ROOT_MENU_SECTIONS) this.menu = ROOT_MENU_SECTIONS[c as RootMenuDestination];
			else if (c === "Save") {
				if (this.persist()) {
					sfxPlay.save();
					this.toastMsg("The lantern is written.");
				}
				this.menuCloseKind = "action";
				this.menu = null;
			} else if (c === "Close") {
				this.menuCloseKind = "dismiss";
				this.menu = null;
			}
			this.menuIndex = 0;
			this.emit();
			return;
		}
		if (this.menu === "party" || this.menu === "storage") {
			if (!this.cardAction) {
				const beast = this.menu === "party"
					? this.party[this.menuIndex]
					: this.party.concat(this.box)[this.menuIndex];
				if (!beast) return;
				this.cardAction = { uid: beast.uid };
				this.menuIndex = 0;
				sfxPlay.menu();
				this.emit();
				return;
			}
			const actions = this.cardActions();
			const action = actions[this.menuIndex] ?? "";
			const uid = this.cardAction.uid;
			if (!action) {
				this.cardAction = null;
				this.menuIndex = this.cardIndexOf(uid);
				this.emit();
				return;
			}
			if (action === "learn") {
				this.cardAction = null;
				this.openLearnMenu(uid);
				return;
			}
			if (action === "rename") {
				this.requestRename(uid);
				return;
			}
			if (action === "lead") this.setLead(uid);
			else if (action === "practice") this.trainCreature(uid);
			else if (action === "store") this.transferBeast(uid, "box");
			else if (action === "in") this.transferBeast(uid, "party");
			else this.cardAction = null;
			this.menuIndex = this.cardIndexOf(uid);
			this.cardAction = null;
			this.emit();
			return;
		}
		if (this.menu === "learn") {
			const beast = this.party.find((item) => item.uid === this.learnMenu?.uid);
			const queue = beast?.pendingSkills ?? [];
			const skill = queue[0];
			if (!beast || !skill || skill !== this.learnMenu!.skill) {
				this.learnMenu = null;
				this.menu = this.learnOrigin;
				this.emit();
				return;
			}
			const learned = SKILLS[skill];
			if (this.menuIndex < beast.skills.length) {
				equipKnownSkill(beast, skill, this.menuIndex);
				this.toastMsg(`${beast.nickname} equipped ${learned?.name ?? skill}.`);
			} else {
				beast.knownSkills = knownSkillIds(beast);
				beast.pendingSkills = queue.slice(1);
				this.toastMsg(`${learned?.name ?? skill} remains in ${beast.nickname}'s skill library.`);
			}
			this.persist();
			const next = beast.pendingSkills?.[0];
			if (next) {
				this.learnMenu = { uid: beast.uid, skill: next };
				this.menuIndex = beast.skills.length;
			} else {
				this.learnMenu = null;
				this.menu = this.learnOrigin;
			}
			this.emit();
			return;
		}
		if (this.menu === "items") {
			const id = this.usableItems()[this.menuIndex];
			if (!id) return;
			this.packTarget = null;
			const def = ITEMS[id];
			if (def?.kind === "field") {
				if (!this.party[0]) {
					this.toastMsg("That would do nothing here.");
					this.emit();
					return;
				}
				this.useItem(id, this.party[0], false);
				this.returnToPack(id);
				this.persist();
				this.emit();
				return;
			}
			const eligible: Beast[] = this.party.filter((beast) => this.itemHasEffect(id, beast, false));
			if (!eligible.length) {
				this.toastMsg("That would do nothing here.");
				this.emit();
				return;
			}
			if (eligible.length === 1) {
				this.useItem(id, eligible[0]!, false);
				this.returnToPack(id);
				this.persist();
				this.emit();
				return;
			}
			this.packTarget = { item: id, uids: eligible.map((beast) => beast.uid) };
			this.menu = "itemTarget";
			this.menuIndex = 0;
			this.emit();
			return;
		}
		if (this.menu === "itemTarget") {
			const item = this.packTarget?.item;
			const uid = this.packTarget?.uids[this.menuIndex];
			const beast = this.party.find((member) => member.uid === uid);
			if (item && beast) this.useItem(item, beast, false);
			this.returnToPack();
			this.persist();
			this.emit();
			return;
		}
	}
	private returnToPack(item = this.packTarget?.item): void {
		this.packTarget = null;
		this.menu = "items";
		this.menuIndex = item ? Math.max(0, this.usableItems().indexOf(item)) : 0;
	}
	private draw(dt: number): void {
		const canvas = this.canvas;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctx.imageSmoothingEnabled = false;
		ctx.fillStyle = "#14110e";
		ctx.fillRect(0, 0, this.cw(), this.ch());
		if (this.mode === "boot" || this.mode === "title" || this.mode === "victory") return;
		if (this.mode === "battle") {
			this.drawBattle(ctx);
			return;
		}
		this.drawWorld(ctx, dt);
	}
	private drawWorld(ctx: CanvasRenderingContext2D, dt: number): void {
		const m = this.map();
		const elderhallCandidate = isElderhallCandidateBuild();
		const mw = m.ground[0]?.length ?? 0;
		const mh = m.ground.length;
		const gathering = elderhallCandidate && m.id === "grove";
		const camp = elderhallCandidate && m.id === "briar_camp";
		const close = elderhallCandidate && hasRoadLandmarks(m.id) && fieldControls().closeCamera;
		const camX = gathering || camp ? clearingCameraX(this.px, this.cw(), mw * TILE, TILE, camp ? 9 : 8.5)
			: Math.max(0, Math.min(this.px - (this.viewW / 2 - 0.5) * TILE, Math.max(0, mw * TILE - this.cw())));
		const lookAhead = gathering ? groveLookAhead(this.ch(), TILE, this.cw())
			: close && m.id === "elderhall" ? Math.min(3.35 * TILE, this.ch() / 2 - 2.4 * TILE)
			: close ? Math.min(TILE, this.ch() / 10)
			: camp ? campLookAhead(this.cw(), this.ch(), TILE)
			: elderhallCandidate && m.id === "elderhall" ? elderhallLookAhead(this.cw(), this.ch(), TILE, this.py) : 0;
		let camY = Math.max(0, Math.min(this.py - (this.viewH / 2 - 0.5) * TILE - lookAhead, Math.max(0, mh * TILE - this.ch())));
		const canvas = this.canvas;
		const playerHeadCanvasY = this.py + TILE - TILE * PLAYER_HEIGHT_TILES - camY;
		let cameraReport: Parameters<typeof reportWorldCameraGeometry>[2] | null = null;
		if (canvas && typeof document !== "undefined" && this.mode === "world" && !this.menu && !this.dialog) {
			const { insetCanvas, source } = readUiSafeTopCanvas(canvas);
			if (source) {
				const gate = elderhallCandidate && m.id === "elderhall"
					? m.objects.find((object) => object.id === "north_gate_candidate")
					: undefined;
				let landmarkTop: number | undefined;
				if (gate) {
					const gateLayout = resolveWorldPropLayout(gate, TILE);
					// Frame the arch on approach without pulling the camera toward it
					// from the village or overriding the player's viewport limits.
					const verticalDistance = Math.max(0, this.py - gateLayout.baseline - 2 * TILE);
					const horizontalDistance = Math.max(0, gate.x * TILE - this.px - TILE, this.px - (gate.x + gate.w) * TILE);
					landmarkTop = gateLayout.y - camY + 3 * Math.max(verticalDistance, horizontalDistance);
				}
				const adjusted = adjustCamYForHudInset(camY, playerHeadCanvasY, insetCanvas, this.worldCamRelief,
					{ viewportHeight: this.ch(), playerHeight: TILE * PLAYER_HEIGHT_TILES, landmarkTop: this.reducedMotion ? undefined : landmarkTop, dtSeconds: dt });
				camY = adjusted.camY;
				cameraReport = {
					hudInsetBottom: insetCanvas,
					hudInsetSource: source,
					camRelief: adjusted.relief,
					contentPanY: adjusted.contentPanY,
					headAfterCamRelief: adjusted.headAfterCamRelief,
					playerHeadCanvasY: adjusted.headAfterCamRelief,
				};
			} else {
				this.resetWorldCameraRelief();
			}
		} else if (canvas && typeof document !== "undefined" && !this.readingFieldNote) {
			this.resetWorldCameraRelief();
		}
		// Choose one integer world-to-screen offset for every layer. Limit its
		// rounding against both player travel and the camera's own direction.
		// The spring rises to the north edge. Show the same distant river
		// above it as the HUD relief, without adding those offsets together.
		const river = elderhallCandidate && m.id === "crownpool" ? springHeadroom(this.py, this.ch(), TILE) : 0;
		const worldPanY = Math.max(river, this.worldCamRelief.contentPanY);
		const renderCamX = snapWorldCameraForPlayer(this.px, camX, this.worldCameraSnap.x);
		if (canvas && elderhallCandidate) alignRoomExterior(canvas, m.id, renderCamX, TILE);
		// Hold the last settled exploration camera while the HUD yields to a note.
		// Resizing or warping clears the snap, so a rotated phone can reframe.
		let renderCamY = this.readingFieldNote && this.worldCameraSnap.y.camera !== undefined
			? this.worldCameraSnap.y.camera
			: snapWorldCameraForPlayer(this.py, camY - worldPanY, this.worldCameraSnap.y);
		if (cameraReport) {
			// A newly expanded HUD takes priority over the motion limiter.
			const safeHead = Math.min(cameraReport.hudInsetBottom + 4, this.ch() - TILE * PLAYER_HEIGHT_TILES);
			const maxCameraY = Math.floor(Math.round(this.py) + TILE - TILE * PLAYER_HEIGHT_TILES - safeHead);
			if (renderCamY > maxCameraY) {
				renderCamY = maxCameraY;
				this.worldCameraSnap.y.camera = renderCamY;
			}
			reportWorldCameraGeometry(this.cw(), this.ch(), { ...cameraReport,
				effectivePlayerHeadCanvasY: playerHeadCanvasYForCamera(this.px, this.py, TILE, renderCamX, renderCamY) });
		}
		const groundArt = sceneGroundArt(m.id);
		const drawing = elderhallCandidate ? readyDrawing(m.id, this.images, mw * TILE, mh * TILE) : undefined;
		const sheet = drawing?.atlas ? this.images[drawing.atlas] : undefined;
		const painting = drawing ? this.images[drawing.floor] : groundArt ? this.images[groundArt.key] : undefined;
		const marks = drawing ? activeMarks() : undefined;
		const flags = m.id === "grove" ? marks?.flags_motion : undefined;
		if (this.terrain?.map !== m || this.terrain.painting !== painting || this.terrain.movingFlags !== !!flags) {
			const canvas = document.createElement("canvas");
			canvas.width = mw * TILE;
			canvas.height = mh * TILE;
			const ground = canvas.getContext("2d");
			if (!ground) return;
			ground.imageSmoothingEnabled = false;
			const palette = woodlandPalette(m.id);
			const woodlandAtlas = this.images.woodland_terrain;
			const woodland = palette && woodlandAtlas ? { palette, atlas: woodlandAtlas } : null;
			const routeAtlas = this.images.chapter_route_terrain;
			const routeRows = chapterRouteRows(m.id);
			const drawRouteMaterial = routeAtlas && routeRows
				? (name: string, x: number, y: number) => drawChapterRouteMaterial(ground, routeAtlas, routeRows, m.id, name, x, y, TILE)
				: undefined;
			const candidateDirtAtlas = this.images["tile_elderhall-dirt-atlas"];
			const candidateGrassAtlas = this.images["tile_elderhall-grass-atlas"];
			const groveDirt = m.id === "grove" ? this.images.tile_dirt : undefined;
			const cottageExit = m.id === "home" ? m.warps.find((warp) => warp.to === "elderhall") : undefined;
			let finishFloor: (() => void) | undefined;
			const paintingScale = painting ? painting.naturalWidth / canvas.width : 0;
			const validPainting = painting !== undefined && (paintingScale === 1 || paintingScale === 2) &&
				painting.naturalHeight === canvas.height * paintingScale;
			if (validPainting) {
				finishFloor = () => {
					ground.drawImage(painting, 0, 0, canvas.width, canvas.height);
					if (drawing && m.id === "elderhall") paintCottagePath(ground);
					if (drawing && sheet) paintPactDetails(ground, m.id, !flags);
					if (drawing && sheet) for (const layer of drawing.under) paintPlaced(ground, sheet, layer);
				};
			} else if (elderhallCandidate && (m.id === "elderhall" || m.id === "grove") && candidateDirtAtlas && candidateGrassAtlas) {
				finishFloor = () => paintCandidateTerrainJunctions(ground, m, TILE, candidateDirtAtlas);
			} else if (groveDirt) {
				finishFloor = () => paintDirtPathJunctions(ground, m, TILE, (x, y) => {
					ground.drawImage(groveDirt, x * TILE, y * TILE, TILE, TILE);
				});
			} else if (cottageExit) {
				const room = this.images.room_rowan_cottage;
				finishFloor = () => {
					if (room) ground.drawImage(room, 0, 0, mw * TILE, mh * TILE);
					else {
						paintCottageFloor(ground, TILE, mw, mh, cottageExit.x);
						paintCottageRug(ground, TILE);
					}
				};
			} else if (isInteriorRoom(m.id)) {
				const roomId = m.id;
				const door = m.warps.find((warp) => warp.y === mh - 1);
				if (door) finishFloor = () => paintInteriorRoom(ground, roomId, mw, mh, door.x, TILE);
			}
			bakeMapTerrain({
				map: m,
				tileSize: TILE,
				candidateTerrain: elderhallCandidate,
				chapterRouteTerrain: drawRouteMaterial !== undefined,
				woodlandTerrain: woodland ? { drawEncounter: (x, y) => {
					drawWoodlandUndergrowth(ground, woodland.atlas, woodland.palette, x, y, TILE);
				} } : undefined,
				// The importer verifies a full, opaque floor. The previous ground
				// artwork can have holes and still needs all the tiles beneath it.
				drawOpaqueFloor: drawing && validPainting ? finishFloor : undefined,
				drawJunctions: finishFloor,
				drawTile: (name, dx, dy, variant, pathMask, stoneMask) => {
					const tx = dx / TILE;
					const ty = dy / TILE;
					const candidateAtlas = elderhallTerrainAtlas(m.id, name, elderhallCandidate);
					const atlas = candidateAtlas ? this.images[candidateAtlas] : this.images[`tile_${name}-2x2`];
					const base = this.images[`tile_${name}`];
					if (pathMask !== undefined) {
						ground.save();
						clipSoftPath(ground, dx, dy, TILE, pathMask, elderhallCandidate && m.id === "grove");
					}
					const routeName = m.id === "mirefen" && m.ground[ty]?.[tx] === "=" ? "bridge" : name;
					const authoredMaterial = drawRouteMaterial?.(routeName, dx, dy) ||
						(woodland && drawWoodlandMaterial(ground, woodland.atlas, woodland.palette, name, dx, dy, TILE));
					if (!authoredMaterial) {
						if (atlas && (candidateAtlas || variant > 0)) {
							drawAtlasTile(ground, atlas, dx, dy, TILE, tileAtlasQuadrant(variant, tx, ty));
						} else if (base) ground.drawImage(base, dx, dy, TILE, TILE);
						else {
							ground.fillStyle = name === "water" ? "#3d6e8a" : name === "wall" ? "#3a342e" : "#3d4a38";
							ground.fillRect(dx, dy, TILE, TILE);
						}
					}
					if (elderhallCandidate && m.id === "grove" && candidateAtlas) {
						ground.fillStyle = name === "grass" ? "rgba(24,48,32,.22)" : name === "dirt" ? "rgba(63,45,31,.11)" : "rgba(33,42,34,.06)";
						ground.fillRect(dx, dy, TILE, TILE);
					}
					if (!authoredMaterial && variant > 0 && !atlas) {
						ground.fillStyle = `rgba(20,17,14,${0.035 * variant})`;
						ground.fillRect(dx, dy, TILE, TILE);
					}
					const candidateStoneKey = stoneMask ? elderhallTerrainAtlas(m.id, "cobble", elderhallCandidate) : null;
					const candidateStone = candidateStoneKey ? this.images[candidateStoneKey] : undefined;
					const stone = stoneMask ? this.images.tile_cobble : undefined;
					if (stoneMask && (drawRouteMaterial || candidateStone || stone)) {
						ground.save();
						clipStoneTransition(ground, dx, dy, TILE, stoneMask);
						if (!drawRouteMaterial?.("cobble", dx, dy)) {
							if (candidateStone) drawAtlasTile(ground, candidateStone, dx, dy, TILE, tileAtlasQuadrant(variant, tx, ty));
							else if (stone) ground.drawImage(stone, dx, dy, TILE, TILE);
						}
						ground.restore();
					}
					if (pathMask !== undefined) {
						ground.restore();
						if (woodland && name === "dirt") {
							drawWoodlandVerge(ground, woodland.atlas, woodland.palette, dx, dy, TILE, pathMask);
						} else if (m.roadBorder === "stone") {
							if (elderhallCandidate && m.id === "elderhall") paintOrganicStoneRoadBorder(ground, dx, dy, TILE, pathMask, tx, ty);
							else paintStoneRoadBorder(ground, dx, dy, TILE, pathMask);
						}
					}
				},
				drawOverlay: (style, dx, dy, strength) => {
					if (style === "edge") {
						ground.fillStyle = `rgba(20,17,14,${0.12 + strength * 0.2})`;
						ground.fillRect(dx + 2, dy + 2, TILE - 4, TILE - 4);
					} else if (style === "variation") {
						const tx = Math.floor(dx / TILE), ty = Math.floor(dy / TILE);
						const phase = (tx * 3 + ty * 5) % 4;
						const groundSymbol = m.ground[ty]?.[tx];
						ground.fillStyle = groundSymbol === "p"
							? `rgba(${m.id === "grove" ? "67,48,34" : "94,66,41"},${0.025 + strength * 0.025})`
							: m.id === "grove" && phase % 2 === 0
								? `rgba(103,131,82,${0.05 + strength * 0.04})`
								: phase % 2 === 0
									? `rgba(112,139,73,${0.045 + strength * 0.04})`
									: `rgba(205,179,112,${0.03 + strength * 0.025})`;
						ground.beginPath();
						const road = groundSymbol === "p";
						ground.ellipse(dx + TILE * (0.38 + (phase % 2) * 0.2), dy + TILE * (0.36 + (phase >> 1) * 0.22),
							TILE * (road ? 0.32 : 1.05), TILE * (road ? 0.1 : 0.72), phase * 0.3, 0, Math.PI * 2);
						ground.fill();
					} else {
						ground.fillStyle = `rgba(0,0,0,${strength * 0.15})`;
						ground.fillRect(dx, dy + TILE - 6, TILE, 6);
					}
				},
				drawDecoration: (sprite, dx, dy, w, h) => {
					if (validPainting && (drawing ? drawing.replaces.has(sprite) : sprite === groundArt?.replacesDecoration)) return;
					const img = this.images[`prop_${sprite}`];
					if (img) ground.drawImage(img, dx, dy, w * TILE, h * TILE);
				},
				drawAccent: (kind, dx, dy) => paintTileAccent(ground, dx, dy, TILE, kind),
			});
			this.terrain = { map: m, canvas, painting, movingFlags: !!flags };
		}
		// Extend only beyond the map. Available terrain uses the same integer
		// camera sample as the actor and prop destinations.
		const edgeFill = Math.max(0, -renderCamY);
		if (edgeFill > 0 && mh > 0) {
			if (elderhallCandidate) paintNorthEdge(ctx, this.terrain.canvas, this.images["surround_" + panoramaFor(m.id)], renderCamX, edgeFill);
			else ctx.drawImage(this.terrain.canvas, renderCamX, 0, this.cw(), 1, 0, 0, this.cw(), edgeFill);
		}
		const visibleTop = Math.max(0, renderCamY);
		const visibleBottom = Math.min(mh * TILE, renderCamY + this.ch());
		const floorEdge = visibleBottom - renderCamY;
		if (drawing && floorEdge < this.ch()) ctx.clearRect(0, floorEdge, this.cw(), this.ch() - floorEdge);
		if (visibleBottom > visibleTop) ctx.drawImage(this.terrain.canvas, renderCamX, visibleTop, this.cw(), visibleBottom - visibleTop,
			0, visibleTop - renderCamY, this.cw(), visibleBottom - visibleTop);
		const oak = drawing && m.id === "elderhall" ? bindingOakSheet(this.images.art_binding_oak) : undefined;
		if (oak) paintGroveLane(ctx, oak, renderCamX, renderCamY);
		const waymarks = drawing && hasRoadLandmarks(m.id) ? waymarkSheet(this.images.first_road) : undefined;
		const placeWaymarks = () => {
			if (waymarks) paintWaymarks(ctx, waymarks, m.id, this.flags, renderCamX, renderCamY,
				TILE, this.worldMinutes, this.lastTs, this.reducedMotion || this.detail?.ambient === false, this.px, this.py);
		};
		if (!gathering) placeWaymarks();
		if (flags) drawStudyFlags(ctx, flags, this.reducedMotion ? 0 : this.lastTs, renderCamX, renderCamY);
		if (drawing && !this.reducedMotion) {
			if (this.detail?.ambient !== false) {
				paintWaterLight(ctx, m.ground, renderCamX, renderCamY, this.lastTs);
				paintAtmosphere(ctx, this.images, m.id, renderCamX, renderCamY, this.lastTs, this.worldMinutes);
			}
			this.ripples.paint(ctx, this.images, m, renderCamX, renderCamY, this.lastTs);
		} else this.ripples.clear();
		if (drawing && gathering) {
			// Paint the pact into the stone beneath all actors. The tile stays free.
			const chosen = chosenStarter(this.flags);
			const stone = chosen && m.objects.find(o => o.id.startsWith("st_") && o.sprite === chosen);
			const seal = stone && poseFrame(this.images, "grovekin", "inlay_" + chosen);
			if (stone && seal) {
				const { x, baseline } = resolveWorldPropLayout(stone, TILE);
				ctx.drawImage(seal, Math.round(x) - renderCamX, Math.round(baseline) - renderCamY - TILE);
			}
		}
		const nightAlpha = sceneNight(m.id, nightWashAlpha(this.worldMinutes), !!drawing);
		const lights = drawing?.lights.length ? sceneLightSheet(drawing, this.images) : undefined;
		type Stamp = (surface: CanvasRenderingContext2D) => void;
		const figures: Stamp[] = [];
		if (oak && nightAlpha > 0) figures.push(surface => paintGroveLane(surface, oak, renderCamX, renderCamY));
		const residents: NoticeActor[] | undefined = this.positionArrival &&
			(drawing || (elderhallCandidate && m.id === "warden_hall")) ? [] : undefined;
		const mark = drawing && (nightAlpha > 0 || drawing.lights.length > 0);
		let traveler: Stamp | undefined;
		const list: { y: number; priority: number; id: string; draw: () => void }[] = [];
		const playerFoot = resolvePlayerDrawFootprint(this.px, this.py, TILE);
		const contactLight = nightAlpha === 0 && surroundFor(m.id) === "canopy" ? "sun" : "diffuse";
		const playerFrame = this.moving ? this.walkFrame : 0;
		const rowan = this.images.pose_rowan;
		// Preserve the passing pose on the landing tick of a held walk.
		const continuing = this.walkPhase === 4 && !this.dialog && !this.menu && this.wantDir() === this.dir;
		const phase = this.moving || continuing ? this.walkPhase : 0;
		// Keep the same crop for the actor, the light mask and the canopy cutout.
		const crossing = this.moving || (!this.dialog && !this.menu && this.wantDir() === this.dir);
		const cue = this.dialog ? this.lastTs - this.dialogueStartedAt : undefined;
		const reach = this.dialog?.kind === "chest" || this.dialog?.kind === "sign" ? cue : undefined;
		const walk = drawing && (playerPose(this.images, DIRS[this.dir].name, this.lastTs,
			crossing ? this.fieldCycle : null, !!this.flags.traversal_haste, this.reducedMotion, reach, this.retro.boundedCrops ? "frame" : "retained")
			?? (phase && rowan && registeredAtlas(rowan, "rowan")
			? strideCel(rowan, DIRS[this.dir].name, phase) : undefined)
			?? poseFrame(this.images, "rowan", DIRS[this.dir].name, playerFrame));
		const playerImage = walk || this.images[`player_${DIRS[this.dir].name}${playerFrame}`] || this.images.player_down0;
		// Draw the spent chest as scenery only. Keep opened tiles walkable
		// and out of interaction targeting, including after a save reload.
		let reveal: (() => void) | undefined;
		for (const o of m.objects) {
			const id = o.interact;
			if (!id || !CHEST_LOOT[id]) continue;
			const x = o.x * TILE - renderCamX;
			const y = (o.y + o.h - 1) * TILE - renderCamY;
			if (x + TILE < 0 || y + TILE < 0 || x > this.cw() || y > this.ch() + TILE) continue;
			const active = this.dialog?.treasure;
			if (active?.id === id) {
				const elapsed = this.reducedMotion ? Infinity : this.lastTs - active.startedAt;
				reveal = () => paintTreasure(ctx, x, y, elapsed, active.item);
			} else {
				const opened = this.flags[id];
				list.push({ id: o.id, y: (o.y + o.h) * TILE - (opened ? 1 : 0), priority: 0,
					draw: () => paintTreasure(ctx, x, y, opened ? Infinity : null) });
			}
		}
		for (const o of visibleObjects(m.objects, this.flags)) {
			if (drawing && o.id === "briar_well") continue;
			if (o.interact && CHEST_LOOT[o.interact]) continue;
			if (o.id === HOLLOWMERE_LANTERN_OBJECT_ID && !drawing?.objects.has(o.id)) {
				const x = (o.x + 0.5) * TILE;
				const y = (o.y + o.h) * TILE;
				if (x + TILE < renderCamX || x - TILE > renderCamX + this.cw() ||
					y <= visibleTop || y - 3 * TILE >= visibleBottom) continue;
				list.push({
					y,
					priority: 0,
					id: o.id,
					draw: () => drawHollowmereLantern(ctx, x - renderCamX, y - renderCamY, TILE, this.worldMinutes),
				});
				continue;
			}
			if (waymarks && (o.id === "bsign" || (o.id === "road_haul" && this.flags.road_waymark && this.flags.road_rescue))) continue;
			const original = sceneObject(m.id, drawing, o);
			const study = original && marks && m.id === "elderhall" ? studyPlacement(marks, o.id) : undefined;
			const cut = original && oak && !study ? bindingCut(o.id, original.visual.baseline, this.flags, this.worldMinutes) : undefined;
			const replacement = original && study ? { ...original,
				source: { x: 0, y: 0, width: study.image.width, height: study.image.height },
				visual: { ...original.visual, width: study.image.width, height: study.image.height } } : original && cut ? { ...original, ...cut } : original;
			const candidateObject = !drawing && m.id === "grove" && o.id === "g8" ? {
				...o, sprite: "grove-live-oak",
				visual: { width: 2.25, height: 2.4375, anchorX: 0.5, anchorY: 142 / 156, groundX: o.w / 2, groundY: o.h },
			} : elderhallCandidateObject(m.id, o, elderhallCandidate);
			const art = candidateObject !== o && this.images[`prop_${candidateObject.sprite}`] ? candidateObject : o;
			const visual = replacement?.visual ?? resolveWorldPropLayout(art, TILE);
			const bounds = worldPropCullBounds(o, visual, TILE);
			if (bounds.left >= renderCamX + this.cw() || bounds.right <= renderCamX || bounds.top >= visibleBottom || bounds.bottom <= visibleTop) continue;
			const img = replacement ? study?.image ?? (cut ? oak : sheet) : this.images[`prop_${art.sprite}`] || this.images[`sprite_${art.sprite}`] || this.images[`npc_${art.sprite}`];
			if (o.id === "north_gate_candidate" && img) {
				if (study?.steps) ctx.drawImage(study.steps, visual.x + studySteps.x - renderCamX, visual.y + studySteps.y - renderCamY);
				for (const part of study ? studyGateRegions(visual.baseline) : elderhallGateRenderRegions(visual)) {
					const rect = { x: visual.x + visual.width * part.left, y: visual.y,
						width: visual.width * (part.right - part.left), height: visual.height, baseline: part.baseline };
					const faded = shouldFadePropForPlayer({ ...rect, height: rect.height * part.revealBottom }, playerFoot);
					list.push({ y: part.baseline, priority: 0, id: `${o.id}:${part.kind}`, draw: () => {
						const region = replacement?.source ?? { x: 0, y: 0,
							width: "naturalWidth" in img ? img.naturalWidth : img.width, height: "naturalHeight" in img ? img.naturalHeight : img.height };
						const source = { x: region.x + region.width * part.left, y: region.y,
							width: region.width * (part.right - part.left), height: region.height };
						const dest = { x: rect.x - renderCamX, y: rect.y - renderCamY, width: rect.width, height: rect.height };
						const playerRect = { x: playerFoot.x - renderCamX, y: playerFoot.y - renderCamY, width: playerFoot.width, height: playerFoot.height };
						if (faded && part.kind === "overhang") paintPropWithLocalFade(ctx, img, dest,
							playerRect,
							0.45, dest.y + dest.height * part.revealBottom, source);
						else {
							ctx.drawImage(img, source.x, source.y, source.width, source.height, dest.x, dest.y, dest.width, dest.height);
							if (faded && playerImage) paintActorBehindPost(ctx, playerImage, img, dest, playerRect,
								dest.y + dest.height * part.revealBottom, source);
						}
					} });
					}
				continue;
			}
			const legacyOverhang = worldPropOverhang(art.sprite === "grove-live-oak" ? o.sprite : art.sprite, visual);
			const overhang = replacement && (legacyOverhang || visual.height > TILE)
				? { ...visual, height: Math.max(0, visual.baseline - visual.y - TILE / 2) } : legacyOverhang;
			const faded = overhang !== null && shouldFadePropForPlayer(overhang, playerFoot);
			if (residents && o.id.startsWith("st_")) {
				// Register all three stones before the depth sort. A northern
				// approach draws the traveler before the companions.
				residents.push({ x: Math.round(visual.x - renderCamX) / this.cw(), y: Math.round(visual.y - renderCamY) / this.ch(),
					w: Math.round(visual.width) / this.cw(), h: Math.round(visual.height) / this.ch() });
			}
			list.push({
				y: visual.baseline,
				priority: 0,
				id: o.id,
				draw: () => {
					const dx = visual.x - renderCamX;
					const dy = visual.y - renderCamY;
					const dw = visual.width;
					const dh = visual.height;
					if (drawing && !replacement && SPECIES[art.sprite]) {
						const site = briarSite(o.id);
						const approach = site?.speciesId === art.sprite ? {
							id: o.id, distance: Math.hypot(this.px / TILE - o.x, this.py / TILE - o.y),
						} : undefined;
						const beast = fieldCreature(this.images, art.sprite, o.id.startsWith("st_"),
							this.lastTs, this.reducedMotion, approach);
						if (beast) {
							paintWorldActorShadow(ctx, dx, dy + dh - 1, dw, contactLight);
							const frame = [Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh)] as const;
							ctx.drawImage(beast, ...frame);
							if (mark) figures.push(surface => surface.drawImage(beast, ...frame));
							return;
						}
					}
					if (img) {
						if (replacement) {
							paintPlaced(ctx, img, replacement, renderCamX, renderCamY, faded ? playerFoot : undefined,
								m.id === "elderhall" && (cut || o.id === "t17" || o.id === "t18") ? "verge" :
								o.sprite === "tree" ? "branches" : "painting", playerImage);
							if (cut) {
								const follower = this.fieldPartner;
								revealBindingFollower(ctx, img, cut, dx, dy, follower, playerFoot.baseline, traveler);
								if (nightAlpha > 0) villageLights.push(() =>
									paintOakLights(ctx, img, dx, dy, o.id, cut.source.x, nightAlpha, traveler, follower?.paint));
							}
							if (!this.reducedMotion && !faded) {
								if (cut && o.id === "green_tree" && cut.source.x > 0 && this.detail?.ambient !== false) {
									paintPactSparks(ctx, dx, dy, this.lastTs);
								}
								paintAtmosphere(ctx, this.images, m.id, renderCamX, renderCamY, this.lastTs, this.worldMinutes, o.id);
							}
							// The scout and the king are actors bound to solid scenery slots.
							// Keep the Warden's Lamp legible before the reflections arrive.
							// Its own cutout blocks the distance shade, never a passing face.
							const unlitPost = o.id === HOLLOWMERE_LANTERN_OBJECT_ID && nightAlpha > 0 && !lights && !faded;
							if (mark && (o.id.endsWith("_npc") || unlitPost)) {
								figures.push(surface => paintPlaced(surface, img, replacement, renderCamX, renderCamY));
							}
							return;
						}
						paintWorldPropShadow(ctx, art.sprite, dx, dy, dw, dh);
						if (faded && overhang) {
							const treeCanopy = art.sprite === "elderhall-tree-reference";
							paintPropWithLocalFade(ctx, img, { x: dx, y: dy, width: dw, height: dh },
								{ x: playerFoot.x - renderCamX, y: playerFoot.y - renderCamY, width: playerFoot.width, height: playerFoot.height },
								treeCanopy ? 0.15 : 0.45, overhang.y + overhang.height - renderCamY, undefined,
								treeCanopy ? "elderhall-tree" : undefined);
						} else {
							ctx.drawImage(img, dx, dy, dw, dh);
							if (mark && SPECIES[art.sprite]) figures.push(surface => surface.drawImage(img, dx, dy, dw, dh));
						}
					} else if (o.id === "north_gate_candidate") paintCandidateGateFallback(ctx, o, renderCamX, renderCamY, TILE);
					else if (o.id === "green_bench_candidate") paintCandidateBenchFallback(ctx, o, renderCamX, renderCamY, TILE);
				}
			});
		}
		for (const n of m.npcs) {
			if (!isNpcPresent(n, this.flags)) continue;
			const footY = (n.y + 1) * TILE;
			const profile = NPC_ANIMATIONS[n.sprite];
			const bounds = profile ? npcAnimationBounds(profile, (n.x + .5) * TILE, footY)
				: { x: n.x * TILE, y: footY - TILE * 1.25, w: TILE, h: TILE * 1.25 };
			if (bounds.x >= renderCamX + this.cw() || bounds.x + bounds.w <= renderCamX || bounds.y >= visibleBottom || bounds.y + bounds.h <= visibleTop) continue;
			residents?.push({ x: (bounds.x - renderCamX) / this.cw(), y: (bounds.y - renderCamY) / this.ch(),
				w: bounds.w / this.cw(), h: bounds.h / this.ch() });
			list.push({
				y: footY,
				priority: 1,
				id: n.id,
				draw: () => {
					const { w, h } = bounds;
					const dx = bounds.x - renderCamX;
					const dy = bounds.y - renderCamY;
					// Visibility has already culled offscreen actors. Only cache idle
					// appearance. Presence, collision and interactions remain authoritative.
					const sampleIdle = <T>(resolve: () => T): T => this.detail
						? this.detail.sample(n, this.lastTs, Math.max(Math.abs(this.tx - n.x), Math.abs(this.ty - n.y)),
							this.reducedMotion || this.dialog?.npcId === n.id ||
							(this.npcGesture?.npcId === n.id && this.lastTs < this.npcGesture.endsAt), resolve)
						: resolve();
					const identity = drawing && !profile && sampleIdle(() =>
						residentPose(this.images, n.id, this.lastTs, this.reducedMotion, this.tx - n.x, this.ty - n.y,
							this.dialog?.npcId === n.id ? cue : undefined)
						?? townPose(this.images, n.id, this.lastTs, this.reducedMotion));
					const img = identity || this.images[`npc_${n.sprite}`];
					const atlas = profile && this.images[`npc_atlas_${n.sprite}`];
					if (!img && !atlas) return;
					paintWorldActorShadow(ctx, n.x * TILE - renderCamX, footY - renderCamY - (identity ? 1 : 4),
						TILE, drawing && (identity || profile) ? contactLight : undefined);
					if (atlas && profile) {
						const dialog = this.dialog?.npcId === n.id ? this.dialog.animation : undefined;
						const gesture = this.npcGesture?.npcId === n.id && this.lastTs < this.npcGesture.endsAt ? this.npcGesture : null;
						const cue = dialog ?? gesture;
						const clip = dialog ? "talk" : n.animation ?? "idle";
						const sample = cue ? npcAnimationFrame(profile, cue.clip, this.lastTs - cue.startedAt, this.reducedMotion) : null;
						const frame = sample ?? sampleIdle(() => npcAnimationFrame(profile, clip, this.lastTs, this.reducedMotion));
						if (frame || !img) {
							const cell = frame?.frame ?? profile.stillFrame;
							const crop = [(cell % profile.columns) * w, Math.floor(cell / profile.columns) * h, w, h] as const;
							ctx.drawImage(atlas, ...crop, dx, dy, w, h);
							if (mark) figures.push(surface => surface.drawImage(atlas, ...crop, dx, dy, w, h));
							return;
						}
					}
					if (img) {
						ctx.drawImage(img, dx, dy, w, h);
						if (mark) figures.push(surface => surface.drawImage(img, dx, dy, w, h));
					}
					if (n.id === "tallow") drawTallowHandLantern(ctx, dx, dy, w, h, this.worldMinutes);
				},
			});
		}
		const companion = walkingPartner(this.party, this.flags);
		this.fieldPartner = companion && queuePactFollower({
			trail: this.pactTrail, map: m, flags: this.flags, partner: companion, dir: this.dir,
			tx: this.tx, ty: this.ty, px: this.px, py: this.py, moving: this.moving,
			tile: TILE, camX: renderCamX, camY: renderCamY, images: this.images, ctx,
			time: this.lastTs, reduced: this.reducedMotion, light: contactLight,
			list, figures: mark ? figures : undefined,
		});
		list.push({
			y: playerFoot.baseline,
			priority: 2,
			id: "player",
			draw: () => {
				const screenPlayer = resolvePlayerScreenFootprint(this.px, this.py, TILE, renderCamX, renderCamY);
				if (canvas && elderhallCandidate && this.snap.clearEdge) partBoughs(canvas, screenPlayer, this.snap.clearEdge);
				this.positionArrival?.(screenPlayer.y / this.ch(), screenPlayer.baseline / this.ch(), residents ?? []);
				const dx = screenPlayer.x;
				const dw = screenPlayer.width;
				const dh = screenPlayer.height;
				const dy = screenPlayer.y;
				if (playerImage) {
					paintWorldActorShadow(ctx, dx, dy + dh - (walk ? 1 : 4), dw, walk ? contactLight : undefined, this.reducedMotion ? 0 : playerFrame);
					// Catch the upper silhouette against the ochre path. The rim
					// follows the actual pose alpha and stays behind foreground props.
					const busyGround = m.id === "home" || m.id === "briar_road";
					const rim = busyGround || (drawing && (gathering || m.id === "elderhall"));
					if (rim) {
						ctx.save();
						ctx.shadowColor = "rgba(255, 226, 153, 0.82)";
						ctx.shadowOffsetY = -1;
						ctx.shadowBlur = 2;
						// A stationary side pose is only a few pixels wide at phone
						// scale. Separate both edges from the rug and cart timber.
						if (busyGround && !this.moving) {
							ctx.shadowBlur = 0;
							ctx.shadowOffsetX = -1;
							ctx.drawImage(playerImage, dx, dy, dw, dh);
							ctx.shadowOffsetX = 1;
							ctx.shadowOffsetY = 0;
						}
					}
					ctx.drawImage(playerImage, dx, dy, dw, dh);
					if (rim) ctx.restore();
					if (mark) traveler = surface => surface.drawImage(playerImage, dx, dy, dw, dh);
				} else {
					ctx.fillStyle = "#c4a574";
					ctx.fillRect(dx + 8, dy + 8, 16, 20);
					if (mark) traveler = surface => surface.clearRect(dx + 8, dy + 8, 16, 20);
				}
			}
		});
		for (const deco of m.decorations ?? []) {
			if (deco.layer !== "canopy" || drawing?.replaces.has(deco.sprite)) continue;
			const baseline = (deco.y + deco.h) * TILE;
			const width = deco.w * TILE;
			const height = deco.h * TILE;
			const ox = deco.x * TILE;
			const oy = deco.y * TILE;
			if (ox + width < renderCamX || ox > renderCamX + this.cw() || oy + height < visibleTop || oy > visibleBottom) continue;
			const canopyRect = { x: ox, y: oy, width, height, baseline };
			const overhang = worldPropOverhang(deco.sprite, canopyRect);
			const faded = overhang !== null && shouldFadePropForPlayer(overhang, playerFoot);
			list.push({
				y: baseline,
				priority: 0,
				id: `decoration:${deco.sprite}:${deco.x}:${deco.y}`,
				draw: () => {
					const img = this.images[`prop_${deco.sprite}`];
					if (!img) return;
					const dx = ox - renderCamX;
					const dy = oy - renderCamY;
					paintWorldPropShadow(ctx, deco.sprite, dx, dy, width, height);
					if (faded && overhang) paintPropWithLocalFade(ctx, img, { x: dx, y: dy, width, height },
						{ x: playerFoot.x - renderCamX, y: playerFoot.y - renderCamY, width: playerFoot.width, height: playerFoot.height },
						0.45, overhang.y + overhang.height - renderCamY);
					else ctx.drawImage(img, dx, dy, width, height);
				},
			});
		}
		list.sort(compareWorldDepth);
		const villageLights: (() => void)[] = [];
		for (const sprite of list) {
			if (sprite.id === HOLLOWMERE_LANTERN_OBJECT_ID && !drawing?.objects.has(sprite.id)) continue;
			sprite.draw();
			const building = nightAlpha > 0 && m.id === "elderhall" && !(drawing?.lights.length && drawing.objects.has(sprite.id)) && m.objects.find((object) => object.id === sprite.id && object.id.startsWith("h_"));
			if (building) {
				const art = elderhallCandidateObject(m.id, building, elderhallCandidate);
				const layout = drawing?.objects.get(building.id)?.visual ?? resolveWorldPropLayout(this.images[`prop_${art.sprite}`] ? art : building, TILE);
				villageLights.push(() => drawHollowmereBuildingLights(ctx, building.id, layout.x - renderCamX,
					layout.y - renderCamY, layout.width, layout.height, this.worldMinutes));
			}
		}
		if (drawing && sheet) {
			if (m.id === "briar_road") paintBriarWell(ctx, this.terrain.canvas, renderCamX, renderCamY, playerFoot);
			for (const layer of drawing.front) paintPlaced(ctx, sheet, layer, renderCamX, renderCamY, playerFoot, "branches", playerImage);
		}
		if (gathering) placeWaymarks();
		if (nightAlpha > 0) {
			const village = !!drawing && m.id === "elderhall";
			if (drawing) shadeDistance(ctx, playerFoot, renderCamX, renderCamY, nightAlpha, figures, village);
			paintHollowmereNightWash(ctx, this.cw(), this.ch(), drawing ? nightAlpha * .44 : nightAlpha, village);
			for (const illuminate of villageLights) illuminate();
			if (m.id === "elderhall" || m.id === "meridian_well") drawHollowmereNightMotes(ctx, renderCamX, renderCamY, TILE, this.worldMinutes);
		}
		if (drawing && lights) {
			if (traveler) figures.push(traveler);
			paintSceneLights(ctx, m.id, drawing, lights, this.flags, nightAlpha, renderCamX, renderCamY, figures);
		}
		if (!drawing?.objects.has(HOLLOWMERE_LANTERN_OBJECT_ID)) {
			list.find((sprite) => sprite.id === HOLLOWMERE_LANTERN_OBJECT_ID)?.draw();
		}
		paintRoadLife(ctx, m.id, this.flags, renderCamX, renderCamY, this.cw(), this.ch(), this.worldMinutes, this.lastTs, this.reducedMotion || this.detail?.ambient === false, TILE, this.px, this.py, !!waymarks);
		reveal?.();
	}
	setBattleHudBounds(statusBottom: number | null, commandTop: number | null, dockLeft: number | null = null): void {
		this.battleDockLeftRatio = dockLeft;
		this.battleStatusBottomRatio = statusBottom;
		this.battleCommandTopRatio = commandTop;
	}
	private drawBattle(ctx: CanvasRenderingContext2D): void {
		const b = this.battle!;
		if (!b) return;
		const cw = this.cw();
		const ch = this.ch();
		if (this.battleStableReserve == null) {
			this.battleStableReserve = stableBattleUiReserveTop(cw, ch);
		}
		const canvasKey = `${cw}x${ch}`;
		if (this.battleLayoutCanvasKey !== canvasKey) {
			this.battleStableReserve = stableBattleUiReserveTop(cw, ch);
			this.battleLayoutCanvasKey = canvasKey;
		}
		const layout = computeBattleLayout(cw, ch, this.battleStableReserve, {
			stableReserve: true,
			presentation: battlePresentation(this.cssW, this.cssH),
			statusBottom: this.battleStatusBottomRatio == null ? undefined : this.battleStatusBottomRatio * ch,
			commandTopLimit: this.battleCommandTopRatio == null ? undefined : this.battleCommandTopRatio * ch,
		});
		const player = this.party[b.playerIndex];
		const opponent = b.foes[b.foeIndex];
		if (isElderhallCandidateBuild() && !this.battlePreview && player && opponent) {
			const state = this.battlePresentation?.state();
			const gate = {
				w: cw, h: ch, status: (this.battleStatusBottomRatio ?? .19) * ch,
				dock: this.battleCommandTopRatio == null ? layout.uiReserveTop : this.battleCommandTopRatio * ch,
				dockLeft: this.battleDockLeftRatio ?? (layout.presentation === "desktop" && this.cssW >= 900 ? .66 : 0),
				pixelRatio: ch / Math.max(1, this.cssH), portrait: layout.presentation === "portrait", trial: b.kind === "trial",
				reduce: this.reducedMotion, fast: this.battleSpeed !== "normal",
			};
			const centers = paintCinematicStage(ctx, {
				battle: b, gate, state, base: layout, player, foe: opponent, images: this.images,
				map: this.mapId, clock: this.battleIdlePhase,
				boundMs: b.phase === "win" && b.reward?.outcome === "bound" && this.battleSpeed !== "instant"
					? performance.now() - this.battleVictoryAt : undefined,
				victoryMs: b.phase === "win" && b.reward?.outcome === "victory" && this.battleSpeed !== "instant"
					? performance.now() - this.battleVictoryAt : undefined,
				playerAlpha: this.battleSpriteOpacity(player, "player"),
				foeAlpha: this.battleSpriteOpacity(opponent, "foe"),
			});
			if (this.mapId === "meridian_well") paintHollowmereNightWash(ctx, cw, ch, nightWashAlpha(this.worldMinutes));
			this.drawCombatNumbers(ctx, centers);
			return;
		}
		const geometryBase = computeBattleStageGeometry(cw, ch, layout, b.phase);
		const road = this.mapId === "briar_road" ? this.images.bg_briar_road : undefined;
		const bg = road || this.images[`bg_${b.bg}`] || this.images.bg_grass;
		const entryMs = !this.reducedMotion && b.animCue?.skillId === "entry" ? b.animElapsedMs : undefined;
		if (!isElderhallCandidateBuild() || !paintLandscape(ctx, this.images, this.mapId, b.bg, cw, ch, layout.groundY, entryMs)) {
			paintBattleBackdrop(ctx, cw, ch, layout, b.bg, bg ?? null, road ? "roadside" : "scenic");
			if (this.mapId === "meridian_well") paintHollowmereNightWash(ctx, cw, ch, nightWashAlpha(this.worldMinutes));
		}
		const anchors = { player: layout.player, foe: { cx: layout.foe.cx, cy: layout.foe.cy } };
		const motion = b.animCue
			? sampleBattleAnim(b.animCue, b.animElapsedMs, geometryBase.animCorridor, anchors, {
					reducedMotion: this.reducedMotion,
					idlePhase: this.battleIdlePhase,
				})
			: sampleBattleIdle({ reducedMotion: this.reducedMotion, idlePhase: this.battleIdlePhase });
		// Side-correct cosmetics: the attacker gets the lunge offset, the
		// defender gets the impact reaction — never both mirrored.
		const attacker = b.animCue?.attacker;
		const playerCosmetic = {
			dx: attacker === "player" ? motion.dx : attacker === "foe" ? motion.defenderShakeX : 0,
			dy: motion.dy,
		};
		const foeCosmetic = {
			dx: attacker === "foe" ? motion.dx : attacker === "player" ? motion.defenderShakeX : 0,
			dy: motion.dy * 0.35,
		};
		const geometry = { ...geometryBase, cosmeticOffset: { player: playerCosmetic, foe: foeCosmetic } };
		reportBattleStageGeometry(cw, ch, geometry);
		const preview = this.battlePreview;
		preview?.beginFrame(b, this.reducedMotion);
		const battlePose = b.animCue ? actionPose(b.animCue.skillId, b.animElapsedMs) : undefined;
		const frameFor = (id: string, side: BattleAnimSide) => isElderhallCandidateBuild() && !preview
			? battleCreature(this.images, id, this.battleIdlePhase * 1000 + (side === "player" ? 370 : 0),
				attacker === side ? battlePose : undefined, this.reducedMotion)
			: undefined;
		const foe = b.foes[b.foeIndex]!;
		const foeFainting = !!foe && foe.hp <= 0 && preview?.faintVisible("foe", foe.speciesId);
		const foeOpacity = foe ? this.battleSpriteOpacity(foe, "foe") : 0;
		if (foe && (foeOpacity > 0 || foeFainting)) {
			const cel = frameFor(foe.speciesId, "foe");
			const img = cel?.source ?? this.images[`sprite_${foe.speciesId}`];
			const catchShake = b.phase === "catch" ? Math.sin(b.shake * 8) * 6 : 0;
			const paint = preview?.sprite("foe", foe.speciesId);
			const bounds = cel?.bounds ?? measureSpriteAlphaBounds(img) ?? undefined;
			if (img || paint) {
				ctx.save();
				if (!foeFainting) ctx.globalAlpha *= foeOpacity;
				if (foe.palette === "moonlit") ctx.filter = "hue-rotate(95deg) saturate(1.35) brightness(1.15)";
				drawBattleFoeSprite(
					ctx,
					img,
					layout,
					catchShake,
					{ ...foeCosmetic, dy: foeCosmetic.dy + this.faintOffset(foeOpacity), scaleFactor: morphologyVisualScale(foe.morphology) },
					paint,
					bounds,
				);
				ctx.restore();
			}
		}
		const me = this.party[b.playerIndex]!;
		const playerOpacity = me ? this.battleSpriteOpacity(me, "player") : 0;
		const playerFainting = me && me.hp <= 0 && preview?.faintVisible("player", me.speciesId);
		if (me && (playerOpacity > 0 || playerFainting)) {
			const cel = frameFor(me.speciesId, "player");
			const img = cel?.source ?? this.images[`sprite_${me.speciesId}`];
			const paint = preview?.sprite("player", me.speciesId);
			const bounds = cel?.bounds ?? measureSpriteAlphaBounds(img) ?? undefined;
			if (img || paint) {
				ctx.save();
				if (!playerFainting) ctx.globalAlpha *= playerOpacity;
				if (me.palette === "moonlit") ctx.filter = "hue-rotate(95deg) saturate(1.35) brightness(1.15)";
				drawBattlePlayerSprite(
					ctx,
					img,
					layout,
					{ ...playerCosmetic, dy: playerCosmetic.dy + this.faintOffset(playerOpacity), scaleFactor: morphologyVisualScale(me.morphology) },
					paint,
					bounds,
				);
				ctx.restore();
			}
		}
		if (motion.projectile) paintGustProjectile(ctx, motion.projectile);
		if (b.animCue) {
			// animElapsedMs is already normalized back to the profile's unscaled
			// clock in advanceBattlePresentation. Dividing the duration by the
			// fast scale again would stop every effect at 45% progress.
			const duration = battleAnimDurationMs(b.animCue, this.reducedMotion);
			const playerAnchor = {
				x: layout.player.cx - layout.player.targetHeight / 2,
				y: layout.player.feetY - layout.player.targetHeight,
				w: layout.player.targetHeight,
				h: layout.player.targetHeight,
				side: "player" as const,
			};
			paintBattleProfileVisual(ctx, {
				cue: b.animCue,
				elapsedMs: b.animElapsedMs,
				durationMs: duration,
				corridor: geometryBase.animCorridor,
				playerAnchor,
				foeAnchor: { x: layout.foe.x, y: layout.foe.y, w: layout.foe.w, h: layout.foe.h, side: "foe" },
				reducedMotion: this.reducedMotion,
				environment: this.mapId === "briar_road" ? "briar-road" : undefined,
			});
		}
		preview?.overlay(ctx, layout);
		this.drawCombatNumbers(ctx, anchors);
	}
	private battleSpriteOpacity(beast: Beast, side: BattleAnimSide): number {
		if (beast.hp > 0) return 1;
		const defeat = this.battleDefeats[side];
		if (this.battleSpeed === "instant") return 0;
		const state = this.battlePresentation?.state();
		if (state?.playing && isElderhallCandidateBuild() && !this.battlePreview) {
			// HP zero precedes the KO action. Keep the impact victim in shot
			// until the scheduled fade, including while presentation is paused.
			const a = state.activeAction;
			if (a?.action === "knockout" && a.actor?.uid === beast.uid) {
				return this.reducedMotion && state.phase === "recovery" ? 0 : 1;
			}
			if (a && a.before[side].uid === beast.uid && a.before[side].hp > 0) return 1;
		}
		if (defeat?.uid !== beast.uid) return 0;
		if (isElderhallCandidateBuild() && !this.battlePreview) return 0;
		const duration = (this.reducedMotion ? 140 : 540) * this.battleDelayFactor();
		return Math.max(0, 1 - (performance.now() - defeat.at) / duration);
	}
	private faintOffset(opacity: number): number {
		return this.reducedMotion ? 0 : (1 - opacity) * 14;
	}
	private drawCombatNumbers(ctx: CanvasRenderingContext2D, anchors: Record<"player" | "foe", { cx: number; cy: number }>): void {
		if (!this.battleNumbers.length || this.battleSpeed === "instant" || typeof ctx.strokeText !== "function") return;
		const now = performance.now();
		const duration = 860 * this.battleDelayFactor();
		this.battleNumbers = this.battleNumbers.filter((number) => now - number.at < duration);
		ctx.save();
		const size = Math.max(20, Math.min(54, this.cw() * .036));
		ctx.font = "900 " + size + "px system-ui";
		ctx.textAlign = "center";
		// Punch through the light and dark values of the landscape without
		// placing an opaque panel over either creature.
		ctx.lineWidth = size * .153;
		ctx.lineJoin = "round";
		ctx.strokeStyle = "#0e1116";
		for (const [index, number] of this.battleNumbers.entries()) {
			const progress = (now - number.at) / duration;
			const { cx, cy } = anchors[number.target];
			const y = Math.max((this.battleStatusBottomRatio ?? 0) * this.ch() + size,
				cy - size * (.8 + index + (this.reducedMotion ? 0 : progress * 1.15)));
			if (!this.reducedMotion && progress < 0.35) {
				ctx.fillStyle = number.color;
				ctx.globalAlpha = (0.35 - progress) * 0.9;
				ctx.beginPath();
				ctx.arc(cx, cy, 9 + progress * 60, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.globalAlpha = Math.min(1, (1 - progress) * 4);
			ctx.fillStyle = number.value.startsWith("+") ? "#b8f4a0" : "#fff1ce";
			ctx.strokeText(number.value, cx, y);
			ctx.fillText(number.value, cx, y);
		}
		ctx.restore();
	}
};
function collectPaths(): [string, string][] {
	return collectGameAssets().map((entry) => [entry.key, entry.url]);
}

export type { Snapshot } from "./types";
