import { performancePose } from "./duel-actor.ts";
import { blendPose, castLight, track, transition } from "./duel-blend.ts";
import type { BattleAnimSide } from "./battle-creature-anim.ts";
import type { BattleGate, FramePlan } from "./battle-director.ts";
import { battleRig, samplePose, skin, warmBattleRigs, type Clip, type Rig } from "./duel-rig.ts";
import { castBounds, castPoint, castPlacement, castProgram, placementShader } from "./cast33-gl.ts";
import { createRowan33 } from "./cast33-rowan.ts";
import type { RowanClip } from "./rowan-motion.ts";

export type Vec33 = readonly [number, number, number];
export type Bounds33 = { min: Vec33; max: Vec33 };
export type CastPlacement33 = {
  viewProjection: Float32Array;
  foot: Vec33;
  yaw: number;
  height: number;
  alpha?: number;
  night?: number;
  draw?: boolean;
};
export type Creature33 = {
  id: string;
  side: BattleAnimSide;
  plan: FramePlan;
  gate: Pick<BattleGate, "fast" | "reduce">;
  ms: number;
  victoryMs?: number;
  clip?: Clip;
  phase?: number;
  rare?: boolean;
};
export type Rowan33 = CastPlacement33 & {
  images: { c?: HTMLImageElement; p?: HTMLImageElement; r?: HTMLImageElement };
  clip: RowanClip;
  frame: number;
  glow?: number;
};
export type RowanActor33 = { palm: Vec33; bounds: Bounds33 };
export type CastActor33 = {
  mouth: Vec33;
  chest: Vec33;
  tail: Vec33;
  guard: Vec33;
  bounds: Bounds33;
  clip: Clip;
  phase: number;
};

const vertexSource = `
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 coat;
${placementShader}
uniform float ground;
uniform float glow;
uniform vec3 tint;
uniform float night;
out vec3 lit;
void main() {
  gl_Position = projectActor(position - vec3(0., 0., ground));
  vec3 n = turn(normalize(normal));
  float sun = max(0., dot(n, vec3(-.48, -.42, .77)));
  float back = max(0., dot(n, vec3(.37, .79, .49)));
  float fill = max(0., dot(n, vec3(.09, -.88, .46)));
  // Warm grazing light picks out fur against a blue-green shadow.
  float light = .48 + .49 * sun + .16 * fill + .105 * n.z;
  vec3 edge = vec3(.55, .312, .081) * (back * back) + vec3(.07, .05, .03) * max(0., n.z);
  lit = coat * vec3(light, light, .72 + .28 * sun) + edge + vec3(.019, .018, .04);
  float rim = pow(1. - abs(n.y), 3.) * smoothstep(-.38,.6,n.z);
  lit += vec3(.29,.16,.04)*rim;
  lit = mix(lit, lit * vec3(.53, .65, .92) + vec3(.015, .017, .034) * fill, night);
  lit += tint * glow * max(0., .44 + .45 * normalize(normal).x + .23 * n.z);
}`;

const fragmentSource = `
precision mediump float;
in vec3 lit;
uniform bool moonlit;
uniform float opacity;
out vec4 color;

// Opacity covers a fraction of samples in the shared depth surface.
// The closest shell remains solid, so the back of a fading rig cannot bleed through it.
float threshold() {
  const mat4 pattern = mat4(0., 12., 3., 15., 8., 4., 11., 7.,
                           2., 14., 1., 13., 10., 6., 9., 5.);
  ivec2 cell = ivec2(gl_FragCoord.xy) % 4;
  return (pattern[cell.x][cell.y] + .5) / 16.;
}

void main() {
  if (opacity < 1. && opacity < threshold()) discard;
  vec3 rgb = clamp(lit, 0., 1.);
  if (moonlit) {
    // The standard 95-degree hue rotation followed by saturation and brightness.
    rgb = vec3(dot(rgb, vec3(-.068, .065, 1.003)), dot(rgb, vec3(.374, .830, -.204)),
               dot(rgb, vec3(-.552, 1.490, .062)));
    rgb = mix(vec3(dot(rgb, vec3(.213, .715, .072))), rgb, 1.35) * 1.15;
  }
  color = vec4(rgb, 1.);
}`;

function meshBounds(vertices: Float32Array): Bounds33 {
  let left = Infinity, near = Infinity, low = Infinity;
  let right = -Infinity, far = -Infinity, high = -Infinity;
  for (let i = 0; i < vertices.length; i += 6) {
    left = Math.min(left, vertices[i]);
    near = Math.min(near, vertices[i + 1]);
    low = Math.min(low, vertices[i + 2]);
    right = Math.max(right, vertices[i]);
    far = Math.max(far, vertices[i + 1]);
    high = Math.max(high, vertices[i + 2]);
  }
  return { min: [left, near, low], max: [right, far, high] };
}

function poseMemory(rig: Rig) {
  const bind = meshBounds(rig.positions);
  return {
    rig, bind, pose: new Float32Array(rig.frameSize), vertices: new Float32Array(rig.positions.length),
    transition: track(rig.frameSize), bounds: bind, key: "",
  };
}

type CreatureMemory = ReturnType<typeof poseMemory>;
export type CreaturePose33 = {
  state: CreatureMemory;
  clip: Clip;
  phase: number;
  tint: Vec33;
  glow: number;
  rare: boolean;
  highGuard: boolean;
};

const fire: Vec33 = [108/255, 48/255, 6/255];
const sigils: Record<string, Vec33> = {
  thorn_sigil: [16/255, 100/255, 49/255],
  relic_sigil: [30/255, 72/255, 118/255],
  common_sigil: [108/255, 76/255, 18/255],
};

function createCreatureMesh(gl: WebGL2RenderingContext, rig: Rig) {
  const vao = gl.createVertexArray();
  const mesh = gl.createBuffer(), coat = gl.createBuffer(), index = gl.createBuffer();
  if (!vao || !mesh || !coat || !index) {
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(mesh);
    gl.deleteBuffer(coat);
    gl.deleteBuffer(index);
    return;
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const paint = new Uint8Array(rig.count * 3);
  for (let i = 0; i < rig.count; i++) {
    const offset = i * 20 + 9;
    paint.set(rig.data.subarray(offset, offset + 3), i * 3);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, coat);
  gl.bufferData(gl.ARRAY_BUFFER, paint, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, 3, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rig.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, mesh };
}

/** Shared stage context. Uses the current framebuffer, viewport and depth
 * contents. The stage sets LEQUAL and enables depth writes before actors.
 * Actor draws leave them in place, with blending and face culling disabled.
 */
export function createCast33(gl: WebGL2RenderingContext) {
  const program = castProgram(gl, vertexSource, fragmentSource);
  if (!program) return;
  const rowan = createRowan33(gl);
  if (!rowan) {
    gl.deleteProgram(program);
    return;
  }

  const setPlacement = castPlacement(gl, program);
  const ground = gl.getUniformLocation(program, "ground");
  const glow = gl.getUniformLocation(program, "glow");
  const tint = gl.getUniformLocation(program, "tint");
  const night = gl.getUniformLocation(program, "night");
  const moonlit = gl.getUniformLocation(program, "moonlit");
  const opacity = gl.getUniformLocation(program, "opacity");
  const meshes = new WeakMap<Rig, ReturnType<typeof createCreatureMesh>>();
  const sides: Partial<Record<BattleAnimSide, CreatureMemory>> = {};

  function prepareCreature(options: Creature33): CreaturePose33 | undefined {
    const { id, side, plan, gate, ms, victoryMs } = options;
    const rig = battleRig(id);
    if (!rig) {
      warmBattleRigs([id]);
      return;
    }
    let state = sides[side];
    if (state?.rig !== rig) sides[side] = state = poseMemory(rig);
    const performance = performancePose(plan, side, ms, gate.reduce, victoryMs, gate.fast);
    const clip = options.clip ?? performance.clip;
    const phase = options.phase ?? performance.phase;
    const contact = clip === "strike" ? plan.hit - plan.time : clip === "cast" ? plan.release - plan.time : Infinity;
    const mix = transition(state.transition, state.pose, clip, ms, gate.fast || gate.reduce, contact);
    const key = clip + "/" + phase;
    if (mix || key !== state.key) {
      samplePose(rig, clip, phase, state.pose);
      if (mix) blendPose(state.pose, mix);
      skin(rig, state.pose, state.vertices);
      state.bounds = meshBounds(state.vertices);
      state.key = mix ? "" : key;
    }
    return {
      state, clip, phase, rare: options.rare ?? false,
      glow: gate.reduce ? 0 : castLight(plan, side === "player"),
      tint: plan.binding ? sigils[plan.sigil ?? "common_sigil"] ?? sigils.common_sigil : fire,
      highGuard: plan.pair && plan.actor === "player" && plan.striking && side === "foe",
    };
  }

  const creature = (prepared: CreaturePose33, placement: CastPlacement33): CastActor33 | undefined => {
    const { state, clip, phase, highGuard } = prepared;
    const { rig, bind, bounds, pose } = state;
    const { foot, yaw, height, alpha = 1 } = placement;
    const scale = height / (bind.max[2] - bind.min[2]);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const base = bind.min[2];
    if (placement.draw !== false && alpha > 0) {
      if (gl.isContextLost()) return;
      const mesh = meshes.get(rig) ?? createCreatureMesh(gl, rig);
      if (!mesh) return;
      meshes.set(rig, mesh);
      gl.useProgram(program);
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.mesh);
      gl.bufferData(gl.ARRAY_BUFFER, state.vertices, gl.STREAM_DRAW);
      setPlacement(placement, scale, cos, sin);
      gl.uniform1f(ground, base);
      gl.uniform1f(glow, prepared.glow);
      gl.uniform3f(tint, ...prepared.tint);
      gl.uniform1f(night, placement.night ?? 0);
      gl.uniform1i(moonlit, Number(prepared.rare));
      gl.uniform1f(opacity, alpha);
      gl.drawElements(gl.TRIANGLES, rig.indices.length, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    }
    const at = pose.length - 9;
    const socket = (i: number) => castPoint(foot, scale, cos, sin, pose[i], pose[i + 1], pose[i + 2] - base);
    const mouth = socket(at), chest = socket(at + 3), tail = socket(at + 6);
    const guard: Vec33 = [
      chest[0] * .34 + mouth[0] * .66,
      chest[1] * .34 + mouth[1] * .66,
      chest[2] * .76 + mouth[2] * .24 - (highGuard ? .23 * (bounds.max[2] - bounds.min[2]) * scale : 0),
    ];
    const adjustedFoot: Vec33 = [foot[0], foot[1], foot[2] - base * scale];
    return { mouth, chest, tail, guard, bounds: castBounds(bounds, adjustedFoot, scale, cos, sin), clip, phase };
  };

  return { prepareCreature, creature, rowan };
}
