import { roadSets } from "./road-mesh.generated.ts";

// A fixed-lens, short-rail diorama. Project the reference camera onto
// actual Z-up faces, then render from the travelling camera with depth.
// Both views share a context. Retain no decoded images after map eviction.
function createRoadPass() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: true });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, code] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
      layout(location=0) in vec3 point;
      uniform vec4 gate;
      uniform float truck;
      out vec3 reference;
      void main(){
        float z=point.y;
        vec2 p=vec2(point.x,-point.z*16./9.)+.5*z;
        reference=vec3(p,z);
        p.x+=truck*2.15;
        vec2 screen=gate.xy*z+p*gate.zw;
        gl_Position=vec4(screen.x*2.-z,z-2.*screen.y,z-2.,z);
      }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      `#version 300 es
      precision highp float;
      uniform sampler2D art;
      uniform float focus;
      in vec3 reference;
      out vec4 color;
      void main(){
        vec2 uv=reference.xy/reference.z;
        float distant=smoothstep(1.45,4.6,reference.z);
        color=texture(art,uv,focus*distant);
      }`,
    ],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(roadSets.flat()), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const gate = gl.getUniformLocation(program, "gate");
  const truck = gl.getUniformLocation(program, "truck");
  const focus = gl.getUniformLocation(program, "focus");
  const textures = roadSets.map(() => gl.createTexture());
  const loaded: (string | undefined)[] = [];
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
  });
  return (
    image: HTMLImageElement,
    side: boolean,
    close: boolean,
    width: number,
    height: number,
    x: number,
    y: number,
    w: number,
    h: number,
    travel: number,
  ) => {
    if (lost || gl.isContextLost()) return;
    const k = Number(side);
    const scale = Math.min(1, 1440 / width, 900 / height);
    const cw = Math.round(width * scale),
      ch = Math.round(height * scale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      gl.viewport(0, 0, cw, ch);
    }
    gl.bindTexture(gl.TEXTURE_2D, textures[k]);
    if (loaded[k] !== image.src) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (gl.getError() !== gl.NO_ERROR) return;
      loaded[k] = image.src;
    }
    gl.uniform4f(gate, x / width, y / height, w / width, h / height);
    gl.uniform1f(truck, travel / w);
    gl.uniform1f(focus, close ? 2.3 : 0.42);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, (k * roadSets[0].length) / 3, roadSets[k].length / 3);
    return gl.isContextLost() ? undefined : canvas;
  };
}
let pass: ReturnType<typeof createRoadPass> | null;
export function roadPass(...args: Parameters<NonNullable<typeof pass>>) {
  if (typeof document === "undefined") return;
  try {
    if (pass === undefined) pass = createRoadPass() ?? null;
    return pass?.(...args);
  } catch {
    pass = null;
    return;
  }
}
