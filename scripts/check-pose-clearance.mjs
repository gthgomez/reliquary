import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const digest = (data) => createHash("sha256").update(data).digest("hex");
const hex = /^[0-9a-f]{64}$/;
const id = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const scopes = ["public-repository", "production", "commercial"];
const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
function bytes(path) {
  assert(stat(path)?.isFile(), "Expected regular file: " + path);
  return readFileSync(path);
}
function read(path) {
  const raw = new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(bytes(path));
  // Every object member has exactly one string token followed by a colon.
  // JSON.parse silently drops duplicate members (even escaped spellings).
  let count = 0;
  const data = JSON.parse(raw, (_, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) count += Object.keys(v).length;
    return v;
  });
  const members = raw.match(/"(?:[^"\\]|\\.)*"\s*:?/g)?.filter((s) => s.endsWith(":")).length ?? 0;
  assert.equal(count, members, "Duplicate JSON member");
  return data;
}
function fields(obj, names) {
  assert(obj && typeof obj === "object" && !Array.isArray(obj));
  assert.deepEqual(Object.keys(obj).sort(), names.split(" ").sort(), "Unexpected clearance fields");
}
const key = (asset, pkg, sha, scope) => [asset, pkg, sha, scope].join(":");

export function decisions(record, project) {
  fields(record, "schema project decisions");
  assert.equal(record.schema, "ages.clearance.v1");
  assert.equal(record.project, project);
  assert.match(project, id);
  assert(Array.isArray(record.decisions));
  const latest = new Map();
  for (const d of record.decisions) {
    fields(d, "asset package sha256 scope decision reviewer evidence at");
    for (const name of [d.asset, d.reviewer]) assert.match(name, id);
    for (const hash of [d.package, d.sha256, d.evidence]) assert.match(hash, hex);
    assert(scopes.includes(d.scope) && ["approved", "revoked"].includes(d.decision));
    assert.match(d.at, /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    assert.equal(new Date(d.at).toISOString(), d.at.replace("Z", ".000Z"));
    const k = key(d.asset, d.package, d.sha256, d.scope);
    assert(!latest.has(k) || latest.get(k).at < d.at, "Unordered decision history");
    latest.set(k, d);
  }
  return (asset, pkg, sha, scope) =>
    latest.get(key(asset, pkg, sha, scope))?.decision === "approved";
}

export function check(root, scope, built = false) {
  assert(scopes.includes(scope), "Required scope: " + scopes.join(", "));
  const records = join(root, "assets/living-world");
  const ledger = join(records, "pose-digests.json");
  const catalog = join(root, "src/game/render/pose-art.generated.ts");
  const dir = join(root, built ? ".vercel/output/static" : "public", "game/poses");
  if (!stat(ledger) && !stat(dir) && !stat(catalog)) return 0;
  assert(stat(dir)?.isDirectory(), "Missing pose directory");
  const data = read(ledger);
  assert.equal(digest(bytes(catalog)), data.catalog, "Pose catalog changed");
  const files = data.files;
  assert(files && typeof files === "object" && !Array.isArray(files));
  const names = Object.keys(files);
  assert(names.length > 0, "Empty pose inventory");
  assert.deepEqual(
    readdirSync(dir).sort(),
    names.map((n) => n + ".webp").sort(),
    "Pose inventory mismatch",
  );
  const approved = decisions(read(join(records, "pose-clearance.json")), "reliquary");
  const missing = [];
  const required = scopes.slice(0, scopes.indexOf(scope) + 1);
  for (const name of names) {
    assert.match(name, id);
    const item = files[name];
    assert.match(item.package, hex);
    assert.equal(item.status, "PREVIEW_ONLY", "Preserve original AGES receipt");
    const actual = bytes(join(dir, name + ".webp"));
    assert.equal(actual.length, item.bytes);
    assert.equal(digest(actual), item.sha256, "Changed pose: " + name);
    const absent = required.filter((s) => !approved(name, item.package, item.sha256, s));
    if (absent.length) missing.push(name + " (" + absent.join(", ") + ")");
  }
  if (missing.length)
    throw new Error("Missing clearance for " + missing.length + " sheets: " + missing.join("; "));
  return names.length;
}

export function history(root, base) {
  const path = "assets/living-world/pose-clearance.json";
  assert(stat(base)?.isDirectory(), "Trusted base checkout missing");
  const current = read(join(root, path));
  decisions(current, "reliquary");
  if (!stat(join(base, path))) {
    assert(stat(join(base, "package.json"))?.isFile(), "Invalid baseline");
    // Both original target branches predate the registry. Pin the owner-reviewed
    // public-only prefix on first adoption. Later releases can append decisions.
    if (current.decisions.length) {
      assert.equal(
        digest(JSON.stringify(current.decisions.slice(0, 21))),
        "4b03f5fe2475044064dd9b933b1702dbfc12d0be74a76577a7b34808e46e4475",
        "Bootstrap requires the reviewed initial decisions",
      );
    }
    return;
  }
  const prior = read(join(base, path));
  decisions(prior, "reliquary");
  assert.deepEqual(
    current.decisions.slice(0, prior.decisions.length),
    prior.decisions,
    "Changed clearance history",
  );
}
assert.equal(typeof import.meta.main, "boolean", "Use the pinned Node runtime");
if (import.meta.main) {
  const [scope, flag, ...extra] = process.argv.slice(2);
  const root = fileURLToPath(new URL("../", import.meta.url));
  assert(!extra.length);
  if (scope === "--history") {
    assert(flag);
    history(root, flag);
  } else {
    assert(flag === undefined || flag === "--built");
    console.log(check(root, scope, flag === "--built"), "pose sheets cleared for", scope);
  }
}
