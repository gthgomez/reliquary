import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { paintWaterLight } from "../src/game/render/scene-art.ts";
import { MAPS } from "../src/game/maps.ts";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const run = (cmd, ...args) =>
  spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("../tests/browser/art-workflow-" + cmd + ".mjs", import.meta.url)),
      ...args,
    ],
    { encoding: "utf8" },
  );
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "art-pair-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function capture(name, mutate = () => {}) {
    const dir = join(root, name);
    mkdirSync(dir);
    const file = "grove-portrait.png";
    const sample = {
      name: "grove-portrait",
      scene: "grove",
      viewport: "portrait",
      errors: [],
      heldOut: false,
      fixtureSha256: hash("fixture"),
      start: { x: 1 },
      end: { x: 2 },
      framing: { width: 390 },
      still: { file, sha256: hash(name) },
    };
    const r = {
      status: "PASS",
      errors: [],
      samples: [sample],
      browser: "test",
      sourceCommit: "c".repeat(40),
      artifactSha256: hash(name),
      conditions: { clipViewport: null },
      scenarios: [{ id: "grove" }],
    };
    mutate(r, sample);
    writeFileSync(join(dir, file), name);
    writeFileSync(join(dir, "receipt.json"), JSON.stringify(r));
    return dir;
  }
  return { root, capture, base: capture("base"), out: join(root, "packet") };
}
test("matched pairs and three-way packets keep the key private and validate votes", (t) => {
  const { root, capture, base, out } = setup(t);
  const second = capture("second");
  for (const [dir, arms] of [
    [out, [base, second]],
    [out + "3", [base, second, capture("third")]],
  ]) {
    const packed = run("blind-packet", dir, ...arms);
    assert.equal(packed.status, 0, packed.stderr);
    const review = join(dir, "reviewer-1");
    const web = readFileSync(join(review, "index.html"), "utf8");
    assert(!web.includes(hash("base")) && !web.includes("private-key"));
    const { groups } = JSON.parse(readFileSync(join(review, "index.json")));
    const ids = groups.map((g) => g.group);
    assert.equal(new Set(ids).size, arms.length);
    const ratings = join(root, "vote.json");
    writeFileSync(
      ratings,
      JSON.stringify({
        reviewer: 1,
        groups: ids,
        answers: [{ scene: "grove", viewport: "portrait", choice: ids[0], notes: "" }],
      }),
    );
    const result = run("score", dir, ratings);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      JSON.parse(result.stdout).results[0].result,
      JSON.parse(readFileSync(join(dir, "private-key.json")))[0].role,
    );
    assert.notEqual(run("score", dir, ratings, ratings).status, 0);
    writeFileSync(join(review, groups[0].samples[0].still), "changed");
    assert.notEqual(run("score", dir, ratings).status, 0);
  }
});
test("mismatched builds, media, framing, state and incomplete runs are rejected", (t) => {
  const { capture, base, out } = setup(t);
  assert.notEqual(run("blind-packet", out, base, base).status, 0);
  for (const [i, mutate] of [
    (r) => (r.status = "FAIL"),
    (r) => (r.browser = "different"),
    (r) => r.samples.push(r.samples[0]),
    (r, s) => s.start.x++,
    (r, s) => s.framing.width++,
    (r, s) => (s.still.sha256 = hash("wrong")),
    (r, s) => (s.scene = "invalid"),
    (r, s) => (s.clip = s.still),
    (r, s) => (s.fixtureSha256 = hash("other")),
  ].entries()) {
    const result = run("blind-packet", out + i, base, capture("invalid" + i, mutate));
    assert.notEqual(result.status, 0);
  }
});
test("animated highlights stay inside water across camera offsets and all 27 phases", () => {
  let painted = 0;
  for (const { ground } of Object.values(MAPS))
    for (const [cx, cy] of [
      [0, 0],
      [37, 63],
      [-15, -24],
    ]) {
      const ctx = {
        canvas: { width: 844, height: 390 },
        save() {},
        restore() {},
        fillRect(x, y, w, h) {
          painted++;
          for (const dx of [0, w - 1])
            for (const dy of [0, h - 1])
              assert.equal(
                ground[Math.floor((cy + y + dy) / 32)]?.[Math.floor((cx + x + dx) / 32)],
                "w",
              );
        },
      };
      for (let i = 0; i < 27; i++) paintWaterLight(ctx, ground, cx, cy, i * 160);
    }
  assert(painted > 0);
});

test("review order rotates and duplicate art cannot win a three-way comparison", (t) => {
  const { root, capture, base, out } = setup(t);
  const b = capture("duplicate", (r, s) => {
    s.still.sha256 = hash("base");
  });
  writeFileSync(join(b, "grove-portrait.png"), "base");
  const c = capture("third");
  const packed = run("blind-packet", out, base, b, c, "--reviewers=3");
  assert.equal(packed.status, 0, packed.stderr);
  const keys = JSON.parse(readFileSync(join(out, "private-key.json")));
  const orders = [1, 2, 3].map((i) => keys.filter((k) => k.reviewer === i));
  assert.equal(new Set(orders.map((o) => o[0].role)).size, 3);
  const ratings = join(root, "ratings.json");
  const vote = {
    reviewer: 1,
    groups: orders[0].map((k) => k.group),
    answers: [
      {
        scene: "grove",
        viewport: "portrait",
        choice: orders[0].find((k) => k.role === "baseline").group,
        notes: "",
      },
    ],
  };
  writeFileSync(ratings, JSON.stringify(vote));
  const result = run("score", out, ratings);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).totals.ambiguous, 1);
});
