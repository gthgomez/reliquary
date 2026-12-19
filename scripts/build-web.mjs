import { copyFileSync, mkdirSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { copyElderhallCandidate } from "./elderhall-pack.mjs";
import { copyElderhallPortraits } from "./elderhall-portraits.mjs";
import { worldDigestForBuild, assertApprovedElderhall, assertElderhallArtifact, assertReleaseArtifactDigest, elderhallArtifactDigest, reviewArtifactMode, selectElderhallWorld } from "./elderhall-release.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const release = JSON.parse(readFileSync(join(root, "scripts/elderhall-release.json"), "utf8"));
const worldRevision = selectElderhallWorld(release, process.env);
const candidateBuild = worldRevision === 5;
const sourcePack = join(root, "assets/elderhall-candidate");
const localCandidate = process.argv.includes("--candidate");
const reviewMode = reviewArtifactMode(process.env, localCandidate);
if ((process.env.VERCEL_ENV || process.env.VERCEL) && process.env.VITE_RELIQUARY_BROWSER_TEST === "1") {
  throw new Error("Vercel deployments cannot enable browser-test controls");
}
const production = process.env.VERCEL_ENV === "production";
if (production && process.env.VERCEL_GIT_COMMIT_REF !== "main") {
  throw new Error("Vercel production builds require the main branch");
}
if (production && !/^[0-9a-f]{40}$/.test(process.env.VERCEL_GIT_COMMIT_SHA ?? "")) {
  throw new Error("Vercel production builds require a Git commit SHA");
}
if (release.revision === 5) {
  await assertApprovedElderhall(sourcePack, release.approval, worldDigestForBuild(release.approval, process.env, localCandidate));
}

function run(cmd, args, env = {}) {
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, VITE_RELIQUARY_PUBLIC: "1", VITE_ELDERHALL_CANDIDATE: candidateBuild ? "1" : "0", ...env },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const releaseBuild = !reviewMode && process.env.VITE_RELIQUARY_BROWSER_TEST !== "1";
if (releaseBuild) {
  run(process.execPath, [join(root, "scripts/check-pose-clearance.mjs"), "production"]);
}
run(process.execPath, [join(root, "scripts/generate-reliquary-icons.mjs")]);
// Release creature art is authored, hashed, and immutable; fail before any
// sprite processing if provenance or runtime bytes drifted.
run(process.execPath, [join(root, "scripts/verify-creature-art.mjs")]);
run(process.execPath, [join(root, "scripts/tint-new-sprites.mjs")]);

const staticDir = join(root, ".vercel/output/static");
mkdirSync(staticDir, { recursive: true });

/**
 * Scoped cleanup of GENERATED client outputs (S20). The vite outDir sits
 * outside the project root, so vite never empties it: without this, chunks
 * from an earlier browser-test build survive into the production precache.
 * Only known generated names are removed; unrelated static files are kept.
 */
for (const generated of ["assets", "index.html", "public-game.html", "sw.js", "reliquary-offline.js"]) {
  rmSync(join(staticDir, generated), { recursive: true, force: true });
}
for (const entry of readdirSync(staticDir)) {
  if (/^(workbox-|reliquary-offline-).*\.js$/.test(entry) && statSync(join(staticDir, entry)).isFile()) {
    rmSync(join(staticDir, entry), { force: true });
  }
}

copyFileSync(join(root, "public/manifest.webmanifest"), join(staticDir, "manifest.webmanifest"));

const viteCli = join(root, "node_modules", "vite", "bin", "vite.js");

run(process.execPath, [
  join(root, "scripts/with-app-env.mjs"),
  process.execPath,
  viteCli,
  "build",
  "--config",
  "vite.public-game.config.ts",
]);

const gameShell = join(staticDir, "public-game.html");
const indexShell = join(staticDir, "index.html");
if (!existsSync(gameShell)) {
  console.error("[build:web] public-game.html missing after client build");
  process.exit(1);
}
copyFileSync(gameShell, indexShell);

// Source backgrounds remain in the repository for repeatable encodes.
// The original, unused panel and superseded JPEGs are not in the runtime pack.
for (const name of ["title", "bg_grass", "bg_forest", "bg_cave", "bg_marsh", "bg_keep"]) {
  rmSync(join(staticDir, "game/bg", `${name}.jpg`), { force: true });
}
rmSync(join(staticDir, "game/ui/panel.png"), { force: true });

if (candidateBuild) {
  copyElderhallCandidate(sourcePack, join(staticDir, "game/elderhall"));
  copyElderhallPortraits(join(root, "assets/elderhall-portraits"), join(staticDir, "game/elderhall/portraits"), root);
  console.log(`[elderhall] revision 5 assets included (${releaseBuild && release.revision === 5 ? "release candidate" : "qualification"})`);
}

run(process.execPath, [join(root, "scripts/build-pwa.mjs")]);

if (!existsSync(indexShell)) {
  console.error("[build:web] index.html shell missing");
  process.exit(1);
}

assertElderhallArtifact(staticDir, worldRevision, sourcePack);
if (releaseBuild) {
  run(process.execPath, [join(root, "scripts/check-pose-clearance.mjs"), "production", "--built"]);
}
if (release.revision === 5 && process.env.VITE_RELIQUARY_BROWSER_TEST !== "1") {
  const actual = elderhallArtifactDigest(staticDir);
  // Main authorizes the new runtime. Standalone releases still need the recorded digest.
  if (production) {
    console.log(`[build:web] main ${process.env.VERCEL_GIT_COMMIT_SHA} artifact sha256 ${actual}`);
  } else {
    assertReleaseArtifactDigest(actual, release.approval.artifactSha256, reviewMode);
  }
  if (reviewMode) console.log(`[build:web] ${reviewMode} review artifact sha256 ${actual} (not production approval)`);
}
console.log(`[build:web] complete (Elderhall revision ${worldRevision})`);
