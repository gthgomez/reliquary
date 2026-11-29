import assert from "node:assert/strict";
import test from "node:test";
import { journeySlotStorage, journeyStorageKey, JOURNEY_SLOT_IDS } from "./journeys.ts";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

test("main journey reuses legacy keys without copying or deleting the existing save", () => {
  const storage = new MemoryStorage();
  storage.setItem("reliquary.save.v3", "original main run");
  const main = journeySlotStorage(storage, "main");
  assert.equal(main.getItem("reliquary.save.v3"), "original main run");
  main.setItem("reliquary.save.v3.bak", "main backup");
  assert.equal(storage.getItem("reliquary.save.v3.bak"), "main backup");
  assert.equal(storage.data.size, 2);
  assert.equal(journeyStorageKey("main", "reliquary.save.v3"), "reliquary.save.v3");
});

test("new journey writes and clears only its own prefixed keyspace", () => {
  const storage = new MemoryStorage();
  storage.setItem("reliquary.save.v3", "primary");
  const second = journeySlotStorage(storage, "journey-2");
  second.setItem("reliquary.save.v3", "second run");
  second.setItem("reliquary.name-draft.world", "draft");
  assert.equal(storage.getItem("reliquary.journey.journey-2.save.v3"), "second run");
  assert.equal(storage.getItem("reliquary.save.v3"), "primary");
  second.removeItem("reliquary.save.v3");
  assert.equal(storage.getItem("reliquary.save.v3"), "primary");
  assert.equal(storage.getItem("reliquary.journey.journey-2.name-draft.world"), "draft");
});

test("journey IDs are fixed and invalid IDs cannot escape their namespace", () => {
  assert.deepEqual(JOURNEY_SLOT_IDS, ["main", "journey-2", "journey-3"]);
  assert.throws(() => journeySlotStorage(new MemoryStorage(), "../../save" as never));
  assert.throws(() => journeyStorageKey("main", "unrelated.preference"));
});
