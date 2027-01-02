import { program33, type Radiance } from "./valley33.ts";
import type { Camera33, XYZ } from "./camera33.ts";

// The three falls share a stone lip but run over different edges and land at
// separate points. Keep the color, depth and edge motion on the 3D surfaces.
const vertex = `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in float kind;
uniform mat4 vp;
uniform float t,activity;
out vec2 st;
out vec3 world;
flat out int mode;
void main(){
 mode=int(kind);st=uv;
 world=pos;
 if(mode>=4){
  float channel=float(mode-4);
  float bend=uv.y*uv.y*activity;
  world.x+=bend*.026*sin(t*(3.5+channel*.38)+uv.y*9.+channel*2.8);
  world.y+=bend*.018*cos(t*4.6-uv.y*8.+channel);
 }
 gl_Position=vp*vec4(world,1.);
}`;
const fragment = `
precision highp float;
in vec2 st;
in vec3 world;
flat in int mode;
uniform sampler2D road,atlas;
uniform vec3 eye,light,lightColor;
uniform vec2 impact[3];
uniform float t,power,activity;
out vec4 col;

// Evaluate the breakup on the water surface so that it follows the lens and
// can pass behind the lip. The smooth edge keeps distant cuts from flickering.
float crest(float v, float start, float blur){
 return smoothstep(start-blur,start+blur,v);
}
float splash(vec2 p, vec2 origin, float speed, float offset){
 vec2 d=(p-origin)*vec2(1.,1.48);
 float r=length(d);
 float wave=sin(23.*r-speed*t+offset+.32*sin(12.*d.x+9.*d.y));
 float ring=crest(wave,.88,.07+min(.17,fwidth(r)*5.));
 return ring*smoothstep(.1,.29,r)*(1.-smoothstep(.35,1.02,r));
}
void main(){
 vec3 c;
 if(mode<=1){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 face=abs(n);
  vec2 cut=face.z>max(face.x,face.y)?world.xy:(face.x>face.y?world.yz:world.xz);
  vec2 strata=cut*vec2(1.08,1.72)+vec2(cut.y*.31,.17*sin(cut.x*4.));
  vec2 rockUV=1.-abs(mod(strata,2.)-1.);
  vec3 stone=texture(atlas,(vec2(268.,524.)+232.*rockUV)/vec2(2048.,1024.)).rgb;
  vec3 moss=texture(atlas,(vec2(524.,780.)+232.*rockUV)/vec2(2048.,1024.)).rgb;
  float sun=clamp(dot(n,vec3(-.48,-.45,.75)),0.,1.);
  float green=smoothstep(.13,.77,n.z+.22*sin(cut.x*4.))*(mode==1?.36:1.);
  float seam=sin(world.z*28.+world.x*4.+2.2*sin(world.y*3.+world.x))* .5+.5;
  c=mix(stone*vec3(.76,.87,.90),moss*vec3(.61,.78,.52),green);
  c*=(.61+.37*sun)*(.77+.23*smoothstep(.1,2.5,world.z))*(.89+.11*seam);
  if(mode==1){
   vec3 v=normalize(eye-world);
   vec3 h=normalize(v+vec3(-.27,-.58,.77));
   float gloss=pow(max(0.,dot(n,h)),8.);
   vec3 d=world-light;
   float spill=power/(1.+.075*dot(d,d));
   c=c*.66+vec3(.085,.128,.137)*(.22+.72*gloss)+lightColor*spill*(.16+.77*gloss);
  }
 }else if(mode==2){
  vec2 p=world.xy;
  float r=length((p-vec2(5.46,6.76))*vec2(.9,1.71));
  float flow=sin(p.y*22.+1.3*sin(p.x*10.+p.y*4.)+t*4.1);
  float trough=sin(p.x*16.+p.y*9.+t*2.2);
  float rings=max(splash(p,impact[0],7.4,1.7),splash(p,impact[1],6.7,.2));
  rings=max(rings,splash(p,impact[2],8.1,3.6));
  float shoal=smoothstep(.35,.98,abs(st.x*2.-1.));
  float rapids=(.24+.16*flow+.16*trough)*(1.-smoothstep(.1,.97,r));
  float foam=crest(.61+.16*flow+.22*trough-r*.75,.58,.08)*(1.-smoothstep(.21,.77,r));
  c=mix(vec3(.102,.229,.231),vec3(.35,.52,.53),.36+.13*flow+.08*trough-.21*shoal);
  c+=activity*vec3(.30,.43,.415)*(rapids+.58*rings);
  c=mix(c,vec3(.78,.87,.82),(.60+.24*activity)*foam);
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
  float channel=float(mode-4);
  float v=st.y, u=2.*st.x-1.;
  // sqrt(v) gives the animated bands longer spacing and more speed near impact.
  float fall=20.*sqrt(v+.035)-t*(9.5+1.2*channel)+channel*3.17;
  float sinuous=u+.12*sin(v*6.+channel)+.05*activity*sin(fall*.53);
  float bulk=1.-smoothstep(.35,1.,abs(sinuous));
  float stream=sin(sinuous*(9.5+1.6*channel)+.73*sin(v*13.2+channel));
  float glint=sin(fall+4.2*sinuous+.84*stream)*.4+
              sin(.61*fall-11.3*sinuous)*.34+stream*.26;
  float down=smoothstep(.62,1.,v);
  float froth=crest(glint+down*.64,.53,.09+min(.18,fwidth(fall)*.06));
  float filament=crest(stream,.6,.14)*(.28+.72*bulk);
  float veil=sin(sinuous*17.4+.9*sin(v*8.+channel))*.75+sin(fall*.66)*.25;
  float thread=crest(veil,.73,.11+min(.17,fwidth(sinuous)*1.1));
  float bevel=smoothstep(.38,.97,abs(sinuous));
  float cap=1.-smoothstep(.04,.28,v);
  c=mix(vec3(.255,.443,.48),vec3(.515,.682,.697),.41*bulk+.33*filament+.34*down);
  c=mix(c,vec3(.765,.864,.849),activity*(.55*froth+.12*bevel+.18*thread)+.33*down);
  c=mix(c,vec3(.218,.386,.40),cap*(.49+.12*channel));
  // Backlight the falling sheet and leave the lip in the cliff shadow.
  c*=1.-.045*channel;
  c+=vec3(.115,.144,.159)*activity*(1.-cap*.86)*(.72+.28*thread);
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
uniform float t,scale,heat,waterActivity;
uniform vec2 ash,impact[3];
uniform vec3 dust;
out vec3 color;
out float fade,veil;
float rnd(float n){return fract(sin(n*17.15+14.)*4141.89);}
void main(){
 float i=float(gl_VertexID),a=rnd(i),b=rnd(i+90.),c=rnd(i+180.);
 vec3 v;
 float size;
 veil=0.;
 if(i<74.){
   int lane=gl_VertexID%3;
   vec2 base=impact[lane];
   if(i<24.){
     float q=fract(a+t*(.42+.30*b));
     float life=sin(q*3.14159);
     v=vec3(base+vec2((b-.46)*(.18+.84*q)+.20*q,-(.21+.62*c)*q),.27+.63*q+.21*b);
     color=mix(vec3(.52,.69,.70),vec3(.79,.88,.84),c);
     fade=.31*life*waterActivity;size=.34+.66*q;veil=1.;
   }else{
     float q=fract(a+t*(1.0+.69*c));
     v=vec3(base+vec2((b-.5)*(.25+.94*q),-(.14+.66*c)*q),.29+(1.35+1.46*c)*q*(1.-q));
     color=vec3(.79,.89,.87);fade=.53*sin(q*3.14159)*waterActivity;size=.022+.031*c;
   }
 }else if(i<104.){
   float q=fract(a+t*(.37+.72*c));
   v=vec3(ash.x+.61*(b-.5)+.19*q,ash.y+.56*(c-.5),.02+.88*q);
   color=vec3(1.,.45+.5*b,.05);fade=heat*(1.-q);size=.026;
 }else if(i<138.){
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
 gl_PointSize=clamp(size*scale/max(.1,gl_Position.w),1.2,mix(13.,45.,veil));
}`;
const motesF = `
precision mediump float;
in vec3 color;
in float fade,veil;
out vec4 col;
void main(){
 vec2 p=gl_PointCoord-.5;
 p.y*=1.+veil*.32;
 float edge=1.-smoothstep(mix(.17,.0,veil),.50,length(p));
 col=vec4(color,fade*edge*mix(1.,edge,veil));
}
`;
type WaterKnot = readonly [x: number, y: number, height: number, halfWidth: number];

const channels: readonly (readonly WaterKnot[])[] = [
  [
    [4.89, 8.73, 2.55, 0.24],
    [4.86, 8.34, 2.51, 0.25],
    [4.81, 8.01, 2.27, 0.2],
    [4.76, 7.68, 1.75, 0.16],
    [4.78, 7.36, 1.11, 0.14],
    [4.83, 7.09, 0.57, 0.16],
    [4.91, 6.86, 0.26, 0.25],
  ],
  [
    [5.48, 8.68, 2.69, 0.28],
    [5.46, 8.24, 2.64, 0.33],
    [5.42, 7.95, 2.45, 0.31],
    [5.39, 7.61, 1.94, 0.24],
    [5.45, 7.24, 1.25, 0.2],
    [5.5, 6.87, 0.57, 0.23],
    [5.53, 6.5, 0.25, 0.34],
  ],
  [
    [6.06, 8.62, 2.39, 0.22],
    [6.11, 8.24, 2.35, 0.23],
    [6.16, 7.97, 2.18, 0.23],
    [6.2, 7.63, 1.73, 0.2],
    [6.17, 7.34, 1.07, 0.17],
    [6.1, 7.1, 0.54, 0.18],
    [6.1, 6.89, 0.25, 0.28],
  ],
];

function build() {
  const out: number[] = [];
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, mode: number) {
    out.push(...a, 0, 0, mode, ...b, 1, 0, mode, ...c, 1, 1, mode);
    out.push(...a, 0, 0, mode, ...c, 1, 1, mode, ...d, 0, 1, mode);
  }
  function rock(center: XYZ, halfSize: XYZ, tilt: number, seed: number, wet = false) {
    const [x, y, z] = center;
    const [rx, ry, rz] = halfSize;
    const mode = wet ? 1 : 0;
    const sides = 6;
    const corner = (level: number, j: number): XYZ => {
      j %= sides;
      const a = (j * 2 * Math.PI) / sides + tilt;
      const size = [0.75, 1, 0.71][level] * (0.9 + 0.12 * Math.sin(seed * 2.31 + j * 7.4));
      return [
        x + rx * (size * Math.cos(a) + 0.14 * (level - 1)),
        y + ry * size * Math.sin(a),
        z + rz * (level - 1 + 0.13 * Math.cos(seed + j * 3.1)),
      ];
    };
    for (let j = 0; j < sides; j++) {
      quad(corner(0, j), corner(0, j + 1), corner(1, j + 1), corner(1, j), mode);
      quad(corner(1, j), corner(1, j + 1), corner(2, j + 1), corner(2, j), mode);
    }
    for (let j = 1; j < sides - 1; j++) {
      out.push(
        ...corner(2, 0),
        0,
        0,
        mode,
        ...corner(2, j),
        0,
        0,
        mode,
        ...corner(2, j + 1),
        0,
        0,
        mode,
      );
    }
  }
  // One large shelf supports the channels. Its front edge and loose blocks
  // leave gaps and breaks at visible heights rather than regular mortar lines.
  rock([5.48, 8.94, 0.77], [1.69, 1.04, 1.31], 0.27, 18);
  rock([5.32, 8.78, 2.12], [1.6, 0.74, 0.39], 0.24, 9);
  rock([4.29, 8.51, 1.94], [0.49, 0.62, 0.82], 0.71, 6);
  rock([4.03, 8.28, 0.61], [0.69, 0.64, 0.76], 0.3, 11);
  rock([6.58, 8.75, 1.96], [0.68, 0.76, 0.79], 0.11, 10);
  rock([6.73, 8.36, 0.85], [0.69, 0.67, 0.87], 0.61, 14);
  rock([7.05, 8.38, 0.27], [0.58, 0.58, 0.38], 0.44, 19);
  rock([4.55, 8.19, 2.4], [0.29, 0.57, 0.33], 0.4, 29, true);
  rock([5.15, 8.3, 2.4], [0.23, 0.58, 0.42], 0.96, 3, true);
  rock([5.82, 8.22, 2.38], [0.27, 0.56, 0.39], 0.63, 5, true);
  rock([6.42, 8.12, 1.72], [0.32, 0.46, 0.69], 0.19, 24, true);
  rock([5.21, 7.92, 1.5], [0.43, 0.56, 0.43], 0.38, 20, true);
  rock([5.83, 7.7, 1.15], [0.27, 0.51, 0.53], 0.67, 15, true);
  rock([4.4, 7.56, 0.44], [0.48, 0.66, 0.48], 0.6, 4, true);
  rock([6.44, 7.44, 0.39], [0.47, 0.67, 0.36], 0.35, 13, true);
  rock([4.66, 6.6, 0.31], [0.35, 0.43, 0.23], 0.66, 16, true);
  rock([6.4, 6.68, 0.31], [0.3, 0.37, 0.2], 0.15, 32, true);

  for (const [i, knots] of channels.entries()) {
    const mode = i + 4;
    const rows = knots.flatMap((knot, j) => {
      if (j === knots.length - 1) return [knot];
      const previous = knots[Math.max(j - 1, 0)];
      const next = knots[j + 1];
      const following = knots[Math.min(j + 2, knots.length - 1)];
      // Catmull-Rom at the midpoint of each pair of hand-placed knots.
      const middle = (k: number) => (9 * (knot[k] + next[k]) - previous[k] - following[k]) / 16;
      return [knot, [middle(0), middle(1), middle(2), middle(3)] as const];
    });
    const emit = (j: number, side: number) => {
      const [x, y, z, width] = rows[j];
      const across = 2 * side - 1;
      // A shallow cross-section catches light along the crest and places the
      // weaker edges nearer the rock, including at the shallow headwaters.
      const bevel = Math.abs(across) * 0.065;
      out.push(x + across * width, y + bevel, z - bevel, side, j / (rows.length - 1), mode);
    };
    for (let j = 0; j < rows.length - 1; j++) {
      for (let k = 0; k < 3; k++) {
        const a = k / 3;
        const b = (k + 1) / 3;
        emit(j, a);
        emit(j, b);
        emit(j + 1, b);
        emit(j, a);
        emit(j + 1, b);
        emit(j + 1, a);
      }
    }
  }
  // The shallow run-out tapers away from the three overlapping impact rings.
  const banks: readonly WaterKnot[] = [
    [5.48, 8.29, 0.28, 1.28],
    [5.42, 7.04, 0.27, 1.16],
    [5.42, 6.28, 0.246, 1.0],
    [5.53, 5.68, 0.225, 0.74],
    [5.66, 5.08, 0.193, 0.54],
    [5.78, 4.48, 0.139, 0.47],
    [5.78, 3.77, 0.067, 0.41],
    [5.59, 3.02, 0.036, 0.31],
  ];
  const bank = ([x, y, z, w]: WaterKnot, side: number): XYZ => [x + side * w, y, z];
  for (let j = 0; j < banks.length - 1; j++)
    quad(bank(banks[j], -1), bank(banks[j], 1), bank(banks[j + 1], 1), bank(banks[j + 1], -1), 2);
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
  const impacts = new Float32Array(
    channels.flatMap((knots) => {
      const [x, y] = knots[knots.length - 1];
      return [x, y];
    }),
  );
  gl.useProgram(stream.p);
  gl.uniform1i(stream.u("road"), 0);
  gl.uniform1i(stream.u("atlas"), 2);
  gl.uniform2fv(stream.u("impact[0]"), impacts);
  gl.useProgram(mist.p);
  gl.uniform2fv(mist.u("impact[0]"), impacts);
  let waterActivity = 1;
  return {
    water(view: Camera33, t: number, light?: Radiance, heat = 0) {
      gl.useProgram(stream.p);
      gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(stream.u("vp"), false, view.matrix);
      gl.uniform1f(stream.u("t"), t);
      gl.uniform3fv(stream.u("eye"), view.eye);
      const power = light?.strength ?? 0;
      waterActivity = 1 - Math.min(0.58, 0.55 * power + 0.19 * heat);
      gl.uniform1f(stream.u("activity"), waterActivity);
      gl.uniform1f(stream.u("power"), power);
      if (light && power > 0) {
        gl.uniform3fv(stream.u("light"), light.position);
        gl.uniform3fv(stream.u("lightColor"), light.color);
      }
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
      gl.uniform1f(mist.u("waterActivity"), waterActivity);
      gl.uniform2f(mist.u("ash"), ash?.[0] ?? 0, ash?.[1] ?? 0);
      gl.uniform3fv(mist.u("dust"), dust ?? [0, 0, 0]);
      gl.drawArrays(gl.POINTS, 0, 268);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
