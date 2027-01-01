import type { ElementId, MapDef, MapObj } from "../types.ts";
import { RAIN_ROOST } from "./road-sites.ts";
import { isNight, rainfall } from "./world-time.ts";

type BriarSite = {
  id: string;
  name: string;
  speciesId: string;
  affinity: ElementId;
  night: boolean;
  hint: string;
  behavior: string;
  object: MapObj;
};

export const BRIAR_MAP_ID = "briar_road";
const habitat = (id: string, sprite: string, x: number, y: number): MapObj => ({
  id, sprite, x, y, w: 1, h: 1, foot: 1, solid: false, interact: id,
  visual: { width: 0.8, height: 0.8, anchorX: 0.5, anchorY: 1, groundX: 0.5, groundY: 0.85 },
});

export const BRIAR_SITES = [
  {
    id: "briar_seep", name: "Stone Seep", speciesId: "dewslime", affinity: "tide", night: false,
    hint: "By daylight, look west of the road just north of the southern grass for a Dewslime.",
    behavior: "A Dewslime sifts the runoff. When your shadow falls across the stones, it draws itself into a clear little bead.",
    object: habitat("briar_seep", "dewslime", 8, 19),
  },
  {
    id: "briar_perch", name: "Cedar Perch", speciesId: "hollowowl", affinity: "gale", night: true,
    hint: "After dusk, find the cedar roots east of the road, southeast of my post. Listen for a Hollowowl.",
    behavior: "A Hollowowl listens with one eye shut. At the rustle of grass it opens both, then settles back onto the roots.",
    object: habitat("briar_perch", "hollowowl", 14, 21),
  },
] as const satisfies readonly BriarSite[];

export const BRIAR_SURVEY = {
  id: "briar_field_survey",
  name: "Briar Road Field Survey",
  activeFlag: "briar_field_survey_active",
  receipt: "contract:briar_field_survey",
  reward: { crowns: 18, item: "tonic", count: 1 },
} as const;

/** One plainly visible local wildling gives the player a readable choice before
 * the grass based random encounters resume. It stays off the road's walk tiles. */
export const BRIAR_SIGHTING = {
  id: "briar_sighting",
  flag: "briar_sighting_met",
  object: habitat("briar_sighting", "gutterrat", 8, 16),
} as const;

const siteById = new Map<string, BriarSite>(BRIAR_SITES.map((site) => [site.id, site]));
const discoveryFlag = (id: string) => `observed_${id}`;
const surveyFlag = (id: string) => `briar_field_survey_${id}`;
const variants = new WeakMap<MapDef, { day: MapDef; night: MapDef; rain: MapDef }>();

/** The registry includes both objects for scene preparation. The clock selects what can be seen and interacted with. */
export function withBriarHabitats(map: MapDef, worldMinutes: number): MapDef {
  if (map.id !== BRIAR_MAP_ID) return map;
  let scenes = variants.get(map);
  if (!scenes) {
    const forPhase = (night: boolean, rain = false) => ({
      ...map,
      objects: [
        ...map.objects.filter((object) => object.id === RAIN_ROOST.id ? rain
          : !siteById.has(object.id) || siteById.get(object.id)!.night === night),
        BRIAR_SIGHTING.object,
      ],
    });
    // Match the visible afternoon shower. Only three existing grass tiles south
    // of the well change. First-encounter species and grass rates stay intact.
    const rain = forPhase(false, true);
    const damp = map.encounterRegions?.find(region => region.id === "road_damp");
    if (damp) {
      rain.encounterRegions = [{
        id: "road_shower", x: 3, y: 13, w: 3, h: 1, tiles: [","], rate: damp.rate,
        encounters: damp.encounters.map(entry => entry.species === "mothwisp" ? { ...entry, w: 12 } : entry),
      }, ...map.encounterRegions!];
    }
    scenes = { day: forPhase(false), night: forPhase(true), rain };
    variants.set(map, scenes);
  }
  return isNight(worldMinutes) ? scenes.night : rainfall(worldMinutes) > 0 ? scenes.rain : scenes.day;
}

export function briarSite(id: string): BriarSite | undefined {
  return siteById.get(id);
}

export function briarSurvey(flags: Record<string, boolean>) {
  const missing = BRIAR_SITES.filter((site) => !flags[surveyFlag(site.id)]);
  const state = !flags[BRIAR_SURVEY.activeFlag] ? "available" : missing.length ? "active" : "ready";
  return { state, missing } as const;
}

export function startBriarSurvey(flags: Record<string, boolean>): Record<string, boolean> | null {
  if (!flags.starter || flags[BRIAR_SURVEY.activeFlag]) return null;
  return { ...flags, [BRIAR_SURVEY.activeFlag]: true };
}

/** Only explicit observation can establish a discovery or advance an accepted survey. */
export function briarObservation(flags: Record<string, boolean>, mapId: string, id: string, worldMinutes: number) {
  const site = briarSite(id);
  if (!flags.starter || mapId !== BRIAR_MAP_ID || !site || isNight(worldMinutes) !== site.night) return null;
  const first = !flags[discoveryFlag(id)];
  const survey = flags[BRIAR_SURVEY.activeFlag] && !flags[surveyFlag(id)];
  if (!first && !survey) return null;
  return {
    site,
    first,
    survey,
    flags: { ...flags, [discoveryFlag(id)]: true, ...(survey ? { [surveyFlag(id)]: true } : {}) },
  };
}

export function settleBriarSurvey(flags: Record<string, boolean>): Record<string, boolean> | null {
  if (briarSurvey(flags).state !== "ready") return null;
  const next = { ...flags };
  delete next[BRIAR_SURVEY.activeFlag];
  for (const site of BRIAR_SITES) delete next[surveyFlag(site.id)];
  return next;
}
