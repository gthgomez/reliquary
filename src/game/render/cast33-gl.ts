import type { Bounds33, CastPlacement33, Vec33 } from "./cast33.ts";

export const placementShader = `
uniform mat4 viewProjection;
uniform vec3 foot;
uniform vec2 heading;
uniform float worldScale;
vec3 turn(vec3 v) {
  return vec3(heading.x * v.x - heading.y * v.y,
              heading.y * v.x + heading.x * v.y, v.z);
}
vec4 projectActor(vec3 p) {
  return viewProjection * vec4(foot + turn(p) * worldScale, 1.);
}`;

export function castProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  function compile(type: number, source: string) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
  }
  const vertexShader = compile(gl.VERTEX_SHADER, "#version 300 es\n" + vertex);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, "#version 300 es\n" + fragment);
  const program = vertexShader && fragmentShader && gl.createProgram();
  if (program) {
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
  }
  if (vertexShader) gl.deleteShader(vertexShader);
  if (fragmentShader) gl.deleteShader(fragmentShader);
  if (!program) return;
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
}

export function castPlacement(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const viewProjection = gl.getUniformLocation(program, "viewProjection");
  const foot = gl.getUniformLocation(program, "foot");
  const heading = gl.getUniformLocation(program, "heading");
  const scale = gl.getUniformLocation(program, "worldScale");
  return (options: CastPlacement33, worldScale: number, cos: number, sin: number) => {
    gl.uniformMatrix4fv(viewProjection, false, options.viewProjection);
    gl.uniform3f(foot, ...options.foot);
    gl.uniform2f(heading, cos, sin);
    gl.uniform1f(scale, worldScale);
  };
}

export function castPoint(foot: Vec33, scale: number, cos: number, sin: number,
  x: number, y: number, z: number): Vec33 {
  return [foot[0] + scale * (cos * x - sin * y),
    foot[1] + scale * (sin * x + cos * y), foot[2] + scale * z];
}

export function castBounds({ min, max }: Bounds33, foot: Vec33, scale: number, cos: number, sin: number): Bounds33 {
  const a = cos * min[0], b = cos * max[0];
  const c = -sin * min[1], d = -sin * max[1];
  const e = sin * min[0], f = sin * max[0];
  const g = cos * min[1], h = cos * max[1];
  return {
    min: [foot[0] + scale * (Math.min(a, b) + Math.min(c, d)),
      foot[1] + scale * (Math.min(e, f) + Math.min(g, h)), foot[2] + scale * min[2]],
    max: [foot[0] + scale * (Math.max(a, b) + Math.max(c, d)),
      foot[1] + scale * (Math.max(e, f) + Math.max(g, h)), foot[2] + scale * max[2]],
  };
}
