import type { Camera33 } from "./camera33.ts";
import type { CastPlacement33, CreaturePose33 } from "./cast33.ts";

// Activated by the AGES harness before WebGL initialization. No query or
// skinned-vertex readback is required in regular play.
export function reviewEnabled() {
  return (globalThis as { __roadReview?: boolean }).__roadReview === true;
}

type Stamp = { query: WebGLQuery; name: string; serial: number };
export function roadProfile(gl: WebGL2RenderingContext) {
  if (!reviewEnabled()) return;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const pending: Stamp[] = [];
  let active: Stamp | undefined;
  let serial = 0;
  const counters = {
    supported: !!ext,
    disjoint: 0,
    dropped: 0,
    samples: [] as [number, string, number][],
  };
  // Keep raw measurements out of the animation loop's JSON payload.
  Object.assign(gl.canvas, { roadTiming: counters });
  function finish() {
    if (!active) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push(active);
    active = undefined;
  }
  function start(name: string) {
    if (!ext) return;
    finish();
    if (name === "terrain") {
      serial++;
      const invalid = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (invalid) counters.disjoint++;
      while (
        pending.length &&
        (invalid || gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE))
      ) {
        const stamp = pending.shift()!;
        if (!invalid && counters.samples.length < 6000) {
          const ns = gl.getQueryParameter(stamp.query, gl.QUERY_RESULT);
          counters.samples.push([stamp.serial, stamp.name, ns / 1e6]);
        } else counters.dropped++;
        gl.deleteQuery(stamp.query);
      }
    }
    if (pending.length >= 64) {
      counters.dropped++;
      return;
    }
    const query = gl.createQuery();
    if (!query) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    active = { query, name, serial };
  }
  return { start, finish };
}

// Project every deformed vertex, including ears and tail. This measures
// framing independently of the combat hit boxes. It cannot detect occlusion.
export function reviewActor(view: Camera33, prepared: CreaturePose33, place: CastPlacement33) {
  if (!place.draw) return null;
  const { vertices: v, bind } = prepared.state;
  const scale = place.height / (bind.max[2] - bind.min[2]);
  const c = Math.cos(place.yaw) * scale,
    s = Math.sin(place.yaw) * scale;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity,
    low = Infinity;
  for (let j = 0; j < v.length; j += 6) {
    const z = place.foot[2] + (v[j + 2] - bind.min[2]) * scale;
    low = Math.min(low, z);
    const p = view.project([
      place.foot[0] + c * v[j] - s * v[j + 1],
      place.foot[1] + s * v[j] + c * v[j + 1],
      z,
    ]);
    if (p.depth <= 0.08) continue;
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  return { box: [left, top, right, bottom], low, clip: prepared.clip };
}
