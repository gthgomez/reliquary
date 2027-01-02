import { briarBytes, briarManifest } from "./briar33.generated.ts";

let atlas: HTMLImageElement | undefined;
export const roadAtlas = () => atlas;
export async function verifySurface34(data: ArrayBuffer, expected: string) {
  if (!globalThis.crypto?.subtle) return;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  if (Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") !== expected)
    throw Error("Road surface revision mismatch");
}
async function loadSurface() {
  const materials: readonly { kind: number; sha256?: string }[] = briarManifest.materials;
  const paint = materials.find((m) => m.kind === 3);
  if (!paint) return;
  const response = await fetch("/game/cinema/briar-surface.webp");
  if (!response.ok || !paint.sha256) throw Error("Unavailable surface");
  const bytes = await response.arrayBuffer();
  await verifySurface34(bytes, paint.sha256);
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([bytes], { type: "image/webp" }));
  try {
    await image.decode();
    if (image.naturalWidth !== 2048 || image.naturalHeight !== 1024)
      throw Error("Surface layout mismatch");
    return image;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
let ready: Uint8Array<ArrayBuffer> | undefined;
let pending: Promise<boolean> | undefined;
let nextAttempt = 0;

export async function readStage33(response: Response) {
  if (!response.ok || !response.body || typeof DecompressionStream === "undefined")
    throw Error("Stage unavailable");
  const data = new Uint8Array(briarBytes);
  const stream = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      if (offset + value.length > data.length) throw Error("Oversized road mesh");
      data.set(value, offset);
      offset += value.length;
    }
  } finally {
    await stream.cancel().catch(() => {});
  }
  if (offset !== data.length || offset !== briarManifest.vertexCount * 24)
    throw Error("Truncated road mesh");
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (
      Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") !==
      briarManifest.meshSha256
    )
      throw Error("Road mesh revision mismatch");
  }
  return data;
}

export function loadRoad33() {
  if (ready) return Promise.resolve(true);
  if (pending) return pending;
  if (typeof document === "undefined" || performance.now() < nextAttempt)
    return Promise.resolve(false);
  pending = Promise.all([fetch("/game/cinema/briar33.mesh").then(readStage33), loadSurface()])
    .then(([data, paint]) => {
      atlas = paint;
      ready = data;
      return true;
    })
    .catch(() => {
      nextAttempt = performance.now() + 30000;
      return false;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}
export const roadMesh33 = () => ready;
