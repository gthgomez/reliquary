import { castBounds, castPoint, castPlacement, castProgram, placementShader } from "./cast33-gl.ts";
import type { Bounds33, Rowan33, RowanActor33 } from "./cast33.ts";
import { rowanMotion } from "./rowan-motion.generated.ts";
import { sampleRowanMotion } from "./rowan-motion.ts";

const vertexSource = `
layout(location=0) in vec2 grid;
${placementShader}
uniform vec4 gridBounds;
uniform vec3 target[16];
uniform vec3 restA[16];
uniform vec3 restB[16];
uniform vec2 anchorA;
uniform vec2 anchorB;
uniform float mixCels;
out vec2 poseA;
out vec2 poseB;
out float relief;

float influence(vec2 d, int joint) {
  bool face = joint >= 2 && joint <= 4;
  float inv = 1. / ((face ? 430. : 760.) + dot(d, d));
  return inv * inv * (face ? 3.2 : 1.);
}

// Sample both painted poses on a single relief. Moving a painted shoulder
// to the sampled armature changes its UVs as well as its position in depth.
vec2 paintedPoint(vec2 point, vec3 rest[16]) {
  vec2 estimate = point;
  for (int pass = 0; pass < 2; pass++) {
    vec2 delta = vec2(0.);
    float total = 0.;
    for (int j = 0; j < 16; j++) {
      float weight = influence(estimate - rest[j].xy, j);
      delta += weight * clamp(target[j].xy - rest[j].xy, vec2(-96.), vec2(96.));
      total += weight;
    }
    estimate = point - delta / total;
  }
  return estimate;
}

void main() {
  vec2 local = mix(gridBounds.xy, gridBounds.zw, grid);
  float depth = 0.;
  float total = 0.;
  for (int j = 0; j < 16; j++) {
    float weight = influence(local - target[j].xy, j);
    total += weight;
    depth += weight * target[j].z;
  }
  relief = depth / total;
  gl_Position = projectActor(vec3(local.x, -relief, -local.y));
  poseA = paintedPoint(local, restA) + anchorA;
  poseB = mixCels > 0. ? paintedPoint(local, restB) + anchorB : poseA;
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
  if (mixCels > 0.) paint = mix(paint, cel(artB, poseB, offsetB), mixCels);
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
    mixCels: uniform("mixCels"), opacity: uniform("opacity"), night: uniform("night"), glow: uniform("glow"),
  };
  const textures = new WeakMap<HTMLImageElement, WebGLTexture>();
  const target = new Float32Array(16 * 3);
  const restA = new Float32Array(16 * 3), restB = new Float32Array(16 * 3);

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
    const sample = sampleRowanMotion(clip, Math.round(frame * rate) / rate);
    const single = sample.mix >= 1 || sample.mix <= 0;
    const keyA = sample.mix >= 1 ? sample.b : sample.a;
    const keyB = single ? keyA : sample.b;
    const imageA = images[keyA[0]], imageB = images[keyB[0]];
    if (!imageA?.naturalWidth || !imageB?.naturalWidth) return;
    const first = rowanMotion.cels[keyA[0]][keyA[1]]!;
    const second = rowanMotion.cels[keyB[0]][keyB[1]]!;
    const scale = height / rowanHeight;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const { t } = sample;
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

      setPlacement(options, scale, cos, sin);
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
      palm: castPoint(foot, scale, cos, sin, t[45]!, -t[47]!, -t[46]!),
      bounds: castBounds(local, foot, scale, cos, sin),
    };
  };
}
