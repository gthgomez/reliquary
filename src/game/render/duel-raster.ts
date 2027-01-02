import { blendPose, type Mix } from "./duel-blend.ts";
import { samplePose, skin, type Rig, type Clip } from "./duel-rig.ts";

export type View = { yaw: number; pitch: number; scale: number; center: number; ground: number };
type Point = { x: number; y: number };

/** Frame the bind pose once per camera. Moving the ears, jaw or tail must
 * never resize the actor or move a planted paw. */
export function frameRig(rig: Rig, yaw: number, pitch: number, maxW: number, height: number): View {
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const up = Math.cos(pitch), tilt = Math.sin(pitch);
  const v = rig.positions;
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (let i = 0; i < v.length; i += 6) {
    const d = si*v[i] + co*v[i+1];
    const u = co*v[i] - si*v[i+1];
    const h = v[i+2]*up + d*tilt;
    left = Math.min(left, u); right = Math.max(right, u);
    low = Math.min(low, h); high = Math.max(high, h);
  }
  const scale = Math.min(maxW / (right - left), height / (high - low));
  return { yaw, pitch, scale, center: (left + right) * .5, ground: low };
}

function socket(view: View, pose: Float32Array, i: number): Point {
  const { yaw, pitch, scale, ground, center } = view;
  const a = Math.cos(yaw), b = Math.sin(yaw);
  return {
    x: (a * pose[i] - b * pose[i+1] - center) * scale,
    y: (ground - Math.cos(pitch) * pose[i+2] - Math.sin(pitch) * (b * pose[i] + a * pose[i+1])) * scale,
  };
}

export function createSurface(rig: Rig) {
  return {
    rig, vertices: new Float32Array(rig.positions.length), pose: new Float32Array(rig.frameSize),
    pixels: new Uint8ClampedArray(0), depth: new Float32Array(0), width: 0, height: 0,
  };
}
type Surface = ReturnType<typeof createSurface>;

/** Portrait-sized software z-buffer, also used when Canvas2D has no WebGL
 * context. The battle backdrop, particles and HUD stay at full resolution. */
export function rasterize(surface: Surface, view: View, clip: Clip, phase: number,
  accelerated?: (vertices: Float32Array, width: number, height: number) => boolean,
  mix?: Mix, glow=0, tint:readonly number[]=[108,48,6]) {
  const { rig, vertices: v, pose } = surface;
  samplePose(rig, clip, phase, pose);
  if (mix) blendPose(pose,mix);
  skin(rig, pose, v);
  const { yaw, pitch, scale, center, ground } = view;
  const co = Math.cos(yaw), si = Math.sin(yaw), up = Math.cos(pitch), tilt = Math.sin(pitch);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const albedo = rig.data;
  for (let i = 0, k = 9; i < v.length; i += 6, k += 20) {
    const d = si*v[i] + co*v[i+1];
    const u = co*v[i] - si*v[i+1];
    const h = up*v[i+2] + tilt*d;
    v[i] = u;
    v[i+1] = -h;
    v[i+2] = up*d - tilt*v[i+2];
    left = Math.min(left, u); right = Math.max(right, u);
    top = Math.min(top, -h); bottom = Math.max(bottom, -h);

    // Warm sun from behind the arch, cool skylight in the coat shadows.
    const nx = co*v[i+3] - si*v[i+4];
    const ny = si*v[i+3] + co*v[i+4], nz = v[i+5];
    const day = Math.max(0, -.48*nx - .42*ny + .77*nz);
    const edge = Math.max(0, -.55*nx + .76*ny + .49*nz);
    const light = .62 + .55*day + .13*nz;
    const spill = glow * Math.max(0,.48+.46*nx+.24*nz);
    const rim = edge * edge * 103 + 21 * Math.max(0, nz * (1+ny));
    v[i+3] = albedo[k] * light + rim + 6 + spill*tint[0];
    v[i+4] = albedo[k+1] * light + rim * .61 + 4 + spill*tint[1];
    v[i+5] = albedo[k+2] * (.66 + .34*day) + rim * .22 + 11 + spill*tint[2];
  }

  const px = Math.min(scale * (accelerated ? 1.38 : 1.12),
    (accelerated ? 640 : 452) / Math.max(.01, right - left),
    (accelerated ? 544 : 384) / Math.max(.01, bottom - top));
  const w = Math.ceil((right - left) * px) + 4, h = Math.ceil((bottom - top) * px) + 4;
  if (w > surface.width || h > surface.height) {
    surface.width = Math.max(surface.width, Math.ceil(w / 64) * 64);
    surface.height = Math.max(surface.height, Math.ceil(h / 64) * 64);
  }
  for (let i = 0; i < v.length; i += 6) {
    v[i] = (v[i] - left) * px + 2;
    v[i+1] = (v[i+1] - top) * px + 2;
  }
  const gpu = accelerated?.(v, surface.width, surface.height) ?? false;
  if (!gpu) {
    if (surface.depth.length !== surface.width * surface.height) {
      surface.depth = new Float32Array(surface.width * surface.height);
      surface.pixels = new Uint8ClampedArray(surface.depth.length * 4);
    }
    drawTriangles(surface, w, h);
  }
  const s = pose.length - 9;
  return {
    x: (left - center - 2 / px) * scale, y: (top + ground - 2 / px) * scale,
    w: w * scale / px, h: h * scale / px, sw: w, sh: h, gpu,
    mouth: socket(view, pose, s), chest: socket(view, pose, s+3), tail: socket(view, pose, s+6),
    floor: ground * scale, body: -center * scale,
  };
}

function drawTriangles(surface: Surface, w: number, h: number) {
  const { rig, depth, pixels, width, vertices: v } = surface;
  depth.fill(Infinity, 0, h * width);
  pixels.fill(0, 0, h * width * 4);
  const idx = rig.indices;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]*6, b = idx[i+1]*6, c = idx[i+2]*6;
    const ax = v[a], ay = v[a+1];
    const bx = v[b] - ax, by = v[b+1] - ay;
    const cx = v[c] - ax, cy = v[c+1] - ay;
    const area = bx*cy - by*cx;
    if (area >= -.001) continue;
    const x0 = Math.ceil(ax + Math.min(0, bx, cx)), x1 = Math.floor(ax + Math.max(0, bx, cx));
    const y0 = Math.ceil(ay + Math.min(0, by, cy)), y1 = Math.floor(ay + Math.max(0, by, cy));
    const du = cy/area, dv = -by/area;
    for (let y = y0; y <= y1; ++y) {
      let u = ((x0-ax)*cy - (y-ay)*cx) / area;
      let t = ((y-ay)*bx - (x0-ax)*by) / area;
      for (let p = y*width + x0, last = y*width + x1; p <= last; ++p, u += du, t += dv) {
        const r = 1 - u - t;
        if (u < 0 || t < 0 || r < 0) continue;
        const z = r*v[a+2] + u*v[b+2] + t*v[c+2];
        if (z >= depth[p]) continue;
        depth[p] = z;
        const o = p*4;
        pixels[o] = r*v[a+3] + u*v[b+3] + t*v[c+3];
        pixels[o+1] = r*v[a+4] + u*v[b+4] + t*v[c+4];
        pixels[o+2] = r*v[a+5] + u*v[b+5] + t*v[c+5];
        pixels[o+3] = 255;
      }
    }
  }
  // One pixel of dark ink on the silhouette and on deep overlaps.
  for (let y = 1; y < h-1; ++y) {
    for (let p = y*width+1, end = p+w-2; p < end; ++p) {
      const z = depth[p] + .32;
      if (z < depth[p-1] || z < depth[p+1] || z < depth[p-width] || z < depth[p+width]) {
        pixels[p*4] *= .56;
        pixels[p*4+1] *= .47;
        pixels[p*4+2] = pixels[p*4+2] * .59 + 6;
      }
    }
  }
}
