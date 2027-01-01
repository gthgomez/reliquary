#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const serveOnly = args[0] === "--serve-only";
const prebuilt = args.includes("--prebuilt");
const port = serveOnly ? Number(args[1] ?? 8081) : 0;

const defaultStaticDir = join(root, ".vercel/output/static");
const staticDir = resolve(serveOnly || prebuilt ? process.env.RELIQUARY_STATIC_ROOT ?? defaultStaticDir : defaultStaticDir);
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

if (serveOnly) {
  const server = createServer((req, res) => {
    const path = (req.url ?? "/").split("?", 1)[0] ?? "/";
    const rel = path === "/" ? "index.html" : path.replace(/^\//, "");
    const filePath = join(staticDir, rel);
    if (!filePath.startsWith(staticDir) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const body = readFileSync(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] ?? "application/octet-stream" });
    res.end(body);
  });
  server.listen(port, "127.0.0.1");
} else {
  function run(cmd, cmdArgs, env) {
    const result = spawnSync(cmd, cmdArgs, {
      cwd: root,
      stdio: "inherit",
      timeout: 300_000,
      killSignal: "SIGKILL",
      env: env ? { ...process.env, ...env } : process.env,
    });
    if (result.error) {
      console.error(`[browser] ${cmdArgs.at(-1)} failed: ${result.error.message}`);
      process.exit(1);
    }
    if (result.status !== 0) process.exit(result.status ?? 1);
  }

  const agesPreviewEnv = { ...process.env, VITE_ELDERHALL_CANDIDATE: "0" };
  const gameShell = join(staticDir, "public-game.html");
  const indexShell = join(staticDir, "index.html");
  if (!prebuilt) {
    console.log("[browser] building client with browser-test probes");
    run(process.execPath, [join(root, "scripts/build-web-test.mjs")]);
    console.log("[browser] building dedicated AGES preview bundle");
    run(process.execPath, [join(root, "scripts/build-ages-preview.mjs")], agesPreviewEnv);
    if (existsSync(gameShell)) copyFileSync(gameShell, indexShell);
  }

  const gameWorldFlag = existsSync(join(staticDir, "game/elderhall/manifest.json")) ? "1" : "0";
  const indexHtml = readFileSync(indexShell, "utf8");
  if (!indexHtml.includes("/assets/index-") || !indexHtml.includes(".js")) {
    console.error("[browser] index.html does not reference a client bundle — run npm run build:web");
    process.exit(1);
  }

  const suiteIdx = args.indexOf("--suite");
  const suite = suiteIdx >= 0 ? args[suiteIdx + 1] : args.find(arg => arg.startsWith("--suite="))?.slice(8) ?? "all";
  const livingPact = ["field-controls.mjs", "field-choices.mjs", "pact-camp.mjs", "living-pact-battle.mjs", "road-story.mjs", "stone-hall.mjs"];
  const duel = gameWorldFlag === "1" ? ["battle-duel.mjs"] : [];
  const renderOverlap = existsSync(join(root, "src/game/render/battle-scene.ts"));
  const map = {
    "living-pact": livingPact,
    all: [
      "old-road.mjs",
      ...livingPact,
      "rowan-gait.mjs",
      "elderhall-depth-pixels.mjs",
      "layout.mjs",
      "phone-playtest.mjs",
      "play02-journey.mjs",
      "play02-combat.mjs",
      "play02-menus.mjs",
      "contrast.mjs",
      "modal-a11y.mjs",
      "modal-focus-trap.mjs",
      "startup-recovery.mjs",
      "shop-flow.mjs",
      "touch-arbitration.mjs",
      "contextual-input.mjs",
      "battle-hud-layout.mjs",
      "battle-item-scope.mjs",
      "battle-recap.mjs",
      "battle-reach.mjs",
      "battle-stage-browser.mjs",
      ...duel,
      "battle-input-parity.mjs",
      "battle-journeys.mjs",
      "save-permission.mjs",
      "title-consent.mjs",
      "explore-enter-focus.mjs",
      "unified-ui-and-morphology.mjs",
      "pwa.mjs",
      "pwa-update.mjs",
      "journey.mjs",
      "cinematic-dialogue.mjs",
      "bramble.mjs",
      "ages-animations.mjs",
      "ages-ppc.mjs",
      "ages-ppc-creatures.mjs",
    ],
    animations: ["rowan-gait.mjs", "ages-animations.mjs"],
    play02: ["play02-journey.mjs", "play02-combat.mjs", "play02-menus.mjs"],
    gait: ["rowan-gait.mjs"],
    title: ["old-road.mjs", "title-consent.mjs"],
    ppc: ["ages-ppc.mjs", "ages-ppc-creatures.mjs"],
    "ppc-creatures": ["ages-ppc-creatures.mjs"],
    layout: ["layout.mjs"],
    exploration: ["journey.mjs", "phone-playtest.mjs", "touch-arbitration.mjs", "contextual-input.mjs", "explore-enter-focus.mjs", "layout.mjs"],
    contrast: ["contrast.mjs"],
    a11y: ["modal-a11y.mjs", "modal-focus-trap.mjs", "explore-enter-focus.mjs", "unified-ui-and-morphology.mjs"],
    startup: ["startup-recovery.mjs", "modal-focus-trap.mjs"],
    touch: ["touch-arbitration.mjs", "contextual-input.mjs"],
    pwa: ["pwa.mjs", "pwa-update.mjs"],
    journey: ["journey.mjs"],
    dialogue: ["cinematic-dialogue.mjs"],
    bramble: ["bramble.mjs"],
    saves: ["save-permission.mjs", "title-consent.mjs"],
    battle: [
      "battle-hud-layout.mjs",
      "battle-item-scope.mjs",
      "battle-recap.mjs",
      "battle-reach.mjs",
      "battle-stage-browser.mjs",
      ...duel,
      "battle-input-parity.mjs",
      "battle-journeys.mjs",
    ],
  };
  const files = map[suite] ?? map.all;

  for (const file of files) {
    console.log(`[browser] running ${file}`);
    const env = file.startsWith("ages-") ? agesPreviewEnv
      : { ...process.env, VITE_ELDERHALL_CANDIDATE: gameWorldFlag, RELIQUARY_STATIC_ROOT: staticDir };
    run(process.execPath, [join(root, "tests/browser", file)], env);
  }
  if (renderOverlap && existsSync(join(root, "scripts/battle-sprite-overlap.mjs"))) {
    console.log("[browser] running battle-sprite-overlap.mjs (renderer integration)");
    run(process.execPath, [join(root, "scripts/battle-sprite-overlap.mjs"), staticDir]);
  }
  console.log(`[browser] suite=${suite} passed`);
}
