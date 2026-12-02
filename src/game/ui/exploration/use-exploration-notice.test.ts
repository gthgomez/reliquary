import assert from "node:assert/strict";
import { test } from "node:test";
import { noticeMessage } from "./use-exploration-notice.ts";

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
