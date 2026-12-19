/** Controlled historical save, normal pool interaction and battle actions. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const output = process.env.RELIQUARY_REMATCH_EVIDENCE ?? "qa-evidence/crownpool-rematch";
await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const fixture = {
  version: 5, worldRevision: 5, playerName: "Rowan", mapId: "crownpool", x: 13, y: 7, dir: 3,
  gold: 200, playTime: 0, inventory: {},
  party: [
    makeBeast("elderbramble", 40, { nickname: "Hedgerow", random: () => 0.5 }),
    makeBeast("mirewhelp", 5, { nickname: "Reserve", random: () => 0.5 }),
  ], box: [],
  flags: { starter: true }, seen: { elderbramble: true, mirewhelp: true },
  caught: { elderbramble: true, mirewhelp: true },
};

const result = { battles: [] };
try {
  await withBrowser(async (page) => {
    const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
    const match = page.locator(".battle-controls");
    const current = () => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    const shot = (name) => page.screenshot({ path: join(output, name + ".png") });
    const preference = () => button(/Party EXP sharing/);
    const closeSettings = async () => {
      await button("Back").click();
      await button("Close").click();
    };
    const win = async (checkTideburst = false) => {
      await match.waitFor();
      for (let i = 0; i < 12; i += 1) {
        await page.waitForFunction(() => ["command", "win", "lose"].includes(document.querySelector(".battle-controls")?.dataset.battlePhase));
        const phase = await match.getAttribute("data-battle-phase");
        if (phase === "win") {
          assert.equal(checkTideburst, false, "the rematch exercised the King's signature");
          return current();
        }
        assert.equal(phase, "command");
        const king = page.locator(".battler.foe").getByText("Slime King", { exact: true });
        if (checkTideburst && await king.isVisible()) {
          const intent = page.locator(".battler.foe .battle-intent");
          assert.equal(await intent.textContent(), "Preparing Tideburst", "the new foe telegraphs its first own round");
          await shot("slime-king-tideburst-intent");
          await page.locator('[data-command="Skill"]').click();
          await page.locator("[data-battle-row]").filter({ hasText: /^Brace/ }).click();
          await page.locator('.battle-controls[data-battle-phase="command"]').waitFor();
          assert.equal(await intent.count(), 0, "the next round is a recovery window");
          await button("Battle log").click();
          const history = page.getByRole("dialog", { name: "Battle log" });
          assert.match(await history.innerText(), /Slime King[^\n]*Tideburst/);
          await history.getByRole("button", { name: "Close", exact: true }).click();
          checkTideburst = false;
          continue;
        }
        await button("Strike").click();
      }
      throw new Error("the Crownpool battle did not finish");
    };

    await page.addInitScript((save) => {
      if (!localStorage.getItem("reliquary.save.v3")) {
        localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
      }
      localStorage.setItem("reliquary.battle-speed", "instant");
      Math.random = () => 0.05;
    }, fixture);
    await page.goto(baseUrl);
    await button("Continue").click();
    await button("Menu").click();
    await button("Settings").click();
    assert.equal(await preference().isDisabled(), false);
    assert.equal(await preference().getAttribute("aria-pressed"), "true");
    await preference().click();
    assert.equal(await preference().getAttribute("aria-pressed"), "false");
    await closeSettings();

    await page.keyboard.press("KeyZ");
    await button("Challenge").click();
    const first = await win();
    assert.equal(first.flags.defeated_slime_king, true);
    assert.equal(first.flags.party_exp_share, false);
    assert.equal(first.party[1].exp, 0);
    assert.ok(!first.progressionReward.experience.some((award) => award.uid === fixture.party[1].uid));
    assert.equal(first.gold, 260);
    result.battles.push({ kind: "story", gold: first.gold, reserveExp: first.party[1].exp });

    await match.getByRole("button", { name: "Continue", exact: true }).click();
    await button("Menu").click();
    await button("Settings").click();
    assert.equal(await preference().isDisabled(), false);
    assert.equal(await preference().getAttribute("aria-pressed"), "false");
    await preference().click();
    assert.equal(await preference().getAttribute("aria-pressed"), "true");
    await shot("party-exp-sharing");
    await closeSettings();

    async function challengeEcho(checkTideburst = false) {
      await page.keyboard.press("KeyZ");
      await button("Next").click();
      await button("Call the echoes").click();
      await page.locator(".battler.foe").getByText("Bogslime", { exact: true }).waitFor();
      return win(checkTideburst);
    }

    const echo = await challengeEcho(true);
    assert.equal(echo.flags.crownpool_rematch_relic_sigil_claimed, true);
    assert.equal(echo.inventory.relic_sigil, 1);
    assert.equal(echo.inventory.panacea, 1);
    assert.equal(echo.gold, first.gold + 35);
    assert.ok(echo.progressionReward.experience.some((award) => award.uid === fixture.party[1].uid && award.amount > 0));
    await shot("first-echo-reward");
    result.battles.push({ kind: "echo", gold: echo.gold, relicSigils: echo.inventory.relic_sigil, reserve: echo.progressionReward.experience.find((award) => award.uid === fixture.party[1].uid) });

    await page.reload();
    await button("Continue").click();
    const recovered = page.getByRole("dialog", { name: "Progression rewards" });
    await recovered.waitFor();
    assert.equal((await current()).gold, echo.gold);
    assert.equal((await current()).inventory.relic_sigil, 1);
    const finish = recovered.getByRole("button", { name: /Continue|Evolve later/ }).last();
    await finish.click();
    const repeat = await challengeEcho();
    assert.equal(repeat.inventory.relic_sigil, 1);
    assert.equal(repeat.gold, echo.gold + 35);
    assert.equal(repeat.inventory.thorn_sigil, echo.inventory.thorn_sigil + 1);
    assert.equal(repeat.inventory.panacea, 2);
    result.battles.push({ kind: "repeat", gold: repeat.gold, relicSigils: repeat.inventory.relic_sigil });
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" } });

  await withBrowser(async (page) => {
    const scouting = {
      ...fixture, party: [makeBeast("ironnewt", 13, { random: () => 0.5 })],
      flags: { starter: true, defeated_slime_king: true }, seen: { ironnewt: true }, caught: { ironnewt: true },
    };
    await page.addInitScript((save) => {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
      localStorage.setItem("reliquary.battle-speed", "instant");
      Math.random = () => 0.05;
    }, scouting);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto(baseUrl);
    await button("Continue").click();
    await button("Menu").waitFor();
    await page.keyboard.press("KeyZ");
    await button("Next").click();
    await button("Call the echoes").click();
    await button("Strike").click();
    await button("Battle log").click();
    const history = page.getByRole("dialog", { name: "Battle log" });
    assert.match(await history.innerText(), /Bogslime[^\n]*Soak/);
    await page.screenshot({ path: join(output, "bogslime-soak-opening.png") });
    result.tacticalOpening = "Bogslime used Soak on the first turn";
  }, { context: { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" } });
} finally {
  server.close();
  await writeFile(join(output, "report.json"), JSON.stringify(result, null, 2) + "\n");
}
console.log("[crownpool-rematch] story milestone, early EXP-sharing opt-out and reactivation, rematches and exactly-once reward passed");
