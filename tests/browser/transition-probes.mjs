import assert from "node:assert/strict";
import { worldMap } from "./helpers.mjs";

// Measure in the browser clock. A visible destination HUD is an observable
// boundary, not proof that every optional layer has reached the display.
export async function measureDoor(page, key, to) {
  const destination = worldMap(page, to);
  assert.equal(await destination.isVisible(), false, "already at destination");
  await page.evaluate(({ key, to }) => {
    window.__doorTiming = null;
    function onKey(event) {
      if (!event.isTrusted || event.key !== key) return;
      removeEventListener("keydown", onKey, true);
      const start = performance.now();
      function observe() {
        const map = document.querySelector('[data-world-map="' + to + '"]');
        const menu = map?.querySelector("button.hud-menu:enabled");
        if (!menu?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          requestAnimationFrame(observe);
          return;
        }
        window.__doorTiming = { to, elapsedMs: performance.now() - start, boundary: "keydown-to-visible-map-hud" };
      }
      requestAnimationFrame(observe);
    }
    addEventListener("keydown", onKey, true);
  }, { key, to });
  // A held key can move the player again after an instant warp.
  await page.keyboard.press(key);
  await page.waitForFunction(() => window.__doorTiming !== null, null, { timeout: 45_000 });
  await destination.getByRole("button", { name: "Menu", exact: true }).waitFor();
  return page.evaluate(() => window.__doorTiming);
}

export async function saveAfterArrival(page) {
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const acknowledgement = page.getByText("The lantern is written.", { exact: true });
  await acknowledgement.waitFor({ state: "hidden" });
  await menu.click();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.waitFor();
  const start = performance.now();
  await save.click();
  await acknowledgement.waitFor({ timeout: 10_000 });
  const saveAcknowledgedMs = performance.now() - start;
  await menu.waitFor();
  const savedPosition = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("reliquary.save.v3") ?? "null");
    return save && { mapId: save.mapId, x: save.x, y: save.y };
  });
  return { saveAcknowledgedMs, savedPosition };
}

// Installed only in the optional retention run. Keep counters and dimensions,
// never Blob/Image references. Object URL lifetime is not GPU allocation.
export function installImageLedger() {
  const live = new Map();
  let created = 0, revoked = 0;
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  const decode = HTMLImageElement.prototype.decode;
  URL.createObjectURL = function (blob) {
    const url = create.call(this, blob);
    if (blob instanceof Blob) {
      live.set(url, { bytes: blob.size, rgba: 0 });
      created++;
    }
    return url;
  };
  URL.revokeObjectURL = function (url) {
    revoke.call(this, url);
    if (live.delete(url)) revoked++;
  };
  HTMLImageElement.prototype.decode = function () {
    const src = this.src;
    const result = decode.call(this);
    result.then(() => {
      const record = live.get(src);
      if (record && this.src === src) record.rgba = this.naturalWidth * this.naturalHeight * 4;
    }, () => {});
    return result;
  };
  window.__imageLedger = () => {
    const rows = [...live.values()];
    return {
      created, revoked, liveBlobUrls: rows.length,
      blobBytes: rows.reduce((sum, row) => sum + row.bytes, 0),
      decodedUrls: rows.filter(row => row.rgba > 0).length,
      estimatedRgba8Bytes: rows.reduce((sum, row) => sum + row.rgba, 0),
    };
  };
}

export async function backtrack(page, loops) {
  const samples = [];
  const sample = async (loop, transition) => {
    // Fixed observation window after arrival. Do not include this in timing.
    await page.waitForTimeout(300);
    const ledger = await page.evaluate(() => window.__imageLedger());
    assert.ok(ledger.decodedUrls > 0, "No decoded object URLs observed");
    samples.push({ loop, ...transition, ...ledger });
  };
  await sample(0, { to: "elderhall" });
  for (let loop = 1; loop <= loops; loop++) {
    await sample(loop, await measureDoor(page, "ArrowUp", "home"));
    // Re-entry puts Rowan at (5,6), one tile before the cottage's exit approach.
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    await sample(loop, await measureDoor(page, "ArrowDown", "elderhall"));
  }
  return samples;
}
