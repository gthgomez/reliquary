import type { MapObj } from "../types.ts";

type Landmark = readonly [sprite: string, width: number, height: number, anchorX: number, anchorY: number];

const LANDMARKS: Readonly<Record<string, Readonly<Record<string, Landmark>>>> = {
  elderhall: { h_guild: ["ages-elderhall-chapterhouse", 3, 3, 0.5, 59 / 64] },
  grove: {
    g8: ["ages-grove-ancient-oak", 7.5, 5, 59 / 120, 77 / 80],
    g9: ["ages-grove-ancient-oak", 5.25, 3.5, 59 / 120, 77 / 80],
  },
  wildwood: {
    w19: ["ages-wildwood-oak", 5.25, 3.5, 0.5, 77 / 80],
    w20: ["ages-wildwood-oak", 5.25, 3.5, 0.5, 77 / 80],
  },
  crownpool: { slime_king_statue: ["ages-crownpool-shrine", 2.5, 3, 21 / 40, 44 / 48] },
  mirefen: {
    reed1: ["ages-mirefen-sedge", 1.75, 1.75, 0.5, 29 / 32],
    reed2: ["ages-mirefen-sedge", 1.75, 1.75, 0.5, 29 / 32],
  },
};

export const AGES_LANDMARK_SPRITES = new Set([
  "ages-grove-ritual-court", ...Object.values(LANDMARKS).flatMap((items) => Object.values(items).map(([sprite]) => sprite)),
]);

export function agesLandmarkVisual(mapId: string, object: MapObj): MapObj {
  const landmark = LANDMARKS[mapId]?.[object.id];
  if (!landmark) return object;
  const [sprite, width, height, anchorX, anchorY] = landmark;
  const groundX = object.visual?.groundX ?? object.w / 2;
  const groundY = object.visual?.groundY ?? object.h;
  return { ...object, sprite, visual: { width, height, anchorX, anchorY, groundX, groundY } };
}

export function agesGroundDecoration(mapId: string, sprite: string): string {
  return mapId === "grove" && sprite === "grove-ritual" ? "ages-grove-ritual-court" : sprite;
}
