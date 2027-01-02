import { briarPlantData, crossingPlantData } from "./opening-stage.generated.ts";

export type PlantPulse = readonly [x: number, y: number, radius: number, force: number];
export const stillPlants: PlantPulse = [0, 0, 1, 0];

const vertex = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec2 root;
layout(location=2) in vec4 leaf;
uniform vec4 camera;
uniform vec3 framing;
uniform vec4 frame;
uniform vec4 pulse;
uniform float clock;
uniform float truck;
out vec3 tint;
out float sway;

vec4 project(vec3 point){
  vec2 rel = point.xy - camera.xy;
  float depth = dot(rel, camera.zw);
  float lateral = dot(rel, vec2(camera.w,-camera.z));
  vec2 screen = vec2(lateral * 2.0 * framing.x + framing.z * depth,
                     point.z * 2.0 * 16.0 / 9.0 * framing.y);
  return vec4(screen * frame.zw + frame.xy * depth,
              (80.08 * depth - 12.8) / 79.92, depth);
}
void main(){
  vec3 point = pos + vec3(truck,0.,0.);
  vec4 projected = project(point);
  vec2 screen = vec2(.5,-.5) * projected.xy / projected.w + .5;
  vec2 away = screen - pulse.xy;
  float response = (1.0 - smoothstep(0., pulse.z, length(away))) * pulse.w;
  float head = leaf.a * leaf.a;
  float breeze = sin(1.85 * clock + root.x * 3.7 + root.y * 1.28)
              + .24 * sin(4.65 * clock - root.y * 5.3);
  point.x += head * (breeze * .028 + clamp(away.x * 8., -1., 1.) * response * .17);
  point.y += head * (.023 * sin(breeze*2.1) + clamp(away.y * 8., -1., 1.) * response * .12);
  point.z -= head * response * .023;
  tint = leaf.rgb * (1.0 + .082 * breeze * head + .187 * response);
  sway = head * (.6 + .4 * breeze);
  gl_Position = project(point);
}`;

const fragment = `#version 300 es
precision mediump float;
in vec3 tint;
in float sway;
out vec4 color;
void main() {
  color = vec4(tint + vec3(.027,.017,.004) * sway,1.);
}`;

export function decodeStageBuffer(value: string) {
  const expanded = atob(value);
  const bytes = new Uint8Array(expanded.length);
  for (let index = 0; index < expanded.length; index++) bytes[index] = expanded.charCodeAt(index);
  return bytes;
}

type Camera = Readonly<{
  x: number;
  y: number;
  sine: number;
  cosine: number;
  cropX: number;
  cropY: number;
  center: number;
}>;

export const fixedPlantCamera: Camera = {
  x: 0,
  y: 0,
  sine: 0,
  cosine: 1,
  cropX: 1,
  cropY: 1,
  center: 0,
};
export const fullPlantFrame = [0, 0, 1, 1] as const;

export function createPlantPass(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) return;
  const shaders = [];
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return;
    }
    gl.attachShader(program, shader);
    shaders.push(shader);
  }
  gl.linkProgram(program);
  shaders.forEach((shader) => gl.deleteShader(shader));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

  const sets = [briarPlantData, crossingPlantData].map((packed) => {
    const array = gl.createVertexArray();
    const bytes = decodeStageBuffer(packed);
    if (!array) return;
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    return { array, count: bytes.length / 24 };
  });
  gl.bindVertexArray(null);
  const camera = gl.getUniformLocation(program, "camera");
  const framing = gl.getUniformLocation(program, "framing");
  const frame = gl.getUniformLocation(program, "frame");
  const pulse = gl.getUniformLocation(program, "pulse");
  const clock = gl.getUniformLocation(program, "clock");
  const truck = gl.getUniformLocation(program, "truck");
  return (
    crossing: boolean,
    view: Camera,
    projection: readonly [number, number, number, number],
    elapsed: number,
    displacement: number,
    impulse: PlantPulse,
  ) => {
    const set = sets[Number(crossing)];
    if (!set) return false;
    gl.useProgram(program);
    gl.bindVertexArray(set.array);
    gl.uniform4f(camera, view.x, view.y, view.sine, view.cosine);
    gl.uniform3f(framing, view.cropX, view.cropY, view.center);
    gl.uniform4f(frame, ...projection);
    gl.uniform4f(pulse, ...impulse);
    gl.uniform1f(clock, elapsed);
    gl.uniform1f(truck, displacement);
    gl.drawArrays(gl.TRIANGLES, 0, set.count);
    gl.bindVertexArray(null);
    return !gl.isContextLost();
  };
}
