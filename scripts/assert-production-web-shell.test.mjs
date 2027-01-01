import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { check as checkPoseClearance } from "./check-pose-clearance.mjs";
import { approvedElderhallDigests, assertElderhallArtifact, elderhallArtifactDigest } from "./elderhall-release.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function buildWithNoBrowser(browserTestFlag) {
  const browserDir = mkdtempSync(join(tmpdir(), "reliquary-no-browser-"));
  const staticDir = join(root, ".vercel/output/static");
  // These cases build both safe and intentionally unsafe artifacts. Do not let
  // their assets leak into the production artifact checked later in this file/CI.
  rmSync(staticDir, { recursive: true, force: true });
  try {
    return spawnSync(scripts["build:web"], {
      shell: true,
      cwd: root,
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        ...(!browserTestFlag && { VERCEL_ENV: "preview" }),
        PLAYWRIGHT_BROWSERS_PATH: browserDir,
        VITE_RELIQUARY_BROWSER_TEST: browserTestFlag,
      },
    });
  } finally {
    rmSync(browserDir, { recursive: true, force: true });
    rmSync(staticDir, { recursive: true, force: true });
  }
}

test("production web artifact builds when no Playwright browser is installed", () => {
  const result = buildWithNoBrowser("");
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test("deploy build still rejects a browser-test bundle", () => {
  const result = buildWithNoBrowser("1");
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /production bundle must not contain getEconomy/);
});

function bundlePath() {
  const html = readFileSync(join(root, ".vercel/output/static/index.html"), "utf8");
  const m = html.match(/\/assets\/(index-[^"']+\.js)/);
  assert.ok(m, "index.html missing bundle reference");
  return join(root, ".vercel/output/static/assets", m[1]);
}

function bundleText() {
  return readFileSync(bundlePath(), "utf8");
}

const PROD_FORBIDDEN = [
  "getEconomy",
  "setGold",
  "openShop",
  "seedForcedSwitch",
  "setBattlePhase",
  "primeSkillMenu",
  "study-timing.mjs",
  "Load V16",
  "Load V19",
  "Load Marks",
  'VITE_RELIQUARY_BROWSER_TEST":"1"',
];

test("production build:web excludes all browser-test probe identifiers", () => {
  const build = spawnSync(process.execPath, [join(root, "scripts/build-web.mjs")], {
    cwd: root,
    stdio: "inherit",
    timeout: 180_000,
    env: { ...process.env, VERCEL_ENV: "preview", VITE_RELIQUARY_BROWSER_TEST: "" },
  });
  assert.equal(build.status, 0);
  const assertRun = spawnSync(process.execPath, [join(root, "scripts/assert-production-web-shell.mjs")], {
    cwd: root,
    stdio: "inherit",
  });
  assert.equal(assertRun.status, 0);
  const runtime = spawnSync(process.execPath, [join(root, "scripts/assert-production-runtime.mjs")], {
    cwd: root,
    stdio: "inherit",
    timeout: 120_000,
  });
  assert.equal(runtime.status, 0);
  const text = bundleText();
  for (const needle of PROD_FORBIDDEN) {
    assert.equal(text.includes(needle), false, `production bundle contains ${needle}`);
  }
});

test("production rebuild discards the previous browser-test bundle and cache entry", () => {
  const build = spawnSync(process.execPath, [join(root, "scripts/build-web-test.mjs")], {
    cwd: root,
    stdio: "inherit",
    timeout: 180_000,
  });
  assert.equal(build.status, 0);
  const text = bundleText();
  assert.equal(text.includes("getEconomy"), true);
  assert.equal(text.includes("setGold"), true);
  assert.equal(text.includes("seedForcedSwitch"), true);
  assert.equal(text.includes("primeSkillMenu"), true);
  for (const marker of ["study-timing.mjs", "Load V16", "Load V19", "Load Marks"]) {
    assert.ok(text.includes(marker), "missing comparison hook " + marker);
  }
  const browserTestBundle = bundlePath();

  const production = spawnSync(process.execPath, [join(root, "scripts/build-web.mjs")], {
    cwd: root,
    stdio: "inherit",
    timeout: 180_000,
    env: { ...process.env, VERCEL_ENV: "preview", VITE_RELIQUARY_BROWSER_TEST: "" },
  });
  assert.equal(production.status, 0);
  assert.equal(existsSync(browserTestBundle), false, "previous browser-test bundle remains public");
  const serviceWorker = readFileSync(join(root, ".vercel/output/static/sw.js"), "utf8");
  assert.equal(serviceWorker.includes(basename(browserTestBundle)), false, "previous browser-test bundle remains precached");
});

test("production rebuild honors the release record and rejects incomplete Elderhall artifacts", async () => {
  const staticDir = join(root, ".vercel/output/static");
  const build = (env) => spawnSync(process.execPath, [join(root, "scripts/build-web.mjs")], {
    cwd: root, encoding: "utf8", timeout: 180_000,
    env: { ...process.env, VITE_RELIQUARY_BROWSER_TEST: "", ...env },
  });
  const candidate = build({ VERCEL_ENV: "preview", RELIQUARY_ELDERHALL_CANDIDATE: "1" });
  assert.equal(candidate.status, 0, `${candidate.stdout}\n${candidate.stderr}`);
  const before = bundlePath();
  const candidateDigest = elderhallArtifactDigest(staticDir);
  const candidateMap = JSON.parse(readFileSync(`${before}.map`, "utf8"));
  assert.ok(candidateMap.sources.some((name) => name.endsWith("/maps/elderhall-candidate.ts")), "candidate build contains its map implementation");
  assert.ok(existsSync(join(staticDir, "game/elderhall/assets/elderhall.well-reference.png")), "candidate contains review artwork");

  const sourcePack = join(root, "assets/elderhall-candidate");
  const bundle = readFileSync(before, "utf8");
  const changedGeometry = bundle.replace(/("gate-reference":\{dimensions:\[)160,112/, (_, prefix) => `${prefix}160,99`);
  assert.notEqual(changedGeometry, bundle, "test could not locate minified Elderhall geometry");
  writeFileSync(before, changedGeometry);
  assert.throws(() => assertElderhallArtifact(staticDir, 5, sourcePack), /geometry differs/);
  writeFileSync(before, bundle);
  const asset = join(staticDir, "game/elderhall/assets/elderhall.well-reference.png");
  const bytes = readFileSync(asset);
  rmSync(asset);
  assert.throws(() => assertElderhallArtifact(staticDir, 5, sourcePack), /elderhall.well-reference.png/);
  writeFileSync(asset, bytes);

  const workerPath = join(staticDir, "sw.js");
  const worker = readFileSync(workerPath, "utf8");
  writeFileSync(workerPath, worker.replace("game/elderhall/assets/elderhall.well-reference.png", "unexpected.png"));
  assert.throws(() => assertElderhallArtifact(staticDir, 5, sourcePack), /precache is missing/);
  writeFileSync(workerPath, worker);
  assert.throws(() => assertElderhallArtifact(staticDir, 2, sourcePack), /Unexpected Elderhall implementation/);

  const sha = "a".repeat(40);
  const main = { VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", VERCEL_GIT_COMMIT_SHA: sha };
  for (const ref of ["", "production", "release/next", "main-dev"]) {
    const blocked = build({ ...main, VERCEL_GIT_COMMIT_REF: ref });
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /require the main branch/);
  }
  for (const invalid of ["", "abcdef", "z".repeat(40)]) {
    const blocked = build({ ...main, VERCEL_GIT_COMMIT_SHA: invalid });
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /require a Git commit SHA/);
  }
  const probes = build({ ...main, VITE_RELIQUARY_BROWSER_TEST: "1" });
  assert.equal(probes.status, 1);
  assert.match(probes.stderr, /cannot enable browser-test controls/);
  const production = build({ ...main, RELIQUARY_ELDERHALL_CANDIDATE: "1" });
  const release = JSON.parse(readFileSync(join(root, "scripts/elderhall-release.json"), "utf8"));
  if (release.revision === 5 && (await approvedElderhallDigests(sourcePack)).worldSha256 !== release.approval.worldSha256) {
    // Geometry is verified before Vite can even emit an unapproved runtime.
    assert.equal(production.status, 1);
    assert.match(production.stderr, /Elderhall or Binding Grove differs from the pinned world/);
    assert.ok(production.stderr.includes(release.approval.worldSha256));
    return;
  }
  // A public development build can have verified geometry but pending release rights.
  try {
    checkPoseClearance(root, "production");
  } catch (error) {
    assert.match(error.message, /^Missing clearance for /);
    assert.equal(production.status, 1);
    assert.ok(production.stderr.includes(error.message), production.stderr);
    return;
  }
  assert.equal(production.status, 0, `${production.stdout}\n${production.stderr}`);
  if (release.revision === 5) {
    assert.equal(elderhallArtifactDigest(staticDir), candidateDigest);
    assert.ok(production.stdout.includes(`main ${sha} artifact sha256 ${candidateDigest}`));
  }
  const after = bundlePath();
  assertElderhallArtifact(staticDir, release.revision, sourcePack);
  if (before !== after) assert.equal(existsSync(before), false, "old candidate bundle was removed");
});
