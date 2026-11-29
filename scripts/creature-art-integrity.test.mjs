import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL("..", import.meta.url)));
const tintSource = readFileSync(join(root, "scripts/tint-new-sprites.mjs"), "utf8");
const protectedIds = ["gutterrat", "gravegnaw", "dewslime", "bogslime", "slime_king", "cairnmaw", "vesperion"];

test("release creature art is protected from legacy tint recooking", () => {
  for (const id of protectedIds) {
    assert.doesNotMatch(tintSource, new RegExp(`\\[\\s*["']${id}\\.png`), id);
  }
});

test("Node integrity guard validates committed creature art", async () => {
  const proc = await import("node:child_process").then(({ execFile }) => new Promise((resolve, reject) => {
    execFile(process.execPath, [join(root, "scripts/verify-creature-art.mjs")], { cwd: root }, (error, stdout, stderr) => {
      if (error) reject(new Error(`${error.message}\n${stderr}`));
      else resolve(stdout);
    });
  }));
  assert.match(String(proc), /"status":"PASS"/);
});
