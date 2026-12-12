// Required in every scene, including the fallback while illustrated poses load.
// The public build and the runtime scheduler must address the same files.
export const PLAYER_FRAMES = ["down", "left", "right", "up"].flatMap((direction) =>
  Array.from({ length: 4 }, (_, frame) => ({
    key: `player_${direction}${frame}`,
    url: `/game/sprites/player/${direction}${frame}.png`,
  })),
);
