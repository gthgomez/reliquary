/** Bramble's native atlas keeps the wider silhouette above the same logical foot. */
export const BRAMBLE_ANIMATION = {
  atlasUrl: '/game/sprites/npc/bramble-atlas.png',
  width: 48,
  height: 44,
  columns: 7,
  pivotX: 22,
  pivotY: 42,
  stillFrame: 0,
  clips: {
    idle: { loop: true, frames: [{ frame: 41, durationMs: 1850 }, { frame: 0, durationMs: 150 }] },
    dance: { loop: true, frames: [
      { frame: 15, durationMs: 250 }, { frame: 16, durationMs: 230 },
      { frame: 17, durationMs: 260, event: 'tail-tap' }, { frame: 18, durationMs: 200, event: 'clap' },
      { frame: 19, durationMs: 210 }, { frame: 20, durationMs: 200 },
      { frame: 21, durationMs: 210 }, { frame: 22, durationMs: 200, event: 'clap' },
      { frame: 23, durationMs: 260 }, { frame: 24, durationMs: 360 },
    ] },
    danceAlt: { loop: true, frames: [
      { frame: 25, durationMs: 240 }, { frame: 26, durationMs: 230 },
      { frame: 27, durationMs: 240, event: 'tail-tap' }, { frame: 28, durationMs: 210, event: 'clap' },
      { frame: 29, durationMs: 210 }, { frame: 30, durationMs: 200 },
      { frame: 31, durationMs: 210 }, { frame: 32, durationMs: 200, event: 'clap' },
      { frame: 33, durationMs: 260 }, { frame: 34, durationMs: 360 },
    ] },
    greeting: { loop: false, frames: [
      { frame: 9, durationMs: 360 }, { frame: 42, durationMs: 500 }, { frame: 48, durationMs: 260 },
    ] },
    talk: { loop: true, frames: [
      { frame: 10, durationMs: 300 }, { frame: 11, durationMs: 300 }, { frame: 47, durationMs: 360 },
    ] },
    laugh: { loop: false, frames: [
      { frame: 12, durationMs: 260 }, { frame: 43, durationMs: 300 },
      { frame: 12, durationMs: 260 }, { frame: 0, durationMs: 300 },
    ] },
    celebrate: { loop: false, frames: [
      { frame: 35, durationMs: 300 }, { frame: 36, durationMs: 300 },
      { frame: 37, durationMs: 320, event: 'sparkle' }, { frame: 38, durationMs: 300 },
      { frame: 39, durationMs: 420 }, { frame: 40, durationMs: 480 },
    ] },
    walkDown: { loop: true, frames: [{ frame: 1, durationMs: 190 }, { frame: 2, durationMs: 190 }] },
    walkUp: { loop: true, frames: [{ frame: 3, durationMs: 190 }, { frame: 4, durationMs: 190 }] },
    walkLeft: { loop: true, frames: [{ frame: 5, durationMs: 190 }, { frame: 6, durationMs: 190 }] },
    walkRight: { loop: true, frames: [{ frame: 7, durationMs: 190 }, { frame: 8, durationMs: 190 }] },
    rest: { loop: true, frames: [{ frame: 13, durationMs: 1100 }, { frame: 44, durationMs: 1100 }] },
    thoughtful: { loop: true, frames: [
      { frame: 14, durationMs: 650 }, { frame: 45, durationMs: 700 }, { frame: 46, durationMs: 650 },
    ] },
  },
} as const;
