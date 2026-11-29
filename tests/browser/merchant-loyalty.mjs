/** Use the ordinary shop with a controlled near-rank save. */
import assert from "node:assert/strict";
import { createChronicleState, reduceChronicle } from "../../src/game/systems/chronicle.ts";
import { makeBeast } from "../../src/game/content.ts";
import { MAPS } from "../../src/game/maps.ts";
import { startStaticServer, withBrowser } from "./helpers.mjs";

const merchantId = `shop_in:${MAPS.shop_in.npcs[0].id}`;
const otherMerchant = `keep_shop:${MAPS.keep_shop.npcs[0].id}`;
let chronicle = reduceChronicle(createChronicleState(), { type: "purchase", merchantId, itemId: "tonic", amount: 49, committed: true });
chronicle = reduceChronicle(chronicle, { type: "purchase", merchantId: otherMerchant, itemId: "salve", amount: 374, committed: true });
const fixture = {
  version: 6, worldRevision: 5, playerName: "Rowan", mapId: "shop_in", x: 4, y: 5, dir: 3,
  gold: 200, playTime: 0, inventory: { tonic: 49, panacea: 1 }, chronicle,
  party: [makeBeast("emberkit", 5, { random: () => 0.5 })], box: [],
  flags: { starter: true }, seen: { emberkit: true }, caught: { emberkit: true },
};
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async (page) => {
    await page.addInitScript((record) => {
      if (!localStorage.getItem("reliquary.save.v3")) localStorage.setItem("reliquary.save.v3", JSON.stringify(record));
    }, fixture);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const record = () => page.evaluate(() => JSON.parse(localStorage.getItem("reliquary.save.v3")));
    await page.goto(baseUrl);
    await button("Continue").click();
    await button("Menu").waitFor();
    await page.keyboard.press("KeyZ");
    await button("Buy for 20 cr").click();
    assert.equal((await record()).gold, 180);
    await button("Buy for 19 cr").click();
    const purchased = await record();
    assert.equal(purchased.gold, 161);
    assert.equal(purchased.inventory.tonic, 51);
    assert.equal(purchased.chronicle.merchants[merchantId], 51);
    assert.equal(purchased.chronicle.merchants[otherMerchant], 374);
    await button("Sell").click();
    await page.getByRole("button", { name: /Panacea/ }).click();
    await button("Sell for 90 cr").click();
    const sold = await record();
    assert.equal(sold.gold, 251);
    assert.equal(sold.inventory.panacea, 0);
    assert.equal(sold.chronicle.merchantItems[`${merchantId}:panacea:sale`], 1);
    await page.reload();
    await button("Continue").click();
    await button("Menu").waitFor();
    await page.keyboard.press("KeyZ");
    await button("Buy for 19 cr").waitFor();
    assert.equal((await record()).gold, 251);
  }, { context: { viewport: { width: 390, height: 844 } } });
} finally {
  server.close();
}
console.log("[merchant-loyalty] preview and settlement, separate loyalty, Panacea sale and reload passed");
