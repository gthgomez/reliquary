import { briarManifest } from "./briar33.generated.ts";
import type { Camera33 } from "./camera33.ts";
import type { GroundFx } from "./valley33.ts";

type Cell = {
  start: number;
  size: number;
  fine?: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
};
export function visibleCell(m: Float32Array, cell: Cell) {
  const { x, y, z, rx, ry, rz } = cell;
  for (let axis = 0; axis < 3; axis++) {
    for (let side = -1; side <= 1; side += 2) {
      const a = m[3] + side * m[axis],
        b = m[7] + side * m[4 + axis],
        c = m[11] + side * m[8 + axis],
        d = m[15] + side * m[12 + axis];
      if (a * x + b * y + c * z + d + Math.abs(a) * rx + Math.abs(b) * ry + Math.abs(c) * rz < 0)
        return false;
    }
  }
  return true;
}

// Group nearby triangles once. Whole triangles, never separate vertices,
// are assigned to the wind pass so each blade keeps its planted roots.
export function partitionRoad(source: Uint8Array<ArrayBuffer>) {
  if (!source.length || source.length % 72) throw Error("Invalid triangle stream");
  const bytes = new Uint8Array(source.length);
  const data = new DataView(source.buffer, source.byteOffset, source.byteLength);
  const groups = [new Map<number, number[]>(), new Map<number, number[]>()];
  // Keep each blade's two triangles in the same cell. Roughly half the
  // blades are fine detail. Retain the others at every viewing distance.
  const grass = briarManifest.ranges.find((r) => r.name.startsWith("Grass tussocks"));
  const begin =
    grass && source.length === briarManifest.vertexCount * 24 && grass.count % 6 === 0
      ? grass.first * 24
      : -1;
  const end = begin < 0 ? -1 : begin + (grass?.count ?? 0) * 24;
  const detailFlag = 1 << 24;
  for (let i = 0; i < source.length; i += 72) {
    const blade = i >= begin && i < end ? Math.floor((i - begin) / 144) : -1;
    const root = blade < 0 ? i : begin + blade * 144;
    const fine = blade >= 0 && blade % 2 === 1;

    const bits = source[i + 23] | source[i + 47] | source[i + 71];
    const group = groups[bits & 4 ? 1 : 0];
    const key =
      (fine ? detailFlag : 0) +
      Math.floor(data.getFloat32(root, true) / 3) +
      128 * Math.floor(data.getFloat32(root + 4, true) / 3) +
      16384 * Math.floor(data.getFloat32(root + 8, true) / 3);
    let offsets = group.get(key);
    if (!offsets) {
      offsets = [];
      group.set(key, offsets);
    }
    offsets.push(i);
  }
  let at = 0,
    fixed = 0;
  const cells: Cell[] = [];
  for (const [wind, group] of groups.entries()) {
    for (const key of Array.from(group.keys()).sort((a, b) => a - b)) {
      const start = at / 24;
      let lx = Infinity,
        ly = Infinity,
        lz = Infinity,
        hx = -Infinity,
        hy = -Infinity,
        hz = -Infinity;
      for (const i of group.get(key)!) {
        bytes.set(source.subarray(i, i + 72), at);
        at += 72;
        for (let j = i; j < i + 72; j += 24) {
          const x = data.getFloat32(j, true),
            y = data.getFloat32(j + 4, true),
            z = data.getFloat32(j + 8, true);
          lx = Math.min(lx, x);
          ly = Math.min(ly, y);
          lz = Math.min(lz, z);
          hx = Math.max(hx, x);
          hy = Math.max(hy, y);
          hz = Math.max(hz, z);
        }
      }
      // Include full gust, magic displacement and normal floating point error.
      cells.push({
        start,
        fine: key > detailFlag / 2,
        size: at / 24 - start,
        x: (lx + hx) * 0.5,
        y: (ly + hy) * 0.5,
        z: (lz + hz) * 0.5,
        rx: (hx - lx) * 0.5 + 0.001 + wind * 0.8,
        ry: (hy - ly) * 0.5 + 0.001 + wind * 0.6,
        rz: (hz - lz) * 0.5 + 0.001 + wind * 0.055,
      });
    }
    if (!wind) fixed = at / 24;
  }
  return { bytes, fixed, cells };
}

export function submitCells(
  gl: WebGL2RenderingContext,
  cells: Cell[],
  matrix: Float32Array,
  start: number,
  size: number,
  eye?: Camera33["eye"],
) {
  let first = 0,
    length = 0,
    total = 0;
  for (const cell of cells) {
    if (cell.start < start) continue;
    if (cell.start >= start + size) break;
    if (!visibleCell(matrix, cell)) continue;
    // Only use the coarse set if the entire expanded cell is distant.
    if (eye && cell.fine) {
      const dx = Math.max(0, Math.abs(eye[0] - cell.x) - cell.rx);
      const dy = Math.max(0, Math.abs(eye[1] - cell.y) - cell.ry);
      if (dx * dx + dy * dy > 100) continue;
    }
    if (first + length !== cell.start) {
      if (length) gl.drawArrays(gl.TRIANGLES, first, length);
      first = cell.start;
      length = 0;
    }
    length += cell.size;
    total += cell.size;
  }
  if (length) gl.drawArrays(gl.TRIANGLES, first, length);
  return total;
}

// Preserve the depth buffer too. A color-only cache would put paws over
// foreground leaves and let water show through the stone arch.
export function scenery34(gl: WebGL2RenderingContext) {
  let frame: WebGLFramebuffer | null = null,
    color: WebGLRenderbuffer | null = null,
    depth: WebGLRenderbuffer | null = null;
  let width = 0,
    height = 0,
    disabled = false,
    signature = "",
    valid = false;
  function release() {
    gl.deleteRenderbuffer(color);
    gl.deleteRenderbuffer(depth);
    gl.deleteFramebuffer(frame);
    color = depth = frame = null;
    valid = false;
  }
  function allocate(w: number, h: number) {
    release();
    width = w;
    height = h;
    const bits = gl.getParameter(gl.DEPTH_BITS);
    const format = bits === 16 ? gl.DEPTH_COMPONENT16 : bits === 24 ? gl.DEPTH24_STENCIL8 : null;
    if (!format || gl.getParameter(gl.SAMPLES) > 0) return false;
    frame = gl.createFramebuffer();
    color = gl.createRenderbuffer();
    depth = gl.createRenderbuffer();
    if (!frame || !color || !depth) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    for (const [buffer, storage, point] of [
      [color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
      [depth, format, bits === 24 ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT],
    ] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, storage, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ready && gl.getError() === gl.NO_ERROR;
  }
  function draw(view: Camera33, fx: GroundFx, wind: number, render: () => void) {
    if (disabled || fx.heat > 0 || fx.light.strength > 0 || fx.burn) return "live";
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    if ((!frame || w !== width || h !== height) && !allocate(w, h)) {
      release();
      disabled = true;
      return "live";
    }
    const key = [...view.matrix, wind, ...fx.shadows.flat()].join(",");
    const reuse = valid && key === signature;
    if (!reuse) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      try {
        render();
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      signature = key;
      valid = true;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame);
    gl.blitFramebuffer(
      0,
      0,
      w,
      h,
      0,
      0,
      w,
      h,
      gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
      gl.NEAREST,
    );
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    // Some drivers expose packed depth/stencil even with stencil disabled.
    // A failed initial transfer must leave the direct renderer usable.
    if (!reuse && gl.getError() !== gl.NO_ERROR) {
      disabled = true;
      release();
      return "live";
    }
    return reuse ? "reuse" : "fill";
  }
  return { draw };
}
