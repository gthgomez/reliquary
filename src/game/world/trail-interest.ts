import { SPECIES } from "../content.ts";
import type { Beast } from "../types.ts";
import { BRIAR_SIGHTING } from "./briar-habitats.ts";

/** The idle turn and pet response share a local point of interest. No quest
 * flag changes until the player actually visits it and makes a choice. */
export function trailInterest(map: string, x: number, y: number,
  flags: Readonly<Record<string, boolean>>, partner: Beast) {
  const near = (tx: number, ty: number) => Math.abs(x - tx) + Math.abs(y - ty) <= 6;
  if (map === "grove" && near(8, 6)) {
    return { x: 8, y: 3, line: "The little brass sun above the pennants answers with a glint." };
  }
  if (map === "elderhall" && near(11, 6)) {
    return { x: 11, y: 4, line: flags.road_waymark
      ? "The bell catches a flicker from the lamp you lit."
      : "A breeze carries the scent of briars through the north gate." };
  }
  if (map !== "briar_road") return;
  const wild = BRIAR_SIGHTING.object;
  if (!flags[BRIAR_SIGHTING.flag] && near(wild.x, wild.y)) {
    return { x: wild.x, y: wild.y, line: "Beneath the ferns, two ears twitch beside a fallen berry." };
  }
  if (!flags.road_rescue && near(15, 11)) {
    const affinity = SPECIES[partner.speciesId]?.elements[0];
    const line = affinity === "ember" ? "A spark jumps toward the pitch on the stuck wheel."
      : affinity === "tide" ? "A trickle runs under the cart wheel. The wood begins to lift."
      : affinity === "verdant" ? "Two tendrils reach toward the old axle."
      : "There’s a soft tapping under the broken cart.";
    return { x: 15, y: 11, line };
  }
}
