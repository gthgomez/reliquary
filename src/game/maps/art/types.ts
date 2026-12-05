import type { Decoration, MapObj } from "../../types.ts";

export interface WorldMapArt {
  /** Ground paint below the map's established detail, such as ritual stones. */
  underlays?: Decoration[];
  /** Ground paint above established ground detail, or depth-sorted scenery. */
  decorations?: Decoration[];
  /** Artwork fields keyed by an existing object ID. */
  objects?: Record<string, Partial<Pick<MapObj, "sprite" | "visual">>>;
}
