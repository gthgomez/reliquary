import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_EXPLORATION_HUD, EXPLORATION_HUD_KEY, readExplorationHudPreferences } from "./hud-preferences.ts";
import { CLASSIC_TOUCH_KEY } from "../ui-chrome.ts";

test("fresh and unusable HUD preferences fall back to untracked Immersive", () => {
  assert.deepEqual(DEFAULT_EXPLORATION_HUD, { mode: "immersive", trackObjective: false, classicController: false });
  assert.equal(readExplorationHudPreferences({ getItem: () => null }), DEFAULT_EXPLORATION_HUD);
  assert.equal(readExplorationHudPreferences({ getItem: () => { throw Error("blocked storage"); } }), DEFAULT_EXPLORATION_HUD);
  assert.equal(readExplorationHudPreferences({ getItem: () => "incomplete json" }), DEFAULT_EXPLORATION_HUD);
});

test("HUD presentation and tracking are independent browser preferences", () => {
  const read = (raw: unknown, classic = false) => readExplorationHudPreferences({ getItem: (key) => {
    if (key === CLASSIC_TOUCH_KEY) return classic ? "1" : null;
    return key === EXPLORATION_HUD_KEY ? JSON.stringify(raw) : null;
  } });
  assert.deepEqual(read({ mode: "classic", trackObjective: true }), { mode: "classic", trackObjective: true, classicController: false });
  assert.deepEqual(read({ mode: "compact", trackObjective: "true" }, true), { mode: "compact", trackObjective: false, classicController: true });
  assert.deepEqual(read({ mode: "unknown", trackObjective: true }), { mode: "immersive", trackObjective: true, classicController: false });
});

test("an existing Classic controller preference survives without HUD settings", () => {
  const storage = { getItem: (key: string) => key === CLASSIC_TOUCH_KEY ? "1" : "incomplete json" };
  assert.deepEqual(readExplorationHudPreferences(storage), { ...DEFAULT_EXPLORATION_HUD, classicController: true });
});
