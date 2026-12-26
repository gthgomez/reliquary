// Build with npm run build:web:test. Only encounter setup uses the browser
// hook. Resolve knockouts, rewards, and evolution through actual controls.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expToNext, makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { launchQaChrome, measureTargetVisibility, startStaticServer } from "./helpers.mjs";

const portrait = { width: 390, height: 844 };
const beast = (id, level = 5, nickname) => makeBeast(id, level, { random: () => 0.5, nickname });
const { server, baseUrl } = await startStaticServer();
const browser = await launchQaChrome();
const output = process.env.RELIQUARY_BROWSER_ARTIFACTS;
const errors = [];
const save = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const phase = (page, name) => page.locator(`[data-battle-phase="${name}"]`).waitFor();
const tap = (page, id) => page.locator(`[data-command="${id}"]`).tap();

async function battle(party, ...encounter) {
  const page = await browser.newPage({ viewport: portrait, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(10_000);
  await page.addInitScript(({ key, initial }) => {
    localStorage.setItem(key, JSON.stringify(initial));
    Math.random = () => 0.5;
  }, { key: SAVE_KEY, initial: {
    version: SAVE_VERSION, worldRevision: WORLD_REVISION, playerName: "Rowan", mapId: "briar_road",
    x: 4, y: 22, dir: 2, party, box: [], inventory: {}, gold: 100, playTime: 0,
    flags: { starter: true }, seen: { briarling: true }, caught: { briarling: true },
  } });
  await page.goto(baseUrl);
  await page.getByRole("button", { name: "Continue", exact: true }).tap();
  await page.locator(".hud-menu").waitFor();
  await page.evaluate(args => window.__reliquary.startBattleWith(...args), encounter);
  await phase(page, "command");
  return page;
}

async function reachable(locator) {
  const geometry = await measureTargetVisibility(locator);
  assert.ok(geometry.fullyVisible && geometry.hitOk && geometry.box.height >= 44 && geometry.box.width >= 44,
    `${locator} unreachable: ${JSON.stringify(geometry)}`);
}

async function rotate(page, name) {
  for (const [width, height, scale] of [[390, 844, 100], [844, 390, 100], [320, 568, 200], [568, 320, 200]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async size => {
      document.documentElement.style.setProperty("font-size", size + "%", "important");
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, scale);
    if (output) await page.screenshot({ path: join(output, `play02-${name}-${width}x${height}.png`) });
    if (name === "evolve") {
      const prompt = page.locator(".rq-evolution-choice");
      assert.ok((await measureTargetVisibility(prompt)).fullyVisible);
      assert.ok(await prompt.evaluate(el => el.scrollWidth <= el.clientWidth));
      for (const button of await page.locator(".rq-progression-actions button").all()) await reachable(button);
    } else {
      await reachable(page.locator(".cmd button.active"));
      await reachable(page.locator(".battle-submenu-apply"));
      if (name === "skills") {
        await reachable(page.locator(".cmd-skill-pages"));
        assert.ok((await measureTargetVisibility(page.locator(".battle-intent"))).fullyVisible);
      } else {
        assert.ok((await measureTargetVisibility(page.locator(".active .cmd-party-meta"))).fullyVisible);
      }
    }
  }
}

async function forcedSwitch(survivors) {
  const party = [beast("briarling"), beast("mirewhelp", 1), beast("emberkit"), beast("dewslime")];
  // To leave the first slot healthy, switch the second member into the attack.
  const leadSurvives = survivors[0] === 0;
  party.forEach((member, index) => {
    if (index && !survivors.includes(index) && !(leadSurvives && index === 1)) member.hp = 0;
  });
  const page = await battle(party, "briarling", "ironnewt", [1, 30]);
  const apply = page.locator(".battle-submenu-apply");
  if (leadSurvives) {
    await tap(page, "Party");
    assert.ok(await apply.isDisabled(), "voluntary switch still opens on the active lead");
    await page.locator('[data-battle-row="1"]').tap();
    await apply.tap();
  } else await tap(page, "Strike");
  if (!survivors.length) {
    await phase(page, "lose");
    assert.equal(await page.locator(".cmd-party").count(), 0);
  } else {
    await page.locator(".cmd-party button.active[aria-disabled=false]").waitFor();
    assert.equal(await page.locator(".battle-back").count(), 0);
    const row = page.locator(".cmd-party button.active");
    assert.equal(await row.getAttribute("data-battle-row"), String(survivors[0]));
    assert.ok(await row.evaluate(el => el === document.activeElement));
    assert.match(await row.innerText(), /HP [1-9]/);
    await reachable(row);
    assert.ok(await apply.isEnabled());
    if (survivors[0] === 3) await rotate(page, "switch");
    if (survivors.length > 1) await page.locator('[data-battle-row="3"]').tap();
    const selected = party[survivors.at(-1)].nickname;
    assert.equal(await apply.getAttribute("aria-label"), "Switch to " + selected);
    await apply.tap();
    await phase(page, "command");
    assert.equal(await page.locator(".battler.me .battle-status-name").innerText(), selected);
  }
  await page.close();
}

async function skills(level, count) {
  const page = await battle([beast("briarling")], "briarling", "ironnewt", [level, 9]);
  // Visible text abbreviates ownership and EXP after rotation.
  const status = () => page.locator(".battle-status-card").evaluateAll(cards => cards.map(el => el.getAttribute("aria-label")));
  const opening = await status();
  assert.match(opening[1], /Preparing Ram/);
  await tap(page, "Skill");
  const pager = page.locator(".cmd-skill-pages");
  const list = page.locator(".cmd-skills");
  const rows = list.locator("button");
  assert.equal(await rows.count(), count);
  assert.equal(await pager.count(), count > 3 ? 1 : 0);
  if (count > 3) {
    assert.match(await pager.innerText(), new RegExp(`1–3 of ${count}`));
    await reachable(pager);
    await pager.tap();
    await reachable(rows.last());
    if (count === 5) {
      assert.equal(await page.locator(".battle-selection-title").innerText(), "Flickerspark");
      await pager.tap();
      // Exercise the original native swipe too, with no programmatic scroll.
      const touch = await page.context().newCDPSession(page);
      const box = await list.boundingBox();
      for (const [type, y] of [["touchStart", 128], ["touchMove", 75], ["touchMove", 12], ["touchEnd", 0]]) {
        await touch.send("Input.dispatchTouchEvent", { type, touchPoints: y ? [{ x: box.x + 50, y: box.y + y }] : [] });
      }
      await touch.detach();
      await page.getByRole("button", { name: /Showing 3 to 5 of 5/ }).waitFor();
    }
  }
  await reachable(rows.last());
  await rows.last().tap();
  assert.equal(await page.locator(".battle-selection-title").innerText(), "Brace");
  const details = page.locator(".battle-submenu-details");
  if (count === 5) await details.press("z");
  else await details.tap();
  assert.match(await page.locator("#battle-details-dialog").innerText(), /Brace/);
  await page.keyboard.press("Escape");
  await page.locator(".battle-back").tap();
  await phase(page, "command");
  assert.deepEqual(await status(), opening, "browsing and cancellation preserve both fighters and intent");
  await tap(page, "Skill");
  if (count === 5) {
    await pager.press("z");
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.locator(".battle-selection-title").innerText(), "Brace");
    await rotate(page, "skills");
    await page.keyboard.press("ArrowDown");
  }
  await rows.first().tap();
  assert.equal(await page.locator(".battle-selection-title").innerText(), "Nip");
  assert.deepEqual(await status(), opening);
  await page.locator(".battle-submenu-apply").tap();
  await phase(page, "command");
  await page.getByRole("button", { name: "Battle log" }).tap();
  assert.match(await page.locator("#battle-recap-panel").innerText(), /Your .* used Nip/);
  await page.close();
}

async function evolve(first) {
  const nickname = first ? "Dewslime" : "W".repeat(40);
  const party = [beast("briarling"), beast("mirewhelp"), beast("emberkit"), beast("dewslime", 7, nickname)];
  Object.assign(party[1], { hp: 10, mp: 3, status: "daze", statusTurns: 1 });
  party[3].exp = expToNext(7) - 1;
  if (first) party[3] = beast("galeskip");
  const page = first ? await battle(party, "dewslime", "dewslime", [7, 1], expToNext(7) - 1)
    : await battle(party, "galeskip", "galeskip", [20, 1]);
  for (let i = 0; i < 5; i++) {
    await tap(page, "Strike");
    await page.locator('[data-battle-phase="command"], [data-battle-phase="win"]').waitFor();
    if (await page.locator(".rq-progression-panel").count()) break;
  }
  const footer = page.locator(".rq-progression-actions");
  assert.equal(await footer.locator("bdi").innerText(), nickname);
  assert.doesNotMatch(await footer.innerText(), /Bogslime/);
  assert.match(await page.locator(".rq-progression-body header").innerText(), /opposing .* was defeated/);
  const before = await save(page);
  const healed = before.party[1];
  assert.ok(healed.hp > 10 && healed.mp > 3 && healed.status === "daze" && healed.statusTurns === 1);
  const summary = `+${healed.hp - 10} HP · +${healed.mp - 3} MP · Daze · 1 turn left`;
  const recipient = page.locator(".rq-exp-reward").filter({ hasText: "Mirewhelp" });
  assert.ok((await recipient.innerText()).includes(summary));
  await page.getByRole("button", { name: "Battle log" }).tap();
  assert.ok((await page.locator("#battle-recap-panel").innerText()).includes(summary));
  await page.keyboard.press("Escape");
  if (first) {
    await footer.getByRole("button", { name: "Evolve later" }).tap();
    await page.locator(".hud-menu").waitFor();
    assert.equal((await save(page)).party[0].speciesId, "dewslime");
    await page.locator(".hud-menu").tap();
    await page.getByRole("button", { name: "Party", exact: true }).tap();
    await page.getByText(/Evolution ready/i).first().waitFor();
  } else {
    await rotate(page, "evolve");
    await footer.getByRole("button", { name: "Evolve now" }).press("z");
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).evolutionPresentation?.phase === "applied", SAVE_KEY);
    const after = await save(page);
    assert.deepEqual(after.party.slice(0, 3), before.party.slice(0, 3));
    assert.equal(after.party[3].uid, before.party[3].uid);
    assert.equal(after.party[3].speciesId, "bogslime");
  }
  await page.close();
}

try {
  if (output) await mkdir(output, { recursive: true });
  for (const alive of [[3], [2], [1], [0], [1, 3], []]) await forcedSwitch(alive);
  console.log("[play02-combat] sole survivor in every slot, two choices, defeat");
  for (const [level, count] of [[5, 3], [8, 4], [9, 5]]) await skills(level, count);
  console.log("[play02-combat] overflow, swipe, preview, cancel, rotation, confirmation");
  await evolve(true);
  await evolve(false);
  assert.deepEqual(errors, []);
  console.log("[play02-combat] recovery and conditions, mirror-match results, named evolution choices");
} finally {
  await browser.close();
  server.close();
}
