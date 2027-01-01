/**
 * Keyboard, pointer and touch parity for the battle command surface:
 * preview updates the highlight and details without spending a turn, the
 * logical grid matches the visible slots, unavailable commands stay inert,
 * and opening the battle log never changes combat phase.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { measureTargetVisibility, startStaticServer, waitForGameBoot, withBrowser } from "./helpers.mjs";

const SAVE = {
  version: 3,
  worldRevision: 1,
  playerName: "Rowan",
  mapId: "elderhall",
  x: 12,
  y: 14,
  dir: 0,
  gold: 120,
  playTime: 0,
  party: [
    {
      uid: "input-lead",
      speciesId: "briarling",
      nickname: "Briarling",
      level: 5,
      exp: 0,
      hp: 23,
      mp: 17,
      ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 },
      temperament: "fierce",
      skills: ["nip", "rootgrasp"],
      status: null,
      statusTurns: 0,
    },
  ],
  box: [],
  inventory: { tonic: 2, etherdrop: 2, common_sigil: 2 },
  flags: { starter: true },
  seen: { briarling: true, galeskip: true },
  caught: { briarling: true },
};

const { server, baseUrl } = await startStaticServer(0);

async function bootBattle(page) {
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto(baseUrl, { waitUntil: "load" });
  await page.evaluate((save) => localStorage.setItem("reliquary.save.v3", JSON.stringify(save)), SAVE);
  await page.reload({ waitUntil: "load" });
  await waitForGameBoot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForSelector(".hud-menu", { timeout: 20_000 });
  await page.waitForFunction(() => typeof window.__reliquary?.startBattleWith === "function");
  await page.mouse.move(0, 0); // keep Continue's pointer position from previewing a battle slot
  await page.evaluate(() => window.__reliquary.startBattleWith("briarling", "galeskip", [5, 4]));
  await page.waitForSelector(".battle-controls[data-battle-phase='command']");
  await page.waitForTimeout(120);
}

const phase = (page) => page.locator(".battle-controls").getAttribute("data-battle-phase");
const title = (page) => page.locator(".battle-selection-title:visible").first().innerText();
const selected = (page) => page.locator(".battle-action.is-selected").getAttribute("data-command");
const command = (page, id) => page.locator(`[data-command="${id}"]`);

async function stableCommandBoxes(page, destination) {
  // A breakpoint can update the grid before its parent finishes resizing.
  // Sample both buttons in one layout, and never wait on the desired alignment.
  return page.locator(".battle-action-grid").evaluate(async (grid, id) => {
    const box = (name) => {
      const element = grid.querySelector(`[data-command="${name}"]`);
      if (!element) throw new Error(`Missing command ${name}`);
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    let previous, repeats = 0;
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (!grid.isConnected) throw new Error("Battle grid detached during resize");
      const pair = { strike: box("Strike"), below: box(id) };
      const signature = JSON.stringify(pair);
      repeats = signature === previous ? repeats + 1 : 0;
      if (repeats === 2) return pair;
      previous = signature;
    }
    throw new Error(`Battle geometry did not settle: ${previous}`);
  }, destination, { timeout: 4000 });
}

async function checkVerticalNavigation(page, destination, screenshotName) {
  await command(page, "Strike").focus();
  const { strike, below } = await stableCommandBoxes(page, destination);
  assert.ok(strike.width > 0 && strike.height > 0 && below.width > 0 && below.height > 0,
    "expected both command buttons to render");
  assert.ok(Math.abs(strike.x - below.x) <= 1 && below.y > strike.y,
    `${destination} must appear below Strike: ${JSON.stringify({ strike, below })}`);

  await page.keyboard.press("ArrowDown");
  const evidence = process.env.RELIQUARY_BROWSER_ARTIFACTS;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.screenshot({ path: join(evidence, `${screenshotName}.png`) });
  }
  assert.equal(await selected(page), destination, `Down from Strike must select ${destination}`);
  assert.equal(await command(page, destination).evaluate((el) => el === document.activeElement), true);
  assert.equal(await title(page), destination === "Item" ? "Pack" : destination);
  assert.equal(await phase(page), "command", "navigation previews without executing an action");
}

try {
  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 1536, height: 864 });
    await bootBattle(page);
    assert.equal(await selected(page), "Strike", "engine selection starts on Strike");
    assert.equal(await title(page), "Strike");

    assert.match(await page.locator(".battle-status-card.me").innerText(), /Grass/);
    assert.match(await page.locator(".battle-status-card.foe").innerText(), /Wind/);
    assert.match(await page.locator(".battle-status-card.me").getAttribute("aria-label"), /Grass/);
    await page.keyboard.press("h");
    const openingLog = page.getByRole("dialog", { name: "Battle log" });
    await openingLog.waitFor({ timeout: 3_000 });
    assert.match(await openingLog.innerText(), /Galeskip/i, "the opening encounter should be in the log");
    await page.keyboard.press("Escape");
    await openingLog.waitFor({ state: "hidden" });
    assert.equal(await command(page, "Strike").evaluate((el) => el === document.activeElement), true);

    // The two-column dock stays entirely to the right of the foreground.
    const dock = await page.locator(".battle-controls").boundingBox();
    assert.ok(dock.x > 1536 * .6 && dock.y > 864 * .57, "the field stays visible behind the commands");
    await checkVerticalNavigation(page, "Item", "battle-command-wide");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    assert.equal(await selected(page), "Skill");
    assert.equal(await title(page), "Skills");
    await page.keyboard.press("ArrowDown");
    assert.equal(await selected(page), "Bind", "down from Skill lands on Bind");
    await page.keyboard.press("ArrowDown");
    assert.equal(await selected(page), "Flee");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await selected(page), "Party");
    await page.keyboard.press("ArrowUp");
    assert.equal(await selected(page), "Item");
    await page.keyboard.press("ArrowUp");
    assert.equal(await selected(page), "Strike");

    // Pointer hover previews without acting.
    await page.hover('[data-command="Item"]');
    assert.equal(await selected(page), "Item");
    assert.equal(await title(page), "Pack");
    await page.keyboard.press("ArrowRight");
    assert.equal(await selected(page), "Bind");
    await page.keyboard.press("ArrowUp");
    assert.equal(await selected(page), "Skill", "arrow keys still work after hover");
    assert.equal(await title(page), "Skills");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await selected(page), "Strike");

    // Keyboard confirm executes exactly one turn.
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const p = document.querySelector(".battle-controls")?.getAttribute("data-battle-phase");
      return p === "command" || p === "win" || p === "lose";
    });
    const recapCount = await page.locator(".battle-controls-body .battle-recap li, #battle-recap-panel .battle-recap li").count();
    assert.ok(recapCount <= 8, `recap bounded: ${recapCount}`);

    // The log opens without changing phase. Escape closes it without cancelling battle.
    await page.evaluate(() => window.__reliquary.setBattlePhase("command"));
    await page.waitForSelector(".battle-controls[data-battle-phase='command']");
    await page.keyboard.press("h");
    await page.waitForSelector("#battle-recap-panel");
    assert.equal(await phase(page), "command", "details must not change phase");
    assert.ok(await page.locator("#battle-recap-panel .battle-recap").isVisible());
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#battle-recap-panel"));
    assert.equal(await phase(page), "command", "closing details must not cancel the battle");

    // Restricted encounter: fixed six slots, Bind/Flee inert, identity preserved.
    await page.evaluate(() => window.__reliquary.setBattleRestrictions({ canBind: false, canFlee: false }));
    await page.waitForSelector(".battle-controls[data-battle-phase='command']");
    const slots = await page.evaluate(() => [...document.querySelectorAll(".battle-action")].map((el) => ({
      command: el.getAttribute("data-command"),
      disabled: el.getAttribute("aria-disabled"),
      label: el.getAttribute("aria-label"),
    })));
    assert.deepEqual(slots.map((slot) => slot.command), ["Strike", "Skill", "Item", "Bind", "Party", "Flee"]);
    assert.equal(slots.find((slot) => slot.command === "Bind")?.disabled, "true");
    assert.equal(slots.find((slot) => slot.command === "Flee")?.disabled, "true");
    assert.match(slots.find((slot) => slot.command === "Bind")?.label ?? "", /not offered/i);

    await page.locator('[data-command="Strike"]').focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    assert.equal(await selected(page), "Bind", "disabled slot remains reachable for its explanation");
    assert.equal(await title(page), "Bind");
    assert.match(await page.locator(".battle-selection-note").innerText(), /Only eligible wild/i);
    await page.keyboard.press("ArrowLeft");
    assert.equal(await selected(page), "Item", "navigation agrees with the visible grid around disabled cells");
    await page.keyboard.press("ArrowRight");
    await page.locator('[data-command="Bind"]').click({ force: true });
    await page.waitForTimeout(250);
    assert.equal(await phase(page), "command", "disabled Bind must not open a submenu or act");
    // Z is a supported confirm key; while an inert slot owns the visible
    // highlight it must not execute the last live engine index.
    await page.keyboard.press("z");
    await page.waitForTimeout(250);
    assert.equal(await phase(page), "command", "Z must stay inert for a disabled visible selection");
    await page.locator('[data-command="Strike"]').focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const p = document.querySelector(".battle-controls")?.getAttribute("data-battle-phase");
      return p === "command" || p === "win" || p === "lose";
    }, null, { timeout: 15_000 });
    console.log("[battle-input-parity] ok keyboard grid, preview, disabled slots, details");
  });

  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await bootBattle(page);
    await checkVerticalNavigation(page, "Item", "battle-command-portrait");
    await page.keyboard.press("ArrowRight");
    assert.equal(await selected(page), "Bind", "Right from Item must select Bind in portrait");

    // The same live encounter responds to rotation without a reload.
    await page.setViewportSize({ width: 844, height: 390 });
    assert.equal(await selected(page), "Bind", "rotation preserves the selected command identity");
    await checkVerticalNavigation(page, "Bind", "battle-command-landscape");
    const dock = await page.locator(".battle-controls").boundingBox();
    const status = await page.locator(".battle-status-zone").boundingBox();
    assert.ok(dock.x > 844 * .5, "sideways controls leave the companion clear");
    assert.ok(dock.y > status.y + status.height + 390 * .16, "the foe fits above the sideways controls");

    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => window.__reliquary.setBattleRestrictions({ canBind: false, canFlee: false }));
    await checkVerticalNavigation(page, "Item", "battle-command-narrow-portrait");
    await page.keyboard.press("ArrowRight");
    assert.equal(await selected(page), "Bind", "portrait navigation includes unavailable commands");
    assert.equal(await command(page, "Bind").getAttribute("aria-disabled"), "true");
    await page.keyboard.press("z");
    assert.equal(await phase(page), "command", "unavailable Bind remains inert in portrait");
    console.log("[battle-input-parity] ok portrait and landscape grid, rotation, focus and disabled commands");
  });

  // Compact keyboard list navigation must scroll the focused row into view.
  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await bootBattle(page);
    await page.locator('[data-command="Item"]').click();
    await page.waitForSelector(".battle-controls[data-battle-phase='items']");
    assert.equal(await page.locator('[data-battle-row="0"]').evaluate((row) => row === document.activeElement), true,
      "opening the Pack immediately focuses the selected row");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    const scrolled = await page.evaluate(() => {
      const selected = document.querySelector(".battle-controls-body .active");
      const body = document.querySelector(".battle-controls-body");
      if (!selected || !body) return null;
      const s = selected.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return {
        text: selected.textContent,
        scrollTop: body.scrollTop,
        visible: s.top >= b.top - 1 && s.bottom <= b.bottom + 1,
      };
    });
    assert.ok(scrolled, "compact item list probe missing");
    assert.match(scrolled.text ?? "", /Etherdrop/);
    assert.ok(scrolled.scrollTop > 0, "focused row must scroll the submenu body");
    assert.equal(scrolled.visible, true, "focused row must be fully visible");
    console.log("[battle-input-parity] ok submenu keyboard scroll");
  });

  // Touch family: tap targets actuate and the log is available immediately.
  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const context = page.context();
    await context.addInitScript(() => { Math.random = () => 0.5; });
    await bootBattle(page);
    assert.equal(await page.locator(".battle-key-hints").isVisible(), false, "keyboard hints hidden on touch");
    const log = page.getByRole("button", { name: "Battle log" });
    const logBounds = await log.boundingBox();
    assert.ok(logBounds && logBounds.width >= 44 && logBounds.height >= 44, "battle log is a comfortable touch target");
    await log.tap();
    assert.equal(await phase(page), "command", "opening the log with touch must preserve the current turn");
    await page.getByRole("button", { name: "Close" }).tap();
    assert.equal(await log.evaluate((el) => el === document.activeElement), true);
    await page.locator('[data-command="Skill"]').tap();
    await page.waitForSelector(".battle-controls[data-battle-phase='skills']");
    assert.equal(await phase(page), "skills");
    await page.locator('[data-battle-row="0"]').tap();
    assert.equal(await phase(page), "skills", "touch preview must not spend a turn before cancellation");
    await page.locator(".battle-back").tap();
    await page.waitForSelector(".battle-controls[data-battle-phase='command']");
    await page.locator('[data-command="Skill"]').tap();
    await page.waitForSelector(".battle-controls[data-battle-phase='skills']");
    await page.locator('[data-battle-row="1"]').tap();
    assert.equal(await phase(page), "skills", "touch row selection previews without committing the action");
    assert.equal(await title(page), "Rootgrasp", "the previewed row and details stay in sync");
    const detailsToggle = page.locator(".battle-submenu-details");
    await detailsToggle.waitFor({ state: "visible" });
    await detailsToggle.tap();
    assert.equal(await detailsToggle.getAttribute("aria-expanded"), "true");
    const fullDetails = page.locator("#battle-details-dialog");
    await fullDetails.waitFor({ state: "visible" });
    assert.equal(await page.locator(".battle-details").count(), 1, "the selected action has one details panel");
    assert.equal(await page.locator(".battle-controls").evaluate((controls) => controls.inert), true,
      "the reading panel owns input while open");
    assert.match(await fullDetails.innerText(), /Element\s+Grass/i);
    assert.match(await fullDetails.innerText(), /Power\s+35/i);
    assert.match(await fullDetails.innerText(), /Accuracy\s+\d+(?:\.\d+)?%/i);
    const detailGeometry = await measureTargetVisibility(fullDetails);
    assert.ok(detailGeometry.fullyVisible && detailGeometry.hitOk,
      `expanded Details drawer must be visible and reachable ${JSON.stringify(detailGeometry)}`);
    const closeGeometry = await measureTargetVisibility(fullDetails.getByRole("button", { name: "Close", exact: true }));
    assert.ok(closeGeometry.fullyVisible && closeGeometry.hitOk && closeGeometry.box.height >= 44);
    await page.mouse.click(8, 8);
    await page.keyboard.press("z");
    await page.keyboard.press("ArrowDown");
    assert.equal(await phase(page), "skills", "outside click and confirm cannot spend the selected skill");
    assert.match(await fullDetails.innerText(), /Rootgrasp/, "reading keys leave the selected skill intact");
    if (process.env.RELIQUARY_BROWSER_ARTIFACTS) {
      await mkdir(process.env.RELIQUARY_BROWSER_ARTIFACTS, { recursive: true });
      await page.screenshot({ path: join(process.env.RELIQUARY_BROWSER_ARTIFACTS, "battle-submenu-full-details-390x844.png") });
    }
    await page.keyboard.press("Escape");
    assert.equal(await phase(page), "skills", "closing details must leave the previewed action intact");
    assert.equal(await detailsToggle.getAttribute("aria-expanded"), "false");
    const apply = page.locator(".battle-submenu-apply");
    await apply.waitFor({ state: "visible" });
    assert.match(await apply.getAttribute("aria-label"), /Rootgrasp/);
    await apply.tap();
    await page.waitForFunction(() => document.querySelector(".battle-controls")?.getAttribute("data-battle-phase") !== "skills");
    await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.getAttribute("data-battle-phase")));
    await page.getByRole("button", { name: "Battle log" }).tap();
    const battleLog = page.getByRole("dialog", { name: "Battle log" });
    await battleLog.waitFor();
    assert.match(await battleLog.innerText(), /Rootgrasp/, "Apply executes the exact previewed technique");
    console.log("[battle-input-parity] ok touch tap targets and hints");
  }, { context: { hasTouch: true } });

  // At compact landscape size with enlarged text, every forced-switch row is
  // keyboard reachable and scrolls fully into view, including unavailable rows.
  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await bootBattle(page);
    await page.evaluate(() => window.__reliquary.seedForcedSwitch(6));
    await page.waitForSelector(".battle-controls[data-battle-phase='party']");
    assert.equal(await page.locator(".battle-back").count(), 0, "forced switching cannot be cancelled");
    assert.equal(await page.locator(".battle-submenu-details").count(), 1,
      "forced switching has one Details action for the selected companion");
    const rows = page.locator("[data-battle-row]");
    assert.equal(await rows.count(), 6);
    assert.equal(await rows.first().getAttribute("aria-disabled"), "true");
    assert.equal(await rows.first().evaluate((el) => el.matches(":disabled")), false,
      "unavailable rows remain focusable for details");
    await rows.first().focus();
    assert.equal(await page.locator(".battle-submenu-apply").isDisabled(), true,
      "Apply stays disabled for the fainted active companion");
    for (let index = 1; index < 6; index += 1) {
      await page.keyboard.press("ArrowDown");
      await page.waitForFunction((rowIndex) => {
        const selected = document.querySelector(`[data-battle-row="${rowIndex}"]`);
        return selected === document.activeElement;
      }, index);
      const active = page.locator(`[data-battle-row="${index}"]`);
      assert.equal(await active.evaluate((el) => el === document.activeElement), true, `party row ${index} receives keyboard focus`);
      const visible = await active.evaluate((el) => {
        const row = el.getBoundingClientRect();
        const scroll = document.querySelector(".battle-controls-body");
        const body = scroll.getBoundingClientRect();
        const rect = (selector) => {
          const element = document.querySelector(selector);
          const box = element.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, height: box.height };
        };
        return {
          fullyVisible: row.top >= body.top - 1 && row.bottom <= body.bottom + 1,
          rowTop: row.top,
          rowBottom: row.bottom,
          bodyTop: body.top,
          bodyBottom: body.bottom,
          scrollTop: scroll.scrollTop,
          scrollHeight: scroll.scrollHeight,
          clientHeight: scroll.clientHeight,
          controls: rect(".battle-controls"),
          main: rect(".battle-dock-main"),
          panel: rect(".battle-command-panel"),
          actions: rect(".battle-controls-actions"),
        };
      });
      assert.equal(visible.fullyVisible, true, `party row ${index} scrolls into view ${JSON.stringify(visible)}`);
    }
    const lastName = await rows.nth(5).locator(".cmd-party-name").innerText();
    assert.equal(await title(page), lastName, "the focused companion and details stay in sync");
    assert.equal(await page.locator(".battle-submenu-apply").isDisabled(), false,
      "Apply becomes available for an able reserve");
    if (process.env.RELIQUARY_BROWSER_ARTIFACTS) {
      await mkdir(process.env.RELIQUARY_BROWSER_ARTIFACTS, { recursive: true });
      await page.screenshot({ path: join(process.env.RELIQUARY_BROWSER_ARTIFACTS, "battle-forced-switch-640x320-200.png") });
    }
  }, { textScale: 2, context: { hasTouch: true, reducedMotion: "reduce" } });

  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await bootBattle(page);
    for (const control of await page.locator(".battle-action, .battle-details-toggle").all()) {
      const appearance = await measureTargetVisibility(control);
      assert.ok(appearance.fullyVisible && appearance.hitOk && appearance.box.height >= 44,
        `control must remain reachable at 200% text: ${await control.innerText()} ${JSON.stringify(appearance)}`);
    }
    assert.equal(await page.locator(".battle-status-elements").count(), 2);
    await checkVerticalNavigation(page, "Bind", "battle-command-narrow-200");
    await page.setViewportSize({ width: 390, height: 844 });
    // The short, enlarged portrait uses three columns. Wait for the actual
    // tall grid to settle before measuring and driving its two-column layout.
    const grid = page.locator(".battle-action-grid");
    const readLayout = (element) => ({
      width: innerWidth,
      height: innerHeight,
      columns: getComputedStyle(element).getPropertyValue("--battle-command-columns").trim(),
    });
    const before = await grid.evaluate(readLayout);
    await page.waitForFunction(() => {
      const element = document.querySelector(".battle-action-grid");
      return innerWidth === 390 && innerHeight === 844 && element &&
        getComputedStyle(element).getPropertyValue("--battle-command-columns").trim() === "2";
    }, null, { timeout: 3_000 }).catch(async (error) => {
      const after = await grid.evaluate(readLayout);
      throw new Error(`Tall 200% battle grid did not settle: ${JSON.stringify({ before, after })}`, { cause: error });
    });
    console.log(`[battle-input-parity] tall 200% resize first layout ${JSON.stringify(before)}`);
    await checkVerticalNavigation(page, "Item", "battle-command-tall-portrait-200");
    console.log("[battle-input-parity] ok narrow double-text controls and focus");
  }, { textScale: 2, context: { hasTouch: true, reducedMotion: "reduce" } });

  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await bootBattle(page);
    await page.locator('[data-command="Skill"]').tap();
    await page.waitForSelector(".battle-controls[data-battle-phase='skills']");
    await page.locator('[data-battle-row="1"]').tap();
    await page.locator(".battle-submenu-details").tap();
    const fullDetails = page.locator("#battle-details-dialog");
    await fullDetails.waitFor({ state: "visible" });
    assert.match(await fullDetails.innerText(), /Power\s+35/i);
    const accuracy = fullDetails.locator(".battle-details-meta-row").filter({ hasText: "Accuracy" });
    await accuracy.scrollIntoViewIfNeeded();
    const accuracyGeometry = await measureTargetVisibility(accuracy);
    assert.ok(accuracyGeometry.fullyVisible && accuracyGeometry.hitOk,
      `short-landscape Accuracy row must be reachable ${JSON.stringify(accuracyGeometry)}`);
    await page.keyboard.press("Escape");
    await fullDetails.waitFor({ state: "hidden" });
    for (const control of [page.locator(".battle-submenu-apply"), page.locator(".battle-back")]) {
      const geometry = await measureTargetVisibility(control);
      assert.ok(geometry.fullyVisible && geometry.hitOk,
        `short-landscape action remains reachable ${JSON.stringify(geometry)}`);
    }
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    const chosenName = page.locator('[data-battle-row="1"] .cmd-skill-name');
    await chosenName.scrollIntoViewIfNeeded();
    const chosenGeometry = await measureTargetVisibility(chosenName);
    assert.ok(chosenGeometry.fullyVisible && chosenGeometry.hitOk,
      `short-landscape skill name remains readable at 200% text ${JSON.stringify(chosenGeometry)}`);
    await page.locator(".battle-submenu-details").tap();
    await fullDetails.waitFor();
    await accuracy.scrollIntoViewIfNeeded();
    const enlargedAccuracy = await measureTargetVisibility(accuracy);
    assert.ok(enlargedAccuracy.fullyVisible && enlargedAccuracy.hitOk,
      `short-landscape Accuracy remains readable at 200% text ${JSON.stringify(enlargedAccuracy)}`);
  }, { context: { hasTouch: true } });

  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await bootBattle(page);
    await page.evaluate(() => window.__reliquary.seedForcedSwitch(2));
    await page.waitForSelector(".battle-controls[data-battle-phase='party']");
    const reserve = page.locator('[data-battle-row="1"]');
    await reserve.focus();
    const geometry = await reserve.evaluate((row) => {
      const box = row.getBoundingClientRect();
      const body = document.querySelector(".battle-controls-body");
      const clip = body.getBoundingClientRect();
      return {
        rowHeight: box.height,
        rowTop: box.top,
        rowBottom: box.bottom,
        clipTop: clip.top,
        clipBottom: clip.bottom,
      };
    });
    assert.ok(geometry.rowHeight <= geometry.clipBottom - geometry.clipTop,
      `compact forced-switch viewport must fit the selected row: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.rowTop >= geometry.clipTop - 1 && geometry.rowBottom <= geometry.clipBottom + 1,
      `compact forced-switch row must remain fully visible: ${JSON.stringify(geometry)}`);
    console.log("[battle-input-parity] ok 568x320 forced-switch row reachability");
  }, { context: { hasTouch: true } });

  console.log("[battle-input-parity] parity complete");
} finally {
  server.close();
}
