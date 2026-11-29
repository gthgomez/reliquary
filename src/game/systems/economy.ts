import { SHOP_STOCK } from "../content.ts";
import type { ItemDef } from "../types.ts";

export type EconomyResult = {
  ok: boolean;
  gold: number;
  inventory: Record<string, number>;
};

export type TradeQuote = {
  itemId: string;
  side: "buy" | "sell";
  base: number;
  price: number;
};

export function quoteTrade(item: ItemDef, side: TradeQuote["side"], multiplier = 1): TradeQuote {
  const base = side === "buy" ? item.price : Math.floor(item.price / 2);
  const safeMultiplier = Number.isFinite(multiplier) && multiplier >= 0 ? multiplier : 1;
  const raw = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(base * safeMultiplier));
  // Stocked goods retain a spread across shops. Loot unavailable from shops
  // has no such restriction and can earn increasingly large trade premiums.
  const buyFloor = Math.max(1, Math.ceil(item.price * 0.75));
  const price = side === "buy"
    ? Math.min(base, Math.max(buyFloor, raw))
    : SHOP_STOCK.includes(item.id) ? Math.min(buyFloor - 1, raw) : raw;
  return { itemId: item.id, side, base, price };
}

function isQuantity(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function validTrade(gold: number, quantity: number, item: ItemDef, quote: TradeQuote, side: TradeQuote["side"]): boolean {
  return quote.itemId === item.id && quote.side === side &&
    isQuantity(gold) && isQuantity(quantity) && isQuantity(quote.price);
}

export function purchaseItem(
  gold: number,
  inventory: Record<string, number>,
  item: ItemDef,
  stock: readonly string[],
  quote = quoteTrade(item, "buy"),
): EconomyResult {
  const quantity = inventory[item.id] ?? 0;
  if (!stock.includes(item.id) || !validTrade(gold, quantity, item, quote, "buy") ||
    gold < quote.price || !isQuantity(quantity + 1)) {
    return { ok: false, gold, inventory: { ...inventory } };
  }
  return { ok: true, gold: gold - quote.price, inventory: { ...inventory, [item.id]: quantity + 1 } };
}

export function sellItem(
  gold: number,
  inventory: Record<string, number>,
  item: ItemDef,
  quote = quoteTrade(item, "sell"),
): EconomyResult {
  const quantity = inventory[item.id] ?? 0;
  if (!validTrade(gold, quantity, item, quote, "sell") || quantity === 0 || !isQuantity(gold + quote.price)) {
    return { ok: false, gold, inventory: { ...inventory } };
  }
  return { ok: true, gold: gold + quote.price, inventory: { ...inventory, [item.id]: quantity - 1 } };
}
