/**
 * Data-driven world interaction registry.
 *
 * All dialogue, sign text, chest loot, warp destinations, and NPC behavior
 * live here — not in the engine. ARCHITECTURE.md's rule ("content references
 * IDs rather than embedding behavior") is enforced by validateInteractions:
 * a map referencing a talk/interact id that has no registry entry fails CI
 * instead of silently no-oping at runtime.
 *
 * Pure data plus flag-driven page builders; the engine supplies effects
 * (dialogs, warps, encounters, saves) through the InteractionHost interface.
 */
import { ITEMS, SKILLS, SPECIES } from "../content.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { marenLandmark } from "../systems/objective.ts";
import type { Beast, ElementId, MapDef } from "../types.ts";
import { ELDERHALL_REVISITED_INTERACT_IDS } from "./elderhall-revisited.ts";
import { ROAD_IDS } from "./road-sites.ts";
import { BRIAR_SITES, BRIAR_SIGHTING } from "./briar-habitats.ts";
import { CAIRN_COMPLETE, CAIRN_INSCRIPTION, MERIDIAN_INSCRIPTION } from "./exalted-sanctuaries.ts";
import { REEDCRYPT_INTAKE, REEDCRYPT_RESERVOIR, REEDCRYPT_SLUICE_OPEN } from "./reedcrypt.ts";
import { BRAMBLE_APPEARANCES } from "./bramble.ts";
import { HOLLOWMERE_UNDERWAY, WESTROAD, WESTROAD_BELL, WESTROAD_HEART, WESTROAD_KEEPER, WESTROAD_TRAVELER } from "./westroad.ts";
import { ASHVALE_MANOR, AUTUMN_SANCTUARY } from "./autumn-sanctuary.ts";
import { RAFTER_MOTH } from "./ashvale-moths.ts";

/** A talk/interact context: world state the pages may read. */
export interface DialogContext {
	flags: Record<string, boolean>;
	/** Highest party level — drives Warden Cael's advisory. */
	strongestLevel: number;
}

export type WarpTarget = {
	to: string;
	x: number;
	y: number;
	gate?: { flag: string; landmark: string; line: string };
};

export const WARP_TABLE: Record<string, WarpTarget> = {
	enter_reedcrypt: { to: REEDCRYPT_INTAKE.id, ...REEDCRYPT_INTAKE.spawn },
	enter_westroad: { to: WESTROAD.id, ...WESTROAD.spawn },
	enter_ashvale_sanctuary: { to: AUTUMN_SANCTUARY.id, ...AUTUMN_SANCTUARY.spawn, gate: { flag: "westroad_watch_first_win", landmark: "Ashvale Gate", line: "The old iron bars are rooted in the stone. The Quiet Heart's guardian still keeps the road." } },
	enter_ashvale_manor: { to: ASHVALE_MANOR.id, ...ASHVALE_MANOR.spawn, gate: { flag: "sela_pledged", landmark: "Ashvale Manor", line: "The manor's iron gate will not yield. Sela is still waiting at the lantern." } },
	exit_ashvale_manor: { to: AUTUMN_SANCTUARY.id, x: 9, y: 8 },
	enter_hollowmere_underway: { to: HOLLOWMERE_UNDERWAY.id, ...HOLLOWMERE_UNDERWAY.spawn },
	exit_hollowmere_underway: { to: WESTROAD.id, ...WESTROAD.spawn },
	enter_westroad_heart: {
		to: WESTROAD_HEART.id, ...WESTROAD_HEART.spawn,
		gate: { flag: WESTROAD_BELL, landmark: "The Quiet Heart", line: "The inner grate is still. Set the keeper, traveler, and stayer's marks in the right order." },
	},
	exit_westroad_heart: { to: HOLLOWMERE_UNDERWAY.id, ...HOLLOWMERE_UNDERWAY.spawn },
	enter_reedcrypt_reservoir: {
		to: REEDCRYPT_RESERVOIR.id,
		...REEDCRYPT_RESERVOIR.spawn,
		gate: {
			flag: REEDCRYPT_SLUICE_OPEN,
			landmark: "Reservoir Gate",
			line: "Water presses against the gate. Follow the cut channels to find the old bypass.",
		},
	},
	enter_cairn_vault: { to: "cairn_vault", x: 7, y: 9 },
	enter_meridian_well: { to: "meridian_well", x: 7, y: 9 },
	enter_home: { to: "home", x: 5, y: 6 },
	enter_guild: { to: "guild_in", x: 6, y: 8 },
	enter_inn: { to: "inn_in", x: 6, y: 7 },
	enter_shop: { to: "shop_in", x: 5, y: 6 },
	enter_cave: { to: "ashenbarrow", x: 9, y: 14 },
	enter_cellar: { to: "elderhall_cellar", x: 7, y: 10 },
	enter_ashen_north: { to: "ashenbarrow", x: 9, y: 2 },
	enter_hall: { to: "warden_hall", x: 7, y: 10 },
	enter_keep_inn: { to: "keep_inn", x: 6, y: 7 },
	enter_keep_shop: { to: "keep_shop", x: 5, y: 6 },
};

export const SIGN_TEXTS: Record<string, string> = {
	living_stair: "A single seam cuts through the stone. A cool draught rises from below.",
	sign_road: "BRIAR ROAD — north to Wildwood, east to Mirefen. Bind what you must.",
	sign_grove: "BINDING GROVE — first pacts are spoken here.",
	sign_grove_inner: "Choose with care. A first pact is a first name.",
	sign_inn: "THE QUIET LANTERN — warm beds, a whole lantern, fifteen crowns.",
	sign_shop: "CALDER'S SUNDRIES — tonics, sigils, and road gear. Ask for Calder.",
	sign_briar: "Young beasts shelter west of here. At half health or less, a level 5 or younger Road beast has at least an 80% chance to bind. Blue rope marks a broken cart east of the well.",
	sign_wildwood: "WILDWOOD — Thornkeep to the north. Galeskip hunts along this edge. Its sparks crack Metal, especially after Soak.",
	sign_mire: "MIREFEN — watch your step. The peat is older than the keep.",
	sign_keep: "THORNKEEP — Warden Cael holds the first Mark.",
	sign_cairn_exit: "ASHENBARROW — follow the passage south to return.",
	sign_meridian_exit: "CROWNPOOL — follow the passage south to return.",
	sign_crownpool: "CROWNPOOL — relic basin. The southeast cairn shelters the old meridian stair. The southwest bank shelters the old drainage hatch.",
	sign_reedcrypt_intake: "KEEPER'S ORDER — Do not force the inner gate. Follow the dry channel east and turn the bypass wheel. The water will drain below the gate.",
	sign_reedcrypt_reservoir: "The center channel is dry. Life stirs in the seeping stones to the east. There is an old watch basin straight ahead.",
	sign_westroad: "HOLLOWMERE WESTROAD — Cross the stream to the waystation. The old gate beyond it listens for the Quiet Heart.",
	sign_autumn_sanctuary: "ASHVALE — The manor remembers every guest. The lantern remembers who was left outside.",
	sign_manor_ledger: "ASHVALE HOUSEHOLD: keeper, traveler, and one who stays. The last name is scratched away.",
	sign_manor_hearth: "Ash in the grate forms the outline of a small hand. The room holds its breath.",
	sign_manor_door: "The door is locked from the other side. A faint tapping answers your steps.",
	sign_underway: "Three voices carried the Crown west: the keeper, the traveler, and the one who stayed. Answer in their order, and the gallery will answer you.",
	sign_westroad_heart: "A note is not a name. The old keepers set these stones so the silence could speak without being owned.",
};

export const CHEST_LOOT: Record<string, { item: string; count: number }> = {
	chest_autumn: { item: "greater_tonic", count: 2 },
	chest_manor: { item: "relic_sigil", count: 1 },
	chest_briar: { item: "thorn_sigil", count: 1 },
	chest_wood: { item: "greater_tonic", count: 2 },
	chest_mire: { item: "relic_sigil", count: 1 },
	chest_cave: { item: "phoenix_ash", count: 1 },
	chest_cellar: { item: "tonic", count: 2 },
};

/** What interacting with an object does, aside from warps/signs/chests. */
export type SpecialInteraction =
	| { kind: "shrine" }
	| { kind: "rest" }
	| { kind: "books" }
	| { kind: "habitat"; siteId: string }
	| {
			kind: "world-switch";
			speaker: string;
			flag: string;
			needsFlag: string;
			gateLine: string;
			prompt: string;
			commitLabel: string;
			doneLine: string;
	  }
	| { kind: "wait-for-night" }
	| { kind: "affinity-inscription"; speaker: string; affinity: ElementId; flag: string; needsFlag: string; gateLine: string; lines: string[] }
	| { kind: "starter"; speciesId: string }
	| { kind: "field-sighting"; speciesId: string; level: number; flag: string; lines: string[]; offerLine: string }
	| {
			kind: "encounter";
			encounterId: string;
			speaker: string;
			/** Line when the encounter is already won. */
			doneLines: string[];
			/** Lines shown before the offer. */
			lines: string[];
			/** Offer line, last page before the choice. */
			offerLine: string;
			/** Honest label for the final page's action (it commits the duel). */
			commitLabel: string;
			/** Requires flags.starter before dueling. */
			needsStarter?: boolean;
			/** Requires a specific flag (e.g. "trial") before dueling. */
			needsFlag?: string;
			needsNight?: boolean;
			nightLine?: string;
			/** Refusal line when the gate is not met. */
			gateLine: string;
	  };

export const SPECIAL_INTERACTIONS: Record<string, SpecialInteraction> = {
	[RAFTER_MOTH.id]: {
		kind: "encounter", encounterId: RAFTER_MOTH.id, speaker: "Rafter Niche", doneLines: [],
		lines: ["Something with wings as thin as scorched paper is hiding in the dust."],
		offerLine: "Let your companion stir the rafters with Wind or Spirit?", commitLabel: "Stir the rafters",
		needsFlag: "sela_pledged",
		gateLine: "A healthy Wind or Spirit companion can coax one down. Any party can look for them in the west alcove.",
	},
	mirefen_lantern_pool: {
		kind: "encounter",
		encounterId: "mirefen_lantern_pool",
		speaker: "Lantern Pool",
		doneLines: [],
		lines: ["A glow moves under the reeds. The Skater feeds on gnats while the current is still."],
		offerLine: "Let your companion send a ripple of Water or Light across the pool?",
		commitLabel: "Send a ripple",
		needsStarter: true,
		needsNight: true,
		nightLine: "The reeds shelter closed lanterns by day. Come back after dusk. The Quiet Lantern offers an evening rest.",
		gateLine: "A healthy Water or Light companion can draw one close. Any traveler might meet one in the east reeds after dusk.",
	},
	sanctuary_lantern: { kind: "world-switch", speaker: "Sela", flag: "sela_pledged", needsFlag: "westroad_watch_first_win", gateLine: "The dead road has not opened. The Quiet Heart must be heard first.", prompt: "Sela asks to come with you. Let her share the manor's secret, then light the lantern together?", commitLabel: "Enter with Sela", doneLine: "Sela takes your offered hand. Together you light the blue lantern; somewhere in the manor, a door answers." },
	manor_mirror: { kind: "world-switch", speaker: "The west mirror", flag: "manor_truth_revealed", needsFlag: "sela_pledged", gateLine: "Dust clouds the silver. Sela must stand with you before the glass can remember.", prompt: "A woman's reflection stands behind your own. Ask what happened to Ashvale?", commitLabel: "Ask the mirror", doneLine: "Sela's reflection is young, but her voice is not: 'I stayed to keep the door closed.' In the silver, three figures lay aside a crown and join hands. Its circlet was a promise to share the burden, never a throne. The last bearer sealed the house when the promise became a command." },
	...Object.fromEntries(BRIAR_SITES.map(({ id }) => [id, { kind: "habitat", siteId: id }])),
	[BRIAR_SIGHTING.id]: {
		kind: "field-sighting", speciesId: BRIAR_SIGHTING.object.sprite, level: 2, flag: BRIAR_SIGHTING.flag,
		lines: ["A young Gutterrat cups a fallen berry between its paws. One ear turns toward your companion."],
		offerLine: "Step closer to battle, or leave it to its meal?",
	},
	reedcrypt_sluice: {
		kind: "world-switch",
		speaker: "Bypass Wheel",
		flag: REEDCRYPT_SLUICE_OPEN,
		needsFlag: "defeated_slime_king",
		gateLine: "The pool heaves above. Its current pins the wheel. The Slime King's basin feeds the intake.",
		prompt: "The bypass channel runs dry to the east. Turn the wheel to drain the gate?",
		commitLabel: "Open the bypass",
		doneLine: "Water streams away beneath the rock. The reservoir gate can now be opened.",
	},
	reedcrypt_watch: {
		kind: "encounter",
		encounterId: "reedcrypt_watch",
		speaker: "Reedcrypt Watch",
		doneLines: [],
		lines: ["The wardens once left supplies here for anyone who kept the channels clear. Take care when the Fenwitch traces a rune. It draws mana from the companion facing it."],
		offerLine: "Ring the basin to call its waterkeepers?",
		commitLabel: "Call the waterkeepers",
		needsFlag: REEDCRYPT_SLUICE_OPEN,
		gateLine: "The waterkeepers do not answer. The watch needs a clear channel and an able companion.",
	},
	underway_keeper: {
		kind: "world-switch", speaker: "Keeper's mark", flag: WESTROAD_KEEPER,
		needsFlag: "ending_seen", gateLine: "The carving waits for a story from the end of the old road.",
		prompt: "The keeper's mark is first in the inscription. Set it in the sequence?", commitLabel: "Name the keeper",
		doneLine: "The carved mark gives a low, steady note.",
	},
	underway_traveler: {
		kind: "world-switch", speaker: "Traveler's mark", flag: WESTROAD_TRAVELER,
		needsFlag: WESTROAD_KEEPER, gateLine: "The second carving stays silent. The keeper's note must come first.",
		prompt: "A worn boot is carved beside the mark. Set the traveler second?", commitLabel: "Name the traveler",
		doneLine: "A second note joins the first, bright and brief.",
	},
	underway_stayer: {
		kind: "world-switch", speaker: "The one who stayed", flag: WESTROAD_BELL,
		needsFlag: WESTROAD_TRAVELER, gateLine: "The third mark has no voice yet. Name the keeper, then the traveler, before the one who stayed.",
		prompt: "The final carving faces west. Set the one who stayed third?", commitLabel: "Name the one who stayed",
		doneLine: "The third note settles under the others. A clear bell tone rolls down the passage.",
	},
	westroad_guardian: {
		kind: "encounter", encounterId: "westroad_watch", speaker: "Quiet Heart Guardian", doneLines: ["The old road keeps its quiet, and the watch remembers you."],
		lines: ["The bell's note returns as two sets of footsteps."], offerLine: "Call the guardian of the old road?", commitLabel: "Call the guardian",
		needsFlag: WESTROAD_BELL, gateLine: "The echo is only water. Set the three notes in order first.",
	},
	cairn_inscription: {
		kind: "affinity-inscription",
		speaker: "Cairn Inscription",
		affinity: "dragon",
		flag: CAIRN_INSCRIPTION,
		needsFlag: "trial",
		gateLine: "The letters match the empty outline of a Thorn Mark.",
		lines: [
			"The Thorn Mark settles into the carving. The names on the stone are the builders' and the beast's, side by side.",
			"Dragon breath pours through armor. Ice cools the old blood. The hearth answers to a name spoken freely.",
		],
	},
	meridian_inscription: {
		kind: "affinity-inscription",
		speaker: "Meridian Inscription",
		affinity: "celestial",
		flag: MERIDIAN_INSCRIPTION,
		needsFlag: CAIRN_COMPLETE,
		gateLine: "Half the lettering has burned away. The last line points to the buried hearth in Ashenbarrow.",
		lines: [
			"You finish the line with the name learned in the vault. A star answers in the water.",
			"Void cuts through starlight. Wait at the marker on the east bank if there is still daylight.",
		],
	},
	meridian_wait: { kind: "wait-for-night" },
	cairnmaw_trial: {
		kind: "encounter",
		encounterId: "cairnmaw_trial",
		speaker: "Buried Hearth",
		doneLines: [],
		lines: ["A current of hot air rises through the cairn. Cold magic can cool the earth around it."],
		offerLine: "Speak the keeper's name and challenge it?",
		commitLabel: "Call the keeper",
		needsFlag: CAIRN_INSCRIPTION,
		gateLine: "The hearth stays cold. Try the inscription by the path with a Thorn Mark.",
	},
	vesperion_trial: {
		kind: "encounter",
		encounterId: "vesperion_trial",
		speaker: "Meridian Basin",
		doneLines: [],
		lines: ["Something stirs below the stars reflected in the basin."],
		offerLine: "Answer the reflection and challenge it?",
		commitLabel: "Answer the star",
		needsFlag: MERIDIAN_INSCRIPTION,
		needsNight: true,
		nightLine: "Daylight washes out the reflection. The marker on the east bank is a good place to wait.",
		gateLine: "The surface is still. The inscription by the shore may explain why.",
	},
	starter_emberkit: { kind: "starter", speciesId: "emberkit" },
	starter_mirewhelp: { kind: "starter", speciesId: "mirewhelp" },
	starter_briarling: { kind: "starter", speciesId: "briarling" },
	shrine: { kind: "shrine" },
	bed: { kind: "rest" },
	books: { kind: "books" },
	crownpool_rematch: {
		kind: "encounter",
		encounterId: "crownpool_rematch",
		speaker: "Echo of the Pool",
		doneLines: [],
		lines: ["The crown's reflection breaks into two ripples. The king gathers a wave after its guard falls. Brace or switch before it breaks."],
		offerLine: "Call the two echoes from the water?",
		commitLabel: "Call the echoes",
		needsFlag: "defeated_slime_king",
		gateLine: "Only the king's first defeat can wake an echo.",
	},
	slime_king: {
		kind: "encounter",
		encounterId: "slime_king",
		speaker: "",
		doneLines: ["The basin is quiet now. Relic-light ripples without threat."],
		lines: [],
		offerLine: "Challenge the Slime King?",
		commitLabel: "Challenge",
		needsStarter: true,
		gateLine: "Something vast shifts in the water — not yet your fight.",
	},
	goblin_scout: {
		kind: "encounter",
		encounterId: "goblin_scout",
		speaker: "Scout",
		doneLines: ["You already proved your road-manners. The camp remembers."],
		lines: ["I can show you the Wildwood paths — or we can settle it with pacts."],
		offerLine: "Will you duel me?",
		commitLabel: "Duel",
		gateLine: "Another time. The west gate is marked.",
	},
	goblin_king: {
		kind: "encounter",
		encounterId: "goblin_king",
		speaker: "Goblin King",
		doneLines: ["The compact holds. My beasts sleep."],
		lines: ["A diplomatic compact, beast against beast."],
		offerLine: "Will you accept the compact?",
		commitLabel: "Accept the duel",
		needsFlag: "trial",
		gateLine: "Bring a Thorn Mark if you want a king's duel. Until then — trade, or leave.",
	},
};

/** The set of interact ids the registry knows how to handle. */
export function knownInteractIds(): Set<string> {
	return new Set([...Object.keys(WARP_TABLE), ...Object.keys(SIGN_TEXTS), ...Object.keys(CHEST_LOOT), ...Object.keys(SPECIAL_INTERACTIONS), ...ELDERHALL_REVISITED_INTERACT_IDS, ...ROAD_IDS]);
}

/**
 * Static lines for an NPC, or an action for the engine to perform.
 * `pages` returning an empty array means the NPC has nothing to say here.
 */
export type NpcDialog =
	| { kind: "lines"; speakerless?: boolean; pages: (ctx: DialogContext) => string[] }
	| { kind: "action"; action: "inn" | "shop" | "warden" | "briar-survey" };

export const NPC_DIALOGS: Record<string, NpcDialog> = {
	maren: {
		kind: "lines",
		pages: ({ flags }) => {
			if (!flags.starter) {
				return [
					"The Crown cracked. We did not. That is the whole of our order.",
					"Walk west to the Binding Grove. Three beasts have waited the night. Speak a pact. Then the road is yours.",
				];
			}
			if (flags.road_rescue && !flags.trial) {
				return [
					flags.road_waymark ? "A guide lamp on the Briar fork. Even the innkeeper saw it from the lane."
						: flags.road_shelter ? "Lise is counting wings at the shop. She says the nest took a single plank."
						: "One little wing, and you stopped the whole journey for it. A good beginning.",
					"Watch the grass south of the Briar well during afternoon rain. A Mothwisp’s Light can pierce Metal. Go north through the Wildwood to meet Cael.",
				];
			}
			if (!flags.trial) {
				return [
					"Good. A pact is a name you intend to keep. Young companions gain extra EXP below level ten and recover after wild battles through level twelve.",
					"Bind a Dewslime in Briar Road’s tall grass. At level eight it can grow into Bogslime. Then take the Wildwood north to Thornkeep for Warden Cael’s trial.",
				];
			}
			return [
				"The Thorn Mark sits well on you. A warm stair in southern Ashenbarrow leads to a vault the old wardens sealed.",
				"Follow the cairn’s inscriptions. The old wardens kept the names of their companions beside their own.",
			];
		},
	},
	// The guild map reuses Maren with her own id; same person, same lines.
	maren_guild: {
		kind: "lines",
		pages: (ctx) => (NPC_DIALOGS.maren as Extract<NpcDialog, { kind: "lines" }>).pages(ctx),
	},
	guard: {
		kind: "lines",
		pages: ({ flags }) => [
			flags.starter
				? "Road's open. If the grass sings, you already know what that means."
				: `The road needs a pact-beast. Find Elder Maren ${marenLandmark(isElderhallCandidateBuild())}, or follow the path west to the Binding Grove.`,
		],
	},
	lise: {
		kind: "lines",
		pages: () => [
			"Inns take crowns. Shrines take nothing but a moment. I know which I'd trust.",
			"If you see my cousin on the road, tell her the well's still sweet.",
		],
	},
	innkeep: { kind: "action", action: "inn" },
	shopkeep: { kind: "action", action: "shop" },
	wayfarer: { kind: "action", action: "briar-survey" },
	sela_westroad: { kind: "lines", pages: ({ flags }) => flags.westroad_watch_first_win ? [
		"Cael's western mark led us here. The Quiet Heart answered you and opened Ashvale's gate.",
		"Take the gate past the waystation. Find me at the sanctuary lantern if you want me beside you.",
	] : flags.ending_seen ? [
		"I keep the bridge open for anyone who comes from the ash. Cael said the Crown was a rumor. He never said the road was empty.",
		"Down there are three marks: a keeper, a traveler, and someone who stayed. Put their notes in order, and the inner door will answer.",
	] : ["This is an old road. It ends in the ash and starts somewhere older."] },
	sela_sanctuary: { kind: "lines", pages: ({ flags }) => flags.manor_truth_revealed ? ["I thought keeping the door shut was the same as keeping everyone safe. Thank you for showing me the difference.", "Come on. The way back is open, and I want to see what the road became."] : flags.westroad_watch_first_win ? ["The manor has been waiting for the Quiet Heart's note. I have been waiting longer.", "The lantern is ready. Speak with me there if you want me beside you when the door opens."] : ["This grove once marked the last safe place before Ashvale. We need the Quiet Heart's note before the manor will hear us."] },
	reedcutter: {
		kind: "lines",
		pages: () => [
			"Fenwitch walks the peat when the mist sits low. Pale eyes. Don't follow them off the bridge.",
			"The little lanterns are another matter. At dusk look southeast of the bridge. A companion with Water or Light affinity can bring one close without chasing it.",
		],
	},
	tallow: {
		kind: "lines",
		pages: ({ flags }) => [
			flags.road_shelter ? "I trim the little wick while Lise sews at your cottage. I’d rather tend a hundred lanterns than thread one needle." :
			flags.road_waymark ? "I borrow my first flame each night from the lamp you hung by the fork." :
			"At dusk the mothwisps leave the hedge. Keep your lantern hooded and the hollowowls will watch from the old ward-lamp.",
			"My grandmother swore that lamp was set by the first Hollowmere wardens. Touch it only when you mean to keep its watch.",
		],
	},
	cael: { kind: "action", action: "warden" },
	cael_trial: { kind: "action", action: "warden" },
	keep_guard: {
		kind: "lines",
		pages: () => ["Hall’s through the east cottage. Galeskip learns Flickerspark at seven, but Metal hits it hard. Try the south edge of Wildwood. Mothwisp resists Metal and learns Lumen at nine."],
	},
	goblin_trader: {
		kind: "lines",
		pages: () => ["Scrap for sale, stories for free. The camp keeps to itself — unless you pick a fight."],
	},
};

/** Talk ids the registry knows. */
export function knownTalkIds(): Set<string> {
	return new Set([...Object.keys(NPC_DIALOGS), ...BRAMBLE_APPEARANCES.map(({ id }) => id)]);
}

/**
 * The Warden trial team, as the content promises it: a party below the
 * advised level meets a lighter trio (the advisory "this goes lighter" is
 * real), a prepared party meets the full 9/9/12 line.
 */
export const WARDEN_TRIAL_TEAM: { speciesId: string; level: number }[] = [
  { speciesId: "ironnewt", level: 9 },
  { speciesId: "chapelite", level: 9 },
  { speciesId: "keepdrake", level: 12 },
];

export function wardenTeamLevels(strongestLevel: number): number[] {
  const adjust = strongestLevel < 10 ? -1 : 0;
  return WARDEN_TRIAL_TEAM.map((foe) => Math.max(1, foe.level + adjust));
}

/** Never tell a Pactwarden to use an unequipped technique or a fallen ally. */
function trialCounsel(party: readonly Beast[]): string {
	const ready = party.filter(beast => beast.hp > 0);
	const canCast = (beast: Beast, skill: string) =>
		beast.skills.includes(skill) && beast.mp >= SKILLS[skill]!.mp;
	if (ready.length < party.length) return "Rest first. Fallen companions cannot take the field.";
	if (ready.length < 3) return "Mothwisp resists Metal. At nine it learns Lumen, a healing spell.";
	if (ready.some(beast => beast.speciesId === "galeskip")) {
		return "Metal hits Galeskip hard. Pass Ward to it from a braced ally.";
	}
	if (ready.some(beast => beast.speciesId === "mothwisp" && canCast(beast, "lumen"))) {
		return "Mothwisp resists Metal. Save enough mana for Lumen to heal it.";
	}
	if (ready.some(beast => canCast(beast, "soak") && canCast(beast, "flickerspark") &&
		beast.mp >= SKILLS.soak.mp + SKILLS.flickerspark.mp)) {
		return "You have both moves ready. Look for Conduct while the foe is wet.";
	}
	const light = ready.find(beast => SPECIES[beast.speciesId]?.elements[0] === "light");
	if (light) return `${SPECIES[light.speciesId]!.name} can strike with Light without spending mana.`;
	return "Brace, then switch to a companion with no condition to pass Ward.";
}

export function wardenPages(ctx: DialogContext, approach: "square" | "hall", party: readonly Beast[] = []): string[] {
	const pages = [`I keep Thornkeep's road. Bring three rested companions around level ten. Brace before Ironbite. ${trialCounsel(party)}`];
	const counter = "All wear Metal. Use Fire or Lightning, or strike with Light. Try Flickerspark after Soak.";
	if (ctx.strongestLevel < 10) {
		pages.push(
			`${counter} Your beast has weathered ${ctx.strongestLevel} season${ctx.strongestLevel === 1 ? "" : "s"}. Below ten, my three ease off — from ten, full strength. Iron. Chapel. Drake.`,
		);
	} else {
		pages.push(`Three of mine against yours — Iron. Chapel. Drake. ${counter}`);
	}
	pages.push(approach === "square"
		? "We'll put your pact to the test inside Warden's Hall."
		: "When you're ready, we'll begin here in the hall.");
	return pages;
}

/**
 * Content-coherence gate: every talk/interact id any map references must have
 * a registry entry, and every chest must hold a real item. A typo here used
 * to compile, validate, and silently no-op.
 */
export function validateInteractions(maps: Record<string, MapDef>): string[] {
	const errors: string[] = [];
	const talkIds = knownTalkIds();
	const interactIds = knownInteractIds();
	for (const [mapId, map] of Object.entries(maps)) {
		for (const npc of map.npcs) {
			if (!talkIds.has(npc.talk)) errors.push(`map ${mapId}: npc ${npc.id} talks as "${npc.talk}" — no registry entry`);
		}
		for (const obj of map.objects) {
			if (!obj.interact) continue;
			if (!interactIds.has(obj.interact)) errors.push(`map ${mapId}: object ${obj.id} interacts as "${obj.interact}" — no registry entry`);
		}
	}
	for (const [id, loot] of Object.entries(CHEST_LOOT)) {
		if (!ITEMS[loot.item]) errors.push(`chest ${id}: unknown loot item ${loot.item}`);
	}
	return errors;
}
