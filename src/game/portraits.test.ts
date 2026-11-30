import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { PORTRAITS, portraitSource, resolveNpcPortrait, type PortraitKey } from "./portraits.ts";
import { MAPS } from "./maps.ts";

test("placed NPC identities resolve independently of names and shared scripts/sprites", () => {
  for (const id of ["maren", "maren2"])
    assert.equal(resolveNpcPortrait(id, "elder"), "elder-maren");
  for (const id of ["cael", "cael_hall"])
    assert.equal(resolveNpcPortrait(id, "warden"), "warden-cael");
  assert.equal(resolveNpcPortrait("goblin_trader", "shopkeep"), "patch");
  assert.equal(resolveNpcPortrait("sela", "traveler"), "sela");
  assert.equal(resolveNpcPortrait("sela_sanctuary", "traveler"), "sela");
  assert.notEqual(resolveNpcPortrait("keep_shop", "shopkeep"), resolveNpcPortrait("shopkeep", "shopkeep"));
  assert.notEqual(resolveNpcPortrait("keep_innkeep", "innkeep"), resolveNpcPortrait("innkeep", "innkeep"));
  assert.equal(new Set(["villager", "road_traveler", "fen_walker"]
    .map((id) => resolveNpcPortrait(id, "traveler"))).size, 3);
});

test("only explicit placed identity can use a safe role fallback", () => {
  assert.equal(resolveNpcPortrait("future-guard", "guard"), null);
  assert.equal(resolveNpcPortrait("future-elder", "elder"), null);
  assert.equal(resolveNpcPortrait("future-warden", "warden"), null);
  assert.equal(resolveNpcPortrait("unknown", "unknown"), null);
  assert.equal(resolveNpcPortrait(null, "shopkeep"), null);
  for (const value of ["Elder Maren", "maren_guild", "Sign", "__proto__", "constructor"]) {
    assert.equal(resolveNpcPortrait(value, value), null);
  }
});

test("all current placed NPCs resolve to shipped art; registry has no ambiguous identities", () => {
  const ids = new Set<string>();
  for (const portrait of Object.values(PORTRAITS)) {
    if (portrait.src) assert.ok(existsSync(new URL(`../../public${portrait.src}`, import.meta.url)), portrait.src);
    for (const id of portrait.npcIds) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
    }
  }
  for (const map of Object.values(MAPS)) {
    for (const npc of map.npcs)
      assert.ok(resolveNpcPortrait(npc.id, npc.sprite), `${map.id}: ${npc.id}`);
  }
});

test("portraits preserve Elderhall edition paths and register Bramble's shared expressions", () => {
  const keys = Object.keys(PORTRAITS) as PortraitKey[];
  const pixelUrls = new Set(keys.map((key) => portraitSource(key, true)));
  assert.equal(pixelUrls.size, keys.length);
  assert.notEqual(portraitSource("sela", true), portraitSource("traveler", true));
  for (const key of keys) {
    assert.equal(portraitSource(key, false), PORTRAITS[key].src);
    if (key === "sela") {
      assert.equal(portraitSource(key, true), "/game/portraits/sela.png");
    } else if (key.startsWith("bramble-")) {
      assert.equal(portraitSource(key, true), `/game/portraits/${key}.png`);
      assert.equal(portraitSource(key, false), portraitSource(key, true));
    } else {
      assert.match(portraitSource(key, true), /^\/game\/elderhall\/portraits\/[a-z_]+\.png$/);
    }
  }
});
