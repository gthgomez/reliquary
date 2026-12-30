import { SPECIES } from "../content.ts";
import type { Beast } from "../types.ts";
import { awardBond } from "../systems/companion-development.ts";
import { recordSpeciesHabitat } from "../systems/morphology.ts";
import { getRootLineageId, type ChronicleEvent } from "../systems/chronicle.ts";
import { walkingPartner } from "./pact-companion.ts";
import { isNight, rainfall } from "./world-time.ts";

type Flags = Record<string, boolean>;
type RoadHost = {
  flags: Flags;
  mapId: string;
  playerName: string;
  party: Beast[];
  worldMinutes: number;
  seen: Flags;
  habitats: Record<string, string[]>;
  persist(): boolean;
  openDialog(speaker: string, pages: string[], onDone?: () => void,
    npc?: { npcId: string; sprite: string } | null, label?: string, speciesId?: string): void;
};

export function pactGesture(id: string): string {
  switch (id) {
    case "emberkit": return "A tiny coal falls into my palm. It doesn’t burn.";
    case "mirewhelp": return "The dew at our feet rings like a little bell.";
    case "briarling": return "One green tendril knots itself around my cuff.";
    default: return "Two shadows touch beneath the oak.";
  }
}

/** Accessible prompt and location-based actions share the same saved branch. */
export function roadAction(id: string, flags: Flags) {
  switch (id) {
    case "road_letter": return { verb: "Read", label: "Read Aunt Lise’s note" };
    case "road_cart": return { verb: "Inspect", label: flags.road_rescue ? "Inspect the empty cart" : "Inspect the clicking cart" };
    case "road_haul": return { verb: "Inspect", label: flags.road_rescue ? "Inspect the road post" : "Inspect the hauling rope" };
    case "road_rain": return { verb: "Observe", label: "Observe Mothwisp in the rain" };
    case "road_west": case "road_east":
      return flags.road_drain ? { verb: "Enter", label: "Enter the old drain" } : { verb: "Inspect", label: "Inspect the carved stone" };
  }
}

const methods = {
  ember: {
    offer: "Warm the axle", action: "can soften the old pitch around the axle",
    result: "warms the iron until the pitch runs like honey. The wheel turns half an inch.",
  },
  tide: {
    offer: "Float the wheel", action: "can send water under the sunken wheel",
    result: "coaxes a stream under the cart. The wheel rises on a silver bubble.",
  },
  verdant: {
    offer: "Lift with vines", action: "can lift the wheel with a sling of roots",
    result: "twists two roots into a cradle. The wood creaks and the cradle holds.",
  },
};

export function roadHelper(party: Beast[], flags: Flags) {
  const first = walkingPartner(party, flags);
  for (const beast of first ? [first, ...party.filter(b => b !== first)] : party) {
    if (beast.hp <= 0) continue;
    const affinity = SPECIES[beast.speciesId]?.elements.find(e => e === "ember" || e === "tide" || e === "verdant");
    if (affinity) return { beast, affinity, ...methods[affinity] };
  }
}

const choiceHint = "Hang a lamp at the rope post, or take the board to Aunt Lise by the Elderhall shop for a moth shelter.";
const weatherHint = "When the afternoon rain falls, look two steps east of the well. Mothwisps gather there.";
const stonesHint = "Look for a carved stone north of the well and its twin northeast of the cart.";
const outcome = (flags: Flags) => flags.road_shelter ? "The board now roofs a little refuge beside Lise in Elderhall." :
  flags.road_waymark ? "The lamp at the post guides lost travelers through the rain." : choiceHint;

/** All lasting changes require the named final action. The stock dialogue
 * supplies keyboard, screen reader, touch and cancellation behavior. */
export function offerRoadStory(
  g: RoadHost, id: string, cross?: (x: number, y: number) => void, record?: (event: ChronicleEvent) => void,
): boolean {
  const f = g.flags;
  if (id !== "road_lise" && !roadAction(id, f)) return false;
  const seated = id === "road_lise" && f.road_shelter && isNight(g.worldMinutes);
  const map = id === "road_letter" || seated ? "home" : id === "road_lise" ? "elderhall" : "briar_road";
  if (g.mapId !== map) return false;
  const lise = id === "road_lise" ? { npcId: "villager", sprite: "traveler" } : undefined;
  const current = () => g.mapId === map && f === g.flags;
  const say = (title: string, ...pages: string[]) => g.openDialog(title, pages, undefined, lise);
  const finish = (title: string, ...pages: string[]) => {
    if (!g.persist()) pages.push("The lantern couldn’t save. Keep this window open and try Save again.");
    say(title, ...pages);
  };
  const discover = (discoveryId: string) => record?.({ type: "discovery", locationId: map, discoveryId, committed: true });
  if (id === "road_letter") {
    const letter = `${g.playerName}, the cart with my blue rope broke east of the Briar Road well. Something was tapping under the wheel. I couldn’t lift it alone. — Lise`;
    if (f.road_rescue) say("Aunt Lise’s note", "Beneath the last line you draw two moth wings, wide open.", outcome(f));
    else if (f.road_letter) say("Aunt Lise’s note", letter, "A rope and a companion. I can do this.");
    else g.openDialog("Aunt Lise’s note", [letter], () => {
      if (!current() || f.road_letter || f.road_rescue) return;
      f.road_letter = true;
      discover("road_letter");
      finish(g.playerName, f.starter ? "I tuck the note into my cuff. We can lift it together." :
        "I tuck the note into my cuff. First a companion at the Grove, then the road north.");
    }, null, "Keep the note");
    return true;
  }

  const night = isNight(g.worldMinutes);
  if (id === "road_lise" && !f.road_rescue) {
    if (!f.road_letter) return false;
    say("Aunt Lise", night ? "I’m stitching a new rope by lamplight. I can still hear that tapping." :
      "I’m packing food for the road. Did you find my note?", "Follow the north road past the gate, then look east of the well for the broken cart.");
    return true;
  }
  if (!f.starter) {
    say("Briar Road", "Find a companion in the Binding Grove, west of Elderhall, before you go farther.");
    return true;
  }

  if (id === "road_rain") {
    if (rainfall(g.worldMinutes) <= 0) return false;
    const clue = "Each raindrop strikes one wing and rolls to the other. The moth is drinking.";
    const tip = "Mothwisps shelter in the grass just south of here during rain. Light cuts through Metal, and at level nine they learn to heal with Lumen.";
    if (f.road_rainwing) say("Rain on silk", clue, tip);
    else g.openDialog("Rain on silk", [clue], () => {
      if (!current() || !f.starter || f.road_rainwing || rainfall(g.worldMinutes) <= 0) return;
      f.road_rainwing = true;
      const species = SPECIES.mothwisp!;
      g.seen.mothwisp = true;
      g.habitats = recordSpeciesHabitat(g.habitats, species.id, "Briar Road");
      record?.({ type: "sightings", committed: true, lineageId: getRootLineageId(species.id) });
      record?.({ type: "specimenSighted", committed: true, rarity: species.rarity, classification: species.classification });
      discover("road_rainwing");
      finish("Rain on silk", "You sketch the wing in the Reliquary.", tip);
    }, null, "Sketch the wings", "mothwisp");
    return true;
  }

  if (id === "road_east" || id === "road_west") {
    if (!f.road_rescue && !f.road_rainwing && !f.road_drain) {
      say("Carved stone", "A moth is cut into the stone. From beneath it comes the same knock as the cart east of the well.", weatherHint);
      return true;
    }
    const companion = walkingPartner(g.party, f);
    const fromEast = id === "road_east";
    if (!f.road_drain && !companion && !f.road_waymark) {
      say("Carved stone", "Walk with a rested companion to trace the moth’s path through the stone.");
      return true;
    }
    const clue = f.road_drain ? "The worn passage runs beneath the road." : f.road_waymark ?
      "A thread of light from the guide lamp shows a hollow under the stone." :
      `${companion!.nickname} paws at a loose stone. A passage opens underneath.`;
    g.openDialog("The old drain", [clue, fromEast ? "Cross under the road to the west well?" : "Cross under the road to the northeast grass?"], cross ? () => {
      if (!current() || !f.starter) return;
      if (!f.road_drain) {
        if (!f.road_waymark && !walkingPartner(g.party, f)) return;
        f.road_drain = true;
        discover("road_drain");
      }
      if (!g.persist()) {
        say("The old drain", "Your route is open. Save again before traveling.");
        return;
      }
      if (fromEast) cross(5, 9);
      else cross(13, 6);
    } : undefined, null, cross ? "Follow the drain" : undefined);
    return true;
  }

  if (f.road_rescue) {
    const home = id === "road_lise";
    const name = home ? "Aunt Lise" : "The rope post";
    if (id === "road_cart") {
      say("Under the wheel", "Two grains of golden dust glint on the rim. The little moth flew north.", outcome(f), stonesHint);
    } else if (f.road_waymark || f.road_shelter) {
      const memory = home && f.road_shelter ? (night ? "I mend the lining here after dark. See the needle holes? Each one is the width of a moth’s foot." : "I line the refuge with dry moss at sunrise.") :
        !home && f.road_waymark ? (night ? "The guide lamp rocks on its blue rope." : "Two moths are asleep in the lamp hood.") : outcome(f);
      say(name, memory, weatherHint, stonesHint);
    } else {
      const prompt = home ? "With that plank I can roof a refuge for the moths here. It’s the same board you’d use for a road lamp." :
        "A notch in the post fits the loose plank. You could hang a guide lamp here instead of building Lise’s moth shelter in town.";
      g.openDialog(name, [prompt], () => {
        if (!current() || !f.starter || !f.road_rescue || f.road_waymark || f.road_shelter) return;
        f[home ? "road_shelter" : "road_waymark"] = true;
        discover(home ? "road_shelter" : "road_waymark");
        finish(name, home ? "Lise twists the blue rope into a nest. “Find me at your cottage table after dark. I’ll sew the lining there.”" :
          "I hang the lantern across the fork. Its beam shows the mouths of a buried passage.", stonesHint, weatherHint);
      }, lise, home ? "Build the shelter" : "Hang the lamp");
    }
    return true;
  }
  const rope = id === "road_haul";
  const helper = rope ? undefined : roadHelper(g.party, f);
  const knock = "Tap, tap. A Mothwisp’s wing is pinned under the wheel. It falls still when you kneel.";
  if (!rope && !helper) {
    say("Under the wheel", knock, "Lise left a blue rope two steps west of the cart. Use it to lift the wheel by hand.");
    return true;
  }
  const question = helper ?
    `${helper.beast.nickname} ${helper.action}. You can also use Lise’s blue rope two steps west.` :
    "Loop Lise’s rope over the post and use your weight to ease the cart up?";
  g.openDialog("Under the wheel", [knock, question], () => {
    if (!current() || f.road_rescue || !f.starter) return;
    if (helper && (helper.beast.hp <= 0 || !g.party.includes(helper.beast))) return;
    f.road_rescue = true;
    f["road_rescue_" + (helper?.affinity ?? "rope")] = true;
    if (helper) {
      f["road_rescue_UID:" + helper.beast.uid] = true;
      awardBond(helper.beast, 2);
    }
    discover("road_rescue");
    const lift = helper ? `${helper.beast.nickname} ${helper.result}` : "You lean on the rope until the wheel lifts.";
    finish("Under the wheel", `${lift} The moth slips free, touches your wrist and flies away.`,
      "One board comes loose. There’s enough wood for one small kindness.", choiceHint);
  }, null, helper?.offer ?? "Pull the rope");
  return true;
}
