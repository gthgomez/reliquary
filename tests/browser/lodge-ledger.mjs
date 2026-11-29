/** Use the cottage ledger normally from a controlled historical return save. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast, currentStats } from "../../src/game/content.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const fixture = {
  version: 5, worldRevision: 5, playerName: "Rowan", mapId: "home", x: 8, y: 2, dir: 3,
  gold: 123, playTime: 0, inventory: {},
  party: [{ ...makeBeast("emberkit", 5, { random: () => 0.5 }), hp: 1 }], box: [],
  flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};
const output = process.env.RELIQUARY_LODGE_EVIDENCE;
if (output) await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async (page) => {
    await page.addInitScript((save) => {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(save));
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
    if (output) await page.screenshot({ path: join(output, "lodge-ledger.png") });
    await button("Rest until dawn").click();
    await page.getByText(/You rest until dawn/).waitFor();
    const record = await page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    assert.equal(record.party[0].hp, currentStats(fixture.party[0]).hp);
    assert.equal(record.party[0].bond, 1);
    assert.equal(record.worldMinutes % 1440, 360);
    assert.equal(record.gold, fixture.gold);
  }, { context: { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" } });
} finally {
  server.close();
}
console.log("[lodge-ledger] cottage care, bond and free dawn rest passed");
