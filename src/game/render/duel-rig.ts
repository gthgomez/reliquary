// Companion to tools/art-lab/duel/export.py. Blender Z-up, X forward.
// One bind mesh shared across clips. Only the skin matrices and sockets are sampled.
const baseClips = ["idle", "cast", "strike", "recoil", "defeat", "victory", "run", "bind"] as const;
export const clips = [
  ...baseClips,
  "landing", "challenge", "observe", "pant", "summon", "walk", "brake", "turn",
  "heavy", "special", "stagger", "recover", "reject", "accept", "alert", "step",
] as const;
export type Clip = typeof clips[number];
const keys = 25;
const stride = 20;
const origin = 16;

export function decodeRig(buffer: ArrayBuffer) {
  const header = new DataView(buffer);
  if (buffer.byteLength < origin) throw new Error("Invalid duel rig dimensions");
  const version = header.getUint32(0);
  if (version !== 0x52443031 && version !== 0x52443032) throw new Error("Unknown duel rig");
  const clipCount = version === 0x52443031 ? baseClips.length : clips.length;
  const count = header.getUint32(4, true);
  const triangles = header.getUint32(8, true);
  const joints = header.getUint32(12, true);
  const indexStart = origin + count * stride;
  const animationStart = indexStart + triangles * 6;
  const frameSize = joints * 12 + 9;
  if (!count || count > 65535 || !triangles || triangles > 60000 || !joints || joints > 255 ||
      buffer.byteLength !== animationStart + frameSize * 2 * keys * clipCount)
    throw new Error("Invalid duel rig dimensions");

  const data = new Uint8Array(buffer, origin, count * stride);
  const positions = new Float32Array(count * 6);
  for (let i = 0; i < count; ++i) {
    const base = i * stride;
    for (let j = 0; j < 3; ++j) {
      positions[i * 6 + j] = header.getInt16(origin + base + 2 * j, true) / 4096;
      positions[i * 6 + j + 3] = header.getInt8(origin + base + 6 + j) / 127;
    }
    let sum = 0;
    for (let j = 0; j < 4; ++j) {
      if (data[base + 12 + j] >= joints) throw new Error("Invalid skin joint");
      sum += data[base + 16 + j];
    }
    if (sum !== 255) throw new Error("Unnormalized skin");
  }
  const indices = new Uint16Array(buffer, indexStart, triangles * 3);
  const samples = new Int16Array(buffer, animationStart);
  if (indices.some(i => i >= count)) throw new Error("Invalid triangle");
  return { positions, data, indices, count, joints, samples, frameSize, clipCount };
}
export type Rig = ReturnType<typeof decodeRig>;

const fallbacks: Record<Exclude<Clip, typeof baseClips[number]>, typeof baseClips[number]> = {
  landing: "run", challenge: "idle", observe: "idle", pant: "idle",
  summon: "run", walk: "run", brake: "run", turn: "idle", heavy: "strike",
  special: "cast", stagger: "recoil", recover: "recoil", reject: "recoil",
  accept: "bind", alert: "idle", step: "run",
};

export function samplePose(rig: Rig, clip: Clip, phase: number, out: Float32Array) {
  const at = Math.max(0, Math.min(1, phase)) * (keys - 1);
  const a = Math.min(keys - 2, Math.floor(at));
  const index = clips.indexOf(clip);
  const available = index < rig.clipCount ? index : clips.indexOf(fallbacks[clip as keyof typeof fallbacks]);
  const start = (available * keys + a) * rig.frameSize;
  const u = (at - a) / 4096, v = 1 / 4096 - u;
  for (let i = 0; i < rig.frameSize; ++i)
    out[i] = rig.samples[start + i] * v + rig.samples[start + i + rig.frameSize] * u;
}

// Adjacent evaluated poses are a single Blender frame apart. This interpolates
// the actual skinned positions between keys, including secondary ear and tail motion.
export function skin(rig: Rig, pose: Float32Array, out: Float32Array) {
  const { positions: p, count, data: d } = rig;
  for (let i = 0, k = 0; k < count * stride; k += stride, i += 6) {
    const x = p[i], y = p[i+1], z = p[i+2];
    const nx = p[i+3], ny = p[i+4], nz = p[i+5];
    let a = 0, b = 0, c = 0, l = 0, m = 0, n = 0;
    for (let j = k+12; j < k+16; ++j) {
      const weight = d[j+4] / 255;
      if (weight === 0) continue;
      const r = d[j] * 12;
      a += weight * (pose[r]*x + pose[r+1]*y + pose[r+2]*z + pose[r+3]);
      b += weight * (pose[r+4]*x + pose[r+5]*y + pose[r+6]*z + pose[r+7]);
      c += weight * (pose[r+8]*x + pose[r+9]*y + pose[r+10]*z + pose[r+11]);
      l += weight * (pose[r]*nx + pose[r+1]*ny + pose[r+2]*nz);
      m += weight * (pose[r+4]*nx + pose[r+5]*ny + pose[r+6]*nz);
      n += weight * (pose[r+8]*nx + pose[r+9]*ny + pose[r+10]*nz);
    }
    out[i] = a; out[i+1] = b; out[i+2] = c;
    out[i+3] = l; out[i+4] = m; out[i+5] = n;
  }
}

const available = new Map<string, Rig>();
const pending = new Set<string>();
export function warmBattleRigs(ids: readonly string[]) {
  if (typeof document === "undefined") return;
  for (const id of ids) {
    if ((id !== "emberkit" && id !== "gutterrat") || available.has(id) || pending.has(id)) continue;
    pending.add(id);
    void fetch("/game/cinema/" + id + ".rig").then(async response => {
      if (response.ok) available.set(id, decodeRig(await response.arrayBuffer()));
    }).catch(() => {
      // The painted cast remains playable offline or on a failed upgrade.
    }).finally(() => pending.delete(id));
  }
}

export const battleRig = (id: string) => available.get(id);
