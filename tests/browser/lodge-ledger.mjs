/** Use the cottage ledger normally from a controlled historical return save. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast, currentStats } from "../../src/game/content.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const fixture = {
  version: 7, worldRevision: 5, playerName: "Rowan", mapId: "home", x: 8, y: 2, dir: 3,
  gold: 183, playTime: 0, inventory: {},
  party: [{ ...makeBeast("emberkit", 5, { random: () => 0.5 }), hp: 1, bond: 24, skillUses: { strike: 9 } }], box: [],
  flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};
const output = process.env.RELIQUARY_LODGE_EVIDENCE;
if (output) await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async (page, context) => {
    await page.addInitScript((save) => {
      if (localStorage.getItem("reliquary.save.v3") === null) localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
    }, fixture);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto(baseUrl);
    await button("Continue").click();
    await button("Menu").waitFor();
    await page.keyboard.press("KeyZ");
    await button("Open the lodge ledger").click();
    await page.getByRole("heading", { name: "Pactwarden Lodge" }).waitFor();
    await button("Manage companion storage").waitFor();
    await button("Read the Living Chronicle").waitFor();
    await page.getByRole("heading", { name: "Companion care and field notes" }).waitFor();
    const roster = page.getByLabel("Companion care and field notes");
    await roster.getByText("Emberkit", { exact: true }).waitFor();
    await roster.getByText("Most practiced: Strike · 9 uses").waitFor();
    await roster.getByText("Bond 24 · 1 to next bond rank").waitFor();
    const lessons = page.getByRole("spinbutton", { name: "Lessons" });
    for (const control of [page.getByRole("combobox", { name: "Companion" }), page.getByRole("combobox", { name: "Attribute" }), lessons, button("Train for 45 crowns")]) {
      const bounds = await control.boundingBox();
      assert.ok(bounds?.width >= 44 && bounds.height >= 44, "every Lodge training control meets the touch target");
    }
    if (output) await page.screenshot({ path: join(output, "lodge-ledger.png") });
    await button("Train for 45 crowns").click();
    const trained = await page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    assert.equal(trained.gold, fixture.gold - 45);
    assert.equal(trained.party[0].training.atk, 4);
    await lessons.fill("4");
    assert.ok(await button("Train for 180 crowns").isDisabled());
    await lessons.fill("2");
    await page.getByRole("combobox", { name: "Attribute" }).selectOption("def");
    await button("Train for 90 crowns").click();
    const batch = await page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    assert.equal(batch.gold, fixture.gold - 135);
    assert.equal(batch.party[0].training.def, 8);
    assert.equal(batch.chronicle.counters.lodgeLesson, 3);
    await page.reload();
    await button("Continue").click();
    await page.keyboard.press("KeyZ");
    await button("Open the lodge ledger").click();
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((candidate) =>
      candidate.textContent?.trim() === "Train for 45 crowns" && !candidate.disabled));
    await page.getByText("3 Lodge lessons recorded", { exact: false }).waitFor();
    await page.getByLabel("Companion care and field notes").getByText(/3 earned training points/).waitFor();
    await button("Rest until dawn").click();
    await page.getByText(/You rest until dawn/).waitFor();
    const record = await page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    assert.equal(record.party[0].hp, currentStats(fixture.party[0]).hp);
    assert.equal(record.party[0].bond, 25);
    assert.equal(record.worldMinutes % 1440, 360);
    assert.equal(record.gold, fixture.gold - 135);
    const chroniclePage = await context.newPage();
    await chroniclePage.setViewportSize({ width: 844, height: 390 });
    await chroniclePage.addInitScript(() => document.documentElement.style.setProperty("font-size", "125%", "important"));
    await chroniclePage.goto(baseUrl);
    await chroniclePage.getByRole("button", { name: "Continue", exact: true }).click();
    await chroniclePage.getByRole("button", { name: "Menu", exact: true }).click();
    await chroniclePage.getByRole("button", { name: "Chronicle", exact: true }).click();
    await chroniclePage.getByRole("heading", { name: "Lodge practice" }).waitFor();
    await chroniclePage.getByText("3 focused lessons recorded", { exact: false }).scrollIntoViewIfNeeded();
    if (output) await chroniclePage.screenshot({ path: join(output, "lodge-chronicle-landscape-125.png") });
    await chroniclePage.getByText("3 focused lessons recorded", { exact: false }).waitFor();
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" } });
} finally {
  server.close();
}
console.log("[lodge-ledger] cottage care, bond and free dawn rest passed");
