// Each marker has one owner. Audio is edge-triggered, animation is sampled.
export const cues = [
  [210, "hedge", 0.65],
  [1250, "cloth", -0.52],
  [1650, "charm", -0.37],
  [2120, "sweep", -0.3],
  [2550, "paws", -0.18],
  [3210, "scrape", 0.62],
  [3530, "sniff", 0.46],
  [3780, "growl", 0.4],
  [4170, "tail", 0.65],
] as const;
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export function step(t: number, from: number, to: number) {
  const f = clamp01((t - from) / (to - from));
  return f * f * (3 - 2 * f);
}
export function roadShot(t: number) {
  return t < 1100
    ? "valley"
    : t < 2150
      ? "call"
      : t < 3150
        ? "spring"
        : t < 4500
          ? "challenge"
          : "wide";
}
export function crossed(from: number, to: number) {
  return cues.filter(([mark]) => mark > from && mark <= to);
}
