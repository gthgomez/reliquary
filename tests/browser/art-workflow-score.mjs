// Decode ratings only after reviewers have finished. Missing and identical
// still-only comparisons are reported separately from preferences.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const [root, ...files] = process.argv.slice(2);
assert(
  root && files.length,
  "usage: node tests/browser/art-workflow-score.mjs <private-output> <ratings.json> ...",
);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const keys = read(join(root, "private-key.json"));
const seen = new Set();
const results = [];
const totals = {};
for (const file of files) {
  const { reviewer, groups, answers } = read(file);
  assert(
    Number.isInteger(reviewer) && reviewer > 0 && !seen.has(reviewer),
    "Unknown or duplicate reviewer",
  );
  seen.add(reviewer);
  const match = keys.filter((k) => k.reviewer === reviewer);
  assert(match.length >= 2, "Unknown reviewer");
  assert.deepEqual(
    groups,
    match.map((k) => k.group),
    "Wrong review packet",
  );
  const dir = join(root, "reviewer-" + reviewer);
  const packet = read(join(dir, "index.json"));
  assert.deepEqual(
    packet.groups.map((g) => g.group),
    groups,
  );
  const samples = packet.groups[0].samples;
  assert.equal(answers.length, samples.length);
  for (const [i, { scene, viewport, choice, notes, played }] of answers.entries()) {
    assert.equal(scene, samples[i].scene);
    assert.equal(viewport, samples[i].viewport);
    assert(typeof notes === "string");
    if (samples[i].clip && choice !== null && choice !== "unclear") {
      assert(
        Array.isArray(played) && groups.every((g) => played.includes(g)),
        "Incomplete clip playback",
      );
    }
    const winner = match.find((k) => k.group === choice);
    assert(winner || [null, "tie", "unclear"].includes(choice), "Invalid choice");
    const media = packet.groups.map(({ samples }) => {
      const sample = samples[i];
      return [sample.still, sample.clip]
        .filter(Boolean)
        .map((name) =>
          createHash("sha256")
            .update(readFileSync(join(dir, name)))
            .digest("hex"),
        )
        .join(":");
    });
    assert.deepEqual(
      media,
      match.map((k) => k.media[i]),
      "Packet media changed",
    );
    const duplicateWinner = winner && media.filter((value) => value === winner.media[i]).length > 1;
    let result = winner?.role ?? choice ?? "unrated";
    if (duplicateWinner) result = "ambiguous";
    if (new Set(media).size === 1) result = "identical";
    totals[result] = (totals[result] ?? 0) + 1;
    results.push({ reviewer, scene, viewport, result, notes });
  }
}
console.log(JSON.stringify({ reviewers: seen.size, totals, results }, null, 2));
