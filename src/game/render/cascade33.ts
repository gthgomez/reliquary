import { program33 } from "./valley33.ts";
import type { Camera33, XYZ } from "./camera33.ts";

// A broken lip, three curtains and a shallow pool. The fragment pattern
// travels along the arc of each curtain, so water gains speed on descent.
const vertex = `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in float kind;
uniform mat4 vp;
uniform float t;
out vec2 st;
out vec3 world;
flat out int mode;
void main(){
 mode=int(kind);st=uv;
 world=pos;
 if(mode==1)world.y+=.028*sin(t*4.+pos.x*17.-uv.y*9.);
 if(mode==2)world.z+=.014*sin(pos.x*10.+pos.y*14.-t*3.);
 gl_Position=vp*vec4(world,1.);
}`;
const fragment = `
precision highp float;
in vec2 st;
in vec3 world;
flat in int mode;
uniform sampler2D road,atlas;
uniform float t;
out vec4 col;
void main(){
 vec3 c;
 if(mode==0){
  vec3 face=abs(normalize(cross(dFdx(world),dFdy(world))));
  vec2 cut=face.z>max(face.x,face.y)?world.xy:(face.x>face.y?world.yz:world.xz);
  vec2 rockUV=1.-abs(mod(cut*vec2(1.32,1.09),2.)-1.);
  vec3 stone=texture(atlas,(vec2(268.,524.)+232.*rockUV)/vec2(2048.,1024.)).rgb;
  vec3 moss=texture(atlas,(vec2(524.,780.)+232.*rockUV)/vec2(2048.,1024.)).rgb;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float sun=clamp(dot(n,vec3(-.44,-.54,.72)),0.,1.);
  float green=smoothstep(.03,.71,n.z+.17*sin(cut.x*6.));
  c=mix(stone*vec3(.71,.78,.79),moss*vec3(.73,.87,.61),green)*(.56+.64*sun)*(.78+.22*smoothstep(.07,1.9,world.z));
 }else if(mode==1){
  float lane=st.x*12.+sin(world.x*19.+st.y*4.-t)*.53;
  float flow=st.y*28.-t*13.1+world.x*23.;
  float splash=sin(lane*1.42+sin(flow*.61+lane))*.31+.46*sin(lane*3.17+flow*.39)+.39*sin(lane+flow);
  float spray=smoothstep(.72,1.,st.y);
  float foam=smoothstep(.32,.97,splash+.75*spray);
  float bands=sin(world.x*25.+st.y*2.+.35*sin(flow*.83));
  c=mix(vec3(.16,.49,.59),vec3(.66,.85,.90),.59+.2*bands+.24*sin(lane*.68+st.y)+.12*sin(flow*.5+lane));
  c=mix(c,vec3(.986,.997,1.),clamp(foam*.84+.33*spray+.22*smoothstep(.41,.5,abs(st.x-.5)),0.,1.));
 }else if(mode==3){
  // Irregular layered evergreen silhouettes on the far side of the pass.
  float edge=abs(st.x-.5)*2.;
  float tier=fract(st.y*6.+.19*world.x);
  float tooth=sin(st.x*43.+world.y+st.y*11.)*.055+.06*sin(st.y*59.-world.x);
  if(edge>(1.-st.y)*(.94-.32*tier+tooth*1.25))discard;
  vec3 bough=texture(road,vec2(.185,.43)+st*vec2(.18,.087)).rgb;
  float side=.61+.34*(1.-st.x)+.09*tier;
  c=mix(bough*side*vec3(.75,1.,.96),vec3(.56,.72,.73),clamp((length(world.xy)-10.)*.028,.15,.67));
 }else{
  vec2 p=world.xy-vec2(5.46,6.82);
  float r=length(p*vec2(.7,1.));
  float wave=sin(27.*r-6.*t+sin(23.*p.x-3.*t)*.71);
  float shimmer=sin(p.y*43.+sin(9.*p.x+t*2.)*2.-3.*t);
  float crest=smoothstep(.80,1.03,wave+.15*shimmer);
  c=mix(vec3(.054,.322,.349),vec3(.31,.696,.759),.42+.38*shimmer);
  c=mix(c,vec3(.85,.99,1.),min(1.,crest*.76+(1.-smoothstep(.3,.85,r))*.77));
 }
 col=vec4(c,1.);
}`;
// Broad filtered pools of light fall between the oak and the ruined wall.
// The depth test masks the shafts behind performers and the near foliage.
const sunlightV = `
uniform mat4 vp;
uniform float t;
out vec2 uv;
out float weight;
void main(){
 int n=gl_VertexID/6;
 int k=gl_VertexID%6;
 float side=(k==0||k==3||k==5)?-1.:1.;
 float v=(k==2||k==4||k==5)?1.:0.;
 float i=float(n);
 float sway=.07*sin(t*.79+i);
 float center=-2.35+i*.74+sin(i*9.)*.46+sway;
 float breadth=(n==1||n==4)?.73:.23;
 float x=center+side*breadth*(1.+.83*v)-3.75*(1.-v);
 vec3 point=vec3(x,3.72+.24*i-v*1.09,4.5-4.64*v);
 gl_Position=vp*vec4(point,1.);
 uv=vec2(side,v);
 weight=(.128+.037*cos(i+t))*(n==5?.51:1.);
}`;
const sunlightF = `
precision mediump float;
in vec2 uv;
in float weight;
out vec4 light;
void main(){
 float band=1.-smoothstep(.0,1.,abs(uv.x));
 float halo=band*smoothstep(.02,.32,uv.y)*(1.-smoothstep(.53,1.,uv.y));
 light=vec4(1.,.77,.32,weight*halo);
}`;
const motesV = `
uniform mat4 vp;
uniform float t,scale,heat;
uniform vec2 ash;
uniform vec3 dust;
out vec3 color;
out float fade;
float rnd(float n){return fract(sin(n*17.15+14.)*4141.89);}
void main(){
 float i=float(gl_VertexID),a=rnd(i),b=rnd(i+90.),c=rnd(i+180.);
 vec3 v;
 float size;
 if(i<92.){
   float q=fract(a+t*(.91+.48*c));
   v=vec3(4.68+1.63*b+.28*q*sin(i),6.92-(.23+.65*c)*q,.26+(2.1+c)*q*(1.-q));
   color=vec3(.85,.99,1.);fade=.86*(1.-q*q);size=.027+.037*c;
 }else if(i<122.){
   float q=fract(a+t*(.37+.72*c));
   v=vec3(ash.x+.61*(b-.5)+.19*q,ash.y+.56*(c-.5),.02+.88*q);
   color=vec3(1.,.45+.5*b,.05);fade=heat*(1.-q);size=.026;
 }else if(i<156.){
   float q=dust.z;
   float radius=(.06+.91*q)*(.52+.64*c);
   v=vec3(dust.xy+radius*vec2(cos(i),.68*sin(i)),.054+.93*b*q*(1.-q));
   color=mix(vec3(.55,.36,.20),vec3(1.,.825,.58),a);
   fade=sin(q*3.14159)*.61;size=.07+.11*b;
 }else{
   float q=fract(a+.053*t);
   v=vec3(13.*b-6.5+sin(t*.81+i)*.34,15.*c-3.+cos(.54*t+i)*.43, .17+4.93*(1.-q));
   color=mix(vec3(1.,.93,.52),vec3(1.,.67,.37),b);
   fade=sin(q*3.14159)*(.57+.36*sin(t*2.57+i));size=.021+.029*a;
 }
 gl_Position=vp*vec4(v,1.);
 gl_PointSize=clamp(size*scale/max(.1,gl_Position.w),1.2,17.);
}`;
const motesF = `
precision mediump float;
in vec3 color;
in float fade;
out vec4 col;
void main(){col=vec4(color,fade*(1.-smoothstep(.17,.50,length(gl_PointCoord-.5))));}
`;
function build() {
  const out: number[] = [];
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, mode: number, v = 0, w = 1) {
    out.push(
      ...a,
      0,
      v,
      mode,
      ...b,
      1,
      v,
      mode,
      ...c,
      1,
      w,
      mode,
      ...a,
      0,
      v,
      mode,
      ...c,
      1,
      w,
      mode,
      ...d,
      0,
      w,
      mode,
    );
  }
  quad([4.18, 8.64, -0.2], [7.22, 8.64, -0.2], [7.12, 8.64, 1.97], [4.22, 8.64, 1.96], 0);
  for (let i = 0; i < 36; i++) {
    const k = i % 9,
      level = Math.floor(i / 9);
    if (level > 1 && (k === 0 || k === 8)) continue;
    const x = 4.08 + k * 0.39 + 0.13 * Math.sin(i * 11),
      y = 8.39 + 0.3 * Math.cos(i * 4) + 0.05 * level;
    const h =
      0.2 + 0.75 * level + 0.14 * Math.sin(i * 2.3) - Math.max(0, 2.5 - Math.abs(k - 4)) * 0.034;
    const edge = (j: number, top: boolean): XYZ => {
      const a = ((j % 7) * Math.PI * 2) / 7 + i * 0.13,
        size = top ? 0.95 : 1.31;
      return [
        x + 0.53 * size * Math.cos(a),
        y + 0.54 * size * Math.sin(a),
        top ? h + 0.29 + 0.09 * Math.cos(5 * a + i) : h - 0.74,
      ];
    };
    for (let j = 0; j < 7; j++)
      quad(edge(j, false), edge(j + 1, false), edge(j + 1, true), edge(j, true), 0);
    for (let j = 1; j < 6; j++)
      quad(edge(0, true), edge(j, true), edge(j + 1, true), edge(0, true), 0);
  }
  for (let i = 0; i < 4; i++) {
    const p = (s: number, side: number): XYZ => [
      4.85 + i * 0.32 + side * [0.34, 0.305, 0.454, 0.25][i] + 0.062 * Math.sin(i + s * 4),
      8.09 - 1.11 * s - 0.11 * i,
      2.75 - 0.08 * i - 2.78 * s * s,
    ];
    for (let j = 0; j < 16; j++) {
      const a = j / 16,
        b = (j + 1) / 16;
      quad(p(a, 0), p(a, 1), p(b, 1), p(b, 0), 1, a, b);
    }
  }
  const bank = (i: number, s: number): XYZ => [
    5.48 + 0.17 * Math.sin(i * 0.36) + s * (0.66 + 0.33 * Math.sin(i * 0.45)),
    8.7 - i * 0.25,
    0.275 - 0.009 * i,
  ];
  for (let i = 0; i < 23; i++) quad(bank(i, -1), bank(i, 1), bank(i + 1, 1), bank(i + 1, -1), 2);
  // Compound crowns stand on crossed planes well outside the playable lane.
  for (let i = 0; i < 93; i++) {
    const a = i * 2.4,
      r = 16 + 6 * Math.sin(i * 1.27) ** 2;
    const x = 2.6 + r * Math.cos(a),
      y = 4 + r * Math.sin(a);
    if (y < -5 || Math.abs(x - 2.6) < 1.85) continue;
    const h = 2.1 + 1.81 * Math.sin(i * 731) ** 2,
      radius = 0.39 * h;
    for (let j = 0; j < 2; j++) {
      const dx = radius * Math.cos(a + 1.57 * j),
        dy = radius * Math.sin(a + 1.57 * j);
      quad(
        [x - dx, y - dy, -0.3],
        [x + dx, y + dy, -0.3],
        [x + dx, y + dy, h],
        [x - dx, y - dy, h],
        3,
      );
    }
  }
  return new Float32Array(out);
}
export function makeCascade(gl: WebGL2RenderingContext) {
  const stream = program33(gl, vertex, fragment),
    mist = program33(gl, motesV, motesF),
    sun = program33(gl, sunlightV, sunlightF);
  const vao = gl.createVertexArray(),
    data = build();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [i, n, k] of [
    [0, 3, 0],
    [1, 2, 12],
    [2, 1, 20],
  ]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, k);
  }
  gl.bindVertexArray(null);
  return {
    water(view: Camera33, t: number) {
      gl.useProgram(stream.p);
      gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(stream.u("vp"), false, view.matrix);
      gl.uniform1f(stream.u("t"), t);
      gl.uniform1i(stream.u("road"), 0);
      gl.uniform1i(stream.u("atlas"), 2);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 6);
      gl.bindVertexArray(null);
    },
    particles(view: Camera33, t: number, heat: number, ash?: XYZ, dust?: XYZ) {
      gl.useProgram(sun.p);
      gl.uniformMatrix4fv(sun.u("vp"), false, view.matrix);
      gl.uniform1f(sun.u("t"), t);
      gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
      gl.useProgram(mist.p);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(mist.u("vp"), false, view.matrix);
      gl.uniform1f(mist.u("t"), t);
      gl.uniform1f(mist.u("scale"), gl.drawingBufferHeight * view.ky * 0.5);
      gl.uniform1f(mist.u("heat"), heat);
      gl.uniform2f(mist.u("ash"), ash?.[0] ?? 0, ash?.[1] ?? 0);
      gl.uniform3fv(mist.u("dust"), dust ?? [0, 0, 0]);
      gl.drawArrays(gl.POINTS, 0, 286);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
