import { retroSettings } from "./retro-profile.ts";
import { configureCrops, poseCropBytes } from "./render/pose-cells.ts";
import type { AssetEntry } from "./assets.ts";

export const AssetPriority = {
  Prefetch: 0,
  Encounter: 1,
  Scene: 2,
  Startup: 3,
} as const;
export type AssetPriority = (typeof AssetPriority)[keyof typeof AssetPriority];

type Failure = "missing" | "http" | "timeout" | "decode" | "integrity" | "network" | "offline" | "cancelled";
type Phase = "queued" | "loading" | "recovering" | "ready" | "failed";
export type AssetDiagnostic = { url: string; phase: Phase; attempts: number; reason?: Failure; status?: number };
type Result = { image: HTMLImageElement; source: string; encodedBytes?: number } | { reason: Failure; status?: number };
export type LoadImage = (entry: AssetEntry, priority: AssetPriority, fresh: boolean, signal: AbortSignal) => Promise<Result>;
type RecordState = {
  asset: AssetEntry;
  priority: AssetPriority;
  phase: Phase;
  attempts: number;
  result?: Result;
  decodedBytes: number;
  lastError?: { reason: Failure; status?: number };
  promise: Promise<Result>;
  resolve: (result: Result) => void;
  controller?: AbortController;
  retryTimer?: ReturnType<typeof setTimeout>;
  fresh: boolean;
};

const MAX_REQUESTS = 5;
const MAX_SPECULATIVE_REQUESTS = 2;
const REQUEST_DEADLINE_MS = 8_000;
const MAX_ATTEMPTS = 2;
const CANCELLED = { reason: "cancelled" } as const;

async function loadImage(asset: AssetEntry, priority: AssetPriority, fresh: boolean, signal: AbortSignal): Promise<Result> {
  let blob: Blob;
  try {
    const url = fresh ? `${asset.url}?reliquary-art-retry=1` : asset.url;
    const response = await fetch(url, {
      signal,
      cache: fresh ? "reload" : "default",
      priority: priority >= AssetPriority.Scene ? "high" : "low",
      // On insecure development origins Web Crypto may be unavailable.
      integrity: globalThis.crypto?.subtle ? undefined : asset.integrity,
    });
    if (!response.ok) {
      return { reason: response.status === 404 ? "missing" : "http", status: response.status };
    }
    blob = await response.blob();
    if (asset.integrity && globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
      const encoded = btoa(String.fromCharCode(...new Uint8Array(digest)));
      if (`sha256-${encoded}` !== asset.integrity) return { reason: "integrity" };
    }
  } catch {
    return { reason: globalThis.navigator?.onLine === false ? "offline" : "network" };
  }

  if (signal.aborted) return CANCELLED;
  const image = new Image();
  const source = URL.createObjectURL(blob);
  const discard = () => {
    image.removeAttribute("src");
    URL.revokeObjectURL(source);
  };
  signal.addEventListener("abort", discard, { once: true });
  image.decoding = "async";
  image.src = source;
  const started = performance.now();
  try {
    await image.decode();
    if (signal.aborted) return CANCELLED;
    performance.measure(`reliquary:image-decode:${asset.key}`, { start: started, end: performance.now() });
    return { image, source, encodedBytes: blob.size };
  } catch {
    discard();
    return { reason: "decode" };
  } finally {
    signal.removeEventListener("abort", discard);
  }
}

/** A priority queue keyed by URL. At most two slots can be used by speculation. */
export class AssetScheduler {
  private readonly entries: Map<string, AssetEntry>;
  private readonly records = new Map<string, RecordState>();
  private readonly running = new Set<RecordState>();
  private readonly settings: ReturnType<typeof retroSettings>;
  private loads = 0;
  private releases = 0;
  private decodedBytes = 0;
  private peakDecodedBytes = 0;
  private disposed = false;
  private pumpPending = false;
  private readonly onChange: (asset: AssetDiagnostic) => void;
  private readonly load: LoadImage;
  private readonly deadline: number;

  constructor(
    inventory: readonly AssetEntry[],
    onChange: (asset: AssetDiagnostic) => void,
    load: LoadImage = loadImage,
    deadline = REQUEST_DEADLINE_MS,
    settings = retroSettings(),
  ) {
    this.entries = new Map(inventory.map((asset) => [asset.key, asset]));
    this.onChange = onChange;
    this.load = load;
    this.deadline = deadline;
    this.settings = settings;
  }

  private entry(key: string): AssetEntry {
    const entry = this.entries.get(key);
    if (!entry) throw new Error(`Unregistered scene artwork: ${key}`);
    return entry;
  }

  diagnostics(keys: readonly string[]): AssetDiagnostic[] {
    return [...new Set(keys.map((key) => this.entry(key).url))].map((url) => {
      const record = this.records.get(url);
      if (!record) return { url, phase: "queued", attempts: 0 };
      return { url, phase: record.phase, attempts: record.attempts, ...record.lastError };
    });
  }

  image(key: string): HTMLImageElement | undefined {
    const record = this.records.get(this.entry(key).url);
    return record?.result && "image" in record.result ? record.result.image : undefined;
  }

  source(key: string): string | undefined {
    const asset = this.entries.get(key);
    const result = asset && this.records.get(asset.url)?.result;
    return result && "source" in result ? result.source : undefined;
  }

  isReady(keys: readonly string[]): boolean {
    return keys.every((key) => this.records.get(this.entry(key).url)?.phase === "ready");
  }

  async prepare(keys: readonly string[], priority: AssetPriority, retry = false): Promise<boolean> {
    const results = await Promise.all(keys.map((key) => this.request(this.entry(key), priority, retry)));
    return !this.disposed && results.every((result) => "image" in result);
  }

  private request(asset: AssetEntry, priority: AssetPriority, retry: boolean): Promise<Result> {
    if (this.disposed) return Promise.resolve(CANCELLED);
    const previous = this.records.get(asset.url);
    if (previous && !(previous.phase === "failed" && (retry || priority > previous.priority))) {
      if (priority > previous.priority) {
        previous.priority = priority;
        this.schedule();
      }
      return previous.promise;
    }
    let resolve!: RecordState["resolve"];
    const promise = new Promise<Result>((complete) => { resolve = complete; });
    const record: RecordState = { asset, priority, decodedBytes: 0, phase: "queued", attempts: 0, promise, resolve, fresh: Boolean(previous) || retry };
    this.records.set(asset.url, record);
    this.schedule();
    return promise;
  }

  /** Pixel payload estimates, not a browser or GPU allocation counter.
   * Count each decoded URL once, with all its aliases. The high-water mark
   * covers source images only; crop bytes are sampled from the current cache. */
  memoryProfile() {
    const aliases = new Map<string, string[]>();
    for (const { key, url } of this.entries.values()) {
      if (!aliases.has(url)) aliases.set(url, []);
      aliases.get(url)!.push(key);
    }
    let cropBytes = 0;
    let knownEncodedBytes = 0;
    let unknownEncodedCount = 0;
    const resources = [];
    for (const [url, record] of this.records) {
      if (!record.result || !("image" in record.result)) continue;
      const { image, encodedBytes } = record.result;
      if (encodedBytes === undefined) unknownEncodedCount++;
      else knownEncodedBytes += encodedBytes;
      const crops = poseCropBytes(image);
      cropBytes += crops;
      resources.push({
        url, encodedBytes, keys: aliases.get(url)!, width: image.naturalWidth, height: image.naturalHeight,
        decodedBytes: record.decodedBytes, cropBytes: crops, priority: record.priority,
      });
    }
    return {
      ...this.settings, loads: this.loads, releases: this.releases,
      decodedBytes: this.decodedBytes, peakDecodedBytes: this.peakDecodedBytes, cropBytes,
      knownEncodedBytes, unknownEncodedCount,
      estimatedBytes: this.decodedBytes + cropBytes,
      resources: resources.sort((a, b) => (b.decodedBytes + b.cropBytes) - (a.decodedBytes + a.cropBytes)),
    };
  }

  /** The original game releases selected scenery only on candidate builds.
   * PSP and hybrid also release stale optional actor and environment layers. */
  releaseScene(loaded: readonly string[], required: readonly string[], nearby: readonly string[], candidate: boolean) {
    if (this.settings.sceneEviction) return this.releaseDistant(loaded, [...required, ...nearby]);
    if (!candidate) return [];
    const keep = new Set(nearby);
    return this.releaseOptional(loaded.filter(key =>
      (key.startsWith("art_") || key.startsWith("plate_") || key.startsWith("cinema_") ||
        key === "pose_ripples" || key === "pose_seasons" || key === "pose_currents") && !keep.has(key)));
  }

  /** The caller supplies the current scene, nearby maps and expected battles.
   * Retire animation atlases and optional map layers outside that window.
   * Leave player fallbacks, UI, and all promoted/required resources alone. */
  releaseDistant(loadedKeys: readonly string[], keepKeys: readonly string[]): string[] {
    const keep = new Set(keepKeys);
    return this.releaseOptional(loadedKeys.filter(key =>
      this.entries.has(key) && !keep.has(key) &&
      (/^(art_|plate_|cinema_|pose_|npc_atlas_|surround_)/.test(key) ||
        key.endsWith("_live_ground") || key === "prop_grove-live-oak")));
  }

  /** Drop obsolete speculative work while preserving shared and loaded assets. */
  retainSpeculation(keys: readonly string[]): void {
    const retained = new Set(keys.map((key) => this.entry(key).url));
    for (const [url, record] of this.records) {
      if (record.priority >= AssetPriority.Scene || record.result || retained.has(url)) continue;
      this.abandon(url, record);
    }
  }

  /** Release decoded optional surfaces, never startup or required art. A URL
   * stays alive until all aliases are eligible. Ongoing requests follow the
   * normal cancellation rules in retainSpeculation. */
  releaseOptional(keys: readonly string[]): string[] {
    if (!keys.length) return [];
    const requested = new Set(keys);
    const urls = new Set(keys.map(key => this.entry(key).url));
    for (const {key, url} of this.entries.values()) if (!requested.has(key)) urls.delete(url);
    const released = new Set<string>();
    for (const url of urls) {
      const record = this.records.get(url);
      if (!record?.result || record.priority >= AssetPriority.Scene) continue;
      if ("source" in record.result) URL.revokeObjectURL(record.result.source);
      this.decodedBytes -= record.decodedBytes;
      this.records.delete(url);
      if ("image" in record.result) this.releases++;
      released.add(url);
    }
    return keys.filter(key => released.has(this.entry(key).url));
  }

  cancel(keys: readonly string[]): void {
    for (const key of keys) {
      const url = this.entry(key).url;
      const record = this.records.get(url);
      if (record && !record.result) this.abandon(url, record);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.decodedBytes = 0;
    for (const [url, record] of this.records) {
      if (record.result && "source" in record.result) URL.revokeObjectURL(record.result.source);
      this.abandon(url, record);
    }
  }

  private abandon(url: string, record: RecordState): void {
    this.records.delete(url);
    clearTimeout(record.retryTimer);
    record.controller?.abort();
    record.resolve(CANCELLED);
  }

  private schedule(): void {
    if (this.disposed || this.pumpPending) return;
    this.pumpPending = true;
    queueMicrotask(() => {
      this.pumpPending = false;
      this.pump();
    });
  }

  /** Let an input gesture start low-priority work before it does other
   * synchronous setup. Respect all queued work and both request caps. */
  prefetchNow(keys: readonly string[]): void {
    void this.prepare(keys, AssetPriority.Prefetch);
    this.pump();
  }

  private pump(): void {
    if (this.disposed) return;
    let speculative = [...this.running].filter((record) => record.priority < AssetPriority.Scene).length;
    const queue = [...this.records.values()].filter((record) => record.phase === "queued")
      .sort((a, b) => b.priority - a.priority);
    for (const record of queue) {
      if (this.running.size >= MAX_REQUESTS) break;
      if (record.priority < AssetPriority.Scene && speculative++ >= MAX_SPECULATIVE_REQUESTS) break;
      void this.run(record);
    }
  }

  private publish(record: RecordState): void {
    this.onChange({ url: record.asset.url, phase: record.phase, attempts: record.attempts, ...record.lastError });
  }

  private async run(record: RecordState): Promise<void> {
    const startedAsPrefetch = record.priority === AssetPriority.Prefetch;
    const controller = new AbortController();
    record.controller = controller;
    record.phase = record.attempts ? "recovering" : "loading";
    record.attempts++;
    this.running.add(record);
    const deadline = setTimeout(() => controller.abort("timeout"), this.deadline);
    const aborted = new Promise<Result>((resolve) => {
      controller.signal.addEventListener("abort", () => {
        resolve(controller.signal.reason === "timeout" ? { reason: "timeout" } : CANCELLED);
      }, { once: true });
    });
    this.publish(record);
    if (!controller.signal.aborted) this.loads++;
    const result = await Promise.race([
      aborted,
      controller.signal.aborted ? aborted : this.load(record.asset, record.priority, record.fresh || record.attempts > 1, controller.signal).catch(() => ({ reason: "network" as const })),
    ]);
    clearTimeout(deadline);
    this.running.delete(record);
    record.controller = undefined;
    if (this.records.get(record.asset.url) === record) {
      if ("image" in result) {
        configureCrops(result.image, this.settings.boundedCrops);
        const { naturalWidth, naturalHeight } = result.image;
        record.decodedBytes = (naturalWidth || 0) * (naturalHeight || 0) * 4;
        this.decodedBytes += record.decodedBytes;
        this.peakDecodedBytes = Math.max(this.peakDecodedBytes, this.decodedBytes);
        record.lastError = undefined;
        record.phase = "ready";
        record.result = result;
        record.resolve(result);
      } else {
        record.lastError = result;
        // A failed prefetch gets a fresh request on entry. Give a promotion
        // that arrived just before the failure the same single second try.
        const promoted = startedAsPrefetch && record.priority === AssetPriority.Encounter;
        const retry = (promoted || record.priority >= AssetPriority.Scene) && record.attempts < MAX_ATTEMPTS &&
          result.reason !== "missing" && result.reason !== "offline";
        if (retry) {
          record.phase = "recovering";
          record.retryTimer = setTimeout(() => {
            record.phase = "queued";
            this.schedule();
          }, 250);
        } else {
          record.phase = "failed";
          record.result = result;
          record.resolve(result);
        }
      }
      this.publish(record);
    }
    this.schedule();
  }
}
