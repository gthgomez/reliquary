export type PwaStatus =
  | "checking"
  | "unsupported"
  | "preparing"
  | "unavailable"
  | "downloading"
  | "ready"
  | "updating"
  | "blocked"
  | "failed";

let status: PwaStatus = "checking";
const listeners = new Set<(value: PwaStatus) => void>();

export function getPwaStatus(): PwaStatus {
  return status;
}

export function subscribePwaStatus(listener: (value: PwaStatus) => void): () => void {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

function setStatus(next: PwaStatus): void {
  if (next === status) return;
  status = next;
  listeners.forEach((fn) => fn(next));
}

/**
 * The game tells us when a reload is safe and how to flush the save first.
 * Until that guard is installed, an update stays deferred.
 */
export interface UpdateGuard {
  /** Calm moment: no battle, dialog, shop or menu. */
  canReloadNow(): boolean;
  /** Acceptable when the update is overdue or the app is hidden. */
  canForceReload(): boolean;
  /**
   * Flush the save before the page goes away. The result is the reload veto
   * contract: "clean" — no save required; "flushed" — durable before reload;
   * "failed" (or a throw) — the update must NOT reload, and the live session
   * stays open until a later attempt flushes successfully.
   */
  beforeReload(): "clean" | "flushed" | "failed";
}

let guard: UpdateGuard | null = null;

export function setUpdateGuard(next: UpdateGuard | null): void {
  guard = next;
  if (updatePending) tryApplyUpdate();
}

const SW_READY_MS = 45_000;
const UPDATE_CHECK_MS = 60 * 60 * 1000;
const SAFE_POLL_MS = 2_000;
/** After this long, the game may permit a reload through a passive menu or dialogue. */
const MAX_DEFER_MS = 10 * 60 * 1000;
const RELOAD_GUARD_KEY = "reliquary.sw-reload-at";
const RELOAD_GUARD_MS = 30_000;

let updatePending = false;
let pendingSince = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;

function recentlyReloaded(): boolean {
  try {
    const at = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? 0);
    return Number.isFinite(at) && Date.now() - at < RELOAD_GUARD_MS;
  } catch {
    return false;
  }
}

function markReload(): void {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    /* storage blocked: the controllerchange-only trigger still prevents loops */
  }
}

function tryApplyUpdate(): boolean {
  if (!updatePending) return false;
  const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
  const overdue = Date.now() - pendingSince > MAX_DEFER_MS;
  // No guard means no flush callback exists (post-unmount) — deferring is
  // always safer than reloading without one.
  const safe = guard ? (guard.canReloadNow() || ((hidden || overdue) && guard.canForceReload())) : false;
  if (!safe || recentlyReloaded()) return false;
  let flush: "clean" | "flushed" | "failed";
  try {
    flush = guard?.beforeReload() ?? "clean";
  } catch {
    // A throwing required flush is a failed flush: the session must survive.
    flush = "failed";
  }
  if (flush === "failed") {
    // Veto: keep the live session and this tab on the old build. The poll
    // keeps retrying; the persistent status tells the player why the update
    // is paused and that their progress is safe.
    setStatus("blocked");
    return false;
  }
  markReload();
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  window.location.reload();
  return true;
}

/** A confirmed manual save can clear the warning while the update waits for a safe moment. */
export function retryReliquaryUpdate(saveRecovered = false): boolean {
  if (saveRecovered && updatePending && status === "blocked") setStatus("updating");
  return tryApplyUpdate();
}

function onNewVersionActive(): void {
  if (updatePending) return;
  updatePending = true;
  pendingSince = Date.now();
  setStatus("updating");
  if (tryApplyUpdate()) return;
  pollTimer = setInterval(tryApplyUpdate, SAFE_POLL_MS);
}

type OfflineOperation = "RELIQUARY_VERIFY_OFFLINE" | "RELIQUARY_REPAIR_OFFLINE";

function checkCache(worker: ServiceWorker, type: OfflineOperation): Promise<boolean> {
  const shell = Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
    'script[type="module"][src], link[rel="stylesheet"][href], link[rel="manifest"][href]',
  )).map((element) => new URL(element instanceof HTMLScriptElement ? element.src : element.href))
    .filter((url) => url.origin === window.location.origin).map((url) => url.pathname);
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (value: boolean) => {
      clearTimeout(timer);
      port1.close();
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), type === "RELIQUARY_REPAIR_OFFLINE" ? SW_READY_MS : 3_000);
    port1.onmessage = ({ data }) => finish(data === true);
    try { worker.postMessage({ type, shell }, [port2]); }
    catch { finish(false); }
  });
}

function waitForController(sw: ServiceWorkerContainer, registration: ServiceWorkerRegistration): Promise<void> {
  if (sw.controller) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const installing = registration.installing;
    const finish = (error?: Error) => {
      clearTimeout(timeout);
      window.removeEventListener("offline", onDisconnect);
      sw.removeEventListener("controllerchange", onControl);
      installing?.removeEventListener("statechange", onState);
      if (error) reject(error);
      else resolve();
    };
    const onControl = () => { if (sw.controller) finish(); };
    const onState = () => {
      if (installing?.state === "redundant") finish(new Error("offline installation failed"));
    };
    const onDisconnect = () => finish(new Error("offline installation interrupted"));
    const expired = () => finish(new Error("offline installation timed out"));
    let timeout = setTimeout(() => {
      // A first install can still be caching the chapter at the first deadline.
      // Allow one more window while it is active, never report ready on time alone.
      const worker = registration.installing ?? registration.waiting ?? registration.active ?? installing;
      if (worker && ["installing", "installed", "activating"].includes(worker.state) && navigator.onLine) {
        timeout = setTimeout(expired, SW_READY_MS);
      } else expired();
    }, SW_READY_MS);
    window.addEventListener("offline", onDisconnect);
    sw.addEventListener("controllerchange", onControl);
    installing?.addEventListener("statechange", onState);
    onControl();
    onState();
  });
}

const WAITING_ACTIVATION_INTERVAL_MS = 250;
const MAX_WAITING_ACTIVATION_ATTEMPTS = 6;
const waitingActivations = new WeakSet<ServiceWorker>();

function activateWaiting(reg: ServiceWorkerRegistration, worker = reg.waiting): void {
  if (worker?.state !== "installed" || waitingActivations.has(worker)) return;
  waitingActivations.add(worker);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const finish = () => {
    clearTimeout(timer);
    waitingActivations.delete(worker);
    worker.removeEventListener("statechange", stopAfterInstall);
  };
  const stopAfterInstall = () => {
    if (worker.state !== "installed") finish();
  };
  const request = () => {
    const waiting = reg.waiting;
    if (worker.state !== "installed" || (waiting && waiting !== worker)) {
      finish();
      return;
    }
    // The state event can arrive before registration.waiting is populated.
    // Later requests target the same installed, still-waiting worker.
    if (attempts === 0 || waiting === worker) {
      try { worker.postMessage({ type: "SKIP_WAITING" }); }
      catch { /* retry if the worker is still waiting */ }
    }
    attempts += 1;
    if (attempts === MAX_WAITING_ACTIVATION_ATTEMPTS) finish();
    else timer = setTimeout(request, WAITING_ACTIVATION_INTERVAL_MS);
  };
  worker.addEventListener("statechange", stopAfterInstall);
  request();
}

let initialized = false;
let downloadRequested = false;
let preparation: Promise<void> | null = null;
let verification: Promise<void> | null = null;
let followUpVerification: Promise<void> | null = null;
let seedImages: (() => Promise<void>) | undefined;
let checkForUpdate: (() => void) | null = null;

function reportOfflineAvailability(ready: boolean): void {
  if (followUpVerification) return;
  setStatus(ready ? "ready" : navigator.onLine ? "failed" : "unavailable");
}

async function refreshOfflineStatus(worker = navigator.serviceWorker.controller): Promise<void> {
  if (!worker || updatePending) return;
  const ready = await checkCache(worker, "RELIQUARY_VERIFY_OFFLINE");
  if (!updatePending && worker === navigator.serviceWorker.controller) {
    reportOfflineAvailability(ready);
  }
}

/** Verify the active pack after a possible eviction, without fetching assets. */
export function refreshReliquaryOfflineStatus(): Promise<void> {
  if (updatePending || typeof window === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve();
  const inFlight = preparation ?? verification;
  if (inFlight) {
    // The active check may already have read the cache when a newer lifecycle
    // event arrives. One trailing check satisfies all overlapping requests.
    followUpVerification ??= inFlight.catch(() => {}).then(() => {
      followUpVerification = null;
      return refreshReliquaryOfflineStatus();
    });
    if (status === "ready") setStatus("checking");
    return followUpVerification;
  }
  const worker = navigator.serviceWorker.controller;
  if (!worker) {
    if (!navigator.onLine) setStatus("unavailable");
    else if (status === "unavailable") setStatus("preparing");
    return Promise.resolve();
  }
  verification = refreshOfflineStatus(worker).finally(() => {
    verification = null;
  });
  setStatus("checking");
  return verification;
}

/** Check an existing installation without making network requests on the critical path. */
export function observeReliquaryOfflineStatus(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  if (!("serviceWorker" in navigator)) {
    setStatus("unsupported");
    return;
  }
  const sw = navigator.serviceWorker;
  let hadController = Boolean(sw.controller);
  sw.addEventListener("controllerchange", () => {
    if (!sw.controller) return;
    if (hadController) onNewVersionActive();
    else if (!preparation) void refreshReliquaryOfflineStatus();
    hadController = true;
  });
  window.addEventListener("online", () => {
    void refreshReliquaryOfflineStatus().then(() => {
      if (navigator.onLine && (status === "unavailable" || status === "failed" || (!sw.controller && downloadRequested))) {
        return registerReliquaryServiceWorker();
      }
    });
  });
  window.addEventListener("offline", () => void refreshReliquaryOfflineStatus());
  const resume = () => {
    void refreshReliquaryOfflineStatus();
    checkForUpdate?.();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resume();
    tryApplyUpdate();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) resume();
  });
  if (!sw.controller) setStatus(navigator.onLine ? "preparing" : "unavailable");
}

export function registerReliquaryServiceWorker(seed?: () => Promise<void>): Promise<void> {
  observeReliquaryOfflineStatus();
  if (seed) seedImages = seed;
  if (status === "unsupported" || updatePending) return Promise.resolve();
  if (preparation) return preparation;
  downloadRequested = true;
  preparation = Promise.resolve(verification).then(prepareOfflinePlay).finally(() => {
    preparation = null;
  });
  return preparation;
}

async function prepareOfflinePlay(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (updatePending) return;
  if (!navigator.onLine) {
    if (sw.controller) await refreshOfflineStatus();
    else setStatus("unavailable");
    return;
  }
  if (!sw.controller) setStatus("downloading");
  try {
    if (!sw.controller) await seedImages?.().catch(() => {});
    const reg = await sw.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const watchInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const activate = () => {
        // The installed worker can emit this event before registration.waiting
        // reflects it. Send the request to the worker that actually installed.
        if (worker.state === "installed" && sw.controller) activateWaiting(reg, worker);
      };
      worker.addEventListener("statechange", activate);
      activate();
    };
    if (!checkForUpdate) {
      reg.addEventListener("updatefound", () => watchInstalling(reg.installing));
      checkForUpdate = () => {
        activateWaiting(reg);
        void reg.update().then(() => activateWaiting(reg)).catch(() => {});
      };
      setInterval(checkForUpdate, UPDATE_CHECK_MS);
      checkForUpdate();
    }
    watchInstalling(reg.installing);
    activateWaiting(reg);
    await waitForController(sw, reg);
    const worker = sw.controller;
    if (worker && !updatePending) {
      const ready = await checkCache(worker, "RELIQUARY_VERIFY_OFFLINE");
      if (sw.controller !== worker || updatePending) return;
      if (ready) {
        reportOfflineAvailability(true);
        return;
      }
      setStatus("downloading");
      const repaired = await checkCache(worker, "RELIQUARY_REPAIR_OFFLINE");
      if (sw.controller === worker && !updatePending) reportOfflineAvailability(repaired);
      return;
    }
  } catch {
    if (!sw.controller) setStatus(navigator.onLine ? "failed" : "unavailable");
  }
  await refreshOfflineStatus();
}
