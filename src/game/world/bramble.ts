import type { MapDef, MapNpc } from "../types.ts";

/** Story phase conditions for Bramble's appearances. These are declarative
 * so the world layer can keep one mutually exclusive actor at each milestone. */
export interface BrambleAppearance {
  readonly id: BrambleDialogueId;
  readonly mapId: string;
  readonly x: number;
  readonly y: number;
  readonly requiredFlags?: readonly string[];
  readonly excludedFlags?: readonly string[];
  readonly animation: "dance" | "danceAlt" | "rest" | "thoughtful" | "idle";
}

export type BrambleDialogueId =
  | "bramble_intro"
  | "bramble_act2"
  | "bramble_act3"
  | "bramble_act4"
  | "bramble_act5"
  | "bramble_lantern_verse";

export type BrambleExpression = "cheerful" | "excited" | "surprised" | "thoughtful" | "concerned" | "heartfelt";

export interface BrambleMemory {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly mapId: string;
}

export const BRAMBLE_MEMORIES: readonly BrambleMemory[] = [
  {
    id: "bramble_songbook",
    title: "A Song Kept Safe",
    text: "Bramble's first page for a travelling songbook: a promise to carry Hollowmere's music and voices along every road.",
    mapId: "elderhall",
  },
  {
    id: "bramble_lantern_verse",
    title: "The Last Note at the Lantern",
    text: "Innmother Cald knew the reed-cutter's song Bramble remembered from his aunt. At the Quiet Lantern they left the final beat open so any traveler could answer.",
    mapId: "inn_in",
  },
] as const;

export const BRAMBLE_APPEARANCES: readonly BrambleAppearance[] = [
  {
    id: "bramble_intro", mapId: "elderhall", x: 14, y: 6,
    excludedFlags: ["starter", "ending_seen"], animation: "dance",
  },
  {
    id: "bramble_act2", mapId: "briar_road", x: 12, y: 14,
    requiredFlags: ["starter"], excludedFlags: ["trial", "ending_seen"], animation: "danceAlt",
  },
  {
    id: "bramble_act3", mapId: "thornkeep", x: 12, y: 6,
    requiredFlags: ["ending_seen"], excludedFlags: ["bramble_left_keep"], animation: "dance",
  },
  {
    id: "bramble_act4", mapId: "keep_inn", x: 7, y: 6,
    requiredFlags: ["ending_seen", "bramble_left_keep"], excludedFlags: ["bramble_left_inn"], animation: "rest",
  },
  {
    id: "bramble_act5", mapId: "elderhall", x: 14, y: 6,
    requiredFlags: ["ending_seen", "bramble_left_keep", "bramble_left_inn"], animation: "thoughtful",
  },
] as const;

export const BRAMBLE_LANTERN_VISIT = {
  id: "bramble_lantern_verse", mapId: "inn_in", x: 3, y: 5,
  requiredFlags: ["ending_seen", "bramble_left_keep", "bramble_left_inn", "bramble_complete"], animation: "rest",
} as const satisfies BrambleAppearance;
const lanternGuest: MapNpc = {
  ...BRAMBLE_LANTERN_VISIT, characterId: "bramble", name: "Bramble", sprite: "bramble", talk: BRAMBLE_LANTERN_VISIT.id,
};

const innSceneVariants = new WeakMap<MapDef, MapDef>();

/** The completed fifth encounter sends Bramble inside after dusk. Keep the
 * authored maps immutable and retain their identities between steps. */
export function withBrambleInnAtNight(map: MapDef, night: boolean, flags: Record<string, boolean>): MapDef {
  if (!night || !flags.bramble_complete || (map.id !== "inn_in" && map.id !== "elderhall")) return map;

  let variant = innSceneVariants.get(map);
  if (!variant) {
    const npcs = map.id === "inn_in" ? [...map.npcs, lanternGuest] : map.npcs.filter((npc) => npc.id !== "bramble_act5");
    variant = { ...map, npcs };
    innSceneVariants.set(map, variant);
  }
  return variant;
}

export interface BrambleOffer {
  readonly label: string;
  readonly pages: readonly string[];
  readonly expression: BrambleExpression;
  readonly animation?: "dance" | "danceAlt" | "celebrate" | "laugh" | "thoughtful";
  readonly memory?: BrambleMemory;
  readonly flags?: readonly string[];
}

export interface BrambleDialogue {
  readonly pages: readonly string[];
  readonly expression: BrambleExpression;
  readonly animation?: "greeting" | "talk" | "laugh" | "thoughtful";
  readonly onCompleteFlags?: readonly string[];
  readonly offer?: BrambleOffer;
  readonly afterAnimation?: "celebrate" | "dance" | "danceAlt";
}

const [MEMORY, LANTERN_VERSE] = BRAMBLE_MEMORIES;

export function isBrambleDialogueId(id: string): id is BrambleDialogueId {
  return id === BRAMBLE_LANTERN_VISIT.id || BRAMBLE_APPEARANCES.some((appearance) => appearance.id === id);
}

/** Commit the departure marker only when leaving the map where the just-finished
 * act took place; this preserves its world animation until the player walks away. */
export function brambleDepartureFlag(mapId: string, flags: Record<string, boolean>): string | undefined {
  if (mapId === "thornkeep" && flags.bramble_act3 && !flags.bramble_left_keep) return "bramble_left_keep";
  if (mapId === "keep_inn" && flags.bramble_act4 && !flags.bramble_left_inn) return "bramble_left_inn";
  return undefined;
}

export function getBrambleDialogue(id: BrambleDialogueId, flags: Record<string, boolean>): BrambleDialogue {
  switch (id) {
    case "bramble_intro": {
      const returning = Boolean(flags.bramble_met);
      return {
        pages: returning ? [
          "The road is long, friend—good thing I caught that little squeak from the Quiet Lantern sign for my first page. I kept time with my tail all the way through.",
          "Travelers leave bits of Hollowmere behind in their stories. I'm going to keep the music and voices safe, then carry them wherever the road leads.",
          "Listen—the sign's nearly found its chorus. I think it likes being in a songbook.",
        ] : [
          "The road is long, friend. Did you hear that squeak from the Quiet Lantern sign? It was almost a tune, so I tapped it out with my tail before the breeze could carry it off.",
          "I'm Bramble. I want to keep Hollowmere's travelling music and voices safe: a song, a laugh, even the way someone says your name. Then I can carry them along the road.",
          "I haven't made my songbook yet. But that little sign-squeak? That's a first page if ever I heard one!",
        ],
        expression: returning ? "excited" : "cheerful", animation: returning ? "talk" : "greeting",
        onCompleteFlags: ["bramble_met", "bramble_act1"],
        offer: {
          label: "Watch dance",
          pages: ["Two quick tail-taps, a turn, and a jaunty hop. Bramble bows to the sign as if it played along."],
          expression: "excited", animation: "danceAlt",
        },
      };
    }
    case "bramble_act2": {
      const met = Boolean(flags.bramble_met);
      const repeated = Boolean(flags.bramble_act2);
      return {
        pages: repeated ? [
          "Your first-pact verse is safe in my book now. I still catch myself tapping its rhythm whenever I hear the road wind in the grass.",
          "A traveler told the Quiet Lantern that rain makes Briar Road ring like a drum. I listened after the shower—and, well, the rumor has good ears.",
        ] : met ? [
          "There you are! We met by the Quiet Lantern. I heard about your first pact, too; the road sounded brighter after you and your companion set out.",
          "A traveler told the Quiet Lantern that rain makes Briar Road ring like a drum. I listened after the shower—and, well, the rumor has good ears.",
          "I'm adding your first-pact tune to my book. Every voice deserves to travel.",
        ] : [
          "Hi! I don't think we've met—I'm Bramble. I heard your first pact from here; the road has a new note in it, like two voices finding the same tune.",
          "A traveler told the Quiet Lantern that rain makes Briar Road ring like a drum. I listened after the shower—and, well, the rumor has good ears.",
          "I'll keep this brave first step in my songbook. Hollowmere's music and voices ought to travel with you.",
        ],
        expression: repeated ? "thoughtful" : met ? "excited" : "cheerful",
        animation: repeated ? "thoughtful" : "talk",
        onCompleteFlags: ["bramble_met", "bramble_act2"],
        offer: {
          label: "Watch dance",
          pages: ["Bramble taps the road's steady beat with his tail, then spins and lands in a little bow."],
          expression: "excited", animation: "dance",
        },
      };
    }
    case "bramble_act3": {
      const met = Boolean(flags.bramble_met);
      const repeated = Boolean(flags.bramble_act3);
      return {
        pages: repeated ? [
          "Still here in the square? I keep hearing that victory tune between the keep's footsteps. Maybe that's what a song does once a whole town knows it.",
          "I'll keep the refrain safe. It belongs to the road now, as much as to my book.",
        ] : !met ? [
          "Oh! You're the pactkeeper everyone's been talking about. I'm Bramble—I collect Hollowmere's songs and voices, and my tail has been trying to keep up with the victory tune.",
          "The Thorn Mark is real, then! A guard by the hall was humming the tune under their breath. I thought it was a rumor until you came back with the mark.",
          "I'll remember how you and your companion held together. This is the first refrain in my book, and I won't let it get lost.",
        ] : [
          "You came back with the Thorn Mark! I know the victory song is still new, but I heard how you and your companion held together.",
          "A guard by the hall was humming the tune under their breath. I thought it was a rumor until you came back with the mark.",
          "That's the kind of voice my travelling book should keep: not just a champion's name, but the promise shared on the hard road.",
        ],
        expression: repeated ? "thoughtful" : met ? "heartfelt" : "surprised",
        animation: repeated ? "talk" : "thoughtful",
        ...(!repeated ? { afterAnimation: "celebrate" as const } : {}),
        onCompleteFlags: ["bramble_met", "bramble_act3"],
      };
    }
    case "bramble_act4": {
      const repeated = Boolean(flags.bramble_act4);
      return {
        pages: repeated ? [
          "The inn is quiet again. I can still hear old footsteps in the floorboards, tucked between the louder songs.",
          "I added that hush to my notes. A home song needs room for silence, too.",
        ] : [
          "The inn is quiet, but it isn't empty. I can hear footsteps tucked into the floorboards.",
          "A travelling song isn't only a melody. It's the voices that share a table, the ones who make room for a stranger, and the silence that lets a tired friend rest.",
          "When I was small, my aunt hummed an old reed-cutter's work song while she mended my coat. I forgot most of the words, but I can still hear how gently she held the last note.",
          "Your Thorn Mark opened a road. I want my book to remember the people who make a home along it, too.",
        ],
        expression: repeated ? "thoughtful" : "concerned", animation: "talk", onCompleteFlags: ["bramble_act4"],
      };
    }
    case "bramble_act5": {
      const remembered = Boolean(flags.bramble_memory_saved);
      const complete = Boolean(flags.bramble_complete);
      return {
        pages: remembered ? [
          "Back by the Quiet Lantern again! The songbook page is safe in the Chronicle, and I can hear Hollowmere in it whenever I read.",
          "I'll keep listening for the next voice the road brings home. A song travels farther when somebody remembers where it began.",
          "Innmother Cald asked me to hum my aunt's tune. I'll be by the hearth after dusk, if you'd like to hear what she made of it.",
        ] : complete ? [
          "You came back! The last refrain is finished, and I still have that little songbook page ready if you'd like to keep it in the Chronicle.",
          "Whether or not it travels on paper, Hollowmere's songs are already going places with you.",
          "After dusk I sit by Cald's hearth and try to remember the last note of my aunt's song. Come sit with me sometime.",
        ] : [
          "Back by the Quiet Lantern, with a song that has travelled farther than I ever dared to imagine!",
          "Your road gave my songbook its first true page: the promise to carry Hollowmere's music and voices wherever they may be heard.",
          "Thank you for making room for my little dream beside your own. My tail's been tapping the final refrain all the way home.",
          "Cald asked about my aunt's tune when I hummed it outside. I'll try it again by her hearth after dusk.",
        ],
        expression: "heartfelt", animation: "thoughtful", onCompleteFlags: ["bramble_complete"],
        ...(!remembered ? {
          offer: {
            label: "Keep page",
            pages: ["This is the finished page I'd like you to keep. Would you keep it in your Chronicle, so the promise can travel with you?"],
            expression: "heartfelt" as const,
            animation: "danceAlt" as const,
            memory: MEMORY,
            flags: ["bramble_memory_saved"],
          },
        } : {}),
      };
    }
    case "bramble_lantern_verse": {
      const remembered = Boolean(flags.bramble_lantern_verse_saved);
      return {
        pages: remembered ? [
          "Cald leaves a beat for whoever comes in. I do the same now, even when I'm the only one at the hearth.",
          "The words will travel in your Chronicle. I'll carry the tune, and the pause at the end.",
        ] : [
          "I hummed my aunt's tune while Cald turned the bread. She set the loaf down and sang right over my last note.",
          "She said the reed-cutters used to leave that last beat empty. Anyone on the far bank could fill it, even someone too shy to sing a whole verse.",
          "Cald sang the line again and I answered with my tail. For a moment this whole inn sounded like the river.",
        ],
        expression: remembered ? "cheerful" : "heartfelt", animation: "thoughtful",
        ...(!remembered ? {
          offer: {
            label: "Keep verse",
            pages: ["Give the last beat a little room when you write it down. Someone reading on another road might have an answer of their own."],
            expression: "heartfelt" as const,
            memory: LANTERN_VERSE!,
            flags: ["bramble_lantern_verse_saved"],
          },
        } : {}),
      };
    }
  }
}
