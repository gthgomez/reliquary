import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { imageMatchesPose, imageMatchesResource, measureTargetVisibility, openOfflineSettings, startStaticServer, withBrowser, waitForGameBoot, waitForPoseSheet } from "./helpers.mjs";

const captures = process.env.RELIQUARY_DIALOGUE_CAPTURES;
if (captures) mkdirSync(captures, { recursive: true });
const evidence = [];
const onlyViewport = process.env.RELIQUARY_DIALOGUE_VIEWPORT;
const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844, mobile: true },
  { width: 844, height: 390, mobile: true },
  { width: 360, height: 740, mobile: true },
  { width: 360, height: 740, mobile: true, classic: true, reduced: true },
  { width: 844, height: 390, mobile: true, safe: true },
  { width: 667, height: 375, mobile: true },
  { width: 568, height: 320, mobile: true },
  { width: 568, height: 320, mobile: true, classic: true },
  { width: 844, height: 390, mobile: true, classic: true, safe: true },
].filter(({ width, height }) => !onlyViewport || onlyViewport === `${width}x${height}`);
assert.ok(viewports.length > 0, `Unsupported cinematic dialogue viewport: ${onlyViewport}`);

function assertSeparatePactTargets(bind, yes) {
  assert.ok(
    bind.x + bind.width <= yes.x || yes.x + yes.width <= bind.x ||
    bind.y + bind.height <= yes.y || yes.y + yes.height <= bind.y,
    `Yes must stay clear of the previous Bind target: ${JSON.stringify({ bind, yes })}`,
  );
}

const { server, baseUrl } = await startStaticServer(0);
const candidateManifestResponse = await fetch(new URL("/game/elderhall/manifest.json", baseUrl));
assert.ok(
  candidateManifestResponse.status === 200 || candidateManifestResponse.status === 404,
  `elderhall build marker has expected status: ${candidateManifestResponse.status}`,
);
const candidateElderhall = candidateManifestResponse.status === 200;
const isEmberkit = locator => candidateElderhall ? imageMatchesPose(locator,"emberkit")
  : imageMatchesResource(locator,"/game/sprites/emberkit.png");

async function settle(page) {
  // The portrait slot exists as soon as dialogue opens. Wait for the
  // chosen face before decoding it and measuring its visible bounds.
  if (await page.locator(".dialog-portrait").count()) {
    await page.locator(".dialog-portrait img").waitFor({ state: "visible" });
  }
  await page.evaluate(async () => {
    await Promise.all(
      [...document.querySelectorAll(".dialog-portrait img")].map((img) => img.decode()),
    );
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.target?.closest?.(".dialog-scene"))
        .map((a) => a.finished),
    );
  });
}

async function speak(page, map, x, y, key = "z", waitForAnimation = true) {
  assert.equal(await page.locator(".dialog").count(), 0, "previous conversation finished");
  await page.evaluate(([map, x, y]) => window.__controlsTest.warp(map, x, y), [map, x, y]);
  // Face the solid NPC/object immediately above us. Wait for the actual engine
  // direction, rather than assuming a key tap crossed an animation frame.
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => window.__controlsTest.getYaw() !== 0);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press(key);
  await page.waitForSelector(".dialog");
  if (waitForAnimation) await settle(page);
}

async function closePages(page) {
  for (let count = 0; count < 12 && (await page.locator(".dialog").count()); count++) {
    await page.locator(".dialog-next").click();
  }
  await page.waitForSelector(".dialog", { state: "detached" });
}

async function starterAnchors(page) {
  return page.evaluate(() => {
    const anchors = {};
    for (const selector of [".dialog", ".dialog-species", ".dialog-name", ".dialog-next", ".dialog-back"]) {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      if (!box?.width || !box.height) throw new Error(`Starter control is not laid out: ${selector}`);
      anchors[selector] = [box.x, box.y, box.width, box.height];
    }
    return anchors;
  });
}

async function assertStableStarterAnchors(page, initial) {
  const current = await starterAnchors(page);
  for (const [selector, box] of Object.entries(initial)) {
    assert.ok(current[selector].every((value, index) => Math.abs(value - box[index]) <= 1),
      `starter ${selector} moved between pages: ${JSON.stringify({ initial: box, current: current[selector] })}`);
  }
  assert.ok((await measureTargetVisibility(page.locator(".dialog-next"))).hitOk, "starter primary action stays reachable");
}

async function checkLayout(page, label, shot = false) {
  await settle(page);
  const m = await page.evaluate(() => {
    const rect = (el) => {
      if (!el || !el.checkVisibility() || getComputedStyle(el).visibility === "hidden") return null;
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    };
    const one = (selector) => rect(document.querySelector(selector));
    const panel = document.querySelector(".dialog");
    const content = document.querySelector(".dialog-content");
    const paragraph = document.querySelector(".dialog-text");
    const text = rect(paragraph);
    const scrollport = rect(content);
    let canReadFullText = text.bottom <= scrollport.bottom + 1;
    if (!canReadFullText && ["auto", "scroll"].includes(getComputedStyle(content).overflowY)) {
      const previousScroll = content.scrollTop;
      content.scrollTop = content.scrollHeight;
      canReadFullText = rect(paragraph).bottom <= scrollport.bottom + 1;
      content.scrollTop = previousScroll;
      text.bottom = scrollport.bottom;
      text.height = text.bottom - text.top;
    }
    const rootStyle = getComputedStyle(document.querySelector(".game-root"));
    return {
      safeArea: {
        left: parseFloat(rootStyle.paddingLeft),
        top: parseFloat(rootStyle.paddingTop),
        right: innerWidth - parseFloat(rootStyle.paddingRight),
        bottom: innerHeight - parseFloat(rootStyle.paddingBottom),
      },
      viewport: one(".viewport"),
      fieldNote: one(".dialog-scene[data-field-note]"),
      panel: rect(panel),
      portrait: one(".dialog-portrait img"),
      name: one(".dialog-nameplate"),
      text,
      canReadFullText,
      next: one(".dialog-next"),
      blockers: [
        ...document.querySelectorAll(
          ".hud-chip, .hud-menu, .app-status, .touch button, .touch-dialog-hint",
        ),
      ]
        .map(rect)
        .filter(Boolean),
      statusKind: one(".app-status") ? document.querySelector(".app-status")?.dataset.noticeKind : null,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      width: innerWidth,
      height: innerHeight,
      textContent: document.querySelector(".dialog-text").textContent,
      nameContent: document.querySelector(".dialog-name").textContent,
      portraitKey: panel.dataset.portrait,
    };
  });
  const overlaps = (a, b) =>
    a &&
    b &&
    a.left < b.right - 1 &&
    a.right > b.left + 1 &&
    a.top < b.bottom - 1 &&
    a.bottom > b.top + 1;
  const inside = (a, b) =>
    a.left >= b.left - 1 &&
    a.right <= b.right + 1 &&
    a.top >= b.top - 1 &&
    a.bottom <= b.bottom + 1;
  // Field notes may extend into the vacated control strip. Keep every
  // edge within the safe area and the other three within the world.
  const bounds = m.fieldNote
    ? { ...m.viewport, bottom: Math.min(m.safeArea.bottom, m.fieldNote.bottom) }
    : m.viewport;
  for (const part of ["panel", "portrait", "name", "text", "next"]) {
    if (!m[part]) continue;
    assert.ok(
      inside(m[part], bounds),
      `${label}: ${part} within safe viewport: ${JSON.stringify(m)}`,
    );
    for (const blocker of m.blockers)
      assert.ok(
        !overlaps(m[part], blocker),
        `${label}: ${part} overlaps chrome: ${JSON.stringify(m)}`,
      );
  }
  for (const blocker of m.blockers)
    assert.ok(inside(blocker, m.safeArea), `${label}: chrome clears device safe area ${JSON.stringify([blocker,m.safeArea])}`);
  assert.ok(
    inside(m.text, m.panel) && inside(m.name, m.panel) && inside(m.next, m.panel),
    `${label}: text, name and action inside panel`,
  );
  assert.ok(
    !overlaps(m.text, m.next) && !overlaps(m.name, m.text),
    `${label}: text clears name and action: ${JSON.stringify(m)}`,
  );
  assert.ok(m.canReadFullText && m.text.height > 0, `${label}: the dialogue can be read to the end`);
  assert.ok(!overlaps(m.portrait, m.panel), `${label}: portrait has its own space`);
  assert.ok(m.statusKind === null || m.statusKind === "activity" || m.statusKind === "save",
    `${label}: idle offline notices do not appear during dialogue`);
  assert.ok(
    m.scrollWidth <= m.width && m.scrollHeight <= m.height,
    `${label}: no document overflow`,
  );
  evidence.push({ label, ...m });
  if (captures && shot) await page.screenshot({ path: join(captures, `${label}.png`) });
  return m;
}

try {
  for (const v of viewports) {
    const prefix = `${v.width}x${v.height}${v.classic ? "-classic" : ""}${v.reduced ? "-reduced" : ""}${v.safe ? "-safe-area" : ""}`;
    await withBrowser(
      async (page, context) => {
        const usesTouchDock = !candidateElderhall || v.classic;
        const touchAdvance = (label) => usesTouchDock
          ? page.getByRole("button", { name: `A — ${label}`, exact: true })
          : page.locator(".dialog").getByRole("button", { name: label, exact: true });
        const touchBack = (label) => usesTouchDock
          ? page.getByRole("button", { name: `B — ${label}`, exact: true })
          : page.locator(".dialog").getByRole("button", { name: label, exact: true });
        if (v.safe) {
          const cdp = await context.newCDPSession(page);
          await cdp.send("Emulation.setSafeAreaInsetsOverride", {
            insets: { top: 12, right: 44, bottom: 21, left: 44 },
          });
        }
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (e) => {
          if (e.type() === "error") errors.push(e.text() + " " + e.location().url);
        });
        // Open Maren's first conversation before the optional portrait
        // arrives. Release it mid-sentence, then visit her again at the guild.
        const slowPortrait = candidateElderhall && v.width === 360 && !v.classic;
        const sheet = Promise.withResolvers();
        if (slowPortrait) await page.route("**/game/poses/{castFaces,cameos}.webp*", async route => {
          await sheet.promise;
          await route.continue();
        });
        if (v.classic)
          await page.addInitScript(() => localStorage.setItem("reliquary-classic-touch", "1"));
        await page.goto(baseUrl, { waitUntil: "networkidle" });
        await waitForGameBoot(page);
        assert.ok(
          await page.evaluate(() => !!window.__controlsTest),
          "capture requires browser-test build",
        );
        await page.getByRole("button", { name: "Start", exact: true }).click();
        await closePages(page);
        const readOfflineStatus = async () => {
          const settings = await openOfflineSettings(page);
          const status = settings.getByRole("region", { name: "Offline play", exact: true }).getByRole("status");
          await status.waitFor();
          const copy = await status.textContent();
          await settings.getByRole("button", { name: "Back", exact: true }).click();
          await page.getByRole("button", { name: "Close", exact: true }).click();
          return copy;
        };
        const offlineStatus = /Checking offline|Download(?:ing)? (?:the chapter|Chapter One)|Offline play is unavailable|Offline play could not be verified|Reconnect to prepare|Available offline/;
        assert.match(await readOfflineStatus(), offlineStatus);

        // The candidate-only manifest identifies which built map this static
        // server serves; approach the corresponding Maren fixture directly.
        const marenApproach = candidateElderhall ? [13, 11] : [7, 10];
        const checkToast = v.width === 390 && v.height === 844 && !v.classic;
        if (checkToast) {
          await page.evaluate(([x, y]) => window.__controlsTest.warp("elderhall", x, y), marenApproach);
          await page.locator('[data-world-map="elderhall"]').waitFor();
          await page.locator(".hud-menu").click();
          await page.getByRole("button", { name: "Save", exact: true }).click();
          await page.locator('[data-notice-kind="activity"]').getByRole("status").waitFor();
        }

        await speak(page, "elderhall", ...marenApproach, "z", !checkToast);
        if (checkToast) {
          assert.equal(await page.locator('[data-notice-kind="activity"]:visible').count(), 0,
            "save confirmation yields to the portrait dialogue");
        }
        const maren = await checkLayout(page, `${prefix}-maren`, true);
        assert.equal(maren.portraitKey, "elder-maren");
        assert.equal(maren.nameContent, "Elder Maren");
        const marenFace = page.locator(".dialog-portrait img");
        const earlierArt = "/game/elderhall/portraits/maren.png";
        if (slowPortrait) {
          try {
            assert.ok(await imageMatchesResource(marenFace, earlierArt), "speech opens with the local portrait");
          } finally {
            sheet.resolve();
          }
          await waitForPoseSheet(page);
          await waitForPoseSheet(page, "castFaces");
        }
        assert.equal(await page.locator(".hud").evaluate((el) => el.inert), true, "hidden portrait-dialogue HUD is inert");
        if (v.reduced)
          assert.equal(
            await page
              .locator(".dialog-portrait")
              .evaluate((el) => getComputedStyle(el).animationName),
            "none",
          );
        assert.ok(await page.locator(".dialog-next").evaluate((button) => document.activeElement === button), "primary dialogue action receives focus");
        const touchA = page.locator(".touch .a-btn");
        const firstTouchABox = await touchA.isVisible() ? await touchA.boundingBox() : null;
        assert.equal(await page.locator(".dialog-back").count(), 0, "unavailable first-page Back is omitted");
        assert.equal(await page.locator(".dialog-page-count").textContent(), "1 / 2", "first page count is accurate");
        assert.equal(await page.getByRole("group", { name: "Page 1 of 2" }).count(), 1,
          "page count has a semantic accessible name");
        if (v.mobile)
          assert.equal(await page.getByRole("button", { name: /^B —/ }).count(), 0,
            "touch Back is omitted when no secondary dialogue action exists");
        await page.keyboard.press("Shift+Tab");
        assert.equal(await page.locator(".dialog-content").evaluate((content) => document.activeElement === content), true,
          "reverse tab reaches scrollable dialogue text when Back is unavailable");
        assert.match(await page.locator(".dialog-text").innerText(), /Crown cracked/,
          "focus navigation does not advance the first page");
        await page.keyboard.press("Tab");
        assert.ok(await page.locator(".dialog-next").evaluate((button) => document.activeElement === button),
          "Tab returns from dialogue text to the primary action");
        await page.keyboard.press("Enter");
        assert.match(
          await page.locator(".dialog-text").textContent(),
          /Walk west/,
          "one Enter advances exactly one page",
        );
        assert.equal(await page.locator(".dialog-page-count").textContent(), "2 / 2", "second page count is accurate");
        assert.equal(await page.getByRole("group", { name: "Page 2 of 2" }).count(), 1,
          "updated page count remains accessibly named");
        if (firstTouchABox) {
          const secondTouchABox = await touchA.boundingBox();
          assert.ok(secondTouchABox, "touch A remains present after advancing");
          for (const key of ["x", "y", "width", "height"])
            assert.ok(Math.abs(firstTouchABox[key] - secondTouchABox[key]) <= 1,
              `touch A ${key} stays fixed across pages: ${JSON.stringify({ firstTouchABox, secondTouchABox })}`);
        }
        await page.keyboard.press("Shift+Tab");
        assert.match(await page.locator(".dialog-text").innerText(), /Walk west/,
          "reverse tab navigation keeps the current page");
        assert.equal(await page.locator(".dialog-back").evaluate((button) => document.activeElement === button), true,
          "reverse tab reaches Back when it is available");
        await page.keyboard.press("Tab");
        const marenSecond = await checkLayout(page, `${prefix}-maren-page2`, true);
        if (slowPortrait) {
          assert.ok(await imageMatchesResource(marenFace, earlierArt), "keep one face through both pages");
        }
        if (v.mobile && v.height > v.width) {
          for (const part of ["panel", "portrait", "next"]) {
            for (const metric of ["left", "top", "width", "height"]) {
              assert.ok(Math.abs(maren[part][metric] - marenSecond[part][metric]) <= 1,
                `${prefix}: Maren ${part} ${metric} remains fixed across pages`);
            }
          }
        }
        if (v.mobile) {
          await touchBack("Back").tap();
          assert.match(await page.locator(".dialog-text").textContent(), /Crown cracked/);
          await touchAdvance("Next").tap();
          await touchAdvance("Close").tap();
        } else {
          await page.keyboard.press("x");
          assert.match(await page.locator(".dialog-text").textContent(), /Crown cracked/);
          await page.keyboard.press("Enter");
          await page.keyboard.press("Enter");
        }
        await page.waitForSelector(".dialog", { state: "detached" });
        assert.match(await readOfflineStatus(), offlineStatus, "offline readiness remains available after portrait dialogue");
        assert.equal(await page.locator(".hud-menu").isVisible(), true);

        const pactConfirmation = page.getByRole("dialog", { name: "Make your first pact with Emberkit?" });
        const pactNo = pactConfirmation.getByRole("button", { name: "No", exact: true });
        const pactYes = pactConfirmation.getByRole("button", { name: "Yes", exact: true });
        if (v.width === 390 && v.height === 844 && !v.classic) {
          await page.evaluate(() => document.documentElement.style.fontSize = "200%");
          await speak(page, "grove", 4, 7);
          const largeStarter = await starterAnchors(page);
          await page.locator(".dialog-next").click();
          await assertStableStarterAnchors(page, largeStarter);
          await page.locator(".dialog-back").click();
          await assertStableStarterAnchors(page, largeStarter);
          await page.locator(".dialog-next").click();
          await page.locator(".dialog-next").click();
          await assertStableStarterAnchors(page, largeStarter);
          const bind = page.locator(".dialog-next");
          const enlargedBind = await bind.boundingBox();
          assert.ok(await page.locator(".dialog-starter-heading").evaluate((heading) =>
            heading.scrollWidth <= heading.clientWidth), "starter name and page count fit at 200% text");
          for (const label of ["Back", "Cancel", "Bind Emberkit"]) {
            const target = page.locator(".dialog").getByRole("button", { name: label, exact: true });
            assert.ok((await measureTargetVisibility(target)).hitOk, `${label} fits at 200% text`);
          }
          await bind.tap();
          await pactNo.waitFor();
          assert.ok((await measureTargetVisibility(pactNo)).hitOk && (await measureTargetVisibility(pactYes)).hitOk, "both choices fit at 200% text");
          assertSeparatePactTargets(enlargedBind, await pactYes.boundingBox());
          if (captures) await page.screenshot({ path: join(captures, `${prefix}-pact-confirmation-200pct.png`) });
          await pactNo.tap();
          await pactConfirmation.waitFor({ state: "detached" });
          await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
        }
        await speak(page, "grove", 4, 7);
        assert.equal(await page.locator(".dialog-portrait").count(), 0, "starter uses species art instead of an NPC portrait");
        const starterSprite = page.locator(".dialog-species");
        const inspection = await starterAnchors(page);
        let bindTarget;
        for (const [primary, secondary] of [["Next", "Cancel"], ["Next", "Back"], ["Bind Emberkit", "Cancel"]]) {
          await assertStableStarterAnchors(page, inspection);
          assert.ok(await isEmberkit(starterSprite));
          await starterSprite.evaluate((image) => image.decode());
          assert.ok(await starterSprite.evaluate((image) => image.complete && image.naturalWidth > 0), "shipped species sprite loads");
          assert.equal(await page.locator(".dialog-next").textContent(), primary);
          assert.equal(await page.locator(".dialog-back").textContent(), secondary);
          if (v.mobile) {
            assert.equal(await touchAdvance(primary).count(), 1, "starter advances through the visible touch action");
            assert.equal(await touchBack(secondary).count(), 1, "starter exposes the correct secondary touch action");
          }
          if (primary === "Bind Emberkit") {
            const review = page.locator(".dialog").getByRole("button", { name: "Back", exact: true });
            assert.ok((await measureTargetVisibility(review)).hitOk, "starter review is reachable");
            if (v.mobile) await review.tap();
            else {
              await page.keyboard.press("Shift+Tab");
              assert.ok(await review.evaluate((button) => button === document.activeElement));
              await page.keyboard.press("Enter");
            }
            await page.getByText(/Cinder .* MP/).waitFor();
            await assertStableStarterAnchors(page, inspection);
            await page.locator(".dialog-next").click();
            await review.waitFor();
            await assertStableStarterAnchors(page, inspection);
          }
          if (primary === "Bind Emberkit" && !v.mobile) {
            await page.keyboard.down("Enter");
            await page.keyboard.down("Enter");
            await page.keyboard.up("Enter");
          } else if (primary === "Bind Emberkit") {
            const bind = page.locator(".dialog-next");
            bindTarget = await bind.boundingBox();
            await bind.tap();
          } else await page.locator(".dialog-next").click();
        }
        await pactNo.waitFor();
        assert.ok(await pactNo.evaluate((button) => button === document.activeElement), "the pact defaults to No");
        assert.equal(await page.locator(".touch").count(), 0, "only the modal presents choices during confirmation");
        assert.ok((await measureTargetVisibility(pactNo)).hitOk && (await measureTargetVisibility(pactYes)).hitOk);
        if (captures) await page.screenshot({ path: join(captures, `${prefix}-pact-confirmation.png`) });
        if (bindTarget) {
          assertSeparatePactTargets(bindTarget, await pactYes.boundingBox());
          await page.touchscreen.tap(bindTarget.x + bindTarget.width / 2, bindTarget.y + bindTarget.height / 2);
          assert.equal(await page.getByRole("dialog", { name: "Name your creature" }).count(), 0, "another tap at Bind cannot accept the pact");
          if (!(await pactConfirmation.isVisible())) {
            await speak(page, "grove", 4, 7);
            for (let i = 0; i < 3; i++) await page.locator(".dialog-next").tap();
          }
          await pactYes.tap();
        } else {
          await pactNo.dispatchEvent("keydown", { key: "Tab", code: "Tab", repeat: true });
          assert.ok(await pactNo.evaluate((button) => button === document.activeElement), "a held Tab leaves No selected");
          await page.keyboard.press("Tab");
          assert.ok(await pactYes.evaluate((button) => button === document.activeElement), "Tab can move from No to Yes");
          await page.keyboard.press("Shift+Tab");
          assert.ok(await pactNo.evaluate((button) => button === document.activeElement), "focus is contained in the confirmation");
          await page.keyboard.press("Enter");
          await pactConfirmation.waitFor({ state: "detached" });
          assert.equal(await page.getByRole("dialog", { name: "Name your creature" }).count(), 0, "another Enter declines the pact");
          await speak(page, "grove", 4, 7);
          for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
          await pactNo.waitFor();
          await page.keyboard.press("ArrowLeft");
          assert.ok(await pactYes.evaluate((button) => button === document.activeElement), "the left arrow deliberately selects Yes");
          await page.keyboard.press("KeyZ");
        }
        const namingInput = page.getByRole("textbox", { name: "Creature name", exact: true });
        const namingPanel = page.getByRole("dialog", { name: "Name your creature" });
        assert.ok(await isEmberkit(namingPanel.locator("img")));
        assert.match(await namingPanel.textContent(), /\+3 common sigils · \+40 crowns/);
        const submitName = page.getByRole("button", { name: "Confirm name" });
        assert.equal(await submitName.isDisabled(), true, "the default name is the initial action");
        await namingInput.fill("");
        assert.equal(await submitName.isDisabled(), true, "blank text cannot commit a nickname");
        await namingInput.fill("Sparks");
        if (v.width === 390 && v.height === 844 && !v.classic) {
          const visibleTop = 63;
          const visibleHeight = 388;
          const beforeTyping = await page.locator(".game-canvas").boundingBox();
          const positionBeforeTyping = await page.evaluate(() => window.__controlsTest.getPos());
          // Model the browser reporting a shrunk and panned visual viewport
          // while the layout viewport retains its original dimensions.
          await page.evaluate(({ top, height }) => {
            const viewport = window.visualViewport;
            Object.defineProperties(viewport, {
              offsetTop: { configurable: true, value: top },
              height: { configurable: true, value: height },
            });
            viewport.dispatchEvent(new Event("resize"));
            viewport.dispatchEvent(new Event("scroll"));
          }, { top: visibleTop, height: visibleHeight });
          try {
            const heading = page.getByText("What will you call Emberkit?", { exact: true });
            const targets = [
              heading,
              namingInput,
              submitName,
              page.getByRole("button", { name: "Keep Emberkit" }),
            ];
            for (const target of targets) {
              const bounds = await target.boundingBox();
              assert.ok(bounds && bounds.y >= visibleTop && bounds.y + bounds.height <= visibleTop + visibleHeight,
                `${await target.getAttribute("aria-label") ?? await target.textContent()} fits the keyboard-visible viewport: ${JSON.stringify(bounds)}`);
              assert.equal((await measureTargetVisibility(target)).hitOk, true, "keyboard-visible target can be hit");
            }
            assert.deepEqual(await page.locator(".game-canvas").boundingBox(), beforeTyping,
              "keyboard-only viewport changes do not resize or move the world canvas");
            await page.keyboard.press("ArrowRight");
            assert.deepEqual(await page.evaluate(() => window.__controlsTest.getPos()), positionBeforeTyping,
              "keys typed into the name field do not move the player");
            assert.equal(await namingInput.inputValue(), "Sparks");
            assert.equal(await namingInput.evaluate((input) => document.activeElement === input), true);
            const layers = await page.evaluate(() => ({
              naming: Number(getComputedStyle(document.querySelector(".name-prompt")).zIndex),
              status: Number(getComputedStyle(document.querySelector(".top-stack")).zIndex),
            }));
            assert.ok(layers.naming > layers.status, "world notices cannot obscure the raised naming form");
            if (captures) {
              await page.screenshot({
                path: join(captures, "390x844-naming-simulated-visual-viewport.png"),
                clip: { x: 0, y: visibleTop, width: v.width, height: visibleHeight },
              });
            }
          } finally {
            await page.evaluate(() => {
              const viewport = window.visualViewport;
              delete viewport.offsetTop;
              delete viewport.height;
              viewport.dispatchEvent(new Event("resize"));
            });
          }
          assert.deepEqual(await page.locator(".game-canvas").boundingBox(), beforeTyping);

          await page.evaluate(() => document.documentElement.style.fontSize = "200%");
          await page.setViewportSize({ width: 568, height: 320 });
          await settle(page);
          assert.equal((await measureTargetVisibility(namingInput)).fullyVisible, true,
            "the focused name remains in the viewport after rotation at 200% text");
          assert.equal(await page.getByRole("button", { name: "North", exact: true }).count(), 0,
            "walking controls do not compete with the naming modal");
          const submit = await measureTargetVisibility(submitName);
          assert.equal(submit.hitOk, true, `the naming submit is reached in short landscape: ${JSON.stringify(submit)}`);
          assert.equal(await namingInput.inputValue(), "Sparks", "rotation preserves the draft name");
          await page.setViewportSize({ width: v.width, height: v.height });
          await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
        }
        await page.keyboard.press("Tab");
        assert.equal(await submitName
          .evaluate((button) => document.activeElement === button), true);
        await page.keyboard.press("Shift+Tab");
        assert.equal(await namingInput.count(), 1, "reverse Tab does not dismiss naming");
        assert.equal(await namingInput.evaluate((input) => document.activeElement === input), true,
          "reverse Tab returns to the name field");
        assert.equal(await namingInput.inputValue(), "Sparks", "reverse Tab preserves the unsent name");
        await page.keyboard.press("Shift+Tab");
        assert.equal(await page.getByRole("button", { name: "Keep Emberkit" })
          .evaluate((button) => document.activeElement === button), true, "name focus wraps within its controls");
        await page.getByRole("button", { name: "Keep Emberkit" }).click();
        assert.ok(await isEmberkit(page.getByRole("dialog", { name: "Rowan" }).locator(".dialog-species")), "Rowan addresses the companion in the Grove");
        if (v.width === 390 && v.height === 844 && !v.classic) {
          await page.locator(".dialog-next").click();
          await page.getByText(/Weaken a wild beast before casting a sigil/).waitFor();
          await settle(page);
          assert.ok(await page.locator(".dialog-content").evaluate((el) => el.scrollHeight <= el.clientHeight),
            "Rowan's binding instruction is visible above Close without scrolling");
        }
        await closePages(page);

        await speak(page, "thornkeep", 11, 7);
        assert.equal(await page.locator(".dialog").getAttribute("data-portrait"), "warden-cael");
        if (candidateElderhall) {
          assert.ok(await imageMatchesPose(page.locator(".dialog-portrait img"), "cael"),
            "Cael's conversation displays the Warden's portrait");
        }
        await page.locator(".dialog-next").click();
        const cael = await checkLayout(page, `${prefix}-cael-long`, true);
        assert.match(
          cael.textContent,
          /Your beast has weathered.*Iron. Chapel. Drake/,
          "longest current NPC page exercised",
        );
        const before = await page.evaluate(() => window.__controlsTest.getPos());
        await page.keyboard.down("ArrowRight");
        // Two game frames prove movement remains locked during conversation.
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        await page.keyboard.up("ArrowRight");
        assert.deepEqual(await page.evaluate(() => window.__controlsTest.getPos()), before);
        if (v.mobile) {
          await touchBack("Back").tap();
          assert.match(await page.locator(".dialog-text").textContent(), /I keep Thornkeep/);
          await touchBack("Cancel").tap();
        } else {
          await page.keyboard.press("Escape");
          assert.match(await page.locator(".dialog-text").textContent(), /I keep Thornkeep/);
          await page.keyboard.press("Escape");
        }
        await page.waitForSelector(".dialog", { state: "detached" });
        assert.equal(
          (await page.evaluate(() => window.__controlsTest.getPos())).mode,
          "world",
          "declining trial starts no battle",
        );

        await speak(page, "briar_road", 12, 17);
        await page.locator(".dialog-next").click();
        assert.match(
          (await checkLayout(page, `${prefix}-wayfarer-day`)).textContent,
          /By daylight.*Dewslime/,
        );
        await page.locator(".dialog-next").click();
        assert.match(
          (await checkLayout(page, `${prefix}-wayfarer-long`)).textContent,
          /After dusk.*Hollowowl/,
        );
        await closePages(page);

        for (const [map, x, y, key, name] of [
          ["briar_camp", 4, 6, "patch", "Patch"],
          ["guild_in", 6, 7, "elder-maren", "Elder Maren"],
          ["warden_hall", 7, 5, "warden-cael", "Warden Cael"],
          ["keep_inn", 4, 5, "keep-innkeep", "Innmother"],
        ]) {
          await speak(page, map, x, y);
          const m = await checkLayout(
            page,
            `${prefix}-${map}-${key}`,
            !v.mobile && ["guard", "patch"].includes(key),
          );
          assert.equal(m.portraitKey, key);
          if (slowPortrait && map === "guild_in") {
            assert.ok(await imageMatchesPose(page.locator(".dialog-portrait img"), "maren2"),
              "use the new portrait in the next conversation");
          }
          assert.equal(m.nameContent, name);
          if (key === "keep-innkeep") {
            await page.locator(".dialog-next").evaluate((button) => {
              button.click();
              button.click();
            });
            assert.equal(
              await page.locator(".dialog-name").textContent(),
              "Innmother",
              "inn callback keeps placed speaker name",
            );
            assert.match(await page.locator(".dialog-text").innerText(), /Sleep/,
              "a queued offer click leaves the rest result on screen");
            await closePages(page);
          } else if (key === "warden-cael") {
            await page.keyboard.press("Escape");
          } else await closePages(page);
        }

        // Both fixtures stand directly south of Gateward and face north.
        const guardApproach = candidateElderhall ? [13, 8] : [11, 3];
        await speak(page, "elderhall", ...guardApproach);
        const gateward = await checkLayout(page, `${prefix}-elderhall-guard`, !v.mobile);
        assert.equal(gateward.portraitKey, "guard");
        assert.equal(gateward.nameContent, "Gateward");
        await closePages(page);

        const checkSignToast = v.width === 568 && v.height === 320 && !v.classic;
        if (checkSignToast) {
          await page.locator(".hud-menu").click();
          await page.getByRole("button", { name: "Save", exact: true }).click();
          await page.locator('[data-notice-kind="activity"]').getByRole("status").waitFor();
        }
        await speak(page, "elderhall", 13, 2, "z", !checkSignToast);
        assert.equal(await page.locator(".hud").evaluate((el) => el.inert), true, "text-only dialogue keeps the HUD inert");
        assert.equal(await page.locator(".hud").isVisible(), false, "text-only dialogue hides the HUD");
        if (checkSignToast) {
          assert.equal(await page.locator('[data-notice-kind="activity"]:visible').count(), 0,
            "save confirmation yields to the sign dialogue");
        }
        const sign = await checkLayout(page, `${prefix}-sign`, !v.mobile);
        assert.equal(sign.portraitKey, "none");
        assert.equal(sign.portrait, null);
        assert.match(sign.textContent, /BRIAR ROAD/);
        assert.equal(await page.locator(".dialog-next").textContent(), "Close",
          "one-page narrator dialogue keeps its primary Close action");
        assert.equal(await page.locator(".dialog-back").count(), 0,
          "equivalent secondary Close is not duplicated in the panel");
        if (v.mobile && usesTouchDock) {
          assert.equal(await touchBack("Close").count(), 1,
            "touch B retains the equivalent cancel action");
          await touchBack("Close").tap();
        } else if (v.mobile) {
          assert.equal(await touchAdvance("Close").count(), 1, "the panel provides a single touch Close action");
          await touchAdvance("Close").tap();
        } else {
          await page.keyboard.press("Escape");
        }
        await page.waitForSelector(".dialog", { state: "detached" });
        if (v.width >= 1200 && v.height >= 640) {
          const assertSideCard = (layout, label) => {
            const center = layout.viewport.left + layout.viewport.width / 2;
            assert.ok(layout.panel.left > center,
              `${label}: narrator card sits beside the stage center so the central path remains visible`);
            assert.ok(layout.panel.width <= layout.viewport.width * 0.45,
              `${label}: narrator card leaves the center and threshold uncovered`);
          };
          assertSideCard(maren, "wide NPC dialogue");
          assertSideCard(sign, "wide text-only dialogue");
        }
        assert.equal(await page.locator(".hud").isVisible(), true, "HUD returns after text-only dialogue");
        assert.equal(await page.locator(".hud").evaluate((el) => el.inert), false, "returned HUD is interactive");
        const pos = await page.evaluate(() => window.__controlsTest.getPos());
        await page.keyboard.down("ArrowRight");
        await page.waitForFunction((x) => window.__controlsTest.getPos().x !== x, pos.x);
        await page.keyboard.up("ArrowRight");
        await page.getByRole("button", { name: "Menu", exact: true }).click();
        await page.waitForSelector(".overlay-panel");
        await page.keyboard.press("Escape");
        if (v.width === 390 && v.height === 844 && !v.classic) {
          await speak(page, "thornkeep", 11, 7);
          const begin = page.getByRole("button", { name: "Begin the trial", exact: true });
          for (let i = 0; i < 6 && !(await begin.isVisible()); i += 1) {
            await page.locator(".dialog-next").click();
          }
          await begin.evaluate((button) => {
            button.click();
            button.click();
          });
          assert.equal(await page.locator(".battle-controls").getAttribute("data-battle-phase"), "command",
            "clicks queued on the trial offer cannot dispatch a battle command");
        }
        assert.deepEqual(errors, [], "no browser errors");
        console.log(
          `[cinematic-dialogue] ${prefix}: identity, pagination, geometry, controls, callbacks and return to play passed`,
        );
      },
      {
        context: {
          viewport: { width: v.width, height: v.height },
          isMobile: !!v.mobile,
          hasTouch: !!v.mobile,
          reducedMotion: v.reduced ? "reduce" : "no-preference",
        },
      },
    );
  }
} finally {
  if (captures) writeFileSync(join(captures, "geometry.json"), JSON.stringify(evidence, null, 2));
  server.close();
}
