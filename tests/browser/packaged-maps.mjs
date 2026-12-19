import assert from "node:assert/strict";

export async function packagedMaps(baseUrl) {
  // Plan with the same walls as the packaged game, even on hosts where the
  // build flag was available only in the bundler child process.
  const marker = await fetch(new URL("/game/elderhall/manifest.json", baseUrl));
  assert.ok([200, 404].includes(marker.status), "expected a known Elderhall build marker");
  process.env.VITE_ELDERHALL_CANDIDATE = marker.ok ? "1" : "0";
  return (await import("../../src/game/maps.ts")).MAPS;
}
