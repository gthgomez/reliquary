import type { BattleState } from "./types.ts";

type FieldCue = "elderhall" | "grove" | "road" | "depths";
export type MusicCue = FieldCue | "wild" | "warden";

export const fieldMusic: Readonly<Record<string, FieldCue>> = {
  home: "elderhall", elderhall: "elderhall", inn_in: "elderhall", shop_in: "elderhall",
  guild_in: "elderhall", thornkeep: "elderhall", keep_inn: "elderhall", keep_shop: "elderhall",
  warden_hall: "elderhall", briar_camp: "elderhall",
  grove: "grove", crownpool: "grove", autumn_sanctuary: "grove", meridian_well: "grove",
  briar_road: "road", wildwood: "road", mirefen: "road", westroad: "road",
  elderhall_cellar: "depths", ashenbarrow: "depths", hollowmere_underway: "depths",
  westroad_heart: "depths", cairn_vault: "depths", ashvale_manor: "depths",
  reedcrypt_intake: "depths", reedcrypt_reservoir: "depths",
};

export function musicFor(mapId: string, battle?: BattleState["kind"]): MusicCue {
  // Fixed encounters are bosses or wardens, including the sanctuary trials.
  if (battle) return battle === "wild" ? "wild" : "warden";
  return fieldMusic[mapId] ?? "road";
}

interface Loop {
  cue: MusicCue;
  source: AudioBufferSourceNode;
  level: GainNode;
  origin: number;
}

/** Remember playback positions so interrupted field themes can resume without retaining decoded audio. */
export function createGameScore(ctx: AudioContext, bus: GainNode) {
  const positions = new Map<MusicCue, number>();
  let requested: MusicCue | null = null;
  let loading: AbortController | null = null;
  let active: Loop | null = null;
  let tail: Loop | null = null;

  function leave(fade: boolean) {
    if (tail) {
      tail.source.stop();
      tail = null;
    }
    if (!active) return;
    const { cue, source, level, origin } = active;
    const now = ctx.currentTime;
    if (cue !== "wild" && cue !== "warden") {
      positions.set(cue, (now - origin) % source.buffer!.duration);
    }
    if (fade) {
      tail = active;
      level.gain.setTargetAtTime(0, now, 0.1);
    }
    source.stop(now + (fade ? 0.6 : 0));
    active = null;
  }

  function play(cue: MusicCue, buffer: AudioBuffer) {
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(level);
    level.connect(bus);
    source.onended = () => {
      if (tail?.source === source) tail = null;
      source.disconnect();
      level.disconnect();
    };
    const now = ctx.currentTime;
    const offset = positions.get(cue) ?? 0;
    level.gain.setValueAtTime(0, now);
    level.gain.setTargetAtTime(1, now, 0.1);
    source.start(now, offset);
    leave(true);
    active = { cue, source, level, origin: now - offset };
  }

  async function load(cue: MusicCue) {
    loading = new AbortController();
    const { signal } = loading;
    try {
      // Bound the wait for a scene change on a stalled connection.
      const download = AbortSignal.any?.([signal, AbortSignal.timeout(10_000)]) ?? signal;
      const response = await fetch(`/game/music/${cue}.mp3`, { signal: download });
      if (!response.ok) throw new Error("Score unavailable");
      const bytes = await response.arrayBuffer();
      if (signal.aborted) return;
      const buffer = await ctx.decodeAudioData(bytes);
      if (!signal.aborted) play(cue, buffer);
    } catch {
      // Don't leave battle music running over the field if a download or decode fails.
      if (!signal.aborted) leave(true);
    } finally {
      // decodeAudioData cannot be cancelled. Serialize it and skip intermediate requests.
      loading = null;
      if (signal.aborted && requested && requested !== active?.cue) void load(requested);
    }
  }

  // A suspended context holds its live loop in place but needs no pending download.
  function select(cue: MusicCue | null) {
    if (requested === cue) return;
    requested = cue;
    if (loading) loading.abort();
    else if (cue && active?.cue !== cue) void load(cue);
  }

  function stop(fade = false) {
    select(null);
    leave(fade);
  }
  return { select, stop };
}
