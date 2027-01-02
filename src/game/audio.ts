/** Procedural SFX, Old Road title and Motif Atlas score. Unlocks on first gesture. */
import { createGameScore, musicFor, type MusicCue } from "./game-score.ts";
import type { BattleState } from "./types.ts";
import type { ActionResult } from "./systems/battle-session.ts";
import { resolveAnimationProfile } from "./render/technique-animation-profiles.ts";
import { oldRoadLoop, SCORE_RATE } from "./old-road-score.ts";
import type { RoadPeriod } from "./ui/old-road.ts";

let titleSource: AudioBufferSourceNode | null = null;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let music: GainNode | null = null;
let sfx: GainNode | null = null;
let score: ReturnType<typeof createGameScore> | null = null;
let cue: MusicCue | null = null;
let muted = false;
// Presentation must never draw from the stream that rolls battles and encounters.
let variation = 0x534f554e;
function audioRandom(): number {
  variation = (Math.imul(variation, 1664525) + 1013904223) >>> 0;
  return variation / 0x100000000;
}

export const MAX_BATTLE_VOICES = 4;
export const MAX_BATTLE_GAIN = 0.12;

interface ActiveBattleVoice {
  stop(): void;
}

const activeBattleVoices: ActiveBattleVoice[] = [];

export function getActiveBattleVoiceCount(): number {
  return activeBattleVoices.length;
}

export function stopBattleVoices(): void {
  while (activeBattleVoices.length > 0) {
    const v = activeBattleVoices.pop();
    try { v?.stop(); } catch { /* already stopped */ }
  }
}

export function unlockAudio(onDenied?: () => void): void {
  if (!ctx) {
    if (typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: "interactive" }); } catch { return; }
    master = ctx.createGain();
    music = ctx.createGain();
    sfx = ctx.createGain();
    music.gain.value = 0.12;
    sfx.gain.value = 0.28;
    master.gain.value = muted ? 0 : 0.7;
    music.connect(master);
    sfx.connect(master);
    master.connect(ctx.destination);

    // Audio is shared by the game mounts; register once, not once per gesture.
    ctx.onstatechange = syncMusic;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && ctx?.state === "suspended") void ctx.resume().catch(() => {});
      if (document.visibilityState === "hidden") {
        stopBattleVoices();
        if (ctx?.state === "running") void ctx.suspend().catch(() => {});
      }
      syncMusic();
    });
  }
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => onDenied?.());
}

export function setMuted(v: boolean): void {
  muted = v;
  if (v) {
    stopBattleVoices();
    stopTitleMusic();
  }
  if (master && ctx) master.gain.setTargetAtTime(v ? 0 : 0.7, ctx.currentTime, 0.02);
  syncMusic();
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  setMuted(!muted);
  return muted;
}

function beep(freq: number, dur: number, type: OscillatorType, gain = 0.2, detune = 0, delay = 0): void {
  if (!ctx || !sfx || muted || ctx.state !== "running") return;
  const start = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq * (1 + (audioRandom() * 2 - 1) * 0.02);
  o.detune.value = detune;
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g);
  g.connect(sfx);
  o.start(start);
  o.stop(start + dur + 0.02);
}

export const sfxPlay = {
  treasure: () => {
    beep(170, 0.065, "triangle", 0.14);
    beep(587, 0.2, "sine", 0.11, 0, 0.17);
    beep(880, 0.26, "sine", 0.09, 0, 0.29);
    beep(1175, 0.45, "sine", 0.07, 0, 0.43);
  },
  confirm: () => beep(520, 0.06, "square", 0.12),
  cancel: () => beep(220, 0.08, "square", 0.1),
  menu: () => beep(390, 0.04, "square", 0.08),
  hit: () => beep(180, 0.1, "sawtooth", 0.16),
  crit: () => {
    beep(520, 0.08, "square", 0.14);
    beep(780, 0.12, "square", 0.1);
  },
  heal: () => beep(660, 0.14, "sine", 0.12),
  catch: () => {
    beep(392, 0.08, "triangle", 0.12);
    beep(523, 0.1, "triangle", 0.1);
    beep(659, 0.16, "triangle", 0.1);
  },
  fail: () => beep(110, 0.2, "sawtooth", 0.12),
  faint: () => beep(90, 0.3, "triangle", 0.14),
  step: () => beep(90 + audioRandom() * 20, 0.03, "square", 0.04),
  encounter: () => {
    beep(330, 0.08, "square", 0.14);
    beep(220, 0.12, "square", 0.12);
  },
  save: () => beep(523, 0.2, "sine", 0.12),
  awaken: () => {
    beep(196, 0.65, "sine", 0.16);
    beep(294, 0.6, "triangle", 0.09, 0, 0.16);
    beep(392, 0.48, "triangle", 0.07, 0, 0.37);
  },
  evolve: () => {
    for (const [index, note] of [392, 494, 587, 784].entries()) {
      beep(note, 0.52, "triangle", 0.13, 0, index * 0.12);
    }
    beep(523, 0.9, "sine", 0.1, 0, 0.36);
  },
  level: () => {
    beep(392, 0.08, "square", 0.1);
    beep(523, 0.1, "square", 0.1);
    beep(784, 0.18, "square", 0.1);
  },
};

export interface BattleVoiceSpec {
  readonly oscType: OscillatorType;
  readonly frequencyHz: number;
  readonly endFrequencyHz: number;
  readonly durationSec: number;
  readonly gain: number;
  readonly filterHz?: number;
}

export function buildBattleVoiceSpec(options: {
  family: string;
  frequencyHz: number;
  durationMs: number;
  gain: number;
  phase: "launch" | "impact" | "miss" | "pulse" | "ko" | "faint";
  gainScale?: number;
}): BattleVoiceSpec {
  const safeGain = Math.min(MAX_BATTLE_GAIN, Math.max(0.01, options.gain * (options.gainScale ?? 1)));
  const durSec = Math.min(0.45, Math.max(0.035, options.durationMs / 1000));
  if (options.phase === "launch") {
    return {
      oscType: options.family === "charge" ? "sine" : "triangle",
      frequencyHz: Math.max(70, options.frequencyHz * 0.72),
      endFrequencyHz: Math.max(80, options.frequencyHz * 0.92),
      durationSec: Math.min(0.09, durSec * 0.45),
      gain: Math.min(MAX_BATTLE_GAIN, safeGain * 0.55),
      filterHz: 900,
    };
  }
  if (options.phase === "miss") {
    return {
      oscType: "triangle",
      frequencyHz: Math.max(90, options.frequencyHz * 0.85),
      endFrequencyHz: Math.max(60, options.frequencyHz * 0.48),
      durationSec: Math.min(0.14, durSec * 0.65),
      gain: Math.min(MAX_BATTLE_GAIN, safeGain * 0.65),
      filterHz: 750,
    };
  }
  if (options.phase === "pulse") {
    return {
      oscType: "sine",
      frequencyHz: Math.max(120, options.frequencyHz),
      endFrequencyHz: Math.max(120, options.frequencyHz * 1.05),
      durationSec: 0.08,
      gain: Math.min(MAX_BATTLE_GAIN, safeGain * 0.6),
    };
  }
  if (options.phase === "ko" || options.phase === "faint") {
    return {
      oscType: "triangle",
      frequencyHz: 110,
      endFrequencyHz: 58,
      durationSec: 0.24,
      gain: Math.min(MAX_BATTLE_GAIN, 0.09),
      filterHz: 600,
    };
  }
  switch (options.family) {
    case "charge":
      return { oscType: "sine", frequencyHz: options.frequencyHz, endFrequencyHz: Math.max(60, options.frequencyHz * 0.78), durationSec: durSec, gain: safeGain, filterHz: 950 };
    case "projectile":
      return { oscType: "triangle", frequencyHz: options.frequencyHz * 1.15, endFrequencyHz: Math.max(75, options.frequencyHz * 0.7), durationSec: durSec, gain: safeGain };
    case "stream":
      return { oscType: "sawtooth", frequencyHz: options.frequencyHz, endFrequencyHz: options.frequencyHz * 0.9, durationSec: durSec, gain: Math.min(MAX_BATTLE_GAIN, safeGain * 0.8), filterHz: 1200 };
    case "ground":
      return { oscType: "triangle", frequencyHz: Math.max(65, options.frequencyHz * 0.7), endFrequencyHz: Math.max(50, options.frequencyHz * 0.45), durationSec: durSec, gain: safeGain, filterHz: 700 };
    case "vertical":
      return { oscType: "sine", frequencyHz: options.frequencyHz * 1.25, endFrequencyHz: options.frequencyHz, durationSec: durSec, gain: safeGain };
    case "tether":
      return { oscType: "triangle", frequencyHz: options.frequencyHz * 0.9, endFrequencyHz: options.frequencyHz * 1.18, durationSec: durSec, gain: safeGain };
    case "hex":
      return { oscType: "square", frequencyHz: options.frequencyHz, endFrequencyHz: options.frequencyHz * 0.85, durationSec: durSec, gain: Math.min(MAX_BATTLE_GAIN, safeGain * 0.75), filterHz: 850 };
    case "aura":
      return { oscType: "sine", frequencyHz: options.frequencyHz, endFrequencyHz: options.frequencyHz * 1.25, durationSec: durSec, gain: safeGain };
    default:
      return { oscType: "triangle", frequencyHz: options.frequencyHz, endFrequencyHz: Math.max(70, options.frequencyHz * 0.75), durationSec: durSec, gain: safeGain, filterHz: 1400 };
  }
}

/** Called only by audible timeline markers. Instant and skipped impacts still settle silently. */
export function playBattleActionCue(action: ActionResult, marker: "launch" | "impact" | "pulse"): void {
  const resolved = resolveAnimationProfile(action.profileId);
  if (!resolved) return;
  const missed = action.result === "miss" || action.result === "failure" || action.result === "blocked";
  if (resolved.kind === "technique") {
    const { family, sound } = resolved.profile;
    if (marker === "launch" && !sound.launch) return;
    playBattleProfileCue({
      ...sound, family, phase: marker === "impact" && missed ? "miss" : marker,
      gainScale: action.soundGainScale, critical: action.critical, reaction: action.reaction,
    });
    return;
  }
  if (marker === "launch" || (!action.sfx && marker !== "pulse" && !action.impact.some(e => e.kind === "damage"))) return;
  const frequencyHz = action.sfx === "heal" ? 660 : action.sfx === "catch" ? 523 : missed ? 180 : 392;
  playBattleProfileCue({
    family: resolved.profile.family, frequencyHz, durationMs: 150, gain: 0.09,
    phase: marker === "pulse" ? "pulse" : action.action === "knockout" ? "ko" : missed ? "miss" : "impact",
  });
}

export function playBattleProfileCue(options: {
  family: string;
  frequencyHz: number;
  durationMs: number;
  gain: number;
  phase: "launch" | "impact" | "miss" | "pulse" | "ko" | "faint";
  gainScale?: number;
  critical?: boolean;
  reaction?: string;
}): void {
  if (!ctx || !sfx || muted || ctx.state !== "running") return;
  const spec = buildBattleVoiceSpec(options);
  while (activeBattleVoices.length >= MAX_BATTLE_VOICES) {
    const oldest = activeBattleVoices.shift();
    try { oldest?.stop(); } catch { /* already ended */ }
  }
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();
  const filter = spec.filterHz ? ctx.createBiquadFilter() : null;
  osc.type = spec.oscType;
  osc.frequency.setValueAtTime(spec.frequencyHz * (1 + (audioRandom() * 2 - 1) * 0.015), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.endFrequencyHz), now + spec.durationSec);
  gainNode.gain.setValueAtTime(spec.gain, now);
  gainNode.gain.exponentialRampToValueAtTime(0.001, now + spec.durationSec);
  if (filter && spec.filterHz) {
    filter.type = "lowpass";
    filter.frequency.value = spec.filterHz;
    osc.connect(filter);
    filter.connect(gainNode);
  } else {
    osc.connect(gainNode);
  }
  gainNode.connect(sfx);

  let stopped = false;
  const voice: ActiveBattleVoice = {
    stop() {
      if (stopped) return;
      stopped = true;
      const idx = activeBattleVoices.indexOf(voice);
      if (idx >= 0) activeBattleVoices.splice(idx, 1);
      try { osc.stop(); } catch { /* ignore */ }
      try { osc.disconnect(); } catch { /* ignore */ }
      try { filter?.disconnect(); } catch { /* ignore */ }
      try { gainNode.disconnect(); } catch { /* ignore */ }
    },
  };
  activeBattleVoices.push(voice);
  osc.onended = () => voice.stop();
  osc.start(now);
  osc.stop(now + spec.durationSec + 0.02);

  // At most one brief accent layer for critical/reaction while keeping total <= MAX_BATTLE_VOICES
  if (options.phase === "impact" && (options.critical || options.reaction) && activeBattleVoices.length < MAX_BATTLE_VOICES) {
    const accent = ctx.createOscillator();
    const accentGain = ctx.createGain();
    accent.type = "sine";
    accent.frequency.setValueAtTime(options.critical ? 660 : 528, now + 0.02);
    accentGain.gain.setValueAtTime(Math.min(MAX_BATTLE_GAIN, 0.07), now + 0.02);
    accentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    accent.connect(accentGain);
    accentGain.connect(sfx);
    let accentStopped = false;
    const accentVoice: ActiveBattleVoice = {
      stop() {
        if (accentStopped) return;
        accentStopped = true;
        const idx = activeBattleVoices.indexOf(accentVoice);
        if (idx >= 0) activeBattleVoices.splice(idx, 1);
        try { accent.stop(); } catch { /* ignore */ }
        try { accent.disconnect(); } catch { /* ignore */ }
        try { accentGain.disconnect(); } catch { /* ignore */ }
      },
    };
    activeBattleVoices.push(accentVoice);
    accent.onended = () => accentVoice.stop();
    accent.start(now + 0.02);
    accent.stop(now + 0.16);
  }
}

/** Only the title's music button starts playback, never boot or scene entry. */
export function startTitleMusic(period: RoadPeriod, onDenied?: () => void): boolean {
  if (muted || cue !== null || typeof document === "undefined" || document.hidden) return false;
  stopTitleMusic();
  try {
    let requested: AudioBufferSourceNode | null = null;
    unlockAudio(() => {
      if (!requested || titleSource !== requested) return;
      stopTitleMusic();
      onDenied?.();
    });
    if (!ctx || !music || ctx.state === "closed") return false;
    const samples = oldRoadLoop(period);
    const buffer = ctx.createBuffer(1, samples.length, SCORE_RATE);
    buffer.getChannelData(0).set(samples);
    requested = ctx.createBufferSource();
    titleSource = requested;
    titleSource.buffer = buffer;
    titleSource.loop = true;
    titleSource.connect(music);
    titleSource.start();
    return true;
  } catch {
    // A denied Web Audio context must not prevent entering the game.
    stopTitleMusic();
    return false;
  }
}

export function stopTitleMusic(): void {
  if (!titleSource) return;
  try { titleSource.stop(); } catch { /* never started */ }
  titleSource.disconnect();
  titleSource = null;
}

function syncMusic(): void {
  if (!score) return;
  if (muted) score.stop(true);
  else score.select(ctx?.state === "running" && !document.hidden ? cue : null);
}

export function startMusic(mapId = "home", battle?: BattleState["kind"]): void {
  if (!ctx || !music) return;
  const next = musicFor(mapId, battle);
  if (next === cue) return;
  stopTitleMusic();
  score ??= createGameScore(ctx, music);
  cue = next;
  syncMusic();
}

export function stopMusic(): void {
  stopTitleMusic();
  score?.stop();
  score = null;
  cue = null;
}

// Foley is generated once per cue, never from the simulation random stream.
type RoadSound = (typeof import("./render/road-script.ts").cues)[number][1];
const roadBuffers = new Map<RoadSound,AudioBuffer>();
export function playRoadCue(kind:RoadSound, pan:number) {
  if (!ctx || !sfx || muted || ctx.state !== "running" || activeBattleVoices.length>=MAX_BATTLE_VOICES) return;
  let buffer=roadBuffers.get(kind);
  if (!buffer) {
    const seconds={hedge:.49,cloth:.28,charm:.54,sweep:.45,paws:.29,scrape:.25,sniff:.19,growl:.67,tail:.19}[kind];
    buffer=ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
    const samples=buffer.getChannelData(0);
    let low=0,slow=0,phase=0;
    for(let i=0;i<samples.length;i++){
      const t=i/ctx.sampleRate,u=t/seconds,r=audioRandom()*2-1;
      low+=.26*(r-low);
      slow+=.05*(low-slow);
      const hiss=low-slow;
      const env=Math.min(1,t*80)*(1-u)**1.4;
      let v=hiss*(.45+.32*Math.sin(t*48));
      if(kind==="growl"){
        phase+=6.283*(98+30*Math.sin(4*u)+8*Math.sin(t*180)+slow*70)/ctx.sampleRate;
        v=(Math.sin(phase)*.29+Math.sin(phase*2.1)*.19+.26*hiss+3*slow)*(.65+.3*Math.sin(phase*.24))*Math.min(1,8*u);
      } else if(kind==="charm") v=(Math.sin(t*9130)+.5*Math.sin(t*16181))*.15;
      else if(kind==="paws" || kind==="tail"){
        const k=kind==="paws"&&t>.078?t-.078:t;
        v=(Math.sin(k*565)*.65+low)*Math.exp(-k*32);
      } else if(kind==="sweep") v=slow*3*Math.sin(Math.PI*u);
      else if(kind==="sniff") v=(r-low)*.22*Math.sin(Math.PI*u);
      else if(kind==="scrape") v=hiss*Math.sin(t*149);
      samples[i]=Math.tanh(v*env);
    }
    roadBuffers.set(kind,buffer);
  }
  const src=ctx.createBufferSource(), p=ctx.createStereoPanner();
  src.buffer=buffer;
  p.pan.value=pan;
  if(kind==="sweep") p.pan.linearRampToValueAtTime(.2,ctx.currentTime+.43);
  src.connect(p).connect(sfx);
  const voice={stop(){
    const i=activeBattleVoices.indexOf(voice);
    if(i<0)return;
    activeBattleVoices.splice(i,1);
    src.onended=null;
    src.stop();src.disconnect();p.disconnect();
  }};
  activeBattleVoices.push(voice);
  src.onended=voice.stop;
  src.start();
}
