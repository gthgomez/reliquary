import assert from "node:assert/strict";
import { test } from "node:test";
import { noticeMessage, objectiveNotice } from "./use-exploration-notice.ts";

const achievement = (id: string, title: string) => ({ id, title, description: "" });

test("short achievement batches name each title so authored milestones stay visible", () => {
  const message = noticeMessage({
    kind: "achievement",
    achievements: [
      achievement("research:field-observer", "Field Observer"),
      achievement("errand-keeper", "A Person of Your Word"),
    ],
    remainingMs: 3_600,
  });
  assert.equal(
    message,
    "Chronicle unlocked Field Observer. Chronicle unlocked A Person of Your Word.",
  );
});

test("large achievement batches keep the bounded summary", () => {
  const message = noticeMessage({
    kind: "achievement",
    achievements: [1, 2, 3, 4].map((n) => achievement(`a${n}`, `Title ${n}`)),
    remainingMs: 3_600,
  });
  assert.equal(message, "4 Chronicle achievements unlocked.");
});

test("a delayed pact objective follows the current map and clears on completion", () => {
  const flags = { starter: true };
  assert.equal(objectiveNotice("Travel", flags, "grove"), "Objective updated. Return east to Elderhall.");
  assert.equal(objectiveNotice("Travel", flags, "elderhall"), "Objective updated. Travel north to Thornkeep.");
  assert.equal(objectiveNotice("Travel", flags, "briar_road"), "Objective updated. Continue north to Thornkeep.");
  assert.equal(objectiveNotice(null, flags, "elderhall"), "Objective completed.");
});
