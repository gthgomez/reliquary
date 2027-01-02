import { briarManifest } from "./briar33.generated.ts";
import { camera, orbit, type Lens } from "./camera33.ts";
import { loadRoad33 } from "./road-pack33.ts";
import { step } from "./road-script.ts";
import { warmBriar33 } from "./stage33.ts";

// Sample the exported collision surface, including the raised stone.
export function floor33(x: number, y: number) {
  const { vertices, triangles } = briarManifest.walkable;
  let z = -Infinity;
  for (const [a, b, c] of triangles) {
    const A = vertices[a],
      B = vertices[b],
      C = vertices[c];
    if (
      x < Math.min(A[0], B[0], C[0]) ||
      x > Math.max(A[0], B[0], C[0]) ||
      y < Math.min(A[1], B[1], C[1]) ||
      y > Math.max(A[1], B[1], C[1])
    )
      continue;
    const dx = B[0] - A[0],
      dy = B[1] - A[1],
      ex = C[0] - A[0],
      ey = C[1] - A[1];
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-8) continue;
    const u = ((x - A[0]) * ey - (y - A[1]) * ex) / det,
      v = ((y - A[1]) * dx - (x - A[0]) * dy) / det;
    if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001)
      z = Math.max(z, A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]));
  }
  return z;
}
export const path33 = (y: number) => 2.6 * step(y, 0.25, 10.7);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
let active = false;

// The field-study entrance is opt-in. It leaves the tile save untouched.
export async function walkRoad33(start?: () => void) {
  if (active) return;
  active = true;
  const layer = document.createElement("div");
  layer.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;background:#10251e;display:grid;place-items:center;touch-action:none;color:#fff4d1;font:18px Georgia";
  layer.textContent = "Following the trail…";
  document.body.appendChild(layer);
  const abort = new AbortController();
  function end() {
    active = false;
    abort.abort();
    layer.remove();
  }
  try {
    const images: Record<string, HTMLImageElement> = {};
    if (!(await loadRoad33())) throw Error("Mesh unavailable");
    await Promise.all(
      ["briar-road", "crossing"].map(async (key) => {
        const image = new Image(),
          file = await fetch("/game/cinema/" + key + ".webp");
        const url = URL.createObjectURL(await file.blob());
        try {
          image.src = url;
          await image.decode();
          images["cinema_" + key] = image;
        } finally {
          URL.revokeObjectURL(url);
        }
      }),
    );
    const stage = warmBriar33(images);
    if (!stage) throw Error("3D unavailable");
    const { surface } = stage;
    layer.replaceChildren(surface);
    surface.style.cssText = "width:100%;height:100%;position:absolute;inset:0;touch-action:none";
    const dock = document.createElement("div");
    dock.style.cssText =
      "position:absolute;bottom:5%;display:flex;gap:6px;justify-content:center;flex-wrap:wrap";
    const note = document.createElement("span");
    note.style.cssText =
      "position:absolute;top:5%;padding:8px 12px;background:#14211ab8;border-radius:5px;text-align:center;font-size:16px";
    note.textContent = "Hold to walk · Drag to look around";
    layer.append(dock, note);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let y = -5,
      yaw = 0,
      pitch = 0.1,
      move = 0,
      then = 0,
      transition = 0;
    function button(text: string) {
      const b = document.createElement("button");
      b.textContent = text;
      b.style.cssText =
        "font:bold 16px Georgia;padding:0 13px;height:46px;touch-action:none;color:#fff1cd;background:#14231aea;border:1px solid #e6c27c;border-radius:5px;user-select:none";
      dock.appendChild(b);
      return b;
    }
    for (const [direction, label] of [
      [-1, "Back"],
      [1, "Walk"],
    ] as const) {
      const b = button(label);
      b.onpointerdown = (e) => {
        move = direction;
        b.setPointerCapture(e.pointerId);
      };
      b.onlostpointercapture = () => {
        move = 0;
      };
      b.onclick = (e) => {
        if (!e.detail) y = clamp(y + 0.5 * direction, -6, 11.6);
      };
    }
    const finish = button(start ? "Enter battle" : "Return");
    finish.style.background = "#fed38d";
    finish.style.color = "#12211a";
    finish.onclick = () => {
      transition = performance.now();
      note.remove();
      dock.remove();
    };
    surface.onpointerdown = (e) => surface.setPointerCapture(e.pointerId);
    surface.onpointermove = (e) => {
      if (!surface.hasPointerCapture(e.pointerId) || transition) return;
      yaw = clamp(yaw + e.movementX * 0.004, -1.33, 1.33);
      pitch = clamp(pitch - e.movementY * 0.004, -0.72, 0.6);
    };
    surface.oncontextmenu = () => false;
    function input(e: KeyboardEvent) {
      const code = e.key.toLowerCase();
      if (code === "escape") {
        end();
        return;
      }
      if (!["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "s", "a", "d"].includes(code))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (["arrowleft", "arrowright", "a", "d"].includes(code)) {
        if (e.type === "keydown")
          yaw = clamp(yaw + (["a", "arrowleft"].includes(code) ? 0.08 : -0.08), -1.33, 1.33);
      } else move = e.type === "keyup" ? 0 : ["w", "arrowup"].includes(code) ? 1 : -1;
    }
    for (const event of ["keydown", "keyup"] as const)
      window.addEventListener(event, input, { signal: abort.signal, capture: true });
    window.addEventListener(
      "blur",
      () => {
        move = 0;
      },
      { signal: abort.signal },
    );
    function frame(now: number) {
      if (abort.signal.aborted) return;
      if (!stage || stage.gl.isContextLost()) {
        end();
        return;
      }
      const dt = Math.min(0.085, (now - then) * 0.001);
      then = now;
      if (!transition) y = clamp(y + move * dt * 3.45, -6, 11.6);
      const q = transition ? (reduced ? 1 : step(now - transition, 0, 1500)) : 0;
      const v = y * (1 - step(q, 0, 0.78)),
        x = path33(v),
        z = floor33(x, v);
      const turn = step(q, 0.42, 1),
        target = orbit(0);
      const lens: Lens = {
        eye: [
          x + (target.eye[0] - x) * turn,
          v + (target.eye[1] - v) * turn,
          1.55 + z * (1 - turn),
        ],
        angle: (yaw - Math.atan2(path33(v + 4) - x, 4)) * (1 - turn) + target.angle * turn,
        pitch: pitch * (1 - turn) + target.pitch * turn,
        fov: 57 + (target.fov - 57) * turn,
      };
      const w = layer.clientWidth,
        h = layer.clientHeight;
      if (w && h && Number.isFinite(z)) {
        const view = camera(lens, w, h),
          t = reduced ? 0 : now * 0.001;
        stage.begin(
          view,
          w,
          h,
          t,
          {
            heat: 0,
            light: { color: [0, 0, 0], position: [0, 0, 0], strength: 0 },
            shadows: [
              [0, 0, 0.001],
              [0, 0, 0.001],
              [0, 0, 0.001],
            ],
          },
          reduced ? 0 : 1,
        );
        if (!reduced) stage.cascade.particles(view, t, 0);
        surface.dataset.distance = v.toFixed(2);
      }
      if (q === 1) {
        end();
        start?.();
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch {
    layer.textContent = "3D walk unavailable · Tap to return";
    layer.onclick = end;
  }
}
