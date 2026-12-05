import type { MapObj } from "../../types.ts";
import type { WorldMapArt } from "./types.ts";

type TreeForm = "hedge" | "oak" | "keep";

function settlementTree(form: TreeForm, scale = 1): Pick<MapObj, "sprite" | "visual"> {
  return {
    sprite: `world-settlement-${form}-canopy`,
    visual: {
      width: 3.5 * scale, height: 3.875 * scale,
      anchorX: 55 / 112, anchorY: 117 / 124, groundX: 1, groundY: 1.87,
    },
  };
}

export const SETTLEMENT_ART: Record<string, WorldMapArt> = {
  elderhall: {
    underlays: [
      { sprite: "world-settlement-elderhall-ground", x: 0, y: 0, w: 24, h: 18, layer: "ground" },
    ],
    objects: {
      t1: settlementTree("hedge", .94),
      t2: settlementTree("oak", 1.05),
      t3: settlementTree("hedge", .96),
      t4: settlementTree("oak", .98),
      t5: settlementTree("oak", .96),
      t6: settlementTree("hedge", .88),
      t7: settlementTree("hedge", 1.07),
      t8: settlementTree("oak", .97),
      t9: settlementTree("hedge", 1.04),
      t10: settlementTree("hedge", 1.04),
      t11: settlementTree("oak", 1.02),
      t12: settlementTree("hedge", .97),
      t14: settlementTree("oak", .87),
      t15: settlementTree("oak", .91),
      t16: settlementTree("hedge", .94),
      t17: settlementTree("hedge", 1.12),
      t18: settlementTree("oak", .93),
      t19: settlementTree("oak", .98),
      t20: settlementTree("hedge", 1.06),
    },
  },
  thornkeep: {
    underlays: [
      { sprite: "world-settlement-thornkeep-ground", x: 0, y: 0, w: 22, h: 16, layer: "ground" },
    ],
    objects: {
      k1: settlementTree("keep", 1.04),
      k2: settlementTree("hedge", .95),
      k3: settlementTree("hedge", .94),
      k4: settlementTree("keep", .96),
      k5: settlementTree("keep", .99),
      k6: settlementTree("hedge", 1.07),
      k7: settlementTree("keep", .96),
      k8: settlementTree("hedge", 1.03),
      k_hall: {
        sprite: "world-settlement-keep-hall-canopy",
        visual: { width: 3, height: 4, anchorX: .5, anchorY: 123 / 128, groundX: 1.5, groundY: 3 },
      },
    },
  },
};
