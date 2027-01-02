import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateSW, getManifest } from "workbox-build";
import { contentIntegrity } from "./game-image-integrity.mjs";
import { assertNoAgesPreviewAssets } from "./ages-production-assets.mjs";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const staticDir = join(root, ".vercel/output/static");
const offlineHookPattern = /^reliquary-offline(?:-[a-f0-9]+)?\.js$/;
const workerHooks = new URL("./reliquary-offline-worker.js", import.meta.url);

export async function buildPwa(options = {}) {
  const outDir = options.staticDir ?? staticDir;
  if (!existsSync(outDir)) {
    throw new Error(`Public build output missing at ${outDir}. Run npm run build:web first.`);
  }
  assertNoAgesPreviewAssets(outDir);
  const manifest = JSON.parse(readFileSync(join(outDir, "manifest.webmanifest"), "utf8"));
  if (manifest.short_name !== "Reliquary") {
    throw new Error("manifest identity must be Reliquary for the public web build");
  }
  for (const file of readdirSync(outDir)) {
    if (offlineHookPattern.test(file)) rmSync(join(outDir, file));
  }
  const { count, size, manifestEntries, warnings } = await getManifest({
    globDirectory: outDir,
    // The 3.5 candidate includes the new angle tracks in its single JS
    // entry. Keep a bounded allowance and fail on every skipped asset.
    maximumFileSizeToCacheInBytes: 2304 * 1024,
    globPatterns: ["**/*.{js,css,html,png,jpg,jpeg,webp,avif,svg,woff2,webmanifest,json}", "game/cinema/*.rig", "game/cinema/*.mesh", "game/music/*.mp3"],
    globIgnores: ["**/sw.js", "**/workbox-*.js", "**/node_modules/**", "**/__grok/**"],
  });
  if (warnings.some((warning) => warning.includes("won't be precached"))) {
    throw new Error("[pwa] incomplete offline build: " + warnings.join("\n"));
  }
  const entries = manifestEntries.sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0).map((entry) => {
    const integrity = contentIntegrity(readFileSync(join(outDir, decodeURIComponent(entry.url))));
    return { ...entry, revision: integrity, integrity };
  });
  const hooks = `const RELIQUARY_OFFLINE_ENTRIES = ${JSON.stringify(entries)};\n${readFileSync(workerHooks, "utf8").replace(/\r\n/g, "\n")}`;
  const hookHash = Buffer.from(contentIntegrity(hooks).slice("sha256-".length), "base64").toString("hex");
  const hooksFile = `reliquary-offline-${hookHash.slice(0, 20)}.js`;
  writeFileSync(join(outDir, hooksFile), hooks);
  await generateSW({
    swDest: join(outDir, "sw.js"),
    globDirectory: outDir,
    globPatterns: [],
    additionalManifestEntries: entries,
    importScripts: [`/${hooksFile}`],
    navigateFallback: "/index.html",
    navigateFallbackDenylist: [/^\/api\//, /^\/auth\//],
    ignoreURLParametersMatching: [/^utm_/, /^fbclid$/],
    // The imported install hook awaits skipWaiting. Workbox also accepts the
    // SKIP_WAITING message from open tabs as a fallback.
    skipWaiting: false,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
  });
  if (warnings.length) {
    console.warn("[pwa]", warnings.join("\n"));
  }
  assertNoStaleClientChunks(outDir);
  return { count, size, outDir };
}

/**
 * S20 invariant: every generated client chunk in the precache must be
 * referenced by the built index.html. An unreferenced chunk means a stale
 * build output (for example a browser-test bundle) survived into this deploy.
 */
export function assertNoStaleClientChunks(outDir) {
  const swSource = readFileSync(join(outDir, "sw.js"), "utf8");
  const html = readFileSync(join(outDir, "index.html"), "utf8");
  // Workbox emits relative URLs; older fixtures used root-relative URLs.
  const precached = [...swSource.matchAll(/url"?\s*:\s*"(\/?assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  if (precached.length === 0) {
    throw new Error("[pwa] no client chunks found in precache");
  }
  for (const url of precached) {
    const file = url.replace(/^\//, "");
    if (!html.includes(file)) {
      throw new Error(`[pwa] stale chunk in precache: ${url} is not referenced by index.html`);
    }
  }
  return precached;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildPwa().then((result) => {
    console.log(`[pwa] precached ${result.count} files (${result.size} bytes)`);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
