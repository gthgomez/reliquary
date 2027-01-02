import { openingIndexData, openingVertexData } from "./opening-stage.generated.ts";
import {
  createPlantPass,
  decodeStageBuffer,
  fixedPlantCamera,
  fullPlantFrame,
  stillPlants,
  type PlantPulse,
} from "./road-plants.ts";

const referenceAspect = 16 / 9;
const orbitRadius = 4.8;
const orbitRadians = (35 * Math.PI) / 180;

export function openingView(width: number, height: number, progress: number) {
  const t = Math.max(0, Math.min(1, progress));
  const angle = orbitRadians * (1 - t * t * (3 - 2 * t));
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  const aspect = width / height;
  const framing = 1 + 0.19 * (angle / orbitRadians);
  const cropX = Math.max(1, referenceAspect / aspect) * framing;
  const cropY = Math.max(1, aspect / referenceAspect) * framing;
  const center = -0.152 * (Math.max(1, referenceAspect / aspect) - 1);
  return {
    sine,
    cosine,
    x: -orbitRadius * sine,
    y: orbitRadius * (1 - cosine),
    cropX,
    cropY,
    center,
  };
}

const vertexShader = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec2 stoneUV;
layout(location=2) in float material;
uniform vec4 camera;
uniform vec3 framing;
out vec3 reference;
out vec2 returnUV;
flat out float slot;
void main() {
  const float aspect = 16.0/9.0;
  vec2 rel = point.xy - camera.xy;
  float depth = dot(rel, camera.zw);
  float lateral = dot(rel, vec2(camera.w,-camera.z));
  const float near = 0.08;
  const float far = 80.0;
  gl_Position = vec4(
    lateral * 2.0 * framing.x + framing.z * depth,
    point.z * 2.0 * aspect * framing.y,
    ((far + near) * depth - 2.0 * far * near) / (far - near),
    depth
  );
  reference = point;
  returnUV = stoneUV;
  slot = material;
}`;

const fragmentShader = `#version 300 es
precision highp float;
uniform sampler2D paint;
uniform float breeze;
in vec3 reference;
in vec2 returnUV;
flat in float slot;
out vec4 color;
void main() {
  const float aspect = 16.0/9.0;
  vec2 uv = vec2(reference.x,-reference.z * aspect) / reference.y + .5;
  // Repeat only the outer meadow and oak at the edges.
  if (uv.x > 1.0) uv.x = 1.0 - abs(mod(uv.x-1.0+.18,.36)-.18);
  if (uv.x < 0.0) uv.x = abs(mod(-uv.x+.23,.46)-.23);
  vec3 base = texture(paint, slot > 1.5 ? returnUV : uv).rgb;
  float shade = slot > 1.5 ? .83 : 1.0;
  float dapples = sin(reference.x*9.7 + reference.y*4.1 + .7*sin(breeze))
    * sin(reference.y*8.5 - reference.x*7.0 + .6*cos(breeze*.66));
  float warm = (1.0 - smoothstep(2.0, 9.0, reference.y))*dapples*.024;
  color = vec4(base * (shade + warm * vec3(1.0,.75,.42)),1.0);
}`;

function createPass() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  const shaders: WebGLShader[] = [];
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    shaders.push(shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  const vertices = decodeStageBuffer(openingVertexData);
  const indices = decodeStageBuffer(openingIndexData);
  const mesh = gl.createBuffer();
  const triangles = gl.createBuffer();
  const paint = gl.createTexture();
  if (!mesh || !triangles || !paint) return;
  const set = gl.createVertexArray();
  if (!set) return;
  gl.bindVertexArray(set);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  for (const [location, size, offset] of [
    [0, 3, 0],
    [1, 2, 12],
    [2, 1, 20],
  ]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 24, offset);
  }

  const cameraUniform = gl.getUniformLocation(program, "camera");
  const framingUniform = gl.getUniformLocation(program, "framing");
  const breezeUniform = gl.getUniformLocation(program, "breeze");
  gl.bindTexture(gl.TEXTURE_2D, paint);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  const drawPlants = createPlantPass(gl);
  let loaded: string | undefined;
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    pass = undefined;
  });
  function fit(w: number, h: number, capWidth: number, capHeight: number) {
    const scale = Math.min(1, capWidth / w, capHeight / h);
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    gl!.viewport(0, 0, cw, ch);
  }
  function loadPaint(image: HTMLImageElement) {
    if (gl!.isContextLost()) return false;
    if (loaded === image.src) return true;
    gl!.bindTexture(gl!.TEXTURE_2D, paint);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image);
    gl!.generateMipmap(gl!.TEXTURE_2D);
    if (gl!.getError() !== gl!.NO_ERROR) return false;
    loaded = image.src;
    return true;
  }
  return {
    loadPaint,
    opening(image: HTMLImageElement, w: number, h: number, t: number, clock: number) {
      if (!loadPaint(image)) return;
      fit(w, h, 1120, 800);
      const view = openingView(w, h, t);
      gl.useProgram(program);
      gl.bindVertexArray(set);
      gl.uniform4f(cameraUniform, view.x, view.y, view.sine, view.cosine);
      gl.uniform3f(framingUniform, view.cropX, view.cropY, view.center);
      gl.uniform1f(breezeUniform, clock / 1000);
      gl.clearColor(0.067, 0.097, 0.073, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, indices.byteLength / 2, gl.UNSIGNED_SHORT, 0);
      drawPlants?.(false, view, fullPlantFrame, clock / 1000, 0, [
        0.57,
        0.51,
        0.35,
        0.19 * Math.sin(Math.PI * t),
      ]);
      if (!gl.isContextLost()) return canvas;
    },
    plants(
      w: number,
      h: number,
      clock: number,
      crossing: boolean,
      x: number,
      y: number,
      imageW: number,
      imageH: number,
      travel: number,
      pulse: PlantPulse,
    ) {
      if (gl.isContextLost() || !drawPlants || imageW <= 0 || imageH <= 0) return;
      fit(w, h, 864, 760);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const projection = [
        (2 * x + imageW) / w - 1,
        1 - (2 * y + imageH) / h,
        imageW / w,
        imageH / h,
      ] as const;
      if (
        drawPlants(crossing, fixedPlantCamera, projection, clock, (travel / imageW) * 2.15, pulse)
      )
        return canvas;
    },
  };
}
let pass: ReturnType<typeof createPass> | null;
let defaultPlate: HTMLImageElement | undefined;

/**
 * A 35-degree perspective orbit from the verge to the normal command view.
 * Returns false when the existing painted battle pass should draw instead.
 */
export function drawOpeningStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  clock: number,
  residentPlate?: HTMLImageElement,
): boolean {
  if (typeof document === "undefined" || w <= 0 || h <= 0) return false;
  const plate = residentPlate ?? (defaultPlate ??= new Image());
  if (!residentPlate && !plate.src) plate.src = "/game/cinema/briar-road.webp";
  if (!plate.complete || !plate.naturalWidth) return false;
  try {
    if (pass === undefined) pass = createPass() ?? null;
    const canvas = pass?.opening(plate, w, h, t, clock);
    if (!canvas) return false;
    ctx.drawImage(canvas, 0, 0, w, h);
    return true;
  } catch {
    return false;
  }
}

/** Place depth-tested vegetation over the existing tactical painting. */
export function drawRoadVegetation(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clock: number,
  crossing: boolean,
  x: number,
  y: number,
  imageW: number,
  imageH: number,
  travel: number,
  pulse: PlantPulse = stillPlants,
) {
  if (typeof document === "undefined" || w <= 0 || h <= 0) return false;
  try {
    if (pass === undefined) pass = createPass() ?? null;
    const layer = pass?.plants(w, h, clock, crossing, x, y, imageW, imageH, travel, pulse);
    if (!layer) return false;
    ctx.drawImage(layer, 0, 0, w, h);
    return true;
  } catch {
    return false;
  }
}

/** Fill the shader and texture caches while exploring Briar Road. */
export function warmOpeningStage(residentPlate?: HTMLImageElement): boolean {
  if (typeof document === "undefined" || !residentPlate?.complete || !residentPlate.naturalWidth)
    return false;
  try {
    if (pass === undefined) pass = createPass() ?? null;
    return pass?.loadPaint(residentPlate) ?? false;
  } catch {
    return false;
  }
}
