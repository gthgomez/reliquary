/** Measures and exercises the real candidate encounter through public controls. */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const lead = makeBeast("emberkit", 5, { random: () => .5 });
const save = {
  version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan",
  mapId: "briar_road", x: 4, y: 22, dir: 2, party: [lead], box: [], gold: 230, playTime: 0,
  inventory: { tonic: 3, common_sigil: 3, thorn_sigil: 2, relic_sigil: 2 },
  flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};
const dir = join(process.env.RELIQUARY_BROWSER_ARTIFACTS ?? "artifacts/browser", "briar-compact-hud");
mkdirSync(dir, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async page => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ key, data }) => {
      localStorage.setItem(key, JSON.stringify(data));
      window.roll = .01;
      Math.random = () => window.roll;
      window.__reliquaryJourneyRandom = () => window.roll;
    }, { key: SAVE_KEY, data: save });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
    await button("Continue").tap();
    // Observe the introduction without the standard helper automatically skipping.
    await page.locator('[data-world-map="briar_road"]').waitFor();
    const skip = button("Skip introduction");
    for (let step = 0; step < 3 && !await skip.isVisible(); step++) {
      await page.keyboard.press("KeyD", { delay: 110 });
      try { await skip.waitFor({ timeout: 1500 }); } catch (error) {
        if (step === 2 || error.name !== "TimeoutError") throw error;
      }
    }
    assert.equal(await page.locator(".battle-status-card, .battle-compact-grid").count(), 0);
    assert.equal(await skip.evaluate(el => el === document.activeElement), true);
    await skip.press("Enter");
    const phase = name => page.locator(`.battle-controls[data-battle-phase="${name}"]`);
    const deck = page.locator(".battle-compact-grid");
    const heightCases = [[915,412], [412,915], [800,360], [360,800], [1280,720]];
    for (const scale of [100, 200]) {
      await page.evaluate(scale => document.documentElement.style.setProperty("font-size", scale + "%", "important"), scale);
      for (const [width, height] of heightCases) {
        await page.setViewportSize({ width, height });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        await phase("command").waitFor();
        assert.deepEqual(await deck.getByRole("button").allTextContents(), ["Strike", "Skills", "Bind", "More"]);
        const bounds = await page.evaluate(() => {
          const selector = ".battle-compact-grid button, .battle-status-card, .battle-controls[data-compact-commands]";
          return [...document.querySelectorAll(selector)].map(element => {
            const rect = element.getBoundingClientRect();
            const inset = rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
            const visible = element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 2;
            return { text: element.textContent.trim(), inset, visible, w: Math.round(rect.width), h: Math.round(rect.height),
              hit: element.tagName !== "BUTTON" || element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) };
          });
        });
        const errors = bounds.filter(entry => !entry.inset || !entry.visible || !entry.hit || entry.w < 48 || entry.h < 48);
        if (errors.length && process.env.RELIQUARY_HUD_DIAGNOSTICS) {
          await page.screenshot({ path: join(dir, `problem-${width}x${height}-${scale}.png`) });
          console.log(await page.evaluate(() => Array.from(document.querySelectorAll(".battle-status-card, .battle-controls")).map(el => {
            const r = el.getBoundingClientRect(), css = getComputedStyle(el), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return [el.className,r.x,r.y,r.width,r.height,css.fontSize,css.minHeight,css.maxHeight,hit?.className];
          })));
        }
        assert.deepEqual(errors, [], `${width}x${height} at ${scale}%`);
        const coverage = 100 * bounds.slice(0, 3).reduce((sum, r) => sum + r.w * r.h, 0) / width / height;
        if (scale === 100) await page.screenshot({ path: join(dir, `compact-${width}x${height}.png`) });
        await button("More").tap();
        const secondary = await deck.getByRole("button").allTextContents();
        assert.deepEqual(secondary, ["Pack", "Party", "Flee", "Log", "Back"]);
        const clipped = await deck.evaluate(grid => Array.from(grid.querySelectorAll("button, select")).map(element => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return { text: element.textContent, width: Math.round(rect.width), height: Math.round(rect.height), hit: element.contains(hit) };
        }).filter(entry => entry.width < 48 || entry.height < 48 || !entry.hit));
        if (clipped.length && process.env.RELIQUARY_HUD_DIAGNOSTICS) {
          console.log(await deck.evaluate(el => {
            const rows = [];
            for (let node=el.querySelector("button"); node && rows.length < 8; node=node.parentElement) {
              const r = node.getBoundingClientRect(), css=getComputedStyle(node), hit=document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
              rows.push([node.className, r.y,r.height, node.clientHeight,node.scrollHeight,node.scrollTop,css.display,css.overflowY,css.maxHeight,hit?.className]);
            }
            return rows;
          }));
        }
        assert.deepEqual(clipped, [], `More at ${width}x${height} ${scale}%`);
        await button("Back").tap();
        console.log("[compact HUD]", width, height, scale, coverage.toFixed(1));
      }
    }
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    await page.setViewportSize({ width: 915, height: 412 });
    await button("Strike").focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await button("Skills").evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("z");
    await phase("skills").waitFor();
    await button("Back").tap();
    await button(/^Emberkit details/).tap();
    const status = page.getByRole("dialog", { name: "Emberkit details" });
    assert.match(await status.innerText(), /EXP/);
    await page.keyboard.press("Escape");
    assert.equal(await button(/^Emberkit details/).evaluate(el => el === document.activeElement), true);

    await button("More").tap();
    await button("Pack").tap();
    await phase("items").waitFor();
    await button("Back").tap();
    await button("More").tap();
    await button("Party").tap();
    await phase("party").waitFor();
    await button("Back").tap();
    await button("More").tap();
    await button("Flee").tap();
    const flee = page.getByRole("alertdialog");
    await flee.waitFor();
    assert.equal(await button("Stay").evaluate(el => el === document.activeElement), true);
    await button("Stay").tap();
    assert.equal(await button("Flee").evaluate(el => el === document.activeElement), true);
    await button("Battle log").tap();
    assert.match(await page.getByRole("dialog", { name: "Battle log" }).innerText(), /Gutterrat/i);
    await page.keyboard.press("Escape");
    assert.equal(await button("Battle log").evaluate(el => el === document.activeElement), true);
    const speed = page.getByRole("combobox", { name: "Battle animation speed" });
    await speed.selectOption("fast");
    assert.equal(await page.locator(".battle-hud").getAttribute("data-speed"), "fast");
    await speed.press("Escape");
    assert.equal(await button("More").evaluate(el => el === document.activeElement), true);

    for (const [sigil, roll] of [["Common", .99], ["Thorn", .01]]) {
      await page.evaluate(value => window.roll = value, roll);
      await button("Bind").tap();
      await page.locator(".battle-controls-body ul.cmd button", { hasText: sigil + " Sigil" }).first().tap();
      await page.locator(".battle-submenu-apply").tap();
      if (sigil === "Common") {
        await phase("command").waitFor();
        assert.match(await page.locator(".battle-ui").innerText(), /23\s*\/\s*26/);
      }
    }
    await page.locator('.battle-controls[data-outcome="bound"]').waitFor();
    assert.match(await page.locator(".battle-ui").innerText(), /Gutterrat joined you/);
    assert.deepEqual(errors, []);
    console.log("[compact HUD] Keyboard routing, persistent pace, safe Flee, details and recovery, failed bind and successful bind");
  }, { context: { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } });
} finally {
  server.close();
}
