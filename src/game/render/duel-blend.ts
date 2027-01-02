import type { Clip } from "./duel-rig.ts";
import type { FramePlan } from "./battle-director.ts";

export type Mix = { source: Float32Array; weight: number };
export function track(size: number) {
  return {
    previous: new Float32Array(size),
    clip: undefined as Clip | undefined,
    time: -1,
    start: -1,
    duration: 0,
  };
}

// The outgoing sample includes the current blend on interruptions. Never
// smooth through a contact marker, skip, time reversal or hidden actor.
export function transition(
  state: ReturnType<typeof track>,
  last: Float32Array,
  clip: Clip,
  ms: number,
  instant: boolean,
  contactIn = Infinity,
): Mix | undefined {
  const reset = instant || state.time < 0 || ms < state.time || ms - state.time > 160;
  if (reset) state.duration = 0;
  else if (state.clip !== clip) {
    state.previous.set(last);
    state.start = ms;
    state.duration =
      clip === "strike"
        ? 80
        : clip === "recoil"
          ? 42
          : clip === "landing"
            ? 55
            : clip === "defeat"
              ? 65
              : clip === "idle"
                ? 145
                : clip === "bind"
                  ? 132
                  : 105;
  }
  state.clip = clip;
  state.time = ms;
  const elapsed = ms - state.start;
  if (!state.duration || elapsed >= state.duration || contactIn <= 0) {
    state.duration = 0;
    return;
  }
  const u = elapsed / Math.min(state.duration, elapsed + contactIn);
  return { source: state.previous, weight: 1 - u * u * (3 - 2 * u) };
}

export function blendPose(pose: Float32Array, mix: Mix) {
  for (let i = 0; i < pose.length; i++) pose[i] += (mix.source[i] - pose[i]) * mix.weight;
}

// Local light on the deformed coat, including the side that faces the beam.
export function castLight(plan: FramePlan, ally: boolean) {
  const t = plan.time;
  if (plan.binding) {
    const pulse = Math.max(0, Math.min(1, (t - (ally ? 120 : 1050)) / 360, 1 - plan.recovery));
    return pulse * (0.65 + 0.19 * Math.cos(((t - 1280) * Math.PI * 2) / 330));
  }
  if (plan.id === "cinder") {
    const onset = ally ? 0 : plan.release;
    return Math.max(
      0,
      Math.min(1, (t - onset) / Math.max(1, plan.hit - onset), 1 - plan.recovery * 2),
    );
  }
  if (plan.id === "entry" && ally && plan.end === 5200)
    return Math.max(0, 1 - Math.abs(t - 2440) / 510);
  return 0;
}
