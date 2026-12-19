/** Build independently randomized media packets from matched capture receipts. */
import assert from "node:assert/strict";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, lstat } from "node:fs/promises";
import { join, resolve } from "node:path";

// Based on #101. Allow paired reviews as well as the original three-way study.
const [output, ...args] = process.argv.slice(2);
const options = args.filter((a) => a.startsWith("--reviewers="));
const inputs = args.filter((a) => !a.startsWith("--reviewers="));
const count = options[0]?.slice(12) ?? "2";
assert(
  output &&
    inputs.length >= 2 &&
    inputs.length <= 3 &&
    options.length <= 1 &&
    /^[1-9]$/.test(count),
  "usage: node tests/browser/art-workflow-blind-packet.mjs <new-private-output> <baseline> <candidate> [candidate2] [--reviewers=N]",
);
const captures = await Promise.all(
  inputs.map(async (directory) => ({
    directory,
    receipt: JSON.parse(await readFile(join(directory, "receipt.json"), "utf8")),
  })),
);
assert.equal(
  new Set(captures.map(({ receipt }) => receipt.artifactSha256)).size,
  captures.length,
  "review inputs need distinct runtime artifacts",
);
const [baseline] = captures;
const armMatrix = baseline.receipt.samples.map(({ name }) => name);
assert.ok(armMatrix.length, "no matched scenes");
const baselineMatrix = baseline.receipt.samples;
const matchFields = ["heldOut", "fixtureSha256", "start", "end", "framing"];
const files = new Map();
for (const { directory, receipt } of captures) {
  assert.equal(receipt.status, "PASS", "each capture run must pass");
  assert.match(receipt.sourceCommit, /^[0-9a-f]{40}$/);
  assert.match(receipt.artifactSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(receipt.errors, []);
  assert.equal(receipt.browser, baseline.receipt.browser, "browser mismatch");
  assert.deepEqual(receipt.conditions, baseline.receipt.conditions, "capture settings mismatch");
  assert.equal(
    new Set(receipt.samples.map(({ name }) => name)).size,
    receipt.samples.length,
    "duplicate capture samples",
  );
  const samples = receipt.samples;
  assert.ok(receipt.browser && receipt.conditions);
  assert(Array.isArray(receipt.scenarios) && receipt.scenarios.length, "Missing capture plan");
  const scenes = receipt.scenarios.map((s) => s.id);
  const views = [...new Set(samples.map((s) => s.viewport))];
  assert.deepEqual(
    samples.map((s) => s.name),
    views.flatMap((view) => scenes.map((id) => id + "-" + view)),
    "Partial scene matrix",
  );
  assert.deepEqual(receipt.scenarios, baseline.receipt.scenarios, "scenario mismatch");
  assert.deepEqual(
    samples.map(({ name }) => name),
    armMatrix,
    "capture scene/viewport matrix mismatch",
  );
  for (const [index, sample] of samples.entries()) {
    assert.deepEqual(sample.errors, []);
    assert.match(sample.name, /^[a-z0-9_]+-(portrait|landscape|desktop)$/);
    assert.match(sample.scene, /^[a-z0-9_]+$/);
    assert(["portrait", "landscape", "desktop"].includes(sample.viewport));
    assert.equal(sample.name, sample.scene + "-" + sample.viewport);
    assert.equal(typeof sample.heldOut, "boolean");
    assert.match(sample.fixtureSha256, /^[a-f0-9]{64}$/);
    assert(sample.start && sample.end && sample.framing);
    assert.equal(
      Boolean(sample.clip),
      sample.viewport === receipt.conditions.clipViewport,
      "unexpected or missing clip",
    );
    const match = baselineMatrix[index];
    for (const field of matchFields) {
      assert.deepEqual(sample[field], match[field], `${sample.name} differs in ${field}`);
    }
    const media = {
      still: "png",
      ...(sample.viewport === receipt.conditions.clipViewport ? { clip: "webm" } : {}),
    };
    for (const [type, extension] of Object.entries(media)) {
      const source = `${sample.name}.${extension}`;
      assert.equal(sample[type]?.file, source);
      assert((await lstat(join(directory, source))).isFile(), "Expected regular media");
      const bytes = await readFile(join(directory, source));
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        sample[type].sha256,
        `changed capture: ${source}`,
      );
      files.set(join(directory, source), sample[type].sha256);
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

const template = await readFile(new URL("./art-review.html", import.meta.url), "utf8");
assert(!inputs.some((d) => resolve(d) === resolve(output)));
await mkdir(output, { mode: 0o700 });
const keys = [];
const order = shuffled(
  captures.map((capture, index) => ({
    ...capture,
    role: ["baseline", "candidate-1", "candidate-2"][index],
  })),
);
for (let reviewer = 1; reviewer <= Number(count); reviewer++) {
  const reviewerOutput = join(output, `reviewer-${reviewer}`);
  await mkdir(reviewerOutput, { mode: 0o700 });
  // A randomized starting order followed by rotations balances position bias.
  const offset = (reviewer - 1) % order.length;
  const permutations = order.slice(offset).concat(order.slice(0, offset));
  const groups = [];
  for (const { directory, receipt, role } of permutations) {
    const group = randomUUID().slice(0, 8);
    const groupPath = join(reviewerOutput, group);
    await mkdir(groupPath);
    keys.push({
      reviewer,
      group,
      role,
      commit: receipt.sourceCommit,
      artifactSha256: receipt.artifactSha256,
      media: receipt.samples.map((s) =>
        [s.still, s.clip]
          .filter(Boolean)
          .map((m) => m.sha256)
          .join(":"),
      ),
    });
    const samples = [];
    for (const sample of receipt.samples) {
      const entry = {
        scene: sample.scene,
        viewport: sample.viewport,
        still: `${group}/${sample.still.file}`,
      };
      for (const media of [sample.still, sample.clip].filter(Boolean)) {
        const path = join(directory, media.file);
        const bytes = await readFile(path);
        assert.equal(
          createHash("sha256").update(bytes).digest("hex"),
          files.get(path),
          "media changed while copying",
        );
        await writeFile(join(groupPath, media.file), bytes);
      }
      if (sample.clip) entry.clip = group + "/" + sample.clip.file;
      samples.push(entry);
    }
    groups.push({ group, samples });
  }
  await writeFile(
    join(reviewerOutput, "index.html"),
    template.replace("/*REVIEW_DATA*/", JSON.stringify({ reviewer, groups })),
  );
  await writeFile(
    join(reviewerOutput, "index.json"),
    `${JSON.stringify({ reviewer, groups }, null, 2)}\n`,
  );
}
await writeFile(join(output, "private-key.json"), `${JSON.stringify(keys, null, 2)}\n`, {
  mode: 0o600,
});
