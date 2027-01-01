import type { Rig } from "./duel-rig.ts";

/** Accelerate the same deformed, lit triangles used by the portable path.
 * The game owns a 2D canvas, so keep these contexts offscreen and small. */
export function createDuelGL(rig: Rig) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true, antialias: true, depth: true, preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return;
  function shader(kind: number, source: string) {
    const stage = gl?.createShader(kind);
    if (!stage || !gl) return;
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    if (gl.getShaderParameter(stage, gl.COMPILE_STATUS)) return stage;
    gl.deleteShader(stage);
  }
  const vs = shader(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 light;
    uniform vec2 pixel;
    out vec3 color;
    void main() {
      vec2 p = (position.xy + 0.5) * pixel;
      gl_Position = vec4(p.x - 1., 1. - p.y, position.z * 0.125, 1.);
      color = light / 255.;
    }`);
  const fs = shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    in vec3 color;
    out vec4 result;
    void main() { result = vec4(color, 1.); }`);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const pixel = gl.getUniformLocation(program, "pixel");
  const index = gl.createBuffer(), stream = gl.createBuffer();
  if (!index || !stream || !pixel) return;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rig.indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, stream);
  for (let i = 0; i <= 1; ++i) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  return {
    canvas,
    draw(vertices: Float32Array, width: number, height: number) {
      if (gl.isContextLost()) return false;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(pixel, 2 / width, 2 / height);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, rig.indices.length, gl.UNSIGNED_SHORT, 0);
      return !gl.isContextLost();
    },
  };
}
