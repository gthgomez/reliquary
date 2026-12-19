import type { RoadPeriod } from "./ui/old-road.ts";

// Three arrangements of a waltz in D. Each bar carries bass, first pluck,
// answer, and melody. The bass rings into the next bar.
const scores = {
  day:    [[50,57,62,66],[49,57,64,69],[47,54,62,71],[43,55,62,69],[40,55,59,67],[45,57,64,64],[42,57,62,66],[45,57,61,64]],
  sunset: [[50,57,62,66],[48,55,64,69],[47,55,62,67],[43,55,59,62],[40,55,59,64],[45,57,62,67],[43,55,62,66],[45,55,61,64]],
  night:  [[50,57,62,65],[48,55,60,67],[46,53,62,69],[43,53,58,65],[41,53,60,62],[45,55,62,64],[46,53,62,65],[45,55,61,64]],
} as const;

export const SCORE_RATE = 16000;

/** Render only after opt-in. One mono loop, no network, timers or live synth graph. */
export function oldRoadLoop(period: RoadPeriod): Float32Array {
  const beat = { day: 12000, sunset: 13600, night: 15200 }[period];
  const bars = scores[period];
  const pcm = new Float32Array(bars.length * 3 * beat);
  const ring = (start: number, pitch: number, beats: number, level: number) => {
    const frames = Math.round(beat * beats);
    const step = (2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12)) / SCORE_RATE;
    const coefficient = 2 * Math.cos(step);
    let previous = 0, sample = Math.sin(step);
    let gain = level;
    const decay = Math.exp(-4 / frames);
    let at = start;
    for (let frame = 0; frame < frames; frame++) {
      // Smooth the pluck on both ends, and wrap sustained tones across the seam.
      const edge = frame < 250 ? frame / 250 : frame > frames - 500 ? (frames - frame) / 500 : 1;
      pcm[at++] += sample * gain * edge;
      if (at === pcm.length) at = 0;
      const next = coefficient * sample - previous;
      previous = sample;
      sample = next;
      gain *= decay;
    }
  };
  bars.forEach(([bass, pluck, answer, melody], index) => {
    const at = index * 3 * beat;
    ring(at, bass, 4, 0.15);
    ring(at, melody, 3, 0.19);
    ring(at, melody + 12, 1.5, period === "night" ? 0.015 : 0.045);
    ring(at + beat, pluck, 2, 0.10);
    ring(at + beat * 2, answer, 2, 0.09);
    if (index % 2 === 0) ring(at + beat * 2.5, melody + 7, 1.5, 0.05);
  });
  // Wind in the grass. Filter a private noise stream so audio cannot consume
  // encounter rolls. Four gusts across the loop, quiet at both ends.
  let seed = 1843, breeze = 0;
  const strength = { day: 0.20, sunset: 0.16, night: 0.12 }[period];
  const gust = pcm.length / 4;
  for (let i = 0; i < pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    breeze += 0.055 * (seed / 2147483648 - 1 - breeze);
    const phase = (i % gust) / gust;
    const swell = 4 * phase * (1 - phase);
    pcm[i] += strength * breeze * swell * swell;
  }
  return pcm;
}
