// Chromium checks all five game modes using repository artwork only.
// Exact indexed PNG candidates are checked separately in the private trial.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

test("Elderhall trial opens, walks, and resets in all five profiles", {timeout: 150000}, async () => {
  const tmp = mkdtempSync(join(tmpdir(), "retro02-"));
  const root = join(tmp, "field");
  let browser;
  try {
    execFileSync(process.execPath, ["retro02/build.mjs", root, "--originals-only"]);
    browser = await chromium.launch({ headless: true });
    for (const profile of ["baseline", "ds", "psp", "mobile", "hybrid"]) {
      const small = ["mobile", "hybrid"].includes(profile);
      const page = await browser.newPage({ viewport: small ? { width: 393, height: 852 } : { width: 1280, height: 800 } });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== "http://elderhall.test") return route.abort();
        const file = resolve(root, "." + url.pathname);
        if (!file.startsWith(root + sep)) return route.abort();
        try {
          await route.fulfill({ path: file });
        } catch { await route.abort().catch(() => {}); }
      });
      await page.goto("http://elderhall.test/retro02/index.html?retro=" + profile, { waitUntil: "domcontentloaded" });
      const result = await page.evaluate(async () => {
        const api = window.retro02;
        const initial = await api.ready;
        const moved = await api.step("ArrowLeft");
        await api.reset();
        return [initial.memory.profile, initial.painted, initial.rowan, initial.canWriteSave,
          initial.map, initial.x, moved.x, api.state().x];
      });
      assert.deepEqual(result, [profile, true, true, false, "elderhall", 12, 11, 12]);
      assert.deepEqual(errors, []);
      assert(await page.getByRole("button", {name: "Reset walk"}).isVisible());
      await page.close();
    }
  } finally {
    await browser?.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
