import assert from "node:assert/strict";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { PLAYER_FRAMES } from "../../src/game/player-frames.ts";
import { makeBeast } from "../../src/game/content.ts";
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

// Start cannot rely on a browser hint alone. The scheduler must recover
// the damaged frame and reuse all the good frames, even with no HTTP cache.
const brokenFrame = "/game/sprites/player/down0.png";
const walking = new Map();
const frames = await startStaticServer(0, {
  beforeResponse(path, response) {
    if (!path.startsWith("/game/sprites/player/")) return;
    walking.set(path, (walking.get(path) ?? 0) + 1);
    if (path === brokenFrame && walking.get(path) === 1) badImage(response, 200);
  },
});
try {
  await withBrowser(async (page) => {
    await page.goto(frames.baseUrl, { waitUntil: "domcontentloaded" });
    await start(page);
    const home = page.locator('[data-world-map="home"]');
    await home.waitFor();
    const links = await page.locator('link[rel="preload"][as="fetch"]').evaluateAll(nodes =>
      nodes.map(node => new URL(node.href).pathname).sort());
    if (await home.getAttribute("data-surround")) {
      assert.deepEqual(links, PLAYER_FRAMES.slice(0, 4).map(frame => frame.url).sort());
    }
    for (const { url } of PLAYER_FRAMES) {
      assert.equal(walking.get(url), url === brokenFrame ? 2 : 1, url);
    }
  });
} finally {
  frames.server.close();
}

// Stall the first six distinct walking transfers for the whole visit.
// A retry must reach the origin without the test releasing a connection.
const firstWalk = new Set();
const blockers = [];
const delayed = await startStaticServer(0, {
  beforeResponse(path) {
    if (!path.startsWith("/game/sprites/player/") || firstWalk.has(path) || firstWalk.size === 6) return;
    firstWalk.add(path);
    return new Promise(resolve => blockers.push(resolve));
  },
});
try {
  await withBrowser(async (page, context) => {
    await context.addInitScript(() => {
      const schedule = window.setTimeout.bind(window);
      window.setTimeout = (fn, ms, ...args) => schedule(fn, ms === 8_000 ? 900 : ms, ...args);
    });
    await page.goto(delayed.baseUrl, { waitUntil: "domcontentloaded" });
    await startButton(page).click({ timeout: 12_000 });
    await page.getByText(/A lantern ticks on the sill/).waitFor();
    assert.equal(firstWalk.size, 6);
    assert.equal(await retryButton(page).count(), 0);
  });
} finally {
  for (const resume of blockers) resume();
  delayed.server.close();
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

const delayedResponse = Promise.withResolvers();
const decoding = await startStaticServer(0, {
  beforeResponse(path) {
    if (path === room || path === bed) return delayedResponse.promise;
  },
});
try {
  await withBrowser(async (page, context) => {
    await page.addInitScript((bedPath) => {
      const bedSources = new Set();
      const bedBlobs = new WeakSet();
      const blob = Response.prototype.blob;
      const decode = HTMLImageElement.prototype.decode;
      const objectUrl = URL.createObjectURL;
      Response.prototype.blob = async function () {
        const result = await blob.call(this);
        if (this.url && new URL(this.url).pathname === bedPath) bedBlobs.add(result);
        return result;
      };
      URL.createObjectURL = function (value) {
        const url = objectUrl.call(this, value);
        if (bedBlobs.has(value)) bedSources.add(url);
        return url;
      };
      HTMLImageElement.prototype.decode = async function () {
        await decode.call(this);
        if (bedSources.delete(this.src)) await new Promise((resolve) => { window.releaseBedDecode = resolve; });
      };
    }, bed);
    const pending = [room, bed].map((path) => page.waitForRequest((request) => new URL(request.url()).pathname === path));
    await page.goto(decoding.baseUrl, { waitUntil: "domcontentloaded" });
    await Promise.all(pending);
    assert.equal(await startButton(page).isEnabled(), false, "multiple outstanding scene requests hold Start");
    const session = await context.newCDPSession(page);
    await session.send("Page.setWebLifecycleState", { state: "frozen" });
    delayedResponse.resolve();
    await session.send("Page.setWebLifecycleState", { state: "active" });
    await page.waitForFunction(() => typeof window.releaseBedDecode === "function");
    assert.equal(await startButton(page).isEnabled(), false, "the pending decode still holds Start after restoration");
    await page.evaluate(() => window.releaseBedDecode());
    await start(page);
  });
} finally {
  delayedResponse.resolve();
  decoding.server.close();
}

const briarBackdrop = "/game/bg/bg_briar_road.webp";
const backdrop = Promise.withResolvers();
let backdropRequests = 0;
const encounter = await startStaticServer(0, {
  beforeResponse(path) {
    if (path === briarBackdrop) {
      backdropRequests++;
      return backdrop.promise;
    }
  },
});
try {
  await withBrowser(async (page) => {
    await page.addInitScript((save) => {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
      Math.random = () => .02;
    }, {
      ...saved, version: SAVE_VERSION, mapId: "briar_road", x: 8, y: 21, dir: 1,
      party: [makeBeast("emberkit", 5, { random: () => .5 })], flags: { starter: true },
    });
    await page.goto(encounter.baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=briar_road]").waitFor();
    const strike = page.getByRole("button", { name: /^Strike/ });
    await page.keyboard.down("ArrowLeft");
    try {
      await page.getByText("Preparing the encounter…", { exact: true }).waitFor();
      assert.equal(await strike.count(), 0, "combat remains gated while its backdrop is unavailable");
      assert.equal(await page.locator("[data-world-map=briar_road]").count(), 1);
      backdrop.resolve();
      await strike.waitFor();
    } finally {
      await page.keyboard.up("ArrowLeft");
    }
    assert.equal(backdropRequests, 1, "the encounter reuses its ongoing backdrop prefetch");
    const foe = page.locator(".battler.foe [role=meter]").first();
    const health = Number(await foe.getAttribute("aria-valuenow"));
    await strike.click();
    await page.waitForFunction((before) => Number(document.querySelector(".battler.foe [role=meter]")?.getAttribute("aria-valuenow")) < before, health);
  });
} finally {
  backdrop.resolve();
  encounter.server.close();
}
console.log("[startup-recovery] verified decode readiness after resume and a real encounter with held regional artwork");

const groveGround = "/game/props/grove-live-ground.png";
const groveOak = "/game/props/grove-live-oak.png";
const releaseGroveGround = Promise.withResolvers();
let groveGroundRequests = 0;
const groveArt = await startStaticServer(0, {
  async beforeResponse(path, response) {
    if (path === groveGround && ++groveGroundRequests === 1) {
      await releaseGroveGround.promise;
      response.writeHead(503, { "Cache-Control": "no-store" });
      response.end("temporarily unavailable");
    }
    if (path === groveOak) badImage(response, 404);
  },
});
try {
  await withBrowser(async (page) => {
    await page.addInitScript((save) => {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
    }, {
      ...saved, version: SAVE_VERSION, mapId: "grove", x: 8, y: 8, dir: 3,
    });
    await page.goto(groveArt.baseUrl, { waitUntil: "domcontentloaded" });
    const oakFailure = page.waitForResponse((response) =>
      new URL(response.url()).pathname === groveOak && response.status() === 404);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=grove]").waitFor();
    await oakFailure;
    assert.equal(await retryButton(page).count(), 0, "decorative artwork must not block the saved journey");
    const groundFailure = page.waitForResponse((response) =>
      new URL(response.url()).pathname === groveGround && response.status() === 503);
    releaseGroveGround.resolve();
    await groundFailure;
    assert.equal(await page.locator("[data-world-map=grove]").count(), 1);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("[data-world-map=grove]").waitFor();
    await page.waitForFunction(() => performance.getEntriesByName("reliquary:image-decode:grove_live_ground").length > 0);
    assert.equal(groveGroundRequests, 2, "a fresh session retries the optional ground once");
  });
} finally {
  releaseGroveGround.resolve();
  groveArt.server.close();
}
console.log("[startup-recovery] verified Grove entry with missing optional art and ground recovery after reload");
