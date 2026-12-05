import type { Decoration, MapObj } from "../../types.ts";
import type { WorldMapArt } from "./types.ts";

function floor(name: string, width: number, height: number): Decoration {
  return { sprite: `world-woodland-${name}`, x: 0, y: 0, w: width, h: height, layer: "ground" };
}

function artwork(
  name: string, width: number, height: number, anchorX: number, anchorY: number,
  groundX = 0.5, groundY = 1,
): Required<Pick<MapObj, "sprite" | "visual">> {
  return {
    sprite: `world-woodland-${name}`,
    visual: { width: width / 16, height: height / 16, anchorX, anchorY, groundX, groundY },
  };
}

const oak = artwork("oak-canopy", 62, 65, 0.5, 62 / 65, 1, 2);
const birch = artwork("birch-canopy", 60, 63, 0.5, 62 / 65, 1, 2);
const mirroredBirch = { ...birch, sprite: "world-woodland-birch-west-canopy" };
const cedar = artwork("cedar-canopy", 56, 70, 0.5, 67 / 70, 1, 2);
const gold = { ...oak, sprite: "world-woodland-gold-canopy" };
const russet = { ...birch, sprite: "world-woodland-russet-canopy" };

export const WOODLAND_ART: Record<string, WorldMapArt> = {
  grove: {
    underlays: [floor("grove-floor", 16, 14)],
    objects: {
      g1: cedar, g2: oak, g3: mirroredBirch, g4: cedar, g5: birch, g6: oak,
      g7: birch, g8: artwork("pact-oak-canopy", 126, 106, 85 / 126, 103 / 106, 0.5, 1.875),
      g9: cedar, g11: oak, g12: cedar, g13: mirroredBirch,
    },
  },
  briar_road: {
    decorations: [floor("briar-verges", 20, 28)],
    objects: {
      b1: cedar, b2: oak, b3: mirroredBirch, b4: cedar, b5: cedar, b6: birch,
      b7: mirroredBirch, b8: cedar, b9: oak, b10: cedar, b11: cedar, b12: birch,
      b13: oak, b14: cedar, b15: mirroredBirch, b16: oak,
      cart_wreck: artwork("cart", 46, 34, 28 / 46, 29 / 34, 0.55, 0.9),
    },
  },
  wildwood: {
    underlays: [floor("wildwood-floor", 22, 22)],
    objects: {
      w1: cedar, w2: mirroredBirch, w3: oak, w4: birch, w5: cedar, w6: oak, w7: cedar, w8: oak,
      w9: oak, w10: cedar, w11: cedar, w12: birch, w13: oak, w14: cedar, w15: cedar, w16: mirroredBirch,
      w17: oak, w18: cedar, w19: oak,
      w20: artwork("wildwood-oak-canopy", 126, 106, 40 / 126, 103 / 106, 1, 1.75),
      cave_mouth: artwork("barrow-mouth", 56, 41, 31 / 56, 35 / 41, 0.5, 0.6875),
    },
  },
  briar_camp: {
    underlays: [floor("camp-floor", 18, 16)],
    objects: {
      camp_fire: artwork("campfire", 26, 30, 0.5, 25 / 30, 0.5, 0.9),
      camp_tent: artwork("camp-tent", 56, 43, 30 / 56, 38 / 43, 0.5, 0.875),
    },
  },
  autumn_sanctuary: {
    decorations: [floor("sanctuary-floor", 20, 16)],
    objects: {
      sanctuary_tree_0: gold, sanctuary_tree_4: russet, sanctuary_tree_8: gold,
      sanctuary_tree_12: russet, sanctuary_tree_16: gold,
      sanctuary_gate: artwork("manor-gatehouse", 88, 66, 46 / 88, 59 / 66, 0.5, 0.875),
      sanctuary_lantern: artwork("sanctuary-lantern", 24, 34, 0.5, 31 / 34, 0.5, 0.9375),
    },
  },
};
