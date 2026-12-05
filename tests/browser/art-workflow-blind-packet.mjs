/** Build independently randomized media packets from matched capture receipts. */
import assert from "node:assert/strict";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [main, armA, armB, output, count = "2"] = process.argv.slice(2);
assert.ok(main && armA && armB && output && /^[2-9]$/.test(count),
  "usage: node tests/browser/art-workflow-blind-packet.mjs <main-evidence> <arm-a-evidence> <arm-b-evidence> <new-private-directory> [reviewer-count]");

const captures = await Promise.all([main, armA, armB].map(async (directory) => ({
  directory,
  receipt: JSON.parse(await readFile(join(directory, "receipt.json"), "utf8")),
})));
assert.equal(new Set(captures.map(({ receipt }) => receipt.artifactSha256)).size, captures.length,
  "main and both arms need distinct runtime artifacts");
const [baseline] = captures;
const armMatrix = captures[1].receipt.samples.map(({ name }) => name);
const selected = new Set(armMatrix);
assert.ok(selected.size, "no matched scenes");
const includeMatched = (samples) => samples.filter(({ name }) => selected.has(name));
const baselineMatrix = includeMatched(baseline.receipt.samples);
const matchFields = ["heldOut", "fixtureSha256", "start", "end", "framing"];
const files = new Map();
for (const [role, { directory, receipt }] of captures.entries()) {
  assert.equal(receipt.status, "PASS", "each capture run must pass");
  assert.match(receipt.sourceCommit, /^[0-9a-f]{40}$/);
  assert.match(receipt.artifactSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(receipt.errors, []);
  assert.equal(receipt.browser, baseline.receipt.browser, "browser mismatch");
  assert.deepEqual(receipt.conditions, baseline.receipt.conditions, "capture settings mismatch");
  assert.equal(new Set(receipt.samples.map(({ name }) => name)).size, receipt.samples.length, "duplicate capture samples");
  const samples = role === 0 ? baselineMatrix : receipt.samples;
  assert.deepEqual(samples.map(({ name }) => name), armMatrix, "capture scene/viewport matrix mismatch");
  for (const [index, sample] of samples.entries()) {
    assert.deepEqual(sample.errors, []);
    assert.match(sample.name, /^[a-z0-9_]+-(portrait|landscape|desktop)$/);
    const match = baselineMatrix[index];
    for (const field of matchFields) {
      assert.deepEqual(sample[field], match[field], `${sample.name} differs in ${field}`);
    }
    const media = { still: "png", ...(sample.viewport === receipt.conditions.clipViewport ? { clip: "webm" } : {}) };
    for (const [type, extension] of Object.entries(media)) {
      const source = `${sample.name}.${extension}`;
      assert.equal(sample[type]?.file, source);
      const bytes = await readFile(join(directory, source));
      assert.equal(createHash("sha256").update(bytes).digest("hex"), sample[type].sha256, `changed capture: ${source}`);
      files.set(join(directory, source), bytes);
    }
  }
}

function shuffled(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

await mkdir(output, { mode: 0o700 });
const keys = [];
for (let reviewer = 1; reviewer <= Number(count); reviewer++) {
  const reviewerOutput = join(output, `reviewer-${reviewer}`);
  await mkdir(reviewerOutput, { mode: 0o700 });
  const permutations = shuffled(captures.map((capture, index) => ({ ...capture, role: ["main", "arm-a", "arm-b"][index] })));
  const groups = [];
  for (const { directory, receipt, role } of permutations) {
    const group = randomUUID().slice(0, 8);
    const groupPath = join(reviewerOutput, group);
    await mkdir(groupPath);
    keys.push({ reviewer, group, role, commit: receipt.sourceCommit, artifactSha256: receipt.artifactSha256 });
    const samples = [];
    for (const sample of includeMatched(receipt.samples)) {
      const entry = { scene: sample.scene, viewport: sample.viewport, still: `${group}/${sample.still.file}` };
      await writeFile(join(groupPath, sample.still.file), files.get(join(directory, sample.still.file)));
      if (sample.clip) {
        entry.clip = `${group}/${sample.clip.file}`;
        await writeFile(join(groupPath, sample.clip.file), files.get(join(directory, sample.clip.file)));
      }
      samples.push(entry);
    }
    groups.push({ group, samples });
  }
  await writeFile(join(reviewerOutput, "index.json"), `${JSON.stringify({ reviewer, groups }, null, 2)}\n`);
}
await writeFile(join(output, "private-key.json"), `${JSON.stringify(keys, null, 2)}\n`, { mode: 0o600 });
