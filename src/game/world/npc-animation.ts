export type NpcAnimationFrame = Readonly<{
  frame: number;
  durationMs: number;
  event?: string;
}>;

export type NpcAnimationClip = Readonly<{
  loop: boolean;
  frames: readonly NpcAnimationFrame[];
}>;

export type NpcAnimation = Readonly<{
  atlasUrl: string;
  width: number;
  height: number;
  columns: number;
  pivotX: number;
  pivotY: number;
  stillFrame: number;
  clips: Readonly<Record<string, NpcAnimationClip>>;
}>;

/** The renderer samples this clock after culling, with no per-actor update loop. */
export function npcAnimationFrame(
  animation: NpcAnimation,
  clipName: string,
  elapsedMs: number,
  reducedMotion: boolean,
): NpcAnimationFrame | null {
  if (reducedMotion || !Object.hasOwn(animation.clips, clipName)) return null;
  const clip = animation.clips[clipName]!;
  const duration = clip.frames.reduce((total, frame) => total + frame.durationMs, 0);
  if (!duration || (!clip.loop && elapsedMs >= duration)) return null;
  let remaining = Math.max(0, elapsedMs) % duration;
  for (const frame of clip.frames) {
    if (remaining < frame.durationMs) return frame;
    remaining -= frame.durationMs;
  }
  return null;
}

export function npcAnimationBounds(animation: NpcAnimation, center: number, ground: number) {
  return {
    x: Math.round(center) - animation.pivotX,
    y: Math.round(ground) - animation.pivotY,
    w: animation.width,
    h: animation.height,
  };
}
