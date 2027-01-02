// Exercise a save in Thornkeep and play through Cael's opening using touch.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { launchQaChrome, measureTargetVisibility, startStaticServer } from "./helpers.mjs";

const output = process.env.RELIQUARY_BROWSER_ARTIFACTS;
if (output) await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
const page = await browser.newPage({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  reducedMotion: "reduce", serviceWorkers: "block",
});
page.setDefaultTimeout(12_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const button = name => page.getByRole("button", { name, exact: true });
const snap = async name => {
  if (output) await page.screenshot({ path: join(output, "trial-" + name + ".png") });
};
const apply = page.locator(".battle-submenu-apply");
const close = page.locator(".battle-recap-close");
try {
  const party = ["emberkit", "mothwisp", "mirewhelp"].map(id => makeBeast(id, 12, { random: () => .5 }));
  const journey = {
    version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId: "thornkeep", x: 11, y: 7, dir: 3,
    gold: 100, playTime: 30, party, box: [], inventory: { tonic: 2 },
    flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
  };
  await page.goto(new URL("/game/manifest.json", baseUrl).href);
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [SAVE_KEY, journey]);
  // Fix combat rolls for reproducible, non-critical hits. No battle hooks.
  await page.addInitScript(() => { Math.random = () => .5; });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await button("Continue").tap();
  await page.getByRole("button", { name: /Speak with Warden Cael/ }).tap();
  const next = page.locator(".dialog-next");
  assert.match(await page.locator(".dialog").innerText(), /Mothwisp.*Lumen/s);
  await next.tap();
  assert.match(await page.locator(".dialog").innerText(), /Fire or Lightning.*Light.*Flickerspark after Soak/s);
  await next.tap();
  await button("Begin the trial").tap();
  await page.locator('[data-battle-phase="command"]').waitFor();
  const foe = page.locator(".battle-status-card.foe");
  assert.match(await foe.getAttribute("aria-label"), /Trial 1\/3.*Preparing Ram/);
  const pace = page.getByLabel("Battle animation speed");
  const trail = () => foe.locator(".battle-bar-trail").evaluate(el => getComputedStyle(el).display);
  assert.equal(await trail(), "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pace.selectOption("normal");
  assert.equal(await trail(), "block");
  await pace.selectOption("instant");
  assert.equal(await trail(), "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('[data-command="Party"]').tap();
  const reserve = page.locator('[data-battle-row="1"]');
  await reserve.tap();
  await page.locator(".battle-submenu-details").tap();
  const details = page.locator("#battle-details-dialog");
  assert.match(await details.innerText(), /Role.*Defense.*Resistance.*Ram.*Defense/is);
  await snap("incoming");
  await close.tap();
  await page.locator(".battle-back").tap();
  await page.locator('[data-command="Skill"][data-cue="Brace"]').tap();
  const pager = page.locator(".cmd-skill-pages");
  if (await pager.count()) {
    assert.equal(await pager.getAttribute("data-skill-cue"), "Brace");
    await pager.tap();
  }
  assert.equal(await page.locator('.cmd-skills [data-skill-cue="Brace"]').count(), 1);
  await page.locator(".cmd-skills button").filter({ hasText: "Brace" }).tap();
  assert.match(await page.locator(".battle-selection").innerText(), /Pass Ward/);
  await apply.tap();
  const pass = page.locator('[data-command="Party"][data-cue="Ward"]');
  await pass.waitFor();
  assert.match(await foe.getAttribute("aria-label"), /Preparing Brace/);
  assert.match(await pass.getAttribute("aria-description"), /pass Ward/);
  for (const [width, height, scale] of [[390, 844, 100], [844, 390, 100], [320, 568, 200], [568, 320, 200], [390, 844, 100]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async size => {
      document.documentElement.style.setProperty("font-size", size + "%", "important");
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, scale);
    await snap("ward-" + width);
    const g = await measureTargetVisibility(pass);
    assert.ok(g.fullyVisible && g.hitOk && g.box.width >= 44 && g.box.height >= 44, JSON.stringify(g));
    const clipped = await pass.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return [...button.children].some(child => {
        const r = child.getBoundingClientRect();
        return r.top < rect.top - 1 || r.bottom > rect.bottom + 1 || r.left < rect.left - 1 || r.right > rect.right + 1;
      });
    });
    assert.equal(clipped, false, "Ward caption at " + width);
  }
  await pass.tap();
  await reserve.tap();
  assert.match(await page.locator(".battle-selection").innerText(), /Pass Ward.*2 turns including switch/s);
  await apply.tap();
  await page.locator('[data-battle-phase="command"]').waitFor();
  assert.match(await page.locator(".battle-status-card.me").getAttribute("aria-label"), /Mothwisp.*Ward, 1 turn/);
  assert.match(await foe.getAttribute("aria-label"), /Ward, 2 turns/);
  await button("Battle log").tap();
  const recap = page.locator("#battle-recap-panel");
  assert.match(await recap.innerText(), /Emberkit passed Ward to Mothwisp/);
  await snap("transfer");
  // Exercise the authored introductory encounter without the QA probe.
  for (const starter of ["emberkit", "mirewhelp", "briarling"]) {
    const lead = makeBeast(starter, 5, { random: () => .5 });
    const road = { ...journey, mapId: "briar_road", x: 5, y: 22, dir: 3, party: [lead],
      flags: { starter: true, briar_introduction: true }, inventory: { common_sigil: 3 },
      seen: { [starter]: true }, caught: { [starter]: true },
    };
    await page.goto(new URL("/game/manifest.json", baseUrl).href);
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [SAVE_KEY, road]);
    await page.goto(baseUrl);
    await button("Continue").tap();
    await button("Menu").waitFor();
    await page.evaluate(() => { Math.random = () => .05; });
    await page.keyboard.press("ArrowLeft", { delay: 80 });
    await page.locator('[data-battle-phase="command"]').waitFor();
    await page.evaluate(() => { Math.random = () => .5; });
    const compact = await page.locator(".battle-compact-grid").isVisible();
    if (compact) await button("More").tap();
    await page.getByLabel("Battle animation speed").selectOption("instant");
    if (compact) await button("Back").tap();
    assert.match(await foe.getAttribute("aria-label"), /level 2/);
    const bind = page.locator('[data-command="Bind"]');
    assert.equal(await bind.getAttribute("data-cue"), null);
    let turns = 0;
    while (!(await bind.getAttribute("data-cue")) && turns < 4) {
      await page.locator('[data-command="Strike"]').tap();
      await page.locator('[data-battle-phase="command"]').waitFor();
      turns++;
    }
    const odds = await bind.getAttribute("data-cue");
    assert.ok(parseInt(odds, 10) >= 80);
    if (compact) {
      const health = await foe.locator(".battle-compact-status-head > span").innerText();
      const [now, max] = health.split("/").map(Number);
      assert.ok(2 * now <= max, "compact HP display shows half health or lower");
    } else {
      const meter = foe.locator(".battle-bar-hp");
      assert.ok(2 * Number(await meter.getAttribute("aria-valuenow")) <= Number(await meter.getAttribute("aria-valuemax")));
    }
    await snap("bind-" + starter);
    await bind.tap();
    assert.ok((await page.locator(".battle-selection").innerText()).includes(odds));
    await page.locator(".battle-submenu-details").tap();
    assert.match(await details.innerText(), /Another attack could end the battle/);
    await close.tap();
    await apply.tap();
    await page.locator('[data-battle-phase="win"]').waitFor();
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).party.length === 2, SAVE_KEY);
    const save = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    assert.equal(save.inventory.common_sigil, 2);
    assert.equal(save.party[0].uid, lead.uid);
    console.log(starter, turns, "strike(s) to", odds, "and successful binding");
  }
  assert.deepEqual(errors, []);
  console.log("Cael advice, trial position, defense details, Brace, mirror, mobile cue, Ward transfer and history passed");
} catch (error) {
  await snap("failure");
  console.error(errors, (await page.locator("body").innerText()).slice(-900));
  throw error;
} finally {
  await browser.close();
  server.close();
}
