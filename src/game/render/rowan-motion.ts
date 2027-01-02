import { rowanMotion } from "./rowan-motion.generated.ts";

export type RowanClip = keyof typeof rowanMotion.tracks;
type Sheet = keyof typeof rowanMotion.cels;
type BaseSheet = Exclude<Sheet, "r">;
type Sheets = Record<BaseSheet, HTMLImageElement | undefined>;
type Key<S extends Sheet = Sheet> = readonly [S, number, number];

const joints = 16;
const resolution = 576;
const origin = [288, 531] as const;
const unit = (n: number) => Math.max(0, Math.min(n, 1));
const smooth = (n: number) => {
  const t = unit(n);
  return t * t * (3 - 2 * t);
};

function sampleTrack<S extends Sheet>(
  { keys, poses, headings }: {
    keys: readonly Key<S>[];
    poses: readonly (readonly number[])[];
    headings?: readonly number[];
  },
  frame: number,
) {
  const time = Math.max(1, Math.min(poses.length, frame));
  const floor = Math.floor(time);
  const subframe = time - floor;
  const before = poses[floor - 1]!;
  const after = poses[Math.min(poses.length - 1, floor)]!;
  const t = before.map((n, i) => n + (after[i]! - n) * subframe);
  const nextIndex = keys.findIndex((k) => k[2] > time);
  const a = keys[nextIndex < 0 ? keys.length - 1 : nextIndex - 1]!;
  const b = nextIndex < 0 ? a : keys[nextIndex]!;
  // Keep overlap brief on fast arm changes. The pose keeps moving before
  // and after this interval, so the cel change no longer drives the action.
  const angle = a[0] === "r" || b[0] === "r";
  const span = a[0] === "p" && a[1] === 3 && b[1] === 4 ? 0.17 : angle ? 0.25 : 0.32;
  const mix = b[2] > a[2] ? smooth(((time - a[2]) / (b[2] - a[2]) - 0.5) / span + 0.5) : 0;
  const from = headings?.[floor - 1] ?? 0;
  const to = headings?.[Math.min(poses.length - 1, floor)] ?? 0;
  const heading = from + (to - from) * subframe;
  return { a, b, mix, t, heading };
}

export function sampleRowanMotion(clip: RowanClip, frame: number) {
  return sampleTrack<BaseSheet>(rowanMotion.tracks[clip], frame);
}

export function sampleRowanTurn(clip: RowanClip, frame: number, available: boolean) {
  if (available && (clip === "signal" || clip === "greet")) {
    return sampleTrack(rowanMotion.angles[clip], frame);
  }
  return sampleRowanMotion(clip, frame);
}

const vertexSource = `#version 300 es
layout(location=0) in vec2 p;
uniform vec2 anchor;
uniform vec3 rest[16];
uniform vec3 shift[16];
uniform vec2 cameraYaw;
uniform vec2 celOffset;
out vec2 uv;
void main() {
  vec2 local = p - anchor;
  vec3 weightedPosition = vec3(0.);
  float total = 0.;
  for (int j=0; j<16; j++){
    vec2 d=local-rest[j].xy;
    // The eye, crown, and sole points are firm. Broader torso and cloth
    // influence lets a shoulder roll without stretching the hair.
    float radius = (j >= 2 && j <= 4) ? 430. : 760.;
    float inv = 1. / (radius + dot(d,d));
    float weight = inv * inv * ((j >= 2 && j <= 4) ? 3.2 : 1.);
    weightedPosition += weight * vec3(shift[j].xy, rest[j].z + shift[j].z);
    total += weight;
  }
  vec3 skin = vec3(local, 0.) + weightedPosition / total;
  skin.x = skin.x * cameraYaw.x - skin.z * cameraYaw.y;
  vec2 xy = (skin.xy + vec2(288.,531.)) / 576.;
  gl_Position = vec4(xy.x * 2. - 1., 1. - xy.y * 2., 0., 1.);
  uv = (clamp(p, vec2(.5),vec2(511.5)) + celOffset) / vec2(1536.,1024.);
}`;
const fragmentSource = `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D art;
uniform float weight;
out vec4 color;
void main() {
  color = texture(art, uv) * weight;
}`;

function createPainter() {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = resolution;
  canvas.dataset.rowanMotion = "";
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return;
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    previous = undefined;
    painter = null;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    previous = undefined;
    painter = undefined;
  });

  function compile(type: number, code: string) {
    const shader = gl!.createShader(type);
    if (!shader) return;
    gl!.shaderSource(shader, code);
    gl!.compileShader(shader);
    if (gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) return shader;
    gl!.deleteShader(shader);
  }

  const vs = compile(gl.VERTEX_SHADER, vertexSource);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const grid: number[] = [];
  const indices: number[] = [];
  const cells = 40;
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      grid.push((x * 512) / cells, (y * 512) / cells);
      if (x < cells && y < cells) {
        const i = y * (cells + 1) + x;
        indices.push(i, i + 1, i + cells + 1, i + 1, i + cells + 2, i + cells + 1);
      }
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.viewport(0, 0, resolution, resolution);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  const uniforms = {
    anchor: gl.getUniformLocation(program, "anchor"),
    rest: gl.getUniformLocation(program, "rest[0]"),
    shift: gl.getUniformLocation(program, "shift[0]"),
    offset: gl.getUniformLocation(program, "celOffset"),
    weight: gl.getUniformLocation(program, "weight"),
    yaw: gl.getUniformLocation(program, "cameraYaw"),
  };
  const textures = new WeakMap<HTMLImageElement, WebGLTexture>();
  const offsets = new Float32Array(joints * 3);
  const rest = new Float32Array(joints * 3);

  function draw(image: HTMLImageElement, key: Key, target: number[], at: number) {
    let tex = textures.get(image);
    if (!tex) {
      tex = gl!.createTexture() ?? undefined;
      if (!tex) return false;

      gl!.bindTexture(gl!.TEXTURE_2D, tex);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image);
      if (gl!.getError() !== gl!.NO_ERROR) {
        gl!.deleteTexture(tex);
        return false;
      }
      textures.set(image, tex);
    }
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    const cel = rowanMotion.cels[key[0]][key[1]]!;
    for (let j = 0; j < offsets.length; j++) {
      rest[j] = cel[j + 2]!;
      const delta = target[j]! - rest[j]!;
      offsets[j] = Math.max(-96, Math.min(96, delta));
    }
    gl!.uniform2f(uniforms.anchor, cel[0], cel[1]);
    gl!.uniform3fv(uniforms.rest, rest);
    gl!.uniform3fv(uniforms.shift, offsets);
    gl!.uniform2f(uniforms.offset, (key[1] % 3) * 512, Math.floor(key[1] / 3) * 512);
    gl!.uniform1f(uniforms.weight, at);
    gl!.drawElements(gl!.TRIANGLES, indices.length, gl!.UNSIGNED_SHORT, 0);
    return true;
  }
  return (
    images: Sheets,
    { a, b, mix, t }: ReturnType<typeof sampleRowanMotion>,
    yaw: number,
    quality: number,
  ) => {
    if (gl.isContextLost()) return;
    if (canvas.width !== quality) {
      canvas.width = canvas.height = quality;
      gl.viewport(0, 0, quality, quality);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.yaw, Math.cos(yaw), Math.sin(yaw));
    const ia = images[a[0]],
      ib = images[b[0]];
    if (!ia?.naturalWidth || !ib?.naturalWidth) return;
    if (a[0] === b[0] && a[1] === b[1]) {
      if (!draw(ia, a, t, 1)) return;
    } else {
      if (mix < 1 && !draw(ia, a, t, 1 - mix)) return;
      if (mix > 0 && !draw(ib, b, t, mix)) return;
    }
    return canvas;
  };
}

let painter: ReturnType<typeof createPainter> | null | undefined;
let previous:
  | {
      c?: HTMLImageElement;
      p?: HTMLImageElement;
      canvas: HTMLCanvasElement;
      key: string;
    }
  | undefined;

// Compile and upload the two sheets between movement frames, before the
// opening cuts to Rowan. Warm-up never advances an animation or game clock.
export function warmRowan(images: Sheets) {
  if (painter !== undefined || !images.p?.naturalWidth || !images.c?.naturalWidth) return;
  try {
    painter = createPainter() ?? null;
    if (painter) {
      painter(images, sampleRowanMotion("idle", 1), 0, resolution);
      painter(images, sampleRowanMotion("pact", 8), 0, resolution);
    }
  } catch {
    painter = null;
  }
}

export function paintRowanMotion(
  ctx: CanvasRenderingContext2D,
  images: Sheets,
  clip: RowanClip,
  frame: number,
  footX: number,
  footY: number,
  scale: number,
  yaw = 0,
) {
  const paced = Math.round(frame * (clip === "idle" ? 0.5 : 2)) / (clip === "idle" ? 0.5 : 2);
  const sampled = sampleRowanMotion(clip, paced);
  const quality = scale < 0.46 ? resolution / 2 : resolution;
  const { a, b, mix, t } = sampled;
  try {
    if (painter === undefined) painter = createPainter() ?? null;
    const key = `${clip}/${paced}/${Math.round(yaw * 100)}/${quality}`;
    const repeated = previous?.key === key && previous.c === images.c && previous.p === images.p;
    const canvas = repeated
      ? previous!.canvas
      : painter?.(images, sampled, Math.round(yaw * 100) / 100, quality);
    if (canvas) {
      previous = { ...images, canvas, key };
      canvas.dataset.rowanMotion = clip;
      ctx.drawImage(
        canvas,
        footX - origin[0] * scale,
        footY - origin[1] * scale,
        resolution * scale,
        resolution * scale,
      );
      return {
        x: footX + (t[45]! * Math.cos(yaw) - t[47]! * Math.sin(yaw)) * scale,
        y: footY + t[46]! * scale,
      };
    }
  } catch {
    painter = null;
    previous = undefined;
  }

  // Fallback preserves the painted actor, foot lock and original registered
  // socket. It uses the dominant pose if the graphics context is unavailable.
  const key = mix >= 0.5 ? b : a;
  const image = images[key[0]];
  if (!image?.naturalWidth) return;
  const cel = rowanMotion.cels[key[0]][key[1]]!;
  ctx.drawImage(
    image,
    (key[1] % 3) * 512,
    Math.floor(key[1] / 3) * 512,
    512,
    512,
    footX - cel[0] * scale,
    footY - cel[1] * scale,
    512 * scale,
    512 * scale,
  );
  return { x: footX + cel[47]! * scale, y: footY + cel[48]! * scale };
}
