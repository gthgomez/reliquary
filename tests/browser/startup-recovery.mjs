import assert from "node:assert/strict";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const bed = "/game/props/bed.png";
const room = "/game/rooms/rowan-cottage.png";
const startButton = (page) => page.getByRole("button", { name: "Start", exact: true });
const retryButton = (page) => page.getByRole("button", { name: "Retry scene art", exact: true });

async function start(page) {
  await startButton(page).click();
  await page.getByText(/A lantern ticks on the sill/).waitFor();
}

function badImage(response, status) {
  response.writeHead(status, { "Content-Type": "image/png", "Cache-Control": "public, max-age=600" });
  response.end("not an image");
}

for (const status of [503, 200, 404]) {
  const seen = new Map();
  const { server, baseUrl } = await startStaticServer(0, {
    beforeResponse(path, response) {
      seen.set(path, (seen.get(path) ?? 0) + 1);
      if (path === bed && seen.get(path) === 1) badImage(response, status);
    },
  });
  try {
    await withBrowser(async (page) => {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      if (status === 404) {
        await retryButton(page).waitFor();
        assert.equal(await startButton(page).isEnabled(), false);
        assert.equal(seen.get(bed), 1, "a missing file does not waste an automatic retry");
        await page.getByText("Download details").click();
        await page.getByText(`${bed} · missing (404) · 1 attempt`).waitFor();
        await retryButton(page).click();
      }
      await start(page);
      assert.equal(seen.get(bed), 2, "only the missing or invalid asset is requested again");
      assert.equal(seen.get(room), 1, "the decoded cottage survives recovery");
    });
  } finally {
    server.close();
  }
}

let paused = [];
let requests = 0;
const { server, baseUrl } = await startStaticServer(0, {
  beforeResponse(path) {
    if (path === bed && ++requests <= 3) return new Promise((resolve) => paused.push(resolve));
  },
});
try {
  await withBrowser(async (page, context) => {
    // Exercise the actual timeout and abort policy without sleeping 16 seconds
    // in each browser runner. The shortened timer applies only to our asset deadline.
    await context.addInitScript(() => {
      const schedule = window.setTimeout.bind(window);
      window.setTimeout = (fn, ms, ...args) => schedule(fn, ms === 8_000 ? 400 : ms, ...args);
    });
    const first = page.waitForRequest((request) => new URL(request.url()).pathname === bed);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await first;
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await reopened.setViewportSize({ width: 568, height: 320 });
    await retryButton(reopened).waitFor();
    assert.equal(await startButton(reopened).isEnabled(), false);
    assert.equal(await reopened.evaluate(() => localStorage.getItem("reliquary.save.v3")), null);
    await reopened.getByText("Download details").click();
    await reopened.getByText(`${bed} · timeout · 2 attempts`).waitFor();
    await retryButton(reopened).evaluate((button) => { button.click(); button.click(); });
    await start(reopened);
    assert.equal(requests, 4, "closing, retrying and rapid activations never duplicate the successful attempt");
  }, { context: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } });
} finally {
  for (const resolve of paused) resolve();
  paused = [];
  server.close();
}

const distant = ["/game/bg/bg_cave.webp", "/game/props/boulder.png", "/game/sprites/goblin_king.png"];
const saved = {
  version: 4, worldRevision: 5, playerName: "Rowan", mapId: "ashenbarrow", x: 9, y: 14, dir: 0,
  gold: 300, playTime: 10, party: [], box: [], inventory: {}, flags: {}, seen: {}, caught: {},
};
const serialized = JSON.stringify(saved);
const boundary = await startStaticServer();
try {
  await withBrowser(async (page, context) => {
    const requested = new Set();
    await context.route("**/game/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      requested.add(path);
      if (distant.includes(path)) return route.abort();
      return route.continue();
    });
    await page.goto(boundary.baseUrl, { waitUntil: "domcontentloaded" });
    await start(page);
    assert.ok(requested.has(room));
    assert.ok(distant.every((path) => !requested.has(path)), "distant scenes were not requested by Startup");
    assert.equal(requested.has("/game/manifest.json"), false);
  });
  await withBrowser(async (page) => {
    const requested = new Set();
    page.on("request", (request) => requested.add(new URL(request.url()).pathname));
    await page.addInitScript((text) => localStorage.setItem("reliquary.save.v3", text), serialized);
    await page.goto(boundary.baseUrl, { waitUntil: "domcontentloaded" });
    const resume = page.getByRole("button", { name: "Continue", exact: true });
    await resume.click();
    await page.locator("[data-world-map=ashenbarrow]").waitFor();
    assert.equal(requested.has(room), false, "Continue did not prepare the cottage");
    assert.equal(await page.evaluate(() => localStorage.getItem("reliquary.save.v3")), serialized, "startup metadata is read-only");
  });
} finally {
  boundary.server.close();
}
console.log("[startup-recovery] verified critical failures, bounded stalls, lifecycle, and scene request boundaries");

const destinationArt = "/game/elderhall/assets/elderhall.well-reference.png";
let releaseDestination;
const holdDestination = new Promise((resolve) => { releaseDestination = resolve; });
let destinationRequests = 0;
const transition = await startStaticServer(0, {
  beforeResponse(path) {
    if (path === destinationArt && ++destinationRequests === 1) return holdDestination;
  },
});
try {
  await withBrowser(async (page) => {
    await page.goto(transition.baseUrl, { waitUntil: "domcontentloaded" });
    const requested = page.waitForRequest((request) => new URL(request.url()).pathname === destinationArt);
    await start(page);
    await requested;
    for (let pageIndex = 0; pageIndex < 3; pageIndex++) await page.locator(".dialog-next").click();
    await page.keyboard.down("ArrowDown");
    try {
      await page.getByText("Preparing Elderhall…").waitFor();
    } finally {
      await page.keyboard.up("ArrowDown");
    }
    assert.equal(destinationRequests, 1, "entering a scene promotes the in-flight prefetch");
    assert.equal(await page.locator("[data-world-map=home]").count(), 1, "the original scene remains visible");
    const canvas = page.locator(".game-canvas");
    assert.ok(await canvas.evaluate((element) => element.getContext("2d").getImageData(0, 0, 1, 1).data[3] === 255));
    await page.getByRole("button", { name: "Stay here", exact: true }).click();
    await page.locator(".scene-transition").waitFor({ state: "detached" });
    releaseDestination();
    assert.equal(await page.locator("[data-world-map=home]").count(), 1, "a late abandoned response cannot enter the destination");
    await page.keyboard.down("ArrowDown");
    try {
      await page.locator("[data-world-map=elderhall]").waitFor();
    } finally {
      await page.keyboard.up("ArrowDown");
    }
    assert.equal(destinationRequests, 2, "the cancelled asset is the only destination file requested again");
  });
} finally {
  releaseDestination();
  transition.server.close();
}
console.log("[startup-recovery] verified scene prefetch promotion, cancellation and retained canvas");
