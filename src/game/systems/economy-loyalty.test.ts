import assert from "node:assert/strict";
import { test } from "node:test";
import { ITEMS, SHOP_STOCK } from "../content.ts";
import { purchaseItem, quoteTrade, sellItem } from "./economy.ts";

test("loyalty changes the same quote the transaction settles", () => {
  const item = ITEMS.tonic!;
  const buy = quoteTrade(item, "buy", 0.75);
  const sell = quoteTrade(item, "sell", 1.1);
  const purchased = purchaseItem(buy.price, {}, item, SHOP_STOCK, buy);
  assert.equal(purchased.gold, 0);
  assert.equal(purchased.inventory.tonic, 1);
  const sold = sellItem(purchased.gold, purchased.inventory, item, sell);
  assert.equal(sold.gold, sell.price);
  assert.equal(sold.inventory.tonic, 0);
  assert.ok(buy.price < buy.base);
  assert.ok(sell.price > sell.base);
  assert.ok(sell.price < buy.price);
});

test("trades preserve the purse and inventory on invalid or unrepresentable results", () => {
  const item = ITEMS.tonic!;
  const limit = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(purchaseItem(100, { tonic: limit }, item, SHOP_STOCK), {
    ok: false, gold: 100, inventory: { tonic: limit },
  });
  assert.deepEqual(sellItem(limit, { tonic: 2 }, item), {
    ok: false, gold: limit, inventory: { tonic: 2 },
  });
  assert.equal(purchaseItem(100, {}, item, SHOP_STOCK, { ...quoteTrade(item, "buy"), price: -1 }).ok, false);
});

test("master merchants can keep increasing the value of loot they do not stock", () => {
  const item = Object.values(ITEMS).find((candidate) => !SHOP_STOCK.includes(candidate.id) && candidate.price > 1)!;
  assert.ok(quoteTrade(item, "sell", 100_000).price > quoteTrade(item, "sell", 1000).price);
});

test("extreme legitimate trade mastery can create profitable quotes without free purchases or unsafe settlement", () => {
  const item = ITEMS.tonic!;
  const buy = quoteTrade(item, "buy", 0.00001);
  const sell = quoteTrade(item, "sell", 1000);
  assert.equal(buy.price, 1);
  assert.ok(sell.price > buy.price);
  const purchased = purchaseItem(1, {}, item, SHOP_STOCK, buy);
  assert.equal(purchased.gold, 0);
  assert.equal(purchased.inventory.tonic, 1);
  const sold = sellItem(purchased.gold, purchased.inventory, item, sell);
  assert.equal(sold.gold, sell.price);
  assert.equal(sold.inventory.tonic, 0);
  assert.equal(sellItem(sold.gold, sold.inventory, item, sell).ok, false);
});
