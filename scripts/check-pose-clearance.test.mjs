import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { check, decisions, history } from "./check-pose-clearance.mjs";

const hash = (s) => createHash("sha256").update(s).digest("hex");
const sample = JSON.parse(
  readFileSync(new URL("../tests/fixtures/ages-clearance-v1.json", import.meta.url)),
);
test("AGES cross-repository fixture preserves independent scopes and revocation", () => {
  const allows = decisions(sample, "test-project");
  for (const d of sample.decisions)
    for (const scope of ["public-repository", "production", "commercial"]) {
      assert.equal(
        allows(d.asset, d.package, d.sha256, scope),
        scope === (d.asset === "alpha" ? "public-repository" : "commercial"),
      );
    }
  assert.throws(() => decisions(sample, "reliquary"));
});
const pkg = hash("package");
const row = { ...sample.decisions[1], asset: "rowan", package: pkg, sha256: hash("pose") };
const prod = { ...row, scope: "production" };
const ledger = {
  catalog: hash("catalog"),
  files: { rowan: { package: pkg, bytes: 4, sha256: row.sha256, status: "PREVIEW_ONLY" } },
};
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "clearance-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, value) => {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, value);
  };
  const register = (...rows) =>
    put(
      "assets/living-world/pose-clearance.json",
      JSON.stringify({ ...sample, project: "reliquary", decisions: rows }),
    );
  assert.equal(check(root, "production"), 0);
  put("public/game/poses/rowan.webp", "pose");
  put("src/game/render/pose-art.generated.ts", "catalog");
  put("assets/living-world/pose-digests.json", JSON.stringify(ledger));
  register(row, prod);
  return { root, register, put };
}
test("production requires both grants and checks emitted bytes", (t) => {
  const { root, put, register } = setup(t);
  assert.equal(check(root, "production"), 1);
  assert.throws(() => check(root, "commercial"));
  assert.throws(() => check(root, "production", true));
  put(".vercel/output/static/game/poses/rowan.webp", "pose");
  assert.equal(check(root, "production", true), 1);
  put(".vercel/output/static/game/poses/rowan.webp", "oops");
  assert.throws(() => check(root, "production", true), /Changed pose/);
  register(row);
  assert.equal(check(root, "public-repository"), 1);
  assert.throws(() => check(root, "production"), /Missing clearance/);
  register(prod);
  assert.throws(() => check(root, "production"), /public-repository/);
});
test("a revoked or mismatched decision never grants clearance", (t) => {
  const { root, register } = setup(t);
  register(row, prod, { ...prod, at: "2026-03-01T00:00:00Z", decision: "revoked" });
  assert.throws(() => check(root, "production"), /Missing clearance/);
  for (const change of [
    { asset: "other" },
    { package: hash("new") },
    { sha256: hash("new") },
    { scope: "commercial" },
    { at: "2026-02-30T00:00:00Z" },
    { reviewer: "" },
    { evidence: "" },
    { extra: true },
  ]) {
    register(row, { ...prod, ...change });
    assert.throws(() => check(root, "production"));
  }
  register(row, prod, prod);
  assert.throws(() => check(root, "production"), /Unordered/);
});
test("inventory, catalog and source integrity", (t) => {
  const { root, put } = setup(t);
  const pose = "public/game/poses/rowan.webp";
  put(pose, "oops");
  assert.throws(() => check(root, "production"), /Changed pose/);
  rmSync(join(root, pose));
  assert.throws(() => check(root, "production"), /inventory/);
  put(pose, "pose");
  put("public/game/poses/extra.webp", "pose");
  assert.throws(() => check(root, "production"), /inventory/);
  rmSync(join(root, "public/game/poses/extra.webp"));
  put("src/game/render/pose-art.generated.ts", "other");
  assert.throws(() => check(root, "production"), /catalog/);
});
test("duplicate keys fail closed", (t) => {
  const { root, put } = setup(t);
  put(
    "assets/living-world/pose-clearance.json",
    '{"project":"a","project":"reliquary","schema":"ages.clearance.v1","decisions":[]}',
  );
  assert.throws(() => check(root, "public-repository"), /Duplicate/);
});
test("history preserves revocations and prohibits self-approval at bootstrap", (t) => {
  const current = setup(t);
  const base = setup(t);
  history(current.root, base.root);
  const revoked = { ...prod, at: "2026-03-01T00:00:00Z", decision: "revoked" };
  current.register(row, prod, revoked);
  history(current.root, base.root);
  base.register(row, prod, revoked);
  current.register(row, prod);
  assert.throws(() => history(current.root, base.root), /Changed clearance history/);
  rmSync(join(base.root, "assets/living-world/pose-clearance.json"));
  base.put("package.json", "{}");
  assert.throws(() => history(current.root, base.root), /Bootstrap/);
  current.register();
  history(current.root, base.root);
});
test("legacy targets admit the reviewed public history and preserve its prefix", (t) => {
  const { root } = setup(t);
  rmSync(join(root, "assets/living-world/pose-clearance.json"));
  const repo = new URL("../", import.meta.url);
  const real = fileURLToPath(repo);
  writeFileSync(join(root, "package.json"), "{}");
  history(real, root);
});
