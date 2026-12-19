import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseAst } from "vite";
import { CANDIDATE_IDS, validateElderhallPack } from "./elderhall-pack.mjs";
import { validateElderhallPortraits } from "./elderhall-portraits.mjs";

export function selectElderhallWorld(release, env) {
  assert.ok([2, 5].includes(release.revision), "Unsupported Elderhall release revision");
  if (release.revision === 5) {
    const { evidence, candidateCommit, manifestSha256, worldSha256, portraitsSha256, artifactSha256 } = release.approval ?? {};
    assert.ok(typeof evidence === "string" && evidence.trim() &&
      typeof candidateCommit === "string" && /^[a-f0-9]{40}$/.test(candidateCommit) &&
      [manifestSha256, worldSha256, portraitsSha256, artifactSha256].every((hash) =>
        typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash)),
    "Elderhall revision 5 requires recorded visual and provenance approval for the candidate commit, world, art and artifact");
    return 5;
  }
  const candidate = env.VERCEL_ENV !== "production" &&
    (env.VERCEL_ENV === "preview" || env.RELIQUARY_ELDERHALL_CANDIDATE === "1");
  return candidate ? 5 : 2;
}

/** Review artifacts are not approved production releases. Production and
 * unknown hosted environments fail closed even with inherited PR flags. */
export function reviewArtifactMode(env, localCandidate = false) {
  const probes = env.VITE_RELIQUARY_BROWSER_TEST === "1";
  if (localCandidate) {
    if (env.VERCEL_ENV || env.VERCEL || env.CI || env.GITHUB_ACTIONS || probes) {
      throw new Error("Local candidate packaging requires a local, probe-free build.");
    }
    return "local";
  }
  if (env.VERCEL_ENV) {
    return env.VERCEL_ENV === "preview" && !probes ? "vercel-preview" : null;
  }
  if (env.VERCEL) return null;
  if (env.GITHUB_ACTIONS === "true" && !probes) {
    if (env.GITHUB_EVENT_NAME === "pull_request") return "pull-request";
    if (env.GITHUB_EVENT_NAME === "push" && env.GITHUB_REF === "refs/heads/main") return "main-ci";
  }
  return null;
}

export function assertReleaseArtifactDigest(actual, accepted, mode) {
  if (mode === "local" || mode === "vercel-preview" || mode === "pull-request" || mode === "main-ci") return;
  if (actual !== accepted) {
    throw new Error(`Elderhall runtime artifact differs from the accepted build (${actual})`);
  }
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

function propertyKey(node) {
  return node?.type === "Identifier" ? node.name : node?.value;
}

function literalGeometry(node) {
  if (node?.type === "Literal") return node.value;
  if (node?.type === "ArrayExpression") return node.elements.map(literalGeometry);
  if (node?.type === "UnaryExpression" && node.operator === "-") return -literalGeometry(node.argument);
  assert.equal(node?.type, "ObjectExpression", "Expected a geometry data literal in the bundle");
  return Object.fromEntries(node.properties.map((property) => {
    assert.ok(property.type === "Property" && !property.computed && !property.method);
    return [propertyKey(property.key), literalGeometry(property.value)];
  }));
}

function assertBundledWorldRevision(program, revision) {
  const declarations = program.body.flatMap((node) => node.type === "VariableDeclaration" ? node.declarations : []);
  const classes = [...program.body, ...declarations.map(({ init }) => init)].filter(
    (node) => node?.type === "ClassExpression" || node?.type === "ClassDeclaration",
  );
  const save = classes.flatMap((node) => node.body.body).find(
    (method) => method.type === "MethodDefinition" && propertyKey(method.key) === "currentSave",
  );
  const record = save?.value.body.body.find((statement) => statement.type === "ReturnStatement")?.argument;
  assert.equal(record?.type, "ObjectExpression", "Bundled save record is missing");
  const value = record.properties.find(({ key }) => propertyKey(key) === "worldRevision")?.value;
  const binding = value?.type === "Identifier" ? declarations.find(({ id }) => id.name === value.name)?.init : value;
  assert.equal(binding?.value, revision, "Bundled Elderhall save revision mismatch");
}

function assertBundledGeometry(program, expected) {
  // Locate the metadata lookup by its missing-ID guard, then check the
  // data feeding the returned binding. Compiler-selected names are immaterial.
  const helper = program.body.find((node) => node.type === "FunctionDeclaration" && node.body.body.some((statement) => {
    if (statement.type !== "IfStatement" || statement.consequent.type !== "ThrowStatement") return false;
    const message = statement.consequent.argument.arguments?.[0];
    const prefix = message?.value ?? message?.quasis?.[0]?.value.cooked ?? message?.left?.value;
    return typeof prefix === "string" && prefix.startsWith("Missing Elderhall candidate metadata:");
  }));
  const statements = helper?.body.body ?? [];
  const returned = statements.find((statement) => statement.type === "ReturnStatement")?.argument;
  const lookup = statements.flatMap((statement) => statement.type === "VariableDeclaration" ? statement.declarations : [])
    .find(({ id }) => returned?.type === "Identifier" && returned.name === id.name)?.init;
  assert.ok(lookup?.type === "MemberExpression" && lookup.computed &&
    lookup.property.name === helper?.params[0]?.name, "Missing bundled Elderhall geometry lookup");
  assert.deepEqual(literalGeometry(lookup.object), expected, "Bundled Elderhall visual geometry differs from the pack");
}

/** Bind the exact served bytes, including the shell, service worker and images. */
export function elderhallArtifactDigest(staticDir) {
  const files = readdirSync(staticDir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && !file.name.endsWith(".map"))
    .map((file) => join(file.parentPath, file.name));
  return sha256(JSON.stringify(files.map((file) => [
    relative(staticDir, file).replaceAll("\\", "/"), sha256(readFileSync(file)),
  ]).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)));
}

export function elderhallVisualGeometry(manifest) {
  const ids = new Set(["well-reference", "tree-reference", "cottage-reference",
    "guild-reference", "shop-reference", "gate-reference", "bench", "inn"]);
  const entries = manifest.assets.map(({ id, dimensions, anchor, render_size_tiles }) =>
    [id.slice("elderhall.".length), { dimensions, anchor, render_size_tiles }]);
  return Object.fromEntries(entries.filter(([id]) => ids.has(id)));
}

export async function approvedElderhallDigests(sourcePack) {
  const manifest = readFileSync(join(sourcePack, "manifest.json"));
  const geometry = elderhallVisualGeometry(validateElderhallPack(sourcePack));
  const { elderhallBase, MAPS } = await import("../src/game/maps/registry.ts");
  const { makeElderhallCandidate, makeElderhallCandidateInterior } = await import("../src/game/maps/elderhall-candidate.ts");
  const { elderhallCandidateObject } = await import("../src/game/render/elderhall-visual.ts");
  const { isOccupied } = await import("../src/game/world/movement.ts");
  const { withPaintedFootprints } = await import("../src/game/world/painted-footprints.ts");
  const interiors = ["home", "guild_in", "shop_in", "inn_in"].map((id) => makeElderhallCandidateInterior(MAPS[id]));
  const worlds = [makeElderhallCandidate(elderhallBase, geometry), withPaintedFootprints(MAPS.grove), ...interiors].map((world) => ({
    world,
    visuals: world.objects.map((object) => elderhallCandidateObject(world.id, object, true, geometry)),
    collision: world.ground.map((row, y) => [...row].map((_, x) => isOccupied(world, {}, x, y))),
  }));
  const portraits = validateElderhallPortraits(join(dirname(sourcePack), "elderhall-portraits"), join(sourcePack, "../.."));
  return { manifestSha256: sha256(manifest), worldSha256: sha256(JSON.stringify(worlds)), portraitsSha256: portraits.sha256 };
}

// Keep the production approval record unchanged. Review builds still verify
// exact world geometry, art and portraits, including the new solid cells.
export function worldDigestForBuild(approval, env, localCandidate = false) {
  const review = reviewArtifactMode(env, localCandidate);
  const test = !env.VERCEL_ENV && !env.VERCEL && env.VITE_RELIQUARY_BROWSER_TEST === "1";
  return review || test
    ? "4be361fe08505fe28fa31b1edc9574b609307e3551e2aa62ff9a03a5b4e95d0c"
    : approval.worldSha256;
}

export async function assertApprovedElderhall(sourcePack, approval, expectedWorld = approval.worldSha256) {
  const digests = await approvedElderhallDigests(sourcePack);
  assert.equal(digests.manifestSha256, approval.manifestSha256, "Elderhall manifest differs from the approved pack");
  assert.equal(digests.worldSha256, expectedWorld, "Elderhall or Binding Grove differs from the pinned world");
  assert.equal(digests.portraitsSha256, approval.portraitsSha256, "Elderhall dialogue portraits differ from the approved art");
}

export function assertElderhallArtifact(staticDir, revision, sourcePack) {
  const shell = readFileSync(join(staticDir, "index.html"), "utf8");
  const entry = shell.match(/\/assets\/(index-[^"']+\.js)/)?.[1];
  assert.ok(entry, "Elderhall artifact has no game entry");
  const bundle = readFileSync(join(staticDir, "assets", entry), "utf8");
  const sourceMap = JSON.parse(readFileSync(join(staticDir, "assets", entry + ".map"), "utf8"));
  const candidate = revision === 5;
  for (const path of ["maps/elderhall-candidate", "render/elderhall-visual"]) {
    const hasSource = (suffix) => sourceMap.sources.some((source) => source.endsWith(`/${path}${suffix}.ts`));
    assert.equal(hasSource(""), candidate, `Unexpected Elderhall implementation: ${path}`);
    assert.equal(hasSource(".stub"), !candidate, `Unexpected Elderhall stub: ${path}`);
  }
  const projectRoot = join(dirname(sourcePack), "..");
  const variant = candidate ? "" : ".stub";
  for (const file of [
    "maps/registry.ts", "maps/helpers.ts", `maps/elderhall-candidate${variant}.ts`,
    `render/elderhall-visual${variant}.ts`, "world/movement.ts", "world/object-state.ts", "world/tiles.ts", "save.ts",
  ]) {
    const source = sourceMap.sources.findIndex((path) => path.endsWith(`/src/game/${file}`));
    assert.ok(sourceMap.sourcesContent[source]?.replace(/\r\n/g, "\n") ===
      readFileSync(join(projectRoot, "src/game", file), "utf8").replace(/\r\n/g, "\n"),
      `The emitted Elderhall artifact does not match its qualified source: ${file}`);
  }
  const program = parseAst(bundle);
  assertBundledWorldRevision(program, revision);

  const pack = join(staticDir, "game/elderhall");
  const worker = readFileSync(join(staticDir, "sw.js"), "utf8");
  if (!candidate) {
    assert.equal(existsSync(pack), false, "Unapproved Elderhall pack in revision 2 artifact");
    assert.equal(worker.includes("game/elderhall/"), false, "Unapproved Elderhall pack in offline cache");
    return;
  }

  const manifest = validateElderhallPack(pack);
  const source = JSON.parse(readFileSync(join(sourcePack, "manifest.json"), "utf8"));
  // Verify the emitted literal too: a correct source map alone cannot prove
  // that Vite injected the approved replacement geometry into the JS bundle.
  assertBundledGeometry(program, elderhallVisualGeometry(source));
  const selected = source.assets.filter((asset) => CANDIDATE_IDS.includes(asset.id.slice("elderhall.".length)));
  assert.deepEqual(manifest, { ...source, assets: selected }, "Bundled Elderhall manifest differs from the selected pack");
  const urls = new Set([...worker.matchAll(/url"?\s*:\s*"\/?([^"]+)"/g)].map((match) => match[1]));
  for (const file of ["manifest.json", ...manifest.assets.map((asset) => asset.file)]) {
    assert.ok(urls.has(`game/elderhall/${file}`), `Elderhall precache is missing ${file}`);
  }
  const portraits = validateElderhallPortraits(join(pack, "portraits"));
  const sourcePortraits = validateElderhallPortraits(join(dirname(sourcePack), "elderhall-portraits"), projectRoot);
  assert.equal(portraits.sha256, sourcePortraits.sha256, "Bundled Elderhall portraits differ from the source pack");
  for (const file of ["manifest.json", ...portraits.manifest.assets.map((asset) => asset.file)]) {
    assert.ok(urls.has(`game/elderhall/portraits/${file}`), `Elderhall portrait precache is missing ${file}`);
  }
}
