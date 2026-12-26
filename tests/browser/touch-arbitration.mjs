import assert from "node:assert/strict";
import { isElderhallCandidateBuild } from "../../src/game/build-flags.ts";
import { MAPS } from "../../src/game/maps.ts";
import { walkTo } from "../../scripts/natural-journey-controls.mjs";
import { startStaticServer, withBrowser, waitForGameBoot } from "./helpers.mjs";

const { server, baseUrl } = await startStaticServer(0);
const singleDialogueControls = isElderhallCandidateBuild();

try {
  await withBrowser(async (page) => {
    const advance = (name = "Next") => singleDialogueControls
      ? page.locator(".dialog").getByRole("button", { name, exact: true })
      : page.getByRole("button", { name: `A — ${name}`, exact: true });
    const back = (name = "Back") => singleDialogueControls
      ? page.locator(".dialog").getByRole("button", { name, exact: true })
      : page.getByRole("button", { name: `B — ${name}`, exact: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await waitForGameBoot(page);
    await page.click("text=Start");
    await page.waitForSelector(".dialog", { timeout: 10_000 });
    const dialogChrome = await page.evaluate(() => ({
      explore: document.querySelector(".game-root")?.classList.contains("has-explore-touch"),
      dialogTouch: document.querySelector(".game-root")?.classList.contains("has-dialog-touch"),
      dpad: document.querySelector(".touch .dpad") != null,
      ab: document.querySelector(".touch .ab") != null,
    }));
    assert.equal(dialogChrome.explore, false, "no walk pad during dialogue");
    assert.equal(dialogChrome.dialogTouch, !singleDialogueControls, "dialogue uses the active world’s control layout");
    assert.equal(dialogChrome.dpad, false, "N/W/E/S hidden while Next is shown");
    assert.equal(dialogChrome.ab, !singleDialogueControls, "only the legacy layout adds a dialogue touch row");
    assert.equal(await advance().count(), 1);
    const firstPage = await page.locator(".dialog-text").innerText();
    const firstNextBox = await advance().boundingBox();
    assert.ok(firstNextBox, "Next is reachable on the first page");
    assert.equal(await page.getByRole("button", { name: /^B —/ }).count(), 0,
      "unavailable first-page Back is absent from the touch controls");
    assert.equal(await page.locator(".dialog-back").count(), 0,
      "unavailable first-page Back is absent from the panel");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".dialog-text").innerText(), firstPage);
    await advance().tap();
    assert.notEqual(await page.locator(".dialog-text").innerText(), firstPage, "Next advances one page");
    const secondNextBox = await advance().boundingBox();
    assert.ok(secondNextBox, "Next remains reachable after advancing");
    for (const key of ["x", "y", "width", "height"])
      assert.ok(Math.abs(firstNextBox[key] - secondNextBox[key]) <= 1,
        `Next keeps its touch position across pages (${key})`);
    assert.equal(await back().count(), 1,
      "Back appears when a prior page exists");
    await back().tap();
    assert.equal(await page.locator(".dialog-text").innerText(), firstPage);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".dialog-text").innerText(), firstPage,
      "Escape remains inert on the first page after Back");

    for (let i = 0; i < 16; i += 1) {
      if ((await page.locator(".dialog").count()) === 0) break;
      await page.locator(".dialog-next").click().catch(() => page.keyboard.press("Enter"));
      await page.waitForTimeout(80);
    }
    await page.waitForSelector(".hud-menu");
    const worldChrome = await page.evaluate(() => ({
      explore: document.querySelector(".game-root")?.classList.contains("has-explore-touch"),
      dpad: document.querySelector(".touch .dpad") != null,
    }));
    assert.equal(worldChrome.explore, true, "walk pad returns in overworld");
    assert.equal(worldChrome.dpad, true);
    assert.equal(await page.getByRole("button", { name: "B — Cancel", exact: true }).count(), 0,
      "default exploration omits an idle Cancel action");

    // Direction buttons accept native keyboard activation and a screen-reader-
    // shaped synthetic click, each requesting one step without a pointer hold.
    await page.evaluate(() => window.__controlsTest.warp("elderhall", 9, 13));
    const east = page.getByRole("button", { name: "East", exact: true });
    await east.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__controlsTest.getPos().x === 10);
    await page.waitForTimeout(220);
    assert.equal((await page.evaluate(() => window.__controlsTest.getPos())).x, 10, "Enter requests one step");
    await page.keyboard.press("Space");
    await page.waitForFunction(() => window.__controlsTest.getPos().x === 11);
    await page.waitForTimeout(220);
    assert.equal((await page.evaluate(() => window.__controlsTest.getPos())).x, 11, "Space requests one step");
    await east.evaluate((button) => button.click());
    await page.waitForFunction(() => window.__controlsTest.getPos().x === 12);
    await page.waitForTimeout(220);
    assert.equal((await page.evaluate(() => window.__controlsTest.getPos())).x, 12, "assistive click requests one step");

    // Chromium can deliver a zero-detail touch click just after a tap starts
    // moving. Exercise both the real tap and a late click during its stride.
    await page.evaluate(() => window.__controlsTest.warp("elderhall", 9, 13));
    await east.tap();
    await east.evaluate(async button => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      button.dispatchEvent(new PointerEvent("click", { bubbles: true, pointerType: "touch", detail: 0 }));
    });
    await page.waitForFunction(() => window.__controlsTest.getPos().x === 10);
    await page.waitForTimeout(400);
    assert.equal((await page.evaluate(() => window.__controlsTest.getPos())).x, 10, "one tap cannot enqueue a second step");

    // Starter confirmation exercises the later-page Back and Cancel paths
    // using the same compact A/B touch controls.
    await page.evaluate(() => window.__controlsTest.warp("grove", 4, 7));
    await page.keyboard.down("ArrowUp");
    await page.waitForFunction(() => window.__controlsTest.getYaw() !== 0);
    await page.keyboard.up("ArrowUp");
    await page.keyboard.press("z");
    await page.waitForSelector(".dialog");
    assert.equal(await advance().count(), 1);
    assert.equal(await back("Cancel").count(), 1,
      "starter inspection keeps its real Cancel action");
    await advance().tap();
    assert.equal(await back().count(), 1,
      "starter confirmation exposes Back after advancing");
    await back().tap();
    await advance().tap();
    await advance().tap();
    assert.equal(await advance("Bind Emberkit").count(), 1,
      "final starter confirmation remains reachable");
    await back("Cancel").tap();
    await page.waitForSelector(".dialog", { state: "detached" });
    assert.equal((await page.evaluate(() => window.__controlsTest.getPos())).mode, "world",
      "later-page B Cancel declines the starter without opening naming");
  }, { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
  console.log("[touch-arbitration] dialog vs overworld pad ok");

  await withBrowser(async (page) => {
    await page.addInitScript(() => {
      localStorage.setItem("reliquary-classic-touch", "1");
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await waitForGameBoot(page);
    await page.click("text=Start");
    await page.waitForSelector(".dialog", { timeout: 10_000 });
    const dialogClassic = await page.evaluate(() => ({
      classic: document.querySelector(".game-root")?.classList.contains("classic-touch"),
      explore: document.querySelector(".game-root")?.classList.contains("has-explore-touch"),
      dpad: document.querySelector(".touch .dpad") != null,
    }));
    assert.equal(dialogClassic.classic, true, "classic-touch class when localStorage=1");
    assert.equal(dialogClassic.explore, true, "classic keeps exploration pad during dialogue");
    assert.equal(dialogClassic.dpad, true, "dpad visible in classic dialogue");
    assert.equal(await page.getByRole("button", { name: "A — Next", exact: true }).count(), 1, "classic dialogue labels A as Next");
    assert.equal(await page.getByRole("button", { name: /^B —/ }).count(), 0,
      "classic dialogue omits unavailable first-page Back");
    await page.getByRole("button", { name: "A — Next", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "B — Back", exact: true }).count(), 1,
      "classic dialogue exposes B Back after advancing");

    for (let i = 0; i < 16; i += 1) {
      if ((await page.locator(".dialog").count()) === 0) break;
      await page.locator(".dialog-next").click().catch(() => page.keyboard.press("Enter"));
      await page.waitForTimeout(80);
    }
    await page.waitForSelector(".hud-menu");
    const worldClassic = await page.evaluate(() => ({
      explore: document.querySelector(".game-root")?.classList.contains("has-explore-touch"),
      dpad: document.querySelector(".touch .dpad") != null,
    }));
    assert.equal(worldClassic.explore, true, "classic pad in overworld");
    assert.equal(worldClassic.dpad, true);
    assert.equal(await page.getByRole("button", { name: "A — Interact", exact: true }).count(), 1, "classic exploration restores Interact");
    assert.equal(await page.getByRole("button", { name: "B — Cancel", exact: true }).count(), 1, "classic exploration restores Cancel");

    // Classic keeps the same full pad mounted while the gate dialogue opens.
    // An unreleased pointer must not leave movement held after it closes.
    await page.evaluate(() => window.__controlsTest.warp("elderhall", 10, 1));
    const northClassic = await page.locator(".touch-full .d.up").boundingBox();
    assert.ok(northClassic, "classic north pad is visible");
    await page.mouse.move(northClassic.x + northClassic.width / 2, northClassic.y + northClassic.height / 2);
    await page.mouse.down();
    try {
      await page.waitForSelector(".dialog", { timeout: 10_000 });
      assert.equal(await page.getByRole("button", { name: "A — Close", exact: true }).count(), 1);
      await page.evaluate(() => window.__reliquary.confirm());
      await page.waitForFunction(() => !document.querySelector(".dialog"), null, { timeout: 10_000 });
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => window.__controlsTest.getPos());
      assert.deepEqual({ map: after.map, x: after.x, y: after.y, dialog: after.dialog },
        { map: "elderhall", x: 10, y: 1, dialog: false }, "classic dialogue clears the old held direction");
    } finally {
      await page.mouse.up();
    }

    await page.click(".hud-menu");
    await page.waitForSelector(".overlay-panel");
    const menuClassic = await page.evaluate(() => ({
      explore: document.querySelector(".game-root")?.classList.contains("has-explore-touch"),
      modal: document.querySelector(".game-root")?.classList.contains("is-ui-modal"),
    }));
    assert.equal(menuClassic.modal, true);
    assert.equal(menuClassic.explore, false, "modal takes exclusive ownership even in Classic controller mode");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.locator(".touch-full .dpad").waitFor();
    assert.equal(await page.getByRole("button", { name: "A — Interact", exact: true }).count(), 1,
      "closing the modal restores the Classic controls");
  });
  console.log("[touch-arbitration] classic localStorage=1 runtime ok");

  // S25: a held direction must not outlive its control surface. Hold North on
  // the real pad, walk into the Gateward (a dialog opens under the finger and
  // unmounts the pad), release the pointer, close the dialog — the player
  // must stand still instead of drifting north on a phantom key.
  await withBrowser(async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await waitForGameBoot(page);
    await page.click("text=Start");
    for (let i = 0; i < 16 && (await page.locator(".dialog").count()) > 0; i += 1) {
      await page.locator(".dialog-next").click().catch(() => page.keyboard.press("Enter"));
      await page.waitForTimeout(80);
    }
    await page.waitForSelector(".hud-menu");
    // From home, step out to Elderhall so the Gateward intercept is reachable.
    await page.waitForFunction(() => window.__controlsTest?.getPos?.().map === "home", null, { timeout: 10_000 });
    // Walk south through the cottage door into Elderhall with a
    // real pointer hold (a synthetic event has no pointerId to capture).
    const downBtn = page.locator(".touch .d.down");
    const downBox = await downBtn.boundingBox();
    await page.mouse.move(downBox.x + downBox.width / 2, downBox.y + downBox.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => window.__controlsTest?.getPos?.().map === "elderhall", null, { timeout: 20_000 });
    await page.mouse.up();
    await page.waitForTimeout(250);
    // The route to the gate differs between the two world revisions.
    const approach = await walkTo(page, MAPS.elderhall, { x: 10, y: 7 });
    assert.deepEqual([approach.x, approach.y], [10, 7], "aligned with the unoccupied gate approach");
    const north = page.locator(".touch .d.up");
    const box = await north.boundingBox();
    assert.ok(box, "north pad present");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    try {
      await page.waitForSelector(".dialog", { timeout: 15_000 });
      assert.match(await page.locator(".dialog").innerText(), /Briar Road/);
      // The pad is unmounted while the finger is still down.
      assert.equal(await page.locator(".touch .dpad").count(), 0, "exploration pad unmounted under the held pointer");
    } finally {
      await page.mouse.up(); // release lands nowhere; cleanup must have already fired
    }
    // Close the Gateward dialog the way a thumb does: tap the dialog itself.
    for (let i = 0; i < 6 && (await page.locator(".dialog").count()) > 0; i += 1) {
      await page.locator(".dialog-next").click({ delay: 30 }).catch(() => page.keyboard.press("Enter"));
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => document.querySelector(".dialog") == null, null, { timeout: 10_000 });
    const before = await page.evaluate(() => window.__controlsTest.getPos());
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => window.__controlsTest.getPos());
    assert.deepEqual(
      { x: after.x, y: after.y },
      { x: before.x, y: before.y },
      "no phantom held movement after the pad unmounted",
    );

    // Supplemental: adjacent D-pad target geometry — measure real overlaps
    // and confirm each shared-corner hit lands on the intended direction.
    await page.waitForSelector(".touch .d.up", { timeout: 15_000 });
    const geometry = await page.evaluate(() => {
      const rects = {};
      for (const cls of ["up", "left", "right", "down"]) {
        const el = document.querySelector(`.touch .d.${cls}`);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        rects[cls] = { x: r.x, y: r.y, w: r.width, h: r.height };
      }
      const overlap = (a, b) => {
        if (!a || !b) return 0;
        const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        return ox * oy;
      };
      return {
        rects,
        overlaps: {
          "up-left": overlap(rects.up, rects.left),
          "up-right": overlap(rects.up, rects.right),
          "down-left": overlap(rects.down, rects.left),
          "down-right": overlap(rects.down, rects.right),
          "up-down": overlap(rects.up, rects.down),
          "left-right": overlap(rects.left, rects.right),
        },
        size: rects.up?.w ?? null,
      };
    });
    console.log(`[touch-arbitration] dpad geometry ${JSON.stringify(geometry)}`);
    // Adjacent squares in a cross overlap by design (measured 8×8px at 44px);
    // the repair chamfers each button's inner diagonal corners, so the shared
    // corner is a dead pivot instead of an ambiguous hit.
    for (const [pair, area] of Object.entries(geometry.overlaps)) {
      if (area > 0) {
        const [aKey, bKey] = pair.split("-");
        const a = geometry.rects[aKey];
        const b = geometry.rects[bKey];
        // The overlapped corner region must not resolve to a third direction.
        const cx = Math.min(a.x + a.w, b.x + b.w) - 1;
        const cy = Math.min(a.y + a.h, b.y + b.h) - 1;
        const hit = await page.evaluate(
          ([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label") ?? null,
          [cx, cy],
        );
        const labels = { up: "North", down: "South", left: "West", right: "East" };
        const allowed = [labels[aKey], labels[bKey], null];
        assert.ok(
          allowed.includes(hit),
          `shared ${pair} corner must be dead-or-adjacent, got ${hit} (would fire the wrong direction)`,
        );
      }
    }
    // Each button's center still hits its own direction.
    for (const [key, r] of Object.entries(geometry.rects)) {
      const hit = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label") ?? null,
        [r.x + r.w / 2, r.y + r.h / 2],
      );
      const labels = { up: "North", down: "South", left: "West", right: "East" };
      assert.equal(hit, labels[key], `${key} center must hit its own control, got ${hit}`);
    }
    // Corner hit-test: the shared corner between up/left regions must resolve
    // to one of the two, never to a wrong control or the page.
    const up = geometry.rects.up;
    const left = geometry.rects.left;
    if (up && left) {
      const cx = Math.max(up.x + up.w / 2, left.x + left.w / 2);
      const cy = Math.min(up.y + up.h / 2, left.y + left.h / 2);
      const hit = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label") ?? null,
        [cx, cy],
      );
      assert.ok(hit === "North" || hit === "West", `shared up/left corner hit an adjacent control, got ${hit}`);
    }
  });
  console.log("[touch-arbitration] held-touch cleanup + dpad geometry ok");
} finally {
  server.close();
}
