/**
 * Starts from a controlled chapter-complete v6 save. All walking, reading,
 * waiting, combat, binding and reopening use the same controls as players.
 * The test pins random draws for reproducible encounters and binding outcomes.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { isNight } from "../../src/game/world/world-time.ts";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { measureTargetVisibility, startStaticServer, withBrowser, worldMap } from "./helpers.mjs";

const output = process.env.RELIQUARY_SANCTUARY_EVIDENCE ?? "qa-evidence/exalted-sanctuaries";
const assetPaths = [
  "/game/props/cairn-hearth.png", "/game/props/meridian-basin.png",
  "/game/sprites/cairnmaw.png", "/game/sprites/vesperion.png",
  "/game/ui/affinity-crests.png",
];
const viewport = { width: 390, height: 844 };
const detailsOnly = process.env.RELIQUARY_SANCTUARY_DETAILS_ONLY === "1";
const traceEnabled = process.env.RELIQUARY_SANCTUARY_TRACE === "1";
const compactViewport = { width: 320, height: 568 };
const detailViewports = [
  compactViewport, { width: 390, height: 667 }, viewport, { width: 412, height: 915 },
  { width: 640, height: 320 }, { width: 844, height: 390 },
  { width: 1280, height: 800 }, { width: 1440, height: 900 },
];
await mkdir(output, { recursive: true });
const hostedUrl = process.env.RELIQUARY_SANCTUARY_URL;
const authorizedUrl = process.env.RELIQUARY_SANCTUARY_AUTH_URL;
if (authorizedUrl) {
  assert.ok(hostedUrl && new URL(authorizedUrl).origin === new URL(hostedUrl).origin, "preview access must target the same origin");
  assert.equal(traceEnabled, false, "record traces against local builds so they never contain preview access credentials");
}
const { server, baseUrl } = hostedUrl
  ? { server: null, baseUrl: new URL(hostedUrl).href }
  : await startStaticServer();
const shellResponse = authorizedUrl ? null : await fetch(baseUrl);
const report = {
  hostedUrl: hostedUrl ?? null,
  fixture: "Chapter-complete v6 save in Ashenbarrow, level-40 unevolved Mirewhelp and three Relic Sigils. Fixed random values keep travel and capture reproducible.",
  shellSha256: shellResponse ? createHash("sha256").update(await shellResponse.text()).digest("hex") : null,
  steps: [],
  navigation: [],
  artifacts: [],
  errors: [],
};

const fixture = {
  version: 6, worldRevision: 5, playerName: "Rowan", mapId: "ashenbarrow",
  x: 9, y: 14, dir: 3, gold: 120, playTime: 0,
  inventory: { relic_sigil: 3, panacea: 2, etherdrop: 2 },
  party: [makeBeast("mirewhelp", 40, { nickname: "Ford", random: () => 0.5 })], box: [],
  flags: { starter: true, trial: true, ending: true, ending_seen: true, defeated_slime_king: true, hollowmereLanternFound: true },
  seen: { mirewhelp: true }, caught: { mirewhelp: true }, worldMinutes: 390,
};

const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const phase = (page, name) => page.locator(`.battle-controls[data-battle-phase="${name}"]`);
const dialogue = (page) => page.locator(".dialog");

async function shot(page, name) {
  const file = `${name}.png`;
  const bytes = await page.screenshot({ path: join(output, file), animations: "disabled" });
  report.artifacts.push({ file, sha256: createHash("sha256").update(bytes).digest("hex") });
}

async function withJourneyBrowser(run, options) {
  return withBrowser(async (page, context) => {
    if (!traceEnabled) return run(page, context);
    await context.tracing.start({ screenshots: true, snapshots: true });
    try {
      return await run(page, context);
    } finally {
      await context.tracing.stop({ path: join(output, "sanctuary-trace.zip") });
    }
  }, options);
}

async function loadFixture(page, record) {
  if (authorizedUrl) {
    // Let the browser establish its temporary preview session before seeding
    // the test save. Keep access URLs out of all screenshots and reports.
    const response = await page.goto(authorizedUrl).catch(() => null);
    assert.ok(response?.ok() && new URL(page.url()).origin === new URL(baseUrl).origin, "unable to open the authorized preview");
    const shell = await response.body().catch(() => null);
    assert.ok(shell, "could not read the authenticated preview shell");
    report.shellSha256 = createHash("sha256").update(shell).digest("hex");
  }
  page.on("pageerror", (error) => report.errors.push(error.message));
  await page.addInitScript((initial) => {
    if (!localStorage.getItem("reliquary.save.v3")) {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(initial));
      localStorage.setItem("reliquary.battle-speed", "instant");
    }
    Math.random = () => 0.99;
  }, record);
  await page.goto(baseUrl);
  if (!report.clientModule) {
    report.clientModule = await page.evaluate(async () => {
      const script = document.querySelector('script[type="module"][src]');
      if (!script) throw new Error("Client module is missing");
      const url = new URL(script.src);
      if (url.origin !== location.origin) throw new Error("Client module was not served by the game");
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Client module returned ${response.status}`);
      const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
      return {
        path: url.pathname,
        sha256: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
      };
    });
  }
  await button(page, "Continue").tap();
  await worldMap(page, record.mapId).waitFor();
  assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith || window.__reliquary?.setBattlePhase)), false,
    "sanctuary qualification uses a build without test controls");
}

async function persistLocation(page) {
  await button(page, "Menu").tap();
  await button(page, "Save").tap();
  await button(page, "Menu").waitFor();
  return save(page);
}

async function walk(page, mapId, target, exitMapId) {
  let position = await persistLocation(page);
  assert.equal(position.mapId, mapId);
  const map = MAPS[mapId];
  const navigation = { from: mapId, target, destination: exitMapId ?? mapId, observations: [] };
  report.navigation.push(navigation);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const path = pathFor(map, position, target, position.flags);
    const finalStep = path.at(-1);
    const warp = finalStep?.warp ? path.pop() : undefined;
    const approach = path.at(-1) ?? position;
    for (const step of path) {
      await page.keyboard.press(step.key, { delay: 85 });
      // The eased tile animation should settle before the next separate key.
      await page.waitForTimeout(220);
    }

    // A dropped step can leave a held exit key pointing at a wall. Read the
    // actual approach tile via the player's Save action before holding it.
    position = await persistLocation(page);
    navigation.observations.push({ mapId: position.mapId, x: position.x, y: position.y,
      expected: [approach.x, approach.y] });
    if (exitMapId && position.mapId === exitMapId) return position;
    assert.equal(position.mapId, mapId, `unexpected map after walking to ${JSON.stringify(target)}`);
    if (position.x !== approach.x || position.y !== approach.y) continue;
    if (!warp) return position;
    assert.ok(exitMapId, `walking toward a warp requires an expected destination in ${mapId}`);

        const destination = worldMap(page, exitMapId);
    await page.keyboard.down(warp.key);
    let arrived;
    try {
      arrived = await destination.waitFor({ timeout: 5_000 }).then(() => true, () => false);
    } finally {
      await page.keyboard.up(warp.key);
    }
    if (!arrived) await shot(page, `route-wait-${mapId}-${attempt + 1}`);
    position = await persistLocation(page);
    navigation.observations.push({ mapId: position.mapId, x: position.x, y: position.y,
      waitedForDestination: arrived });
    if (position.mapId === exitMapId) return position;
    assert.equal(position.mapId, mapId, `wrong destination when exiting ${mapId}`);
    assert.equal(arrived, false, `the visible destination ${exitMapId} did not match the saved map`);
  }
  await shot(page, `route-failure-${mapId}-${target.x}-${target.y}`);
  throw new Error(`Could not walk to ${mapId} ${target.x},${target.y}: ${JSON.stringify(navigation)}`);
}

async function interact(page, direction = "KeyW") {
  // Each interaction faces the adjacent solid landmark before confirming.
  await page.keyboard.press(direction, { delay: 150 });
  await page.keyboard.press("KeyZ");
}

async function readDialogue(page, label) {
  const panel = dialogue(page);
  await panel.waitFor();
  const pages = [];
  for (let i = 0; i < 8 && await panel.isVisible(); i += 1) {
    pages.push(await panel.innerText());
    const next = panel.locator(".dialog-next");
    const name = await next.innerText();
    await next.tap();
    if (label && name === label) return pages;
  }
  if (label) throw new Error(`Dialogue did not offer "${label}": ${pages.join(" / ")}`);
  assert.equal(await panel.isVisible(), false);
  return pages;
}

async function engage(page, label, foe) {
  await interact(page);
  await readDialogue(page, label);
  await phase(page, "command").waitFor();
  await page.locator(".battler.foe").getByText(foe, { exact: true }).waitFor();
}

async function chooseRow(page, command, label) {
  await page.locator(`[data-command="${command}"]`).tap();
  const row = page.locator("[data-battle-row]").filter({ hasText: label });
  await row.tap();
  const apply = page.locator(".battle-submenu-apply");
  assert.match((await apply.getAttribute("aria-label")).replace(/^(Use |Bind with )/, ""), label);
  await apply.tap();
}

async function settleReward(page, species) {
  const reward = page.locator(".rq-progression-panel");
  await reward.waitFor();
  if (species) assert.match(await reward.innerText(), new RegExp(species));
  await reward.getByRole("button", { name: /^(Continue|Evolve later)$/ }).tap();
  if (species) {
    assert.match((await readDialogue(page)).join(" "), /accepts the compact/);
    const prompt = page.getByRole("dialog", { name: "Name your creature" });
    await prompt.getByRole("button", { name: `Keep ${species}`, exact: true }).tap();
  }
  await button(page, "Menu").waitFor();
}

async function random(page, draw) {
  await page.evaluate((value) => { Math.random = () => value; }, draw);
}

async function battleHistory(page) {
  await button(page, "Battle log").tap();
  const history = page.getByRole("dialog", { name: "Battle log" });
  const text = await history.innerText();
  await history.getByRole("button", { name: "Close", exact: true }).tap();
  return text;
}

function creature(record, id) {
  return [...record.party, ...record.box].find((beast) => beast.speciesId === id);
}

try {
  if (shellResponse) assert.ok(shellResponse.ok, `could not reach the game shell (HTTP ${shellResponse.status})`);
  if (!detailsOnly) await withJourneyBrowser(async (page, context) => {
    report.browser = context.browser().version();
    await loadFixture(page, fixture);
    await page.waitForFunction(async () => {
      if (!navigator.serviceWorker) return false;
      await navigator.serviceWorker.ready;
      return Boolean(navigator.serviceWorker.controller);
    }, null, { timeout: 45_000 });

    await walk(page, "ashenbarrow", { x: 12, y: 13 });
    await interact(page);
    await worldMap(page, "cairn_vault").waitFor();
    await shot(page, "cairn-vault");

    await walk(page, "cairn_vault", { x: 7, y: 4 });
    await interact(page);
    const sealed = await readDialogue(page);
    assert.match(sealed.join(" "), /hearth stays cold/i);
    assert.equal((await save(page)).flags.cairn_inscription_read, undefined);
    await walk(page, "cairn_vault", { x: 6, y: 7 });
    await interact(page);
    assert.match((await readDialogue(page)).join(" "), /Thorn Mark settles/);
    const learned = await save(page);
    assert.equal(learned.flags.cairn_inscription_read, true);
    assert.equal(learned.chronicle.counters["affinityResearch:dragon"], 1);
    await interact(page);
    await readDialogue(page);
    assert.equal((await save(page)).chronicle.counters["affinityResearch:dragon"], 1, "re-reading a clue cannot award again");

    await walk(page, "cairn_vault", { x: 7, y: 4 });
    await engage(page, "Call the keeper", "Cairnmaw");
    assert.match(await page.locator(".battle-hud").innerText(), /Cairn Breath/i, "Cairnmaw telegraphs its opening technique");
    await shot(page, "cairnmaw-intent");
    await random(page, 0.5);
    await chooseRow(page, "Skill", /^Brace/);
    await phase(page, "command").waitFor();
    assert.match(await battleHistory(page), /Cairnmaw[^\n]*Cairn Breath/i, "the AI executes its telegraphed technique");
    await random(page, 0.01);
    await button(page, "Flee").tap();
    await button(page, "Leave battle").tap();
    await button(page, "Leave").tap();
    const fled = await save(page);
    assert.equal(fled.flags.cairnmaw_trial_complete, undefined);
    assert.equal(fled.chronicle.lineages.cairnmaw.escapes, 1);

    await engage(page, "Call the keeper", "Cairnmaw");
    await random(page, 0.5);
    await chooseRow(page, "Skill", /^Restrain/);
    await phase(page, "command").waitFor();
    await random(page, 0.99);
    await chooseRow(page, "Bind", /Relic Sigil/);
    await phase(page, "command").waitFor();
    await random(page, 0.01);
    await chooseRow(page, "Bind", /Relic Sigil/);
    await shot(page, "cairnmaw-pact");
    const cairn = await save(page);
    assert.equal(cairn.flags.cairnmaw_trial_complete, true);
    assert.equal(cairn.chronicle.lineages.cairnmaw.captures, 1);
    assert.equal(cairn.chronicle.lineages.cairnmaw.defeats, 0);
    assert.equal(cairn.chronicle.counters["bindingFailure:cairnmaw"], 1);
    assert.equal(cairn.inventory.relic_sigil, 1);
    assert.equal(creature(cairn, "cairnmaw").level, 21);
    await settleReward(page, "Cairnmaw");

    await engage(page, "Call the keeper", "Cairnmaw");
    assert.equal(await page.locator('[data-command="Bind"]').getAttribute("aria-disabled"), "true",
      "the repeat fight cannot award a duplicate legendary companion");
    await random(page, 0.1);
    for (let attempt = 0; attempt < 8 && !await phase(page, "win").isVisible(); attempt += 1) {
      await phase(page, "command").waitFor();
      await button(page, "Strike").tap();
    }
    const rematch = await save(page);
    assert.equal(rematch.chronicle.lineages.cairnmaw.defeats, 1);
    assert.equal(rematch.chronicle.lineages.cairnmaw.captures, 1);
    assert.equal(rematch.gold, cairn.gold + 85);
    await settleReward(page);
    report.steps.push({ encounter: "Cairnmaw", level: 21, retriedAfterFlee: true, failedBindingCount: 1, bound: 1, defeatedOnRematch: 1 });
    console.log("[exalted-sanctuaries] Cairnmaw clue, retry, pact, and rematch passed.");

    await random(page, 0.99);
    await walk(page, "cairn_vault", { x: 7, y: 10 }, "ashenbarrow");
    await walk(page, "ashenbarrow", { x: 9, y: 15 }, "wildwood");
    await walk(page, "wildwood", { x: 10, y: 21 }, "briar_road");
    await walk(page, "briar_road", { x: 19, y: 10 }, "mirefen");
    await walk(page, "mirefen", { x: 19, y: 7 }, "crownpool");
    // Enter from the south while facing the basin. Its tile is walkable in
    // historical saves and remains so, so turning by walking would pass it.
    await walk(page, "crownpool", { x: 15, y: 12 });
    await page.keyboard.press("KeyW", { delay: 85 });
    await page.waitForTimeout(220);
    await page.keyboard.press("KeyZ");
    await worldMap(page, "meridian_well").waitFor();
    await shot(page, "meridian-well-day");

    await walk(page, "meridian_well", { x: 6, y: 7 });
    await interact(page);
    assert.match((await readDialogue(page)).join(" "), /finish the line with the name learned/i);
    const inscription = await save(page);
    assert.equal(inscription.chronicle.counters["affinityResearch:celestial"], 1);

    await walk(page, "meridian_well", { x: 7, y: 4 });
    await interact(page);
    const daylight = await readDialogue(page);
    assert.match(daylight.join(" "), /Daylight washes out/i);
    assert.equal(isNight((await save(page)).worldMinutes), false);

    await walk(page, "meridian_well", { x: 8, y: 6 });
    await interact(page, "KeyD");
    await readDialogue(page, "Wait for night");
    assert.equal(isNight((await save(page)).worldMinutes), true);
    await shot(page, "meridian-well-night");
    await walk(page, "meridian_well", { x: 7, y: 4 });
    await engage(page, "Answer the star", "Vesperion");
    await random(page, 0.5);
    await chooseRow(page, "Skill", /^Restrain/);
    await phase(page, "command").waitFor();
    assert.match(await page.locator(".battle-hud").innerText(), /Star Decree/i, "Vesperion telegraphs its second turn");
    await shot(page, "vesperion-intent");
    // The previous hit may expose this weakened lead. A Panacea keeps the
    // lead in the planned signature turn without replacing its condition.
    await chooseRow(page, "Item", /^Panacea/);
    await phase(page, "command").waitFor();
    assert.match(await battleHistory(page), /Vesperion[^\n]*Star Decree/i);
    await random(page, 0.01);
    await chooseRow(page, "Bind", /Relic Sigil/);
    const star = await save(page);
    assert.equal(star.flags.vesperion_trial_complete, true);
    assert.equal(star.chronicle.lineages.vesperion.captures, 1);
    assert.equal(star.inventory.relic_sigil, 0);
    assert.equal(creature(star, "vesperion").level, 25);
    await shot(page, "vesperion-pact");
    await settleReward(page, "Vesperion");

    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await button(page, "Continue").tap();
    await worldMap(page, "meridian_well").waitFor();
    const reopened = await persistLocation(page);
    assert.equal(reopened.party[0].uid, fixture.party[0].uid);
    assert.equal(creature(reopened, "cairnmaw").uid, creature(cairn, "cairnmaw").uid);
    assert.equal(creature(reopened, "vesperion").uid, creature(star, "vesperion").uid);
    assert.deepEqual(reopened.chronicle.lineages, star.chronicle.lineages);
    assert.equal(reopened.inventory.relic_sigil, 0);
    const offlineAssets = await page.evaluate((paths) => Promise.all(paths.map(async (path) => {
      const response = await fetch(path);
      const bitmap = await createImageBitmap(await response.blob());
      const asset = { path, status: response.status, width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return asset;
    })), assetPaths);
    assert.ok(offlineAssets.every(({ status, width, height }) => status === 200 && width > 0 && height > 0));
    await shot(page, "meridian-offline-reopened");
    report.steps.push({ encounter: "Vesperion", level: 25, gatedByDay: true, bound: 1, reopenedOffline: true, offlineAssets });
    assert.deepEqual(report.errors, []);
  }, { context: { viewport, isMobile: true, hasTouch: true, serviceWorkers: "allow", reducedMotion: "reduce" } });

  await withBrowser(async (page) => {
    const compact = { ...fixture, mapId: "cairn_vault", x: 7, y: 4,
      flags: { ...fixture.flags, cairn_inscription_read: true } };
    await loadFixture(page, compact);
    await engage(page, "Call the keeper", "Cairnmaw");
    await page.locator('[data-command="Skill"]').tap();
    const rows = page.locator("[data-battle-row]");
    assert.equal(await rows.count(), 6, "four equipped techniques, Brace, and Restrain remain directly reachable");
    const last = rows.last();
    assert.match(await last.innerText(), /Restrain/i);
    await last.tap();
    await phase(page, "skills").waitFor();
    await page.locator(".battle-submenu-details").tap();
    const details = page.locator("#battle-details-dialog");
    await details.waitFor({ state: "visible" });
    assert.match(await details.innerText(), /Element\s+Neutral/);
    const geometryMatrix = [];
    for (const size of detailViewports) {
      await page.setViewportSize(size);
      const label = `${size.width}x${size.height}`;
      const affinity = details.locator(".battle-details-meta-row").filter({ hasText: "Element" });
      await affinity.scrollIntoViewIfNeeded();
      const affinityGeometry = await measureTargetVisibility(affinity);
      assert.ok(affinityGeometry.fullyVisible && affinityGeometry.hitOk,
        `the current technique affinity must be reachable at ${label} ${JSON.stringify(affinityGeometry)}`);
      const controls = [];
      const close = details.getByRole("button", { name: "Close", exact: true });
      const closeGeometry = await measureTargetVisibility(close);
      assert.ok(closeGeometry.fullyVisible && closeGeometry.hitOk && closeGeometry.box.height >= 44);
      if (size === compactViewport || size.width === 640) await shot(page, `cairnmaw-details-${label}-200`);
      await close.tap();
      for (const name of ["details", "apply", "back"]) {
        const cssClass = name === "back" ? ".battle-back" : `.battle-submenu-${name}`;
        const geometry = await measureTargetVisibility(page.locator(cssClass));
        assert.ok(geometry.fullyVisible && geometry.hitOk && geometry.box.height >= 44,
          `the ${name} touch action must remain reachable after closing details at ${label} ${JSON.stringify(geometry)}`);
        controls.push({ name, ...geometry.box });
      }
      await page.locator(".battle-submenu-details").tap();
      geometryMatrix.push({ ...size, controls });
    }
    await page.setViewportSize(compactViewport);
    await details.getByRole("button", { name: "Close", exact: true }).tap();
    await page.locator(".battle-submenu-apply").tap();
    await phase(page, "command").waitFor();
    assert.match(await battleHistory(page), /Restrain/);
    report.steps.push({ textScale: 2, skillRows: 6, lastTechniqueExecuted: "Restrain", geometry: geometryMatrix });
  }, { textScale: 2, context: { viewport: compactViewport, isMobile: true, hasTouch: true, reducedMotion: "reduce" } });
} catch (error) {
  report.errors.push(error.stack ?? String(error));
  throw error;
} finally {
  server?.close();
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(detailsOnly ? "[exalted-sanctuaries] 200% touch passed." : "[exalted-sanctuaries] Clues, retry, telegraphs, unique binding, night travel, offline reload, and 200% touch passed.");
