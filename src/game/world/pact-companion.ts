import { SPECIES } from "../content.ts";
import { awardBond } from "../systems/companion-development.ts";
import type { Beast, MapDef, Temperament } from "../types.ts";
import { isNight } from "./world-time.ts";

type Flags = Record<string, boolean>;
type Reading = Readonly<Flags>;
type Company = readonly Beast[];

const walking = "pact:walking:";
const tuckedAway = "pact:resting";
const mark = (id: string, uid: string) => "pact:" + id + ":" + uid;

/** The travel choice is independent of the party's lead and of combat order.
 * Keep a temporarily unavailable preference for a returning or revived companion. */
export function walkingPartner(party: Company, flags: Reading): Beast | undefined {
  if (flags[tuckedAway]) return;
  return party.find(b => b.hp > 0 && flags[walking + b.uid]) ?? party.find(b => b.hp > 0);
}

export function chooseWalker(party: Company, flags: Flags, uid: string | null): boolean {
  if (uid === null) {
    if (flags[tuckedAway]) return false;
    flags[tuckedAway] = true;
    return true;
  }
  if (!party.some(b => b.uid === uid && b.hp > 0)) return false;
  if (!flags[tuckedAway] && flags[walking + uid]) return false;
  for (const key of Object.keys(flags)) if (key.startsWith(walking)) delete flags[key];
  delete flags[tuckedAway];
  flags[walking + uid] = true;
  return true;
}

const habits = {
  keen:     ["Inquisitive", "tilts toward every small sound", "listens for a hollow tapping sound and finds your acorn"],
  wild:     ["Playful", "bounces in place and waits for you", "leaps after the acorn and brings back two"],
  calm:     ["Gentle", "breathes in time with you", "nudges the acorn slowly back into your palm"],
  sage:     ["Thoughtful", "pauses to study the shape of your shadow", "waits for the acorn to stop rolling and turns it over twice"],
  fierce:   ["Daring", "steps toward the next sound before you do", "catches the acorn before it touches the ground"],
  stalwart: ["Steady", "matches your stride, step for step", "rolls the acorn back in a perfectly straight line"],
  lucid:    ["Dreamy", "follows a speck of light across the path", "sends the acorn rolling in a wide, lazy spiral"],
  warding:  ["Watchful", "listens a moment before taking the next step", "inspects the acorn from all sides before tapping it home"],
} as const satisfies Record<Temperament, readonly [string, string, string]>;

export function natureOf(beast: Beast) {
  const [nature, idle, play] = habits[beast.temperament];
  return { nature, idle, play };
}

export const campActions = ["pet", "feed", "play", "rest"] as const;
export type CampAction = typeof campActions[number];
const mementos = {
  pet: "A first touch, when a small head leaned into your hand.",
  feed: "A piece of bread shared on the road.",
  play: "An acorn passed back and forth until the light faded.",
  rest: "A quiet watch at your side.",
  road: "The long grass on Briar Road, higher than it looked from the gate.",
  well: "Two reflections in the old village well.",
  grove: "Back beneath the pennants, the stones still warm.",
  water: "Ripples at the edge of the Mirefen crossing.",
  dusk: "The first lanterns along a dark path.",
  watch: "The high walls of Thornkeep after the trial.",
} as const;

/** Use the existing bond economy. One small award per shared first, even
 * across unequipping the follower, renames, evolution and save round-trips.
 * The travel ration is narrative. It never silently consumes a healing item. */
export function shareCamp(party: Company, flags: Flags, uid: string, act: CampAction) {
  const b = party.find(b => b.uid === uid);
  if (!b || b.hp <= 0 || !campActions.includes(act)) return;
  const k = mark(act, uid);
  const fresh = !flags[k];
  let gain = 0;
  if (fresh) {
    flags[k] = true;
    const { previous, current } = awardBond(b, 1);
    gain = current - previous;
  }
  const element = SPECIES[b.speciesId]?.elements[0];
  const response = {
    pet: element === "ember" ? "warms your fingers with a little puff of heat"
      : element === "tide" ? "leaves a cool bead of water in your palm"
      : element === "verdant" ? "uncurls a new leaf against your wrist"
      : "leans into your hand and closes both eyes",
    feed: fresh ? "takes half your bread, leaving the softer half for you" : "picks up a crumb and offers it back",
    play: natureOf(b).play,
    rest: isFirstPact(flags, uid) ? "settles against you, just as the Grove falls quiet at dusk"
      : "keeps watch while you close your eyes for a moment",
  }[act];
  return { line: b.nickname + " " + response + ".", gain, fresh };
}

/** A round costs no resources, never consumes battle RNG and has no timer. */
export function acornGame(beast: Beast, round: number) {
  const places = ["Cup", "Leaf", "Boot"] as const;
  const clues = [
    "A little rattle comes from the tin.",
    "The green stem on the ground twitches.",
    "There’s a lump under your laces.",
  ] as const;
  const spot = (beast.temperament.length + Math.max(0, Math.trunc(round))) % places.length;
  return { places, answer: places[spot]!, clue: clues[spot]! };
}

function isFirstPact(flags: Reading, uid: string): boolean {
  return Boolean(flags["first_pact_uid:" + uid]);
}

/** Ambient observations never touch RNG, award currency or change the path.
 * Called only after a committed step. No strings, distances or counters grow
 * with time, except for the finite set of shared landmarks. */
export function observePactStep(party: Company, flags: Flags, scene: MapDef, minutes: number, x: number, y: number) {
  const beast = walkingPartner(party, flags);
  if (!beast) return;
  const uid = beast.uid;
  const map = scene.id;
  const remember = (id: keyof typeof mementos) => { flags[mark(id, uid)] = true; };
  if (map === "briar_road") remember("road");
  if (map === "elderhall" && scene.objects.some(o =>
    o.id === "well" && Math.abs(x - o.x) + Math.abs(y - o.y) === 1)) remember("well");
  if (map === "grove" && flags[mark("road", uid)]) remember("grove");
  if (map === "mirefen" && scene.ground[y]?.[x] === "=") remember("water");
  if (map === "thornkeep" && flags.trial) remember("watch");
  if (isNight(minutes) && ["elderhall", "briar_road", "thornkeep", "wildwood", "mirefen"].includes(map)) remember("dusk");
}

export function sharedMemories(b: Beast, flags: Reading): string[] {
  const out: string[] = [];
  if (isFirstPact(flags, b.uid)) out.push("The first promise spoken under the old oak.");
  for (const [id, line] of Object.entries(mementos)) if (flags[mark(id, b.uid)]) out.push(line);
  if (flags["road_rescue_UID:" + b.uid]) out.push("A Mothwisp, lifted free beneath a cart wheel.");
  if (b.deeds) out.push(b.deeds === 1 ? "Your first battle deed together." : b.deeds + " deeds on the road together.");
  for (const id of b.evolutionHistory ?? []) {
    if (SPECIES[id]) out.push("A new shape, with the same eyes you knew as " + SPECIES[id]!.name + ".");
  }
  return out;
}

export function pactEvolutionLine(flags: Reading, uid: string): string {
  if (flags["road_rescue_UID:" + uid]) return "A wing brushes your wrist, as soft as the moth you freed together.";
  if (flags[mark("play", uid)]) return "An old acorn rolls back to you. The game is still yours.";
  if (flags[mark("feed", uid)]) return "Half the bread is still set aside for you.";
  if (flags[mark("pet", uid)] || flags[mark("rest", uid)]) return "A familiar weight settles against your hand.";
  return isFirstPact(flags, uid) ? "For a heartbeat the air smells of the old oak." : "";
}

export function groveGreeting(id: string, party: Company, box: Company, flags: Reading) {
  const founder = party.find(b => isFirstPact(flags, b.uid)) ?? box.find(b => isFirstPact(flags, b.uid));
  const signal = id === "emberkit" ? "A tiny flame traces your footsteps."
    : id === "mirewhelp" ? "A quiet trill breaks the stillness."
    : "Two leaves lift in greeting.";
  if (!founder) return signal;
  const partner = walkingPartner(party, flags);
  if (founder.uid !== partner?.uid) return signal + " The little face turns toward " + founder.nickname + "’s stone.";
  return signal + " " + founder.nickname + (flags.trial
    ? " touches the Thorn Mark to the waiting stone."
    : " answers with the sound you first heard beneath the oak.");
}

export function campObservation(b: Beast, map: string, flags: Reading, minutes: number): string {
  const name = b.nickname;
  const element = SPECIES[b.speciesId]?.elements[0];
  if (b.hp <= 0) return name + " needs help. Rest at a shrine or use Phoenix Ash.";
  if (flags["road_rescue_UID:" + b.uid] && map === "briar_road") return name + " looks back at the cart. Two flecks of gold are still on the rim.";
  if (map === "grove" && isFirstPact(flags, b.uid)) return name + " rests beside the stone where you made your promise.";
  if (element === "ember" && ["home", "inn_in", "keep_inn"].includes(map)) return name + " curls close to the hearth. The coals glow a little brighter.";
  if (element === "tide" && ["mirefen", "crownpool", "elderhall"].includes(map)) return name + " listens for water. Each drop brings a ripple along the crest.";
  if (element === "verdant" && ["briar_road", "wildwood", "grove"].includes(map)) return name + " brushes the grass. The tallest blades bend to listen.";
  if (map === "thornkeep" && !flags.trial) return name + " hears metal ring across the yard. A good place to think about who can take the hit.";
  if (isNight(minutes)) return name + " sits so close you can see the stars reflected in both eyes.";
  return name + " " + natureOf(b).idle + ".";
}
