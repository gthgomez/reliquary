import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { worldDigestForBuild, assertReleaseArtifactDigest, elderhallArtifactDigest, reviewArtifactMode, selectElderhallWorld } from "./elderhall-release.mjs";

const legacy = { revision: 2 };
const approved = {
  revision: 5,
  approval: {
    evidence: "Delegated artwork and provenance acceptance record",
    candidateCommit: "a".repeat(40),
    manifestSha256: "a".repeat(64),
    worldSha256: "b".repeat(64),
    portraitsSha256: "c".repeat(64),
    artifactSha256: "d".repeat(64),
  },
};

test("production selects the reviewed release record independently of preview flags", () => {
  const env = { VERCEL_ENV: "production", RELIQUARY_ELDERHALL_CANDIDATE: "1" };
  assert.equal(selectElderhallWorld(legacy, env), 2);
  assert.equal(selectElderhallWorld(approved, env), 5);
});

test("an unapproved revision 5 production selection fails closed", () => {
  assert.throws(() => selectElderhallWorld({ revision: 5 }, { VERCEL_ENV: "production" }), /approval/);
  for (const key of ["candidateCommit", "portraitsSha256", "artifactSha256"]) {
    const approval = { ...approved.approval, [key]: undefined };
    assert.throws(() => selectElderhallWorld({ revision: 5, approval }, {}), /approval/, key);
  }
  const coerced = { ...approved.approval, artifactSha256: [approved.approval.artifactSha256] };
  assert.throws(() => selectElderhallWorld({ revision: 5, approval: coerced }, {}), /approval/);
});

test("revision 5 can be qualified outside production", () => {
  assert.equal(selectElderhallWorld(legacy, { VERCEL_ENV: "preview" }), 5);
  assert.equal(selectElderhallWorld(legacy, { RELIQUARY_ELDERHALL_CANDIDATE: "1" }), 5);
  assert.equal(selectElderhallWorld(legacy, {}), 2);
});

test("the accepted digest binds served bytes and ignores qualification source maps", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "reliquary-release-digest-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, "index.html"), "game shell");
  writeFileSync(join(directory, "sw.js"), "offline worker");
  const original = elderhallArtifactDigest(directory);
  writeFileSync(join(directory, "client.js.map"), "source metadata");
  assert.equal(elderhallArtifactDigest(directory), original);
  writeFileSync(join(directory, "sw.js"), "different offline worker");
  assert.notEqual(elderhallArtifactDigest(directory), original);
});

test("review builds qualify new bytes without authorizing their production release", () => {
  const pullRequest = { CI: "true", GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request" };
  const preview = { VERCEL: "1", VERCEL_ENV: "preview" };
  const accepted = "a".repeat(64);
  const changed = "b".repeat(64);
  for (const env of [preview, pullRequest]) {
    const mode = reviewArtifactMode(env);
    assert.ok(mode);
    assert.doesNotThrow(() => assertReleaseArtifactDigest(changed, accepted, mode));
    assert.equal(reviewArtifactMode({ ...env, VITE_RELIQUARY_BROWSER_TEST: "1" }), null);
  }
  for (const env of [
    {}, { ...preview, VERCEL_ENV: "production" },
    { ...pullRequest, VERCEL_ENV: "production" },
    { ...pullRequest, GITHUB_EVENT_NAME: "push" },
    { ...pullRequest, GITHUB_EVENT_NAME: "pull_request_target" },
    { ...pullRequest, VERCEL: "1" },
    { VERCEL_ENV: "custom" },
  ]) {
    assert.equal(reviewArtifactMode(env), null);
    assert.throws(() => assertReleaseArtifactDigest(changed, accepted, reviewArtifactMode(env)), /differs from the accepted build/);
    assert.doesNotThrow(() => assertReleaseArtifactDigest(accepted, accepted, reviewArtifactMode(env)));
  }
  assert.equal(reviewArtifactMode({}, true), "local");
  for (const env of [pullRequest, preview, { CI: "true" }, { VITE_RELIQUARY_BROWSER_TEST: "1" }, { VERCEL_ENV: "production" }]) {
    assert.throws(() => reviewArtifactMode(env, true), /local, probe-free/);
  }
});

test("only candidate and test builds select the separate painted world digest", () => {
  const { approval } = approved;
  const candidate = worldDigestForBuild(approval, {}, true);
  assert.notEqual(candidate, approval.worldSha256);
  for (const env of [{ VERCEL_ENV: "preview" }, { VITE_RELIQUARY_BROWSER_TEST: "1" },
    { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request" }]) {
    assert.equal(worldDigestForBuild(approval, env), candidate);
    assert.equal(worldDigestForBuild(approval, { ...env, VERCEL_ENV: "production" }), approval.worldSha256);
  }
  assert.equal(worldDigestForBuild(approval, {}), approval.worldSha256);
});

test("only main push CI can review an unapproved push artifact", () => {
  const push = { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" };
  const { approval } = approved;
  assert.equal(reviewArtifactMode(push), "main-ci");
  assert.equal(worldDigestForBuild(approval, push), worldDigestForBuild(approval, {}, true));
  assert.doesNotThrow(() => assertReleaseArtifactDigest("changed", approval.artifactSha256, reviewArtifactMode(push)));
  for (const overrides of [
    { GITHUB_REF: "refs/heads/production" },
    { GITHUB_REF: "refs/tags/main" },
    { GITHUB_REF: "refs/heads/main-dev" },
    { GITHUB_REF: undefined },
    { GITHUB_ACTIONS: undefined },
    { GITHUB_EVENT_NAME: "workflow_dispatch" },
    { VERCEL_ENV: "production" },
    { VERCEL_ENV: "custom" },
    { VERCEL: "1" },
    { VITE_RELIQUARY_BROWSER_TEST: "1" },
  ]) {
    const mode = reviewArtifactMode({ ...push, ...overrides });
    assert.equal(mode, null, JSON.stringify(overrides));
    assert.throws(() => assertReleaseArtifactDigest("changed", approval.artifactSha256, mode), /differs/);
  }
});
