// E28. Run after npm run build:web. Compare reversible paths in two fresh
// browser contexts, starting from the same pre-pact save, without engine hooks.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_VERSION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_EXPLORATION_EVIDENCE ?? "qa-evidence/pact-exploration";
const station = MAPS.grove.objects.find((object) => object.sprite === "emberkit");
const fixture = {
  version: SAVE_VERSION, worldRevision: 5, playerName: "Rowan",
  mapId: "grove", x: station.x, y: station.y + 1, dir: 3, gold: 180, playTime: 25,
  party: [], box: [], inventory: { tonic: 3, common_sigil: 5 }, flags: {}, seen: {}, caught: {},
};
const key = "reliquary.save.v3";
const viewport = { width: 390, height: 844 };
const budget = 20;
// Bind opens a separate confirmation. Never authorize Yes. Ignore unrelated
// controls like the file picker, settings, directions and browser navigation.
const route = ["Inspect Emberkit", "Next", "Next", "Bind Emberkit", "No"];
const allowed = new Set([...route, "Back", "Cancel"]);
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function observe(page) {
  // Only semantic decision points count, not focus, elapsed time or overlays.
  const actions = await page.getByRole("button").evaluateAll((buttons) =>
    buttons.filter((b) => !b.disabled && b.getClientRects().length)
      .map((b) => b.getAttribute("aria-label") || b.innerText.trim()));
  const available = actions.filter((name) => allowed.has(name));
  assert.ok(available.length, `No reversible action in ${actions}`);
  if (available.includes("Inspect Emberkit")) return { state: "grove", available };
  if (available.includes("No")) return { state: "confirm", available };
  const count = await page.locator(".dialog-scene-starter .dialog-page-count").innerText();
  return { state: "inspection " + count, available };
}

// Breadth-first search over only transitions observed in this run. Walk
// back to the closest state with untried actions before repeating a path.
function choose(current, graph) {
  const queue = [{ state: current }];
  const visited = new Set([current]);
  for (const { state, first } of queue) {
    const edges = graph.get(state);
    const untried = edges.find((edge) => !edge.to);
    if (untried) return first ?? untried.name;
    for (const { name, to } of edges) {
      if (visited.has(to)) continue;
      visited.add(to);
      queue.push({ state: to, first: first ?? name });
    }
  }
  return [...graph.get(current)].sort((a, b) => a.count - b.count)[0].name;
}

async function exercise(page, baseUrl, run) {
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => run.errors.push(error.message));
  await page.goto(new URL("/game/manifest.json", baseUrl).href);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [key, fixture]);
  await page.goto(baseUrl);
  await button(page, "Continue").tap();
  await worldMap(page, "grove").waitFor();
  await button(page, "Inspect Emberkit").waitFor();
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const initial = await saved();
  assert.equal(initial.party.length, 0);
  const graph = new Map();
  const seen = new Set();
  const transitions = new Set();
  let current = await observe(page);
  seen.add(current.state);
  for (let i = 0; i < budget; i++) {
    const { state, available } = current;
    if (!graph.has(state)) {
      // On ties, try ordinary progression first.
      graph.set(state, [...available].sort((a, b) => Number(route.includes(b)) - Number(route.includes(a)))
        .map((name) => ({ name, count: 0 })));
    }
    const action = run.policy === "scripted" ? route[i % route.length] : choose(state, graph);
    const entry = { state, available, action };
    run.history.push(entry);
    assert.ok(available.includes(action), `${state} lacks ${action}`);
    const target = button(page, action);
    const { fullyVisible, hitOk } = await measureTargetVisibility(target);
    assert.ok(fullyVisible && hitOk, `${state} → ${action} must be visible and hittable`);
    await target.tap();
    // Wait for the actual UI to change, never infer success from a sent event.
    await page.waitForFunction((previous) => {
      const counter = document.querySelector(".dialog-scene-starter .dialog-page-count");
      if (previous === "grove") return !!counter;
      if (previous === "confirm") return !document.querySelector("dialog[open]");
      return !counter || "inspection " + counter.innerText !== previous;
    }, state);
    current = await observe(page);
    entry.to = current.state;
    assert.notEqual(entry.to, state, "input made no progress");
    if (action === "No" || action === "Cancel") assert.equal(entry.to, "grove");
    if (action === "Back") assert.equal(Number(entry.to.split(" ")[1]), Number(state.split(" ")[1]) - 1);
    assert.deepEqual(await saved(), initial, "reversible exploration must not change the saved game");
    const edgeInfo = graph.get(state).find((edge) => edge.name === action);
    if (edgeInfo.to) assert.equal(entry.to, edgeInfo.to, "repeated action changed destination");
    edgeInfo.to = entry.to;
    edgeInfo.count++;
    seen.add(entry.to);
    const edge = [state, action, entry.to].join(" → ");
    if (!transitions.has(edge)) {
      entry.screenshot = run.policy + "-" + (i + 1) + ".png";
      await page.screenshot({ path: join(output, entry.screenshot) });
      transitions.add(edge);
    }
  }
  assert.deepEqual(run.errors, []);
  if (run.policy === "explore" && process.argv.includes("--require-coverage")) {
    for (const edge of [
      "grove → Inspect Emberkit → inspection 1 / 3",
      "inspection 1 / 3 → Next → inspection 2 / 3",
      "inspection 1 / 3 → Cancel → grove",
      "inspection 2 / 3 → Next → inspection 3 / 3",
      "inspection 2 / 3 → Back → inspection 1 / 3",
      "inspection 3 / 3 → Bind Emberkit → confirm",
      "inspection 3 / 3 → Back → inspection 2 / 3",
      "inspection 3 / 3 → Cancel → grove",
      "confirm → No → grove",
    ]) assert.ok(transitions.has(edge), "Required pact transition missing: " + edge);
  }
  run.states = [...seen];
  run.transitions = [...transitions];
  run.recoveries = run.history.filter((step, i) => step.to === "grove" &&
    run.history[i + 1]?.to === "inspection 1 / 3").length;
  assert.ok(run.history.some((step, i) => step.action === "No" &&
    run.history[i + 1]?.to === "inspection 1 / 3"), "must decline and successfully retry");
}

await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const report = { fixture, viewport, budget, runs: [] };
try {
  for (const policy of ["scripted", "explore"]) {
    const run = { policy, history: [], errors: [] };
    report.runs.push(run);
    await withBrowser(async (page, context) => {
      run.browser = context.browser().version();
      try {
        await exercise(page, baseUrl, run);
      } catch (error) {
        run.errors.push(error.message);
        await page.screenshot({ path: join(output, policy + "-failure.png") }).catch(() => {});
        throw error;
      }
    }, { context: { viewport, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
    console.log(policy, run.history.length, "actions,", run.states.length, "states,", run.transitions.length, "transitions,", run.recoveries, "retries");
  }
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
