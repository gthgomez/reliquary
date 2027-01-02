import { castBounds, castPoint, castPlacement, castProgram, placementShader } from "./cast33-gl.ts";
import type { Bounds33, Rowan33, RowanActor33 } from "./cast33.ts";
import { rowanMotion } from "./rowan-motion.generated.ts";
import { sampleRowanTurn } from "./rowan-motion.ts";

const vertexSource = `
layout(location=0) in vec2 grid;
${placementShader}
uniform vec4 gridBounds;
uniform vec3 target[20];
uniform vec3 restA[20];
uniform vec3 restB[20];
uniform vec2 anchorA;
uniform vec2 anchorB;
uniform float mixCels;
uniform float rearView;
out vec2 poseA;
out vec2 poseB;
out float relief;

// The outer cloak is pinned below the shoulder. As the hem swings it can
// pass behind the satchel without taking the satchel and sleeve with it.
float cloakSupport(vec2 point) {
  float side = target[9].x + 12. - point.x;
  float fromShoulder = point.y - target[2].y;
  float belowHem = point.y - max(target[9].y, target[10].y);
  float back = 105. - abs(point.x - target[10].x);
  side = mix(side, back, rearView);
  return smoothstep(-18., 23., side)
    * smoothstep(-34., 28., fromShoulder)
    * (1. - smoothstep(18., 76., belowHem));
}

float jointWeight(vec2 d, int joint) {
  if (joint == 9 || joint == 10 || joint == 15) return 0.;
  float radius = joint == 1 ? 1380. : 760.;
  float inv = 1. / (radius + dot(d, d));
  return inv * inv;
}

float headSupport(vec2 point) {
  float collar = target[2].y - point.y;
  float side = abs(point.x - mix(target[3].x, target[4].x, .44));
  return smoothstep(-20., 14., collar) * (1. - smoothstep(83., 117., side));
}

float detailSupport(vec2 point, int joint, vec2 limits, float width) {
  vec2 offset = (point - target[joint].xy) * vec2(width, 1.);
  return 1. - smoothstep(limits.x, limits.y, length(offset));
}

float toeSupport(vec2 point, vec3 joint) {
  return (1. - smoothstep(27., 53., abs(point.x - joint.x)))
    * smoothstep(joint.y - 55., joint.y - 26., point.y);
}

struct Supports {
  float cloth;
  float hem;
  float head;
  float scarf;
  float hair;
  float sleeve;
  float glove;
  float rearSole;
  float frontSole;
  float grip;
};

Supports skinAt(vec2 point) {
  return Supports(
    cloakSupport(point),
    smoothstep(target[9].y - 35., target[10].y + 25., point.y),
    headSupport(point),
    detailSupport(point, 18, vec2(13., 42.), .72),
    detailSupport(point, 16, vec2(15., 56.), .82) * smoothstep(22., 52., target[2].y - point.y),
    detailSupport(point, 17, vec2(11., 34.), 1.),
    detailSupport(point, 19, vec2(13., 36.), 1.),
    toeSupport(point, target[12]),
    toeSupport(point, target[14]),
    detailSupport(point, 15, vec2(23., 68.), 1.)
  );
}

vec3 layerSkin(vec3 base, vec3 joints[20], Supports s) {
  base = mix(base, mix(joints[9], joints[10], s.hem), s.cloth);
  base = mix(base, mix(joints[3], joints[4], .44), s.head);
  base = mix(base, joints[18], s.scarf);
  base = mix(base, joints[16], s.hair);
  base = mix(base, joints[17], s.sleeve);
  base = mix(base, joints[19], s.glove);
  base = mix(base, joints[12], s.rearSole);
  base = mix(base, joints[14], s.frontSole);
  return mix(base, joints[15], s.grip);
}

vec3 paintedPoint(vec2 point, vec3 rest[20], Supports s) {
  vec3 shifts[20];
  for (int j = 0; j < 20; j++) shifts[j] = vec3(rest[j].xy - target[j].xy, target[j].z);
  vec3 field = vec3(0.);
  float total = 0.;
  for (int j = 0; j < 16; j++) {
    float weight = jointWeight(point - target[j].xy, j);
    field += weight * shifts[j];
    total += weight;
  }
  return layerSkin(field / total, shifts, s);
}

void main() {
  vec2 local = mix(gridBounds.xy, gridBounds.zw, grid);
  Supports supports = skinAt(local);
  vec3 pointA = paintedPoint(local, restA, supports);
  relief = pointA.z;
  gl_Position = projectActor(vec3(local.x, -relief, -local.y));
  poseA = local + pointA.xy + anchorA;
  poseB = mixCels > 0. ? local + paintedPoint(local, restB, supports).xy + anchorB : poseA;
}
`;

const fragmentSource = `
precision highp float;
uniform sampler2D artA;
uniform sampler2D artB;
uniform vec2 offsetA;
uniform vec2 offsetB;
uniform float mixCels;
uniform float opacity;
uniform float night;
uniform float glow;
in vec2 poseA;
in vec2 poseB;
in float relief;
out vec4 color;

vec4 cel(sampler2D art, vec2 pos, vec2 offset) {
  if (any(lessThan(pos, vec2(0.))) || any(greaterThan(pos, vec2(512.)))) return vec4(0.);
  return texture(art, (clamp(pos, vec2(.5), vec2(511.5)) + offset) / vec2(1536., 1024.));
}

void main() {
  vec4 paint = cel(artA, poseA, offsetA);
  if (mixCels > 0.) {
    vec4 other = cel(artB, poseB, offsetB);
    // The active drawing owns the silhouette, so a newly revealed sleeve
    // cannot leave a second translucent arm on the way to its next pose.
    vec4 base = mixCels < .5 ? paint : other;
    float shared = smoothstep(.82, .98, min(paint.a, other.a));
    paint = vec4(mix(base.rgb, mix(paint.rgb, other.rgb, mixCels), shared), base.a);
  }
  if (paint.a * opacity < .05) discard;
  vec3 dusk = mix(vec3(1.), vec3(.59, .69, .94), night);
  vec3 warm = vec3(.17, .08, .012) * glow * paint.a;
  color = vec4(paint.rgb * dusk + warm * smoothstep(-12., 39., relief), paint.a) * opacity;
}
`;

function rowanGrid(gl: WebGL2RenderingContext) {
  const vao = gl.createVertexArray();
  const positions = gl.createBuffer();
  const triangles = gl.createBuffer();
  if (!vao || !positions || !triangles) {
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(positions);
    gl.deleteBuffer(triangles);
    return;
  }
  const cells = 40;
  const vertices = new Float32Array((cells + 1) ** 2 * 2);
  const indices = new Uint16Array(cells ** 2 * 6);
  let i = 0, k = 0;
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      vertices[i * 2] = x / cells;
      vertices[i * 2 + 1] = y / cells;
      if (x < cells && y < cells) {
        indices.set([i, i + 1, i + cells + 1, i + 1, i + cells + 2, i + cells + 1], k);
        k += 6;
      }
      i++;
    }
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: indices.length };
}

const celPixels = 512;
const rowanHeight = 470;
const jointCount = 20;
const celOffset = (index: number) => [index % 3 * celPixels, Math.floor(index / 3) * celPixels] as const;

export function createRowan33(gl: WebGL2RenderingContext) {
  const program = castProgram(gl, vertexSource, fragmentSource);
  if (!program) return;
  const grid = rowanGrid(gl);
  if (!grid) {
    gl.deleteProgram(program);
    return;
  }
  const setPlacement = castPlacement(gl, program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    gridBounds: uniform("gridBounds"), target: uniform("target[0]"),
    restA: uniform("restA[0]"), restB: uniform("restB[0]"),
    anchorA: uniform("anchorA"), anchorB: uniform("anchorB"),
    offsetA: uniform("offsetA"), offsetB: uniform("offsetB"),
    artA: uniform("artA"), artB: uniform("artB"),
    mixCels: uniform("mixCels"), rearView: uniform("rearView"),
    opacity: uniform("opacity"), night: uniform("night"), glow: uniform("glow"),
  };
  const textures = new WeakMap<HTMLImageElement, WebGLTexture>();
  const target = new Float32Array(jointCount * 3);
  const restA = new Float32Array(jointCount * 3), restB = new Float32Array(jointCount * 3);

  function texture(image: HTMLImageElement) {
    const previous = textures.get(image);
    if (previous) return previous;
    const created = gl.createTexture();
    if (!created) return;
    gl.bindTexture(gl.TEXTURE_2D, created);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const premultiplied = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    } catch {
      gl.deleteTexture(created);
      return;
    } finally {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, Number(premultiplied));
    }
    textures.set(image, created);
    return created;
  }

  return (options: Rowan33): RowanActor33 | undefined => {
    const { frame, clip, foot, yaw, height, images, alpha = 1 } = options;
    const rate = clip === "idle" ? .5 : 2;
    const sample = sampleRowanTurn(clip, Math.round(frame * rate) / rate, images.r?.naturalWidth === 1536);
    const release = sample.a[0] === "p" && sample.a[1] === 3 && sample.b[1] === 4;
    const newAngle = sample.a[0] !== sample.b[0] && (sample.a[0] === "r" || sample.b[0] === "r");
    // Cut on the glove lifting from the satchel. Mixing these two poses
    // superimposes two faces and trails the fist across the chest.
    const drawCharm = (clip === "signal" || clip === "pact") &&
      sample.a[0] === "p" && sample.a[1] === 0 && sample.b[1] === 1;
    const single = drawCharm || release || newAngle || sample.mix >= 1 || sample.mix <= 0;
    const keyA = single && sample.mix >= 0.5 ? sample.b : sample.a;
    const keyB = single ? keyA : sample.b;
    const imageA = images[keyA[0]], imageB = images[keyB[0]];
    if (!imageA?.naturalWidth || !imageB?.naturalWidth) return;
    const first = rowanMotion.cels[keyA[0]][keyA[1]]!;
    const second = rowanMotion.cels[keyB[0]][keyB[1]]!;
    const scale = height / rowanHeight;
    const cos = Math.cos(yaw + sample.heading), sin = Math.sin(yaw + sample.heading);
    const { t } = sample;
    let placement = options;
    if (sample.heading) {
      // Transfer weight to the pushing foot over six frames so the turn
      // never hops between two distinct anchors at a single frame.
      const rear = clip === "signal" ? Math.max(0, Math.min(1, (frame - 12) / 6)) : 0;
      const x = t[42]! + rear * (t[36]! - t[42]!);
      const depth = -t[44]! - rear * (t[38]! - t[44]!);
      const supporting = castPoint(foot, scale, Math.cos(yaw), Math.sin(yaw), x, depth, 0);
      const rotated = castPoint(foot, scale, cos, sin, x, depth, 0);
      placement = {
        ...options,
        foot: [foot[0] + supporting[0] - rotated[0], foot[1] + supporting[1] - rotated[1], foot[2]],
      };
    }
    if (release || newAngle || drawCharm) {
      // These drawings reverse the forearm. Keep its contour intact during
      // the fast turn by limiting the correction around the painted cuff.
      // The effect reads the same palm sample that drives the silhouette.
      const px = t[45]! - first[47]!, py = t[46]! - first[48]!;
      const distance = Math.hypot(px, py);
      const reach = release ? 50 : 10;
      const retain = Math.max(0, 1 - reach / Math.max(1, distance));
      for (const joint of [5, 6, 7, 8, 15, 17, 19]) {
        for (let axis = 0; axis < 3; axis++) {
          const index = 3 * joint + axis;
          t[index] = t[index]! + retain * (first[index + 2]! - t[index]!);
        }
      }
    }
    // Include shoulders, cape and hair beyond the centers of their landmarks.
    let left = 0, right = 0, near = 0, far = 0, high = 0;
    for (let i = 0; i < t.length; i += 3) {
      left = Math.min(left, t[i]!);
      right = Math.max(right, t[i]!);
      near = Math.min(near, -t[i + 2]!);
      far = Math.max(far, -t[i + 2]!);
      high = Math.max(high, -t[i + 1]!);
    }
    const local: Bounds33 = { min: [left - 49, near, 0], max: [right + 49, far, high + 28] };

    if (options.draw !== false && alpha > 0) {
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0);
      const a = texture(imageA), b = imageA === imageB ? a : texture(imageB);
      if (!a || !b) return;
      gl.useProgram(program);
      gl.bindVertexArray(grid.vao);
      gl.bindTexture(gl.TEXTURE_2D, a);
      gl.uniform1i(uniforms.artA, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b);
      gl.uniform1i(uniforms.artB, 1);

      setPlacement(placement, scale, cos, sin);
      target.set(t);
      restA.set(first.slice(2));
      if (!single) restB.set(second.slice(2));
      gl.uniform3fv(uniforms.target, target);
      gl.uniform3fv(uniforms.restA, restA);
      gl.uniform3fv(uniforms.restB, restB);
      gl.uniform2f(uniforms.anchorA, first[0], first[1]);
      gl.uniform2f(uniforms.anchorB, second[0], second[1]);
      gl.uniform2f(uniforms.offsetA, ...celOffset(keyA[1]));
      gl.uniform2f(uniforms.offsetB, ...celOffset(keyB[1]));
      gl.uniform1f(uniforms.mixCels, single ? 0 : sample.mix);
      gl.uniform1f(uniforms.rearView, keyA[0] === "r" && keyA[1] === 1 ? 1 : 0);
      gl.uniform1f(uniforms.opacity, alpha);
      gl.uniform1f(uniforms.night, options.night ?? 0);
      gl.uniform1f(uniforms.glow, options.glow ?? 0);
      const x = Math.max(first[0], second[0]), y = Math.max(first[1], second[1]);
      const right = celPixels - Math.min(first[0], second[0]), bottom = celPixels - Math.min(first[1], second[1]);
      gl.uniform4f(uniforms.gridBounds, -x - 20, -y - 20, right + 20, bottom + 20);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
    }
    return {
      palm: castPoint(placement.foot, scale, cos, sin, t[45]!, -t[47]!, -t[46]!),
      bounds: castBounds(local, placement.foot, scale, cos, sin),
    };
  };
}
