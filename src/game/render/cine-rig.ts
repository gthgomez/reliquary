import { SHOTS, STEP } from "./cine-rig.generated.ts";

/** Canvas fractions, measured at the center of the feet and the opaque crown. */
export type CineMark = Readonly<{ x: number; y: number; h: number }>;
export type CineView = Readonly<Record<"player" | "foe" | "cael", CineMark>>;

/**
 * The master 16:9 gate. Reframe for the live safe area before drawing.
 * Close shots deliberately put the other actor out of frame. The Warden's
 * full silhouette is framed on the dais in the trial shot only.
 */
export const CINE_RIG: Readonly<Record<keyof typeof SHOTS, CineView>> = SHOTS;

/** Launch through contact. Advance along the ground, then lift by actor height. */
export function cineLunge(t: number): { advance: number; lift: number } {
  const frame = (Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0) * (STEP.length - 1);
  const i = Math.min(Math.floor(frame), STEP.length - 2);
  const mix = frame - i;
  const [x, y] = STEP[i];
  const [nextX, nextY] = STEP[i + 1];
  return { advance: x + (nextX - x) * mix, lift: y + (nextY - y) * mix };
}
