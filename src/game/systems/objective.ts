/**
 * One shared rule for the current story objective. Pure so it is testable and
 * revivable from any engine state without touching content or save layout.
 */
export const stonesHint = "One carved stone lies three steps north and two east of the well. Its twin is five north and one west of the cart.";

export type ObjectiveFlags = {
  starter?: boolean;
  trial?: boolean;
  road_letter?: boolean;
  road_rescue?: boolean;
  road_shelter?: boolean;
  road_waymark?: boolean;
  road_drain?: boolean;
  road_rainwing?: boolean;
  briar_sighting_met?: boolean;
  westroad_keeper_answered?: boolean;
  westroad_traveler_answered?: boolean;
  westroad_bell_answered?: boolean;
  westroad_watch_first_win?: boolean;
  sela_pledged?: boolean;
  manor_truth_revealed?: boolean;
};

function ashvaleObjective(flags: ObjectiveFlags) {
  if (flags.manor_truth_revealed) return {
    summary: "Ashvale's witness has spoken",
    detail: "Speak with Sela at Autumn Sanctuary or return to the rest of Hollowmere.",
  };
  if (flags.sela_pledged) return {
    summary: "Find Ashvale's west mirror",
    detail: "Enter Ashvale Manor and find the oval mirror in its western room.",
  };
  if (flags.westroad_watch_first_win) return {
    summary: "Meet Sela at Autumn Sanctuary",
    detail: "Take the gate at the east end of Westroad and meet Sela at Autumn Sanctuary.",
  };
  if (flags.westroad_bell_answered) return {
    summary: "Answer the Quiet Heart",
    detail: "Through the inner grate in the Hushed Gallery, call the guardian at the basin.",
  };
  if (flags.westroad_traveler_answered) return {
    summary: "Name the one who stayed",
    detail: "The last mark waits at the northern shrine in the Hushed Gallery.",
  };
  if (flags.westroad_keeper_answered) return {
    summary: "Find the traveler’s mark",
    detail: "Listen to the well on the east side of the Hushed Gallery.",
  };
}

export function currentObjective(flags: ObjectiveFlags): string | null {
  if (!flags.starter) {
    return "Speak a pact at the Binding Grove, west of Elderhall.";
  }
  if (!flags.trial) {
    return "Travel from Briar Road through the Wildwood to Warden Cael in Thornkeep.";
  }
  return ashvaleObjective(flags)?.detail ?? "Seek the Hollow Crown. Take the cave sign south of the keep inn into Ashenbarrow. The southwest grate leads to Sela on Westroad.";
}

export function objectivePreview(flags: ObjectiveFlags, mapId: string): string | null {
  if (!flags.starter) {
    if (mapId === "home") return "Leave the cottage";
    if (mapId === "elderhall") return "Go west to Binding Grove";
    if (mapId === "grove") return "Make a pact";
    return "Find the Binding Grove";
  }
  if (!flags.trial) {
    if (mapId === "grove") return "Return east to Elderhall";
    if (mapId === "thornkeep" || mapId === "warden_hall") return "Find Warden Cael";
    if (mapId === "briar_road" || mapId === "wildwood") return "Continue north to Thornkeep";
    return "Travel north to Thornkeep";
  }
  const next = ashvaleObjective(flags);
  if (next) return next.summary;
  if (mapId === "hollowmere_underway") return "Find the keeper’s mark";
  if (mapId === "westroad") return "Meet Sela at the bridge";
  if (mapId === "ashenbarrow") return "Find the southwest grate";
  return "Rest or travel beyond the ash";
}

export function marenLandmark(candidate: boolean): string {
  return candidate ? "beside the village well" : "near the Chapter House";
}

/** Optional directions for the player's current surroundings, not saved state. */
export function objectiveHint(flags: ObjectiveFlags, place: string): string | null {
  if (!flags.starter) {
    if (place === "Rowan's Cottage") return flags.road_letter
      ? "Lise’s cart can wait for a companion. Leave through the doorway below and walk west to the Grove."
      : "The note on the table is optional. Leave through the doorway at the bottom of the cottage, then follow the village path west.";
    if (place === "Elderhall") return "The Binding Grove is west. Follow the village path through the opening beside the grove sign; Elder Maren nearby can offer optional guidance.";
    if (place === "Binding Grove") return "Stand beside a creature and face it, then press Z or Enter, or tap A, to inspect it. You can inspect all three before making a pact.";
    return "Return to Elderhall and follow its western path to the grove.";
  }
  if (place === "Ashenbarrow") return flags.trial
    ? "Westroad lies behind the grate in the southwest. A split stone in the northwest hides another stair."
    : "The north exit leads to Thornkeep. Inspect the split stone in the northwest to find a buried stair.";
  if (place === "Briar Road" || place === "Elderhall") {
    const unresolved = flags.road_rescue && !flags.road_shelter && !flags.road_waymark;
    if (unresolved) return "One board remains. Hang a lamp at the rope post or help Aunt Lise build a shelter beside the Elderhall shop.";
    if (place === "Briar Road" && flags.road_rescue && !flags.road_drain)
      return stonesHint + " Approach with a companion.";
    if (place === "Briar Road" && (flags.road_rescue || flags.road_letter) && !flags.road_rainwing && flags.road_drain)
      return "Afternoon showers gather after 1:15 PM. Look for moths two steps east of the well before 3:15 PM.";
  }
  if (!flags.trial) {
    if (place === "Binding Grove") return "Return east to Elderhall. The northern road leads onward.";
    if (place === "Elderhall") return "Follow the road north out of the village to Briar Road. Open Party in the Lantern to see your companion.";
    if (place === "Briar Road") return "Follow the road north to the Wildwood. Tall grass can hide wild beasts. Weaken one before using Bind with a sigil."
      + (flags.road_rescue ? "" : " Listen for a tap at the cart east of the well.")
      + (flags.briar_sighting_met ? "" : " A young Gutterrat watches from the fern shade west of the road.");
    if (place === "Wildwood") return "Continue north through the Wildwood to Thornkeep.";
    if (place === "Thornkeep") return "Find Warden Cael in the keep or the Warden's Hall.";
    return null;
  }
  if (!flags.westroad_watch_first_win && place === "Hollowmere Westroad")
    return "Sela stands at the bridge. The lower grate east of her leads to the Hushed Gallery.";
  if (!flags.westroad_keeper_answered && place === "The Hushed Gallery")
    return "Read the tablet in the west, then look for a carving just below it.";
  if (!flags.manor_truth_revealed && place === "Autumn Sanctuary") {
    return flags.sela_pledged ? "The manor gate stands at the top of the sanctuary path."
      : "Sela's lantern is east of the central path. Speak with her to hear why the manor is waiting.";
  }
  return null;
}
