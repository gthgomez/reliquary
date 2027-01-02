import { briarBytes, briarManifest } from "./briar33.generated.ts";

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
  pending = fetch("/game/cinema/briar33.mesh")
    .then(readStage33)
    .then((data) => {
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
