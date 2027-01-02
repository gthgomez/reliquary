import type { BattleSpeed } from "../types.ts";
import type { ActionResult, Batch, BatchNext } from "../systems/battle-session.ts";
import {
  resolveAnimationProfile,
  type ContextAnimationProfile,
  type TechniqueAnimationProfile,
} from "./technique-animation-profiles.ts";

export type PresentationPhase = "announce" | "windup" | "delivery" | "impact" | "recovery" | "idle";

export interface ScaledActionTiming {
  readonly profileId: string;
  readonly announceMs: number;
  readonly releaseMs: number;
  readonly impactMs: number;
  readonly recoveryStartMs: number;
  readonly endMs: number;
  readonly pulseTimesMs: readonly number[];
  readonly travel: boolean;
  readonly screenShake: boolean;
}

export interface BattlePresentationState {
  readonly playing: boolean;
  readonly paused: boolean;
  readonly elapsedBatchMs: number;
  readonly actionIndex: number;
  readonly totalActions: number;
  readonly activeAction: ActionResult | null;
  readonly activeTiming: ScaledActionTiming | null;
  readonly localMs: number;
  readonly phase: PresentationPhase;
  readonly actionProgress: number;
  readonly bindPulseCount: number;
  readonly pulsesEmitted: number;
}

export interface BattlePresentationHooks {
  onAnnounce(action: ActionResult): void;
  onImpact(action: ActionResult): void;
  onComplete(next: BatchNext): void;
  onLaunchCue?(action: ActionResult, timing: ScaledActionTiming): void;
  onPulse?(action: ActionResult, pulseIndex: number, totalPulses: number): void;
  onImpactCue?(action: ActionResult, timing: ScaledActionTiming): void;
  onStopVoices?(): void;
}

const FRAME_DELTA_CAP_MS = 100;
const REDUCED_MOTION_TIME_SCALE = 0.6;
const REDUCED_MOTION_MIN_MS = 100;
const FAST_TIME_SCALE = 0.45;

function scaleMarker(ms: number, scale: number): number {
  return Math.max(0, Math.round(ms * scale));
}

function defaultBindPulses(bindChance: number | undefined): number {
  if (bindChance === undefined) return 0;
  if (bindChance <= 0.4) return 1;
  if (bindChance <= 0.7) return 2;
  return 3;
}

export function computeScaledTiming(
  profileId: string,
  speed: BattleSpeed,
  reducedMotion: boolean,
): ScaledActionTiming {
  const resolved = resolveAnimationProfile(profileId);
  let rawRelease = 0;
  let rawImpact = 100;
  let rawRecovery = 120;
  let rawEnd = 200;
  let rawPulses: readonly number[] = [];

  if (resolved?.kind === "technique") {
    const p: TechniqueAnimationProfile = resolved.profile;
    rawRelease = p.timing.releaseMs;
    rawImpact = p.timing.impactMs;
    rawRecovery = p.timing.recoveryStartMs;
    rawEnd = p.timing.endMs;
  } else if (resolved?.kind === "context") {
    const c: ContextAnimationProfile = resolved.profile;
    rawRelease = 0;
    rawImpact = c.impactMs;
    rawRecovery = c.impactMs;
    rawEnd = c.endMs;
    rawPulses = c.pulseTimesMs ?? [];
  }

  if (speed === "instant" || rawEnd === 0) {
    return {
      profileId,
      announceMs: 0,
      releaseMs: 0,
      impactMs: 0,
      recoveryStartMs: 0,
      endMs: 0,
      pulseTimesMs: [],
      travel: false,
      screenShake: false,
    };
  }

  const speedScale = speed === "fast" ? FAST_TIME_SCALE : 1;
  if (reducedMotion) {
    const scale = speedScale * REDUCED_MOTION_TIME_SCALE;
    const endMs = Math.max(REDUCED_MOTION_MIN_MS, scaleMarker(rawEnd, scale));
    const impactMs = Math.min(endMs, scaleMarker(rawImpact, scale));
    const releaseMs = Math.min(impactMs, scaleMarker(rawRelease, scale));
    const recoveryStartMs = Math.max(impactMs, Math.min(endMs, scaleMarker(rawRecovery, scale)));
    const pulseTimesMs = rawPulses.map((p) => Math.min(impactMs, scaleMarker(p, scale)));
    return {
      profileId,
      announceMs: 0,
      releaseMs,
      impactMs,
      recoveryStartMs,
      endMs,
      pulseTimesMs,
      travel: false,
      screenShake: false,
    };
  }

  const endMs = scaleMarker(rawEnd, speedScale);
  const impactMs = Math.min(endMs, scaleMarker(rawImpact, speedScale));
  const releaseMs = Math.min(impactMs, scaleMarker(rawRelease, speedScale));
  const recoveryStartMs = Math.max(impactMs, Math.min(endMs, scaleMarker(rawRecovery, speedScale)));
  const pulseTimesMs = rawPulses.map((p) => Math.min(impactMs, scaleMarker(p, speedScale)));
  return {
    profileId,
    announceMs: 0,
    releaseMs,
    impactMs,
    recoveryStartMs,
    endMs,
    pulseTimesMs,
    travel: true,
    screenShake: true,
  };
}

function classifyPhase(localMs: number, timing: ScaledActionTiming, impactFired: boolean): PresentationPhase {
  if (timing.endMs <= 0) return impactFired ? "impact" : "idle";
  if (localMs < timing.releaseMs) return "windup";
  if (!impactFired && localMs < timing.impactMs) return "delivery";
  if (localMs < timing.recoveryStartMs) return "impact";
  return "recovery";
}

export class BattlePresentationController {
  private readonly hooks: BattlePresentationHooks;
  private readonly cinematic: boolean;
  private readonly road: boolean;
  private readonly entrance?: "first" | "repeat";
  private speed: BattleSpeed;
  private reducedMotion: boolean;
  private visible = true;
  private paused = false;
  private disposed = false;
  private generation = 0;

  private batch: Batch | null = null;
  private actionIndex = 0;
  private activeTiming: ScaledActionTiming | null = null;
  private localMs = 0;
  private elapsedBatchMs = 0;
  private impactEmitted = false;
  private pulsesEmitted = 0;
  private bindPulseCount = 0;
  private completed = false;
  private deferredEndPending = false;

  constructor(
    hooks: BattlePresentationHooks,
    options: { speed?: BattleSpeed; reducedMotion?: boolean; cinematic?: boolean; road?: boolean; entrance?: "first" | "repeat" } = {},
  ) {
    this.hooks = hooks;
    this.cinematic = options.cinematic ?? false;
    this.entrance = options.entrance;
    this.road = options.road ?? false;
    this.speed = options.speed ?? "normal";
    this.reducedMotion = options.reducedMotion ?? false;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) {
      this.paused = true;
      this.hooks.onStopVoices?.();
    } else {
      this.paused = false;
    }
  }

  setSpeed(speed: BattleSpeed): void {
    const previous = this.speed;
    this.speed = speed;
    if (speed === "instant" && previous !== "instant" && this.batch && !this.completed) {
      this.requestSkip();
    }
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    if (reducedMotion && this.activeTiming) {
      this.activeTiming = { ...this.activeTiming, travel: false, screenShake: false };
    }
  }

  getSpeed(): BattleSpeed {
    return this.speed;
  }

  getReducedMotion(): boolean {
    return this.reducedMotion;
  }

  state(): BattlePresentationState {
    const action = this.batch && this.actionIndex < this.batch.actions.length
      ? this.batch.actions[this.actionIndex]!
      : null;
    const timing = this.activeTiming;
    const duration = timing?.endMs ?? 0;
    const actionProgress = duration > 0 ? Math.min(1, Math.max(0, this.localMs / duration)) : (this.impactEmitted ? 1 : 0);
    return {
      playing: Boolean(this.batch && !this.completed),
      paused: this.paused,
      elapsedBatchMs: this.elapsedBatchMs,
      actionIndex: this.actionIndex,
      totalActions: this.batch?.actions.length ?? 0,
      activeAction: action,
      activeTiming: timing,
      localMs: this.localMs,
      phase: timing && action ? classifyPhase(this.localMs, timing, this.impactEmitted) : "idle",
      actionProgress,
      bindPulseCount: this.bindPulseCount,
      pulsesEmitted: this.pulsesEmitted,
    };
  }

  start(batch: Batch): void {
    if (this.disposed) return;
    const gen = ++this.generation;
    this.batch = batch;
    this.actionIndex = 0;
    this.localMs = 0;
    this.elapsedBatchMs = 0;
    this.impactEmitted = false;
    this.pulsesEmitted = 0;
    this.bindPulseCount = 0;
    this.completed = false;
    this.deferredEndPending = false;

    if (batch.actions.length === 0) {
      this.finishBatch(gen);
      return;
    }

    if (this.speed === "instant") {
      this.drainSynchronously(gen);
      return;
    }

    this.enterAction(0, gen);
  }

  requestSkip(): void {
    if (this.disposed || !this.batch || this.completed) return;
    const gen = this.generation;
    this.hooks.onStopVoices?.();
    this.drainRemainingWithoutSound(gen);
  }

  advance(rawDtMs: number): void {
    if (this.disposed || !this.batch || this.completed || this.paused || !this.visible) return;
    const gen = this.generation;
    let remaining = Math.min(FRAME_DELTA_CAP_MS, Math.max(0, rawDtMs));
    let impactsThisFrame = 0;

    while (!this.completed && this.batch && gen === this.generation && this.actionIndex < this.batch.actions.length) {
      const action = this.batch.actions[this.actionIndex]!;
      const timing = this.activeTiming!;

      if (this.deferredEndPending) {
        this.deferredEndPending = false;
        const leftover = Math.max(0, remaining);
        const nextIdx = this.actionIndex + 1;
        if (nextIdx >= this.batch.actions.length) {
          this.finishBatch(gen);
          return;
        }
        this.enterAction(nextIdx, gen);
        remaining = leftover;
        if (remaining <= 0) break;
        continue;
      }

      const targetLocal = this.localMs + remaining;

      // Emit any bind pulse markers crossed up to impactMs
      while (
        this.pulsesEmitted < this.bindPulseCount &&
        this.pulsesEmitted < timing.pulseTimesMs.length &&
        targetLocal >= timing.pulseTimesMs[this.pulsesEmitted]!
      ) {
        const pulseIdx = this.pulsesEmitted;
        this.pulsesEmitted += 1;
        this.hooks.onPulse?.(action, pulseIdx, this.bindPulseCount);
      }

      // Emit impact marker at most once per action & at most once per rendered frame
      if (!this.impactEmitted && targetLocal >= timing.impactMs) {
        if (impactsThisFrame >= 1) {
          // Hold right before impact until the next rendered frame
          const hold = Math.max(0, timing.impactMs - this.localMs - 0.001);
          this.localMs += hold;
          this.elapsedBatchMs += hold;
          break;
        }
        const advanceToImpact = Math.max(0, timing.impactMs - this.localMs);
        this.localMs = timing.impactMs;
        this.elapsedBatchMs += advanceToImpact;
        remaining -= advanceToImpact;
        this.impactEmitted = true;
        impactsThisFrame += 1;
        this.hooks.onImpact(action);
        this.hooks.onImpactCue?.(action, timing);
        if (gen !== this.generation || this.disposed || this.completed) return;

        // CRITICAL INVARIANT: If this same delta also reaches or crosses endMs,
        // stop advancing and render the impact frame first before completing.
        if (this.localMs + remaining >= timing.endMs && timing.endMs > 0) {
          this.deferredEndPending = true;
          break;
        }
      }

      if (this.impactEmitted && this.localMs + remaining >= timing.endMs) {
        const consumed = Math.max(0, timing.endMs - this.localMs);
        this.elapsedBatchMs += consumed;
        remaining -= consumed;
        const nextIdx = this.actionIndex + 1;
        if (nextIdx >= this.batch.actions.length) {
          this.finishBatch(gen);
          return;
        }
        this.enterAction(nextIdx, gen);
        if (remaining <= 0) break;
        continue;
      }

      this.localMs = targetLocal;
      this.elapsedBatchMs += remaining;
      break;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.generation += 1;
    this.batch = null;
    this.activeTiming = null;
    this.completed = true;
    this.hooks.onStopVoices?.();
  }

  private enterAction(index: number, gen: number): void {
    if (gen !== this.generation || !this.batch) return;
    const action = this.batch.actions[index]!;
    let timing = computeScaledTiming(action.profileId, this.speed, this.reducedMotion);
    if (this.cinematic && this.road && this.speed === "normal" && !this.reducedMotion) {
      if (action.profileId === "bind") {
        timing = { ...timing, releaseMs: 1010, impactMs: 2200, recoveryStartMs: 2200, endMs: 2750,
          pulseTimesMs: [1280, 1610, 1940] };
      } else if (action.profileId === "entry") {
        const full = this.entrance === "first";
        const impactMs = full ? 2550 : 390;
        timing = { ...timing, impactMs, recoveryStartMs: impactMs,
          endMs: full ? 5200 : this.entrance === "repeat" ? 1200 : 930 };
      }
    }
    // Give the rig time to compress, launch and land. Choose the markers
    // once, before announce. Asset availability never changes a running turn.
    const actor = action.actor?.speciesId;
    if (this.cinematic && this.speed === "normal" && !this.reducedMotion &&
        (actor === "emberkit" || actor === "gutterrat")) {
      if (action.profileId === "nip" || action.profileId === "strike") {
        timing = { ...timing, releaseMs: 130, impactMs: 300, recoveryStartMs: 358, endMs: 580 };
      } else if (action.profileId === "knockout") {
        timing = { ...timing, endMs: 640 };
      }
    }
    this.actionIndex = index;
    this.activeTiming = timing;
    this.localMs = 0;
    this.impactEmitted = false;
    this.pulsesEmitted = 0;
    this.bindPulseCount = action.action === "bind" ? defaultBindPulses(action.bindChance) : 0;
    this.deferredEndPending = false;
    this.hooks.onAnnounce(action);
    this.hooks.onLaunchCue?.(action, timing);
  }

  private drainSynchronously(gen: number): void {
    if (!this.batch || gen !== this.generation) return;
    for (let i = 0; i < this.batch.actions.length; i += 1) {
      if (gen !== this.generation || this.disposed) return;
      const action = this.batch.actions[i]!;
      this.actionIndex = i;
      this.activeTiming = computeScaledTiming(action.profileId, "instant", this.reducedMotion);
      this.hooks.onAnnounce(action);
      this.impactEmitted = true;
      this.hooks.onImpact(action);
    }
    this.finishBatch(gen);
  }

  private drainRemainingWithoutSound(gen: number): void {
    if (!this.batch || gen !== this.generation) return;
    for (let i = this.actionIndex; i < this.batch.actions.length; i += 1) {
      if (gen !== this.generation || this.disposed) return;
      const action = this.batch.actions[i]!;
      const isCurrent = i === this.actionIndex;
      if (!isCurrent) {
        this.actionIndex = i;
        this.activeTiming = computeScaledTiming(action.profileId, "instant", this.reducedMotion);
        this.hooks.onAnnounce(action);
        this.impactEmitted = false;
      }
      if (!this.impactEmitted) {
        this.impactEmitted = true;
        this.hooks.onImpact(action);
      }
    }
    this.finishBatch(gen);
  }

  private finishBatch(gen: number): void {
    if (gen !== this.generation || this.disposed || !this.batch || this.completed) return;
    const next = this.batch.next;
    this.completed = true;
    this.activeTiming = null;
    this.hooks.onComplete(next);
  }
}
