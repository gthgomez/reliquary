/* global RELIQUARY_OFFLINE_ENTRIES */
/* App-specific hooks loaded before Workbox installs its routes. */
const precache = `workbox-precache-v2-${self.registration.scope}`;
const entries = new Map(RELIQUARY_OFFLINE_ENTRIES.map(({ url, revision, integrity }) => {
  const original = new URL(url, self.registration.scope);
  const key = new URL(original);
  if (revision) key.searchParams.set("__WB_REVISION__", revision);
  return [original.pathname, { key: key.href, integrity }];
}));

async function hasIntegrity(response, expected) {
  const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}` === expected;
}

async function verifyOffline(shell, repair) {
  if (!Array.isArray(shell) || !shell.some((path) => /^\/assets\/.*\.js$/.test(path)) ||
    !shell.every((path) => entries.has(path))) return false;
  const cache = await caches.open(precache);
  const pending = [...entries];
  const validate = async () => {
    let item;
    while ((item = pending.pop())) {
      const [path, entry] = item;
      const response = await cache.match(entry.key);
      if (response && await hasIntegrity(response, entry.integrity)) continue;
      if (!repair) return false;
      const fresh = await fetch(new Request(new URL(path, self.registration.scope), {
        cache: "reload", integrity: entry.integrity, signal: AbortSignal.timeout(8_000),
      }));
      if (!fresh.ok) return false;
      await cache.put(entry.key, fresh);
    }
    return true;
  };
  return (await Promise.all([validate(), validate()])).every(Boolean);
}

// Keep the activation request alive through installation, including when
// another tab still uses the old worker.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("message", (event) => {
  const { type, shell } = event.data ?? {};
  if (!["RELIQUARY_VERIFY_OFFLINE", "RELIQUARY_REPAIR_OFFLINE"].includes(type) || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil(verifyOffline(shell, type === "RELIQUARY_REPAIR_OFFLINE").then(
    (ready) => port.postMessage(ready),
    () => port.postMessage(false),
  ));
});

async function recoverCachedResponse(entry, url) {
  const cache = await caches.open(precache).catch(() => null);
  const cached = await cache?.match(entry.key).catch(() => undefined);
  if (cached) {
    if (await hasIntegrity(cached.clone(), entry.integrity).catch(() => false)) return cached;
    await cache.delete(entry.key).catch(() => {});
  }
  const repaired = await fetch(new Request(url, {
    cache: "reload", integrity: entry.integrity, signal: AbortSignal.timeout(8_000),
  }));
  // A denied cache write must not keep a verified online response from the player.
  if (repaired.ok) await cache?.put(entry.key, repaired.clone()).catch(() => {});
  return repaired;
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;

  // A broken shell cannot start the game's normal offline repair.
  const entryPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const shell = (event.request.mode === "navigate" &&
    (entryPath === "/index.html" || entryPath === "/public-game.html")) ||
    /^\/assets\/[^/]+\.(?:js|css)$/.test(entryPath);
  const artRetry = url.searchParams.has("reliquary-art-retry");
  const entry = entries.get(entryPath);
  if (!entry || (!shell && !artRetry)) return;

  const networkUrl = shell ? new URL(entryPath, url) : url;
  event.stopImmediatePropagation();
  event.respondWith(recoverCachedResponse(entry, networkUrl).catch(() => shell
    ? Response.error()
    : new Response("Scene artwork unavailable", { status: 503 })));
});
