import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const staticDir = process.env.RELIQUARY_STATIC_ROOT ?? join(root, ".vercel/output/static");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

export function startStaticServer(port = 0, options = {}) {
  // `getRoot` lets a test swap the served build mid-run (e.g. to simulate a deploy).
  const getRoot = options.getRoot ?? (() => staticDir);
  if (!existsSync(join(getRoot(), "index.html"))) {
    throw new Error("Run npm run build:web before browser tests");
  }
  const server = createServer(async (req, res) => {
    const path = (req.url ?? "/").split("?", 1)[0] ?? "/";
    const rel = path === "/" ? "index.html" : path.replace(/^\//, "");
    const base = getRoot();
    const filePath = join(base, rel);
    if (!filePath.startsWith(base) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    if (options.beforeResponse) await options.beforeResponse(path, res);
    if (res.writableEnded || res.destroyed) return;
    const body = readFileSync(filePath);
    const cacheControl = options.cacheControl?.(path);
    res.writeHead(200, {
      "content-type": MIME[extname(filePath)] ?? "application/octet-stream",
      ...(cacheControl ? { "cache-control": cacheControl } : {}),
    });
    res.end(body);
  });
  const close = server.close.bind(server);
  server.close = (cb) => {
    server.closeAllConnections?.();
    return close(cb);
  };
  return new Promise((resolve, reject) => {
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      resolve({ server, baseUrl: `http://127.0.0.1:${actualPort}/` });
    });
    server.on("error", reject);
  });
}

export function launchQaChrome(defaultChannel) {
  const executablePath = process.env.RELIQUARY_QA_CHROMIUM;
  return chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : { channel: process.env.RELIQUARY_QA_CHANNEL ?? defaultChannel }),
  });
}

export async function withBrowser(fn, options = {}) {
  const browser = await launchQaChrome();
  try {
    const context = await browser.newContext({ serviceWorkers: "block", ...(options.context ?? {}) });
    if (options.textScale !== undefined) {
      // A browser-context fontSize option is ignored by Playwright. Apply the
      // requested root text setting on each document, including reloads.
      await context.addInitScript((scale) => {
        const apply = () => document.documentElement.style.setProperty("font-size", `${scale * 100}%`, "important");
        if (document.documentElement) apply();
        else document.addEventListener("DOMContentLoaded", apply, { once: true });
      }, options.textScale);
    }
    const page = await context.newPage();
    return await fn(page, context);
  } finally {
    await browser.close();
  }
}

/** Follow an offscreen actor surface through to its eventual game-canvas draw.
 * Merely creating a context or fetching a model doesn't count. */
export async function observeDuelSurfaces(page) {
  await page.addInitScript(() => {
    const surfaces = window.duelSurfaces = new WeakMap();
    const ctx = CanvasRenderingContext2D.prototype;
    const put = ctx.putImageData;
    ctx.putImageData = function (...args) {
      const result = put.apply(this, args);
      if (args.length === 7) surfaces.set(this.canvas, "cpu");
      return result;
    };
    const gl = window.WebGL2RenderingContext?.prototype;
    if (!gl) return;
    const draw = gl.drawElements;
    gl.drawElements = function (...args) {
      const result = draw.apply(this, args);
      if (args[0] === this.TRIANGLES && args[1] > 0) surfaces.set(this.canvas, "gpu");
      return result;
    };
  });
}

export async function waitForGameBoot(page) {
  await page.waitForSelector(".game-root", { state: "attached", timeout: 30_000 });
  await page.waitForSelector(".title-word, .hud-menu, .load-bar", { timeout: 30_000 });
}

export function worldMap(page, id) {
  return page.locator(id ? `[data-world-map="${id}"]` : "[data-world-map]");
}

/** Walk east from the Briar Road grass fixture once the world accepts input. */
export async function enterBriarRoadBattle(page) {
  await worldMap(page, "briar_road").waitFor();
  const strike = page.getByRole("button", { name: "Strike", exact: true });
  for (let step = 0; step < 3; step++) {
    await page.keyboard.press("KeyD", { delay: 110 });
    if (await strike.isVisible()) return;
    try {
      await strike.or(page.locator("[data-skip-entry]")).first().waitFor({timeout: 2500});
      if (await page.locator("[data-skip-entry]").isVisible()) await page.locator("[data-skip-entry]").click();
      await strike.waitFor({timeout: 5500}); return;
    }
    catch (error) { if (step === 2 || error.name !== "TimeoutError") throw error; }
  }
}

/** Explicitly select the old status HUD for tests that measure its surfaces. */
export function selectClassicHud(page) {
  return page.addInitScript(() => {
    localStorage.setItem("reliquary-exploration-hud", JSON.stringify({ mode: "classic", trackObjective: true }));
  });
}

export async function openLantern(page) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  return page.getByRole("dialog", { name: "Lantern", exact: true });
}

export async function openOfflineSettings(page) {
  const lantern = await openLantern(page);
  await lantern.getByRole("button", { name: "Settings", exact: true }).click();
  return page.getByRole("dialog", { name: "Journey settings", exact: true });
}

/** Measure the whole target against the viewport and every clipping ancestor. */
export function measureTargetVisibility(locator) {
  return locator.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const clip = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const bounds = parent.getBoundingClientRect();
      if (/^(auto|scroll|hidden|clip)$/.test(style.overflowX)) {
        clip.left = Math.max(clip.left, bounds.left + parent.clientLeft);
        clip.right = Math.min(clip.right, bounds.left + parent.clientLeft + parent.clientWidth);
      }
      if (/^(auto|scroll|hidden|clip)$/.test(style.overflowY)) {
        clip.top = Math.max(clip.top, bounds.top + parent.clientTop);
        clip.bottom = Math.min(clip.bottom, bounds.top + parent.clientTop + parent.clientHeight);
      }
    }
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return {
      box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      clip,
      fullyVisible: rect.width > 0 && rect.height > 0
        && rect.left >= clip.left - 1 && rect.top >= clip.top - 1
        && rect.right <= clip.right + 1 && rect.bottom <= clip.bottom + 1,
      hitOk: Boolean(hit && (hit === node || node.contains(hit))),
    };
  });
}

export function spawnPreview(port) {
  return spawn(process.execPath, ["scripts/browser-regression.mjs", "--serve-only", String(port)], {
    cwd: root,
    stdio: "inherit",
  });
}

/** Compare every displayed pixel with an independent crop from the installed
 * sheet. The rasterizer in the game and its cell resolver are not used here. */
const portraits = [
  "maren", "cael", "sela", "guard", "keep_guard",
  "villager", "shopkeep", "keep_shop", "innkeep", "keep_innkeep",
  "road_traveler", "fen_walker", "tallow", "goblin_trader", "rowan",
];
const starters = { emberkit: 0, mirewhelp: 3, briarling: 6 };
// Independent of the generated clip registry. The three faces share a single row.
const castFaces = { rowan: 0, maren: 1, cael: 2 };

// A conversation keeps the portrait chosen during its entrance. When the
// purpose is to check specific pixels, open the conversation after decode.
export async function waitForPoseSheet(page, sheet = "cameos") {
  await page.waitForFunction(key =>
    performance.getEntriesByName("reliquary:image-decode:pose_" + key).length, sheet, { timeout: 8000 });
}

export async function imageMatchesPose(locator, id, root = staticDir) {
  const name = ({ maren2: "maren", cael_hall: "cael", sela_sanctuary: "sela" })[id] ?? id;
  const starter = Object.hasOwn(starters, name);
  const cast = Object.hasOwn(castFaces, name);
  const index = starter ? starters[name] : cast ? castFaces[name] : portraits.indexOf(name);
  if (index < 0) throw new Error("Missing independent frame fixture for " + name);
  const [width,height,sheet] = starter ? [180,180,"folio_dawn"] : [112,118,cast ? "castFaces" : "cameos"];
  const source = readFileSync(join(root, "game/poses/" + sheet + ".webp")).toString("base64");
  // Entry can complete before optional artwork. The initial still remains
  // playable, but a successful capture requires the intended full portrait.
  await waitForPoseSheet(locator.page(), sheet);
  return locator.evaluate(async (image, {width, height, index, source}) => {
    const atlas = new Image();
    atlas.src = "data:image/webp;base64," + source;
    await atlas.decode();
    await image.decode();
    if (image.naturalWidth !== width || image.naturalHeight !== height) return false;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(atlas, -(index % 5) * width, -Math.floor(index / 5) * height);
    const expected = canvas.toDataURL();
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(image,0,0);
    return canvas.toDataURL() === expected;
  }, {width,height,index,source});
}

/** Compare the decoded response backing an image even when the source is a shared blob URL. */
export async function imageMatchesResource(locator, path) {
  const actual = await locator.evaluate(async (image) => {
    await image.decode();
    const bytes = await (await fetch(image.currentSrc)).arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  });
  const expected = createHash("sha256").update(readFileSync(join(staticDir, path))).digest("hex");
  return actual === expected;
}

/** Record the original bytes of images drawn to the battle canvas. */
export async function observeBattleImages(page) {
  await page.addInitScript(() => {
    const originalDraw = CanvasRenderingContext2D.prototype.drawImage;
    const hashes = new Map();
    window.battleImageHashes = hashes;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      originalDraw.call(this, source, ...args);
      if (!(source instanceof HTMLImageElement) || !this.canvas.matches(".is-battle .game-canvas")) return;
      const url = source.currentSrc;
      if (url && !hashes.has(url)) {
        hashes.set(url, fetch(url)
          .then((response) => response.arrayBuffer())
          .then((bytes) => crypto.subtle.digest("SHA-256", bytes))
          .then((digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""))
          .catch(() => null));
      }
    };
  });
}

export async function waitForBattleImage(page, path) {
  const expected = createHash("sha256").update(readFileSync(join(staticDir, path))).digest("hex");
  await page.waitForFunction(async (hash) => {
    const drawn = await Promise.all(window.battleImageHashes?.values() ?? []);
    return drawn.includes(hash);
  }, expected);
}
