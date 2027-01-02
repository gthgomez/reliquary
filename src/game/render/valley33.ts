import { roadAtlas } from "./road-pack33.ts";
import { partitionRoad, scenery34, submitCells } from "./scenery34.ts";
import type { Camera33, XYZ } from "./camera33.ts";

export type Radiance = { position: XYZ; color: XYZ; strength: number };
export type GroundFx = { shadows: readonly XYZ[]; burn?: XYZ; heat: number; light: Radiance };
type GL = WebGL2RenderingContext;
export function program33(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram();
  if (!p) throw Error("Unable to initialize the road");
  for (const [stage, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const shader = gl.createShader(stage);
    if (!shader) throw Error("Unable to allocate a road shader");
    gl.shaderSource(shader, "#version 300 es\n" + source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const info = gl
      .getAttachedShaders(p)
      ?.map((s) => gl.getShaderInfoLog(s))
      .join(" ");
    throw Error("Briar shader: " + gl.getProgramInfoLog(p) + info);
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    p,
    u: (name: string) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
      return cache.get(name)!;
    },
  };
}

const skyV = `
out vec2 screen;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 screen=p*2.-1.;
 gl_Position=vec4(screen,1.,1.);
}`;

const noise = `
uniform sampler2D grain;
float noise(vec2 p){
 return texture(grain,(p+.5)/128.).r;
}
`;
const skyF = `
precision highp float;
in vec2 screen;
uniform vec3 forward,up,right;
uniform float clock,shift;
uniform sampler2D road;
out vec4 result;
${noise}
void main(){
 vec3 v=normalize(forward+right*screen.x+up*(screen.y-shift));
 float yaw=atan(v.x,v.y);
 float u=.665+.133*(1.-abs(mod((yaw+.31)*1.36,2.)-1.));
 float h=v.z;
 float uvY=.252-.94*h+.012*sin(yaw*8.);
 vec2 p=vec2(yaw*5.+clock*.018,h*14.);
 float cloud=noise(p)*.55+noise(p*2.2)*.3+noise(p*6.)*.15;
 vec3 sky=mix(vec3(.97,.916,.755),vec3(.20,.49,.79),smoothstep(-.04,.37,h));
 sky=mix(sky,vec3(1.,.963,.87),.82*smoothstep(.58,.79,cloud));
 vec3 mountains=texture(road,vec2(u,clamp(uvY,.084,.335))).rgb;
 vec3 c=mix(mountains,sky,smoothstep(.108,.174,h));
 float shade=smoothstep(-.056,.018,h);
 c=mix(mix(vec3(.285,.454,.213),vec3(.735,.785,.39),.3+noise(p*5.)*.55),c,shade);
 result=vec4(mix(c,vec3(1.,.877,.63),.145),1.);
}`;
const setV = `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 tex;
layout(location=2) in vec4 pigment;
layout(location=3) in vec3 normal;
layout(location=4) in float kind;
uniform mat4 vp;
uniform vec3 eye,light;
uniform float clock,power,wind;
out vec2 uv;
out vec3 world,tones;
out float air,grassMix;
flat out int region;
void main(){
 int k=int(kind);
 vec3 a=pos;
 float tip=float((k&4)!=0);
 vec2 away=a.xy-light.xy;
 float gust=0.;
 if(tip>0.){
 // A broad pulse travels from canopy to roots. Fine tips flutter out of phase.
 float ripple=dot(a.xy,vec2(.61,.39))-.28*a.z-clock*1.63;
 gust=sin(ripple)+.36*sin(a.y*1.94+clock*2.63);
 a.x+=tip*wind*(.06+.021*max(0.,a.z))*gust;
 a.y+=tip*wind*.044*cos(a.x*.76-clock*1.31);
 a.xy+=tip*away*power*.65*exp(-dot(away,away)*.43);
 a.z-=tip*wind*.028*abs(gust);
 }
 gl_Position=vp*vec4(a,1.);
 world=a;
 uv=tex;
 region=k&3; grassMix=(k&16)!=0?pigment.a:-1.;
 air=smoothstep(5.,35.,distance(eye,a));
 float sun=max(0.,dot(normal,vec3(-.496,-.312,.810)));
 float leaf=float((k&8)!=0);
 vec3 bounce=vec3(.71,.735,.791)+sun*vec3(.42,.354,.237);
 bounce+=leaf*vec3(.07,.065,.03)*(1.+.45*gust*wind);
 // Bake the broad occlusion into the vertices of the verge. Local light
 // can still fall on the stones and the three moving contact shadows.
 vec2 west=a.xy-vec2(-4.63,4.);
 vec2 gateway=vec2(abs(a.x-2.6)-2.07,a.y-10.95);
 float oakShade=1.-smoothstep(.25,11.,dot(west,west));
 float archShade=1.-smoothstep(.1,3.9,dot(gateway,gateway));
 float contact=(1.-smoothstep(.05,1.05,a.z))*max(archShade,oakShade);
 // Keep the near oak in cool shade. Leave a bright opening behind Rowan.
 float frame=1.-smoothstep(-4.4,-2.4,a.x+.29*a.z);
 float canopy=smoothstep(2.55,4.7,a.z)*leaf;
 float fringe=1.-smoothstep(-3.7,-.45,a.y);
 float cool=max(max(frame,canopy*.87),fringe*leaf);
 vec3 pigmentLight=mix(vec3(1.04,1.,.93),vec3(.54,.69,.78),cool);
 float gap=(1.-smoothstep(.23,2.15,abs(a.x+3.17)))*smoothstep(3.6,6.5,a.y);
 tones=pigment.rgb*bounce*pigmentLight*(1.-contact*vec3(.52,.46,.32));
 tones+=gap*vec3(.11,.115,.066);
 // Sun catches the high edges of the ruin and oak leaves.
 tones+=vec3(.175,.105,.015)*sun*sun*smoothstep(1.75,4.1,a.z)*(1.-cool*.84);

}`;
const setF = `
precision highp float;
in vec3 world,tones;
in vec2 uv;
in float air,grassMix;
flat in int region;
uniform sampler2D road,crossing,atlas;
uniform vec3 shadows[3],light,lightColor,burn;
uniform float clock,power,heat;
out vec4 result;
${noise}
float shadow(vec3 mark){
 vec2 r=(world.xy-mark.xy)/vec2(mark.z,mark.z*.59);
 return .52*(1.-smoothstep(.045,1.,dot(r,r)))+.22*(1.-smoothstep(.0,1.,dot(r*.62,r*.62)));
}
void main(){
 vec3 c=tones;
 if(region==0)c*=texture(road,uv).rgb;
 else if(region==1){
   vec3 soil;
   if(grassMix>=0.){
      soil=texture(crossing,vec2(.183,.647)+vec2(.096,.041)*(1.-abs(mod(world.xy*vec2(.61,.68)+vec2(.13,.71),2.)-1.))).rgb;
      vec2 turfUV=vec2(.188,.455)+vec2(.327,.098)*(1.-abs(mod(world.xy*vec2(.41,.71)+vec2(.29,.37),2.)-1.));
      float edge=clamp(grassMix+(noise(world.xy*3.1)-.5)*.32,0.,1.);
      vec3 turf=texture(road,turfUV).rgb;
      soil=mix(soil,turf,smoothstep(.12,.86,edge));
   }
   else soil=texture(crossing,uv).rgb;
   c*=soil;
 }
 if(region==3){
   if(grassMix<0.)c*=texture(atlas,uv).rgb;
   else{
      vec2 d=vec2(.24,.27)*world.xy+vec2(.035*world.y,.028*world.x)+vec2(.17,.37);
      vec2 g=vec2(.32,.34)*world.xy+vec2(-.049*world.y,.051*world.x)+vec2(.61,.29);
      vec2 size=vec2(.23828125,.4765625);
      vec2 clayUV=vec2(.005859375,.01171875)+size*(1.-abs(mod(d,2.)-1.));
      vec2 sodUV=vec2(.255859375,.01171875)+size*(1.-abs(mod(g,2.)-1.));
      vec3 clay=texture(atlas,clayUV).rgb,turf=texture(atlas,sodUV).rgb;
      float edge=grassMix+(turf.g-clay.r)*.35;
      c*=mix(clay,turf,smoothstep(.10,.83,edge));
   }
 }
 vec2 patchUV=world.xy+vec2(.59,-.41)*world.z;
 // One oblique strip of sun separates both sides of the fight.
 float stripe=world.y-1.19*world.x+.51;
 float shaft=1.-smoothstep(1.1,3.48,abs(stripe));

 float patchLight=noise(patchUV*vec2(1.06,.76));
 float litRoad=shaft*(1.-smoothstep(.05,1.03,world.z));
 float shade=(1.-smoothstep(.33,.69,patchLight))*.26;
 c*=mix(vec3(.72,.79,.87),vec3(1.24,1.11,1.),litRoad);

 c*=1.-vec3(1.,.85,.55)*shade;
 if(world.z<.20){
   float occlusion=max(max(shadow(shadows[0]),shadow(shadows[1])),shadow(shadows[2]));
   c*=1.-occlusion*vec3(.93,1.,.82);
   if(burn.z>0.){
     vec2 d=world.xy-burn.xy;
     float grit=noise(world.xy*19.);
     float ash=1.-smoothstep(.04,.53,dot(d,d)+grit*.16);
     c=mix(c,c*vec3(.28,.18,.16),ash*burn.z);
     c+=heat*vec3(1.,.25,.025)*ash*smoothstep(.56,.76,grit)*(.69+.31*sin(clock*9.+world.x*5.));
   }
 }
 vec3 v=world-light;
 c+=lightColor*power*max(.0,1.-length(v)*.38)*(.48+.57*c);
 float warmth=1.-smoothstep(.38,.81,patchLight);
 c=(c-.38)*1.08+.38;
 c*=mix(vec3(1.18,1.113,.928),vec3(.907,.985,1.068),warmth);
 c=mix(c,vec3(.56,.714,.77),air*.48);
 result=vec4(c,1.);
}`;

export function makeValley(
  gl: GL,
  road: HTMLImageElement,
  crossing: HTMLImageElement,
  bytes: Uint8Array<ArrayBuffer>,
) {
  const sky = program33(gl, skyV, skyF),
    mesh = program33(gl, setV, setF);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const count = bytes.length / 24;
  if (count % 3 !== 0 || count === 0) throw Error("Incomplete valley asset");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const partition = partitionRoad(bytes);
  const cache = scenery34(gl);
  gl.bufferData(gl.ARRAY_BUFFER, partition.bytes, gl.STATIC_DRAW);
  function attr(k: number, n: number, type: number, normalized: boolean, offset: number) {
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, n, type, normalized, 24, offset);
  }
  attr(0, 3, gl.FLOAT, false, 0);
  attr(1, 2, gl.UNSIGNED_SHORT, true, 12);
  attr(2, 4, gl.UNSIGNED_BYTE, true, 16);
  attr(3, 3, gl.BYTE, true, 20);
  attr(4, 1, gl.UNSIGNED_BYTE, false, 23);
  gl.bindVertexArray(null);
  // A small tile of value noise replaces four hashes per sample in the sky,
  // dapple and ash passes. Filtering happens in the texture unit.
  const grain = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, grain);
  const field = new Uint8Array(128 * 128);
  let seed = 3501;
  for (let i = 0; i < field.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    field[i] = seed >>> 24;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, field);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const textures = [road, crossing, roadAtlas() ?? road].map((img) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  });
  if (gl.getError() !== gl.NO_ERROR) throw Error("Briar material upload failed");
  function paint(view: Camera33, clock: number, fx: GroundFx, wind: number, hold: boolean) {
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, grain);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, textures[2]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[1]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[0]);
    let submitted = 0;
    function layer(start: number, size: number) {
      gl.useProgram(mesh.p);
      gl.bindVertexArray(vao);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const u = mesh.u;
      gl.uniform1i(u("grain"), 3);
      gl.uniform1i(u("road"), 0);
      gl.uniform1i(u("crossing"), 1);
      gl.uniform1i(u("atlas"), 2);
      gl.uniformMatrix4fv(u("vp"), false, view.matrix);
      gl.uniform3fv(u("eye"), view.eye);
      gl.uniform1f(u("clock"), clock);
      gl.uniform1f(u("wind"), wind);
      gl.uniform3fv(u("light"), fx.light.position);
      gl.uniform1f(u("power"), fx.light.strength);
      gl.uniform3fv(u("lightColor"), fx.light.color);
      gl.uniform3fv(u("shadows[0]"), fx.shadows.flat());
      gl.uniform3fv(u("burn"), fx.burn ?? [0, 0, 0]);
      gl.uniform1f(u("heat"), fx.heat);
      submitted += submitCells(gl, partition.cells, view.matrix, start, size, view.eye);
      gl.bindVertexArray(null);
    }
    function backdrop(n: number) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      layer(0, n);
      // At depth one, sky only shades the pixels left open by the canopy.
      gl.useProgram(sky.p);
      gl.uniform1i(sky.u("grain"), 3);
      gl.uniform1i(sky.u("road"), 0);
      gl.uniform3fv(sky.u("forward"), view.forward);
      gl.uniform3fv(
        sky.u("right"),
        view.right.map((x) => x / view.kx),
      );
      gl.uniform3fv(
        sky.u("up"),
        view.up.map((x) => x / view.ky),
      );
      gl.uniform1f(sky.u("shift"), view.shift);
      gl.uniform1f(sky.u("clock"), clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const status = hold ? cache.draw(view, fx, wind, () => backdrop(partition.fixed)) : "live";
    if (status === "live") backdrop(count);
    else layer(partition.fixed, count - partition.fixed);
    return { status, submitted };
  }
  return { paint, count };
}
