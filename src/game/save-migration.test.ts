import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, makeBeast } from "./content.ts";
import { SAVE_BACKUP, SAVE_KEY, SAVE_VERSION, WORLD_REVISION, loadSave, parseSave, serializeSave, writeSave, type SaveStorage } from "./save.ts";
import { createChronicleState, reduceChronicle } from "./systems/chronicle.ts";
import { starterPactFlag } from "./world/object-state.ts";
import type { GameSave } from "./types.ts";

class MemoryStorage implements SaveStorage {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

function validSave(): GameSave {
  const b = makeBeast("emberkit", 5, { temperament: "calm", ivs: { hp: 8, mp: 8, atk: 8, def: 8, mag: 8, res: 8, spd: 8, lck: 8 } });
  return {
    version: SAVE_VERSION,
    worldRevision: WORLD_REVISION,
    playerName: "Rowan",
    mapId: "elderhall",
    x: 12,
    y: 14,
    dir: 0,
    gold: 180,
    playTime: 12,
    party: [b],
    box: [],
    inventory: { tonic: 2 },
    flags: {},
    seen: { emberkit: true },
    caught: { emberkit: true },
  };
}

test("legacy v1 saves with impossible coordinates fail migration", () => {
  const { worldRevision: _w, ...base } = validSave();
  const legacy = { ...base, version: 1, x: 99, y: 99 };
  assert.equal(parseSave(JSON.stringify(legacy)), null);
});

test("an existing save beside the Elderhall well restores its original position", () => {
  const previous = { ...validSave(), x: 8, y: 8, gold: 223 };
  const restored = parseSave(JSON.stringify(previous));
  assert.ok(restored);
  assert.deepEqual({ x: restored.x, y: restored.y }, { x: 8, y: 8 });
  assert.equal(restored.gold, 223);
  assert.equal(restored.party[0]!.speciesId, "emberkit");
});

test("older-revision saves clamp HP/MP above current stat caps without dropping the save", () => {
  const previous = validSave();
  previous.worldRevision = WORLD_REVISION - 1;
  previous.party[0]!.hp += 25;
  previous.party[0]!.mp += 15;
  const restored = parseSave(JSON.stringify(previous));
  assert.ok(restored);
  assert.equal(restored.worldRevision, WORLD_REVISION);
  assert.ok(restored.party[0]!.hp < previous.party[0]!.hp);
  assert.ok(restored.party[0]!.mp < previous.party[0]!.mp);
});

test("historical v1, v2, and v3 saves without morphology migrate cleanly while preserving XP, level, HP, and MP", () => {
  const save = validSave();
  const { morphology: _m, knownSkills: _lib, nicknameCustomized: _name, ...legacyBeast } = save.party[0]!;
  legacyBeast.level = 9;
  legacyBeast.exp = 142;
  legacyBeast.hp = 23;
  legacyBeast.mp = 14;
  const { worldRevision: _wr, ...v1Fields } = save;
  const baseBody = { ...v1Fields, party: [legacyBeast] };

  for (const raw of [
    { ...baseBody, version: 1 },
    { ...baseBody, version: 2 },
    { ...baseBody, version: 3, worldRevision: 2 },
  ]) {
    const migrated = parseSave(JSON.stringify(raw));
    assert.ok(migrated);
    assert.equal(migrated.version, SAVE_VERSION);
    assert.equal(migrated.worldRevision, WORLD_REVISION);
    assert.deepEqual(migrated.party[0]!.morphology, { size: 1, mass: 1 });
    assert.equal(migrated.party[0]!.level, 9);
    assert.equal(migrated.party[0]!.exp, 142);
    assert.equal(migrated.party[0]!.hp, 23);
    assert.equal(migrated.party[0]!.mp, 14);
  }
});

test("v4 migration preserves recorded skills, morphology, records, habitats and milestones", () => {
  const save = validSave();
  save.party[0]!.morphology = { size: 1.18, mass: 1.46 };
  save.habitats = { emberkit: ["Briar Road"] };
  save.records = { emberkit: { boundCount: 1, smallestCm: 57, largestCm: 57 } };
  save.milestones = { bound_5: false };

  const { knownSkills: _lib, nicknameCustomized: _name, ...beast } = save.party[0]!;
  const restored = parseSave(JSON.stringify({ ...save, version: 4, party: [{ ...beast, pendingSkills: ["flare"] }] }));
  assert.ok(restored);
  assert.deepEqual(restored.party[0]!.knownSkills, [...beast.skills, "flare"]);
  assert.equal(restored.party[0]!.nicknameCustomized, undefined);
  assert.deepEqual(restored.party[0]!.morphology, { size: 1.18, mass: 1.46 });
  assert.deepEqual(restored.habitats?.emberkit, ["Briar Road"]);
  assert.equal(restored.records?.emberkit?.boundCount, 1);

  const store = new MemoryStorage();
  assert.equal(writeSave(restored, store), true);

  const corruptMorph = structuredClone(save);
  corruptMorph.party[0]!.morphology = { size: 3.5, mass: 1.0 };
  assert.equal(parseSave(JSON.stringify(corruptMorph)), null);

  const badHabitatSpecies = { ...save, habitats: { missing_mon: ["Elderhall"] } };
  assert.equal(parseSave(JSON.stringify(badHabitatSpecies)), null);
});

test("v5 history migrates once to a durable Chronicle with owned lineage bonuses", () => {
  const baseline = validSave();
  baseline.version = 5;
  baseline.records = {
    emberkit: { defeatedCount: 90_000, boundCount: 1 },
    pyrefox: { defeatedCount: 10_000 },
  };
  const restored = parseSave(JSON.stringify(baseline));
  assert.ok(restored);
  assert.equal(restored.version, SAVE_VERSION);
  assert.equal(restored.chronicle?.lineages.emberkit?.defeats, 100_000);
  assert.equal(restored.chronicle?.totals.captures, 1);
  assert.equal(restored.party[0]?.uid, baseline.party[0]?.uid);
  assert.ok(currentStats(restored.party[0]!).atk > 100 * currentStats(baseline.party[0]!).atk);
  const store = new MemoryStorage();
  assert.equal(writeSave(restored, store), true);
  const again = loadSave(store);
  assert.equal(again?.chronicle?.lineages.emberkit?.defeats, 100_000);
  assert.equal(currentStats(again!.party[0]!).atk, currentStats(restored.party[0]!).atk);
});

test("current saves reject a malformed Chronicle or seed and preserve an intact backup", () => {
  const store = new MemoryStorage();
  const record = validSave();
  record.gold = 123;
  record.journeySeed = 0;
  record.encounterSteps = 3_000_000;
  assert.equal(writeSave(record, store), true);
  const original = store.getItem(SAVE_KEY)!;
  store.setItem(SAVE_BACKUP, original);
  const corrupted = JSON.parse(original);
  corrupted.chronicle.totals.defeats = 1.5;
  store.setItem(SAVE_KEY, JSON.stringify(corrupted));
  assert.equal(loadSave(store)?.gold, 123);
  assert.equal(loadSave(store)?.journeySeed, 0);
  assert.equal(loadSave(store)?.encounterSteps, 3_000_000);
  assert.equal(parseSave(JSON.stringify({ ...record, journeySeed: -1 })), null);
  assert.equal(parseSave(JSON.stringify({ ...record, journeySeed: 2 ** 32 })), null);
});

test("v6 retains companion history and current saves round-trip individual development and expanded statuses", () => {
  const save = validSave();
  const firstPact = save.party[0]!;
  firstPact.bond = 511;
  firstPact.skillUses = { cinder: 2513, strike: 110 };
  firstPact.evolutionHistory = ["emberkit"];
  firstPact.palette = "moonlit";
  firstPact.nickname = "Fen Lantern";
  save.chronicle = reduceChronicle(createChronicleState(), { type: "defeats", lineageId: "emberkit", committed: true, amount: 250 });
  save.journeySeed = 321;
  const restored = parseSave(JSON.stringify({ ...save, version: 6 }));
  assert.ok(restored);
  assert.equal(restored.version, SAVE_VERSION);
  assert.deepEqual(restored.chronicle, save.chronicle);
  assert.equal(restored.journeySeed, 321);
  assert.deepEqual(restored.party[0], { ...firstPact, pendingSkills: undefined });

  const raised = restored.party[0]!;
  raised.ascension = "vanguard";
  raised.training = { atk: Number.MAX_SAFE_INTEGER, def: 20 };
  raised.deeds = 50;
  raised.status = "freeze";
  raised.statusTurns = 2;
  const expectedStats = currentStats(raised);
  const saved = serializeSave(restored);
  assert.ok(saved);
  const reloaded = parseSave(saved);
  assert.deepEqual(reloaded?.party[0], raised);
  assert.deepEqual(currentStats(reloaded!.party[0]!), expectedStats);
  assert.equal(parseSave(JSON.stringify({ ...restored, version: 6 })), null);
  raised.training = { defense: 82 } as typeof raised.training;
  assert.equal(serializeSave(restored), null);
});

test("v6 companions resume on the original Crownpool approach to the Meridian Well", () => {
  const save = { ...validSave(), version: 6, mapId: "crownpool", x: 15, y: 10 };
  const resumed = parseSave(JSON.stringify(save));
  assert.ok(resumed);
  assert.equal(resumed.mapId, save.mapId);
  assert.deepEqual([resumed.x, resumed.y], [save.x, save.y]);
  assert.equal(resumed.party[0]?.uid, save.party[0]?.uid);
});

test("v7 journeys keep exact identities and earned progress through the combined save boundary", () => {
  const old = { ...validSave(), version: 7, mapId: "crownpool", x: 4, y: 15 };
  const companion = old.party[0]!;
  companion.training = { def: 20 };
  companion.ascension = "bulwark";
  companion.deeds = 18;
  old.chronicle = reduceChronicle(createChronicleState(), { type: "defeats", lineageId: "emberkit", committed: true, amount: 90 });
  const upgraded = parseSave(JSON.stringify(old));
  assert.ok(upgraded);
  assert.equal(upgraded.version, SAVE_VERSION);
  assert.deepEqual([upgraded.mapId, upgraded.x, upgraded.y], ["crownpool", 4, 15]);
  assert.deepEqual(upgraded.chronicle, old.chronicle);
  assert.equal(upgraded.party[0]?.uid, companion.uid);
  assert.deepEqual(upgraded.party[0]?.knownSkills, companion.knownSkills);
  assert.deepEqual(upgraded.party[0]?.training, companion.training);
  assert.equal(upgraded.party[0]?.ascension, companion.ascension);
  assert.equal(upgraded.party[0]?.deeds, companion.deeds);

  const inReedcrypt = serializeSave({ ...upgraded, mapId: "reedcrypt_reservoir", x: 7, y: 10 });
  assert.ok(inReedcrypt);
  assert.equal(JSON.parse(inReedcrypt).version, SAVE_VERSION);
  assert.equal(parseSave(inReedcrypt)?.mapId, "reedcrypt_reservoir");
});

test("v8 saves from the released world upgrade without disturbing their positions", () => {
  const old = { ...validSave(), version: 8, mapId: "ashenbarrow", x: 9, y: 14 };
  const raw = JSON.stringify(old);
  const upgraded = parseSave(raw);
  assert.ok(upgraded);
  assert.deepEqual([upgraded.version, upgraded.worldRevision, upgraded.mapId, upgraded.x, upgraded.y],
    [SAVE_VERSION, WORLD_REVISION, "ashenbarrow", 9, 14]);
  const westroad = serializeSave({ ...upgraded, mapId: "westroad", x: 2, y: 7 });
  assert.ok(westroad);
  assert.equal(parseSave(westroad)?.mapId, "westroad");
  assert.equal(JSON.parse(westroad).version, SAVE_VERSION);
});

test("both v9 preview lineages migrate to a new format with their respective progress", () => {
  const mirefen = validSave();
  const skater = makeBeast("lantern_skater", 17, { nickname: "Wick" });
  skater.training = { def: 40, mag: 8 };
  skater.bond = 81;
  mirefen.mapId = "mirefen";
  mirefen.x = 13;
  mirefen.y = 10;
  mirefen.party.push(skater);
  mirefen.box.push(makeBeast("lockwarden", 19));
  mirefen.caught = { ...mirefen.caught, lantern_skater: true, lockwarden: true };
  mirefen.habitats = { lantern_skater: ["Mirefen"] };
  mirefen.records = { lantern_skater: { boundCount: 1 } };

  const westroad = validSave();
  westroad.mapId = "westroad_heart";
  westroad.x = 6;
  westroad.y = 8;
  westroad.flags = { westroad_bell_answered: true, westroad_watch_first_win: true };
  westroad.inventory = { relic_sigil: 1 };

  for (const preview of [mirefen, westroad]) {
    const raw = JSON.stringify({ ...preview, version: 9 });
    const migrated = parseSave(raw);
    assert.ok(migrated);
    assert.ok(migrated.version > 9, "either v9 preview must preserve the combined save on rollback");
    assert.deepEqual([migrated.mapId, migrated.x, migrated.y], [preview.mapId, preview.x, preview.y]);
    assert.deepEqual(migrated.party.map(({ uid, speciesId, training, bond }) => [uid, speciesId, training, bond]),
      preview.party.map(({ uid, speciesId, training, bond }) => [uid, speciesId, training, bond]));
    assert.deepEqual(migrated.box.map(({ uid, speciesId }) => [uid, speciesId]), preview.box.map(({ uid, speciesId }) => [uid, speciesId]));
    assert.deepEqual(migrated.habitats, preview.habitats);
    assert.deepEqual(migrated.records, preview.records);
    assert.deepEqual(migrated.caught, preview.caught);
    assert.deepEqual(migrated.flags, preview.flags);
    assert.deepEqual(migrated.inventory, preview.inventory);
    assert.deepEqual(parseSave(serializeSave(migrated)!), migrated);
  }
});

test("v6 recovers named and evolved founder loyalty without guessing between two lineage candidates", () => {
  const save = { ...validSave(), version: 6, flags: { starter: true, [starterPactFlag("emberkit")]: true } as Record<string, boolean> };
  const founder = makeBeast("pyrefox", 20, { nickname: "Wren" });
  founder.evolutionHistory = ["emberkit"];
  save.party = [makeBeast("briarling", 5)];
  save.box = [founder];
  const resumed = parseSave(JSON.stringify(save));
  assert.ok(resumed);
  assert.equal(resumed.flags[`first_pact_uid:${founder.uid}`], true);
  assert.equal(resumed.box[0]?.deeds, undefined);
  save.party.push(makeBeast("emberkit", 5));
  const ambiguous = parseSave(JSON.stringify(save));
  assert.ok(ambiguous);
  assert.equal(ambiguous.flags[`first_pact_uid:${founder.uid}`], undefined);
});

test("clamping a relocating legacy save retains the owned lineage stat projection", () => {
  const save = { ...validSave(), version: 6, worldRevision: WORLD_REVISION - 1 };
  save.chronicle = reduceChronicle(createChronicleState(),
    { type: "defeats", lineageId: "emberkit", amount: 1_000, committed: true });
  const before = currentStats(save.party[0]!);
  save.party[0]!.hp = 10_000;
  const restored = parseSave(JSON.stringify(save));
  assert.ok(restored);
  const companion = restored.party[0]!;
  assert.equal(companion.hp, before.hp * 2);
  assert.equal(currentStats(companion).atk, before.atk * 2);
});

test("SV-01 v11 saves migrate to v12 with empty combatResearch and no fabricated knowledge", () => {
  const v11 = {
    ...validSave(),
    version: 11,
    seen: { emberkit: true, briarling: true, dewslime: true },
    caught: { emberkit: true, briarling: true },
    chronicle: reduceChronicle(createChronicleState(), { type: "defeats", lineageId: "briarling", amount: 12, committed: true }),
  };
  const migrated = parseSave(JSON.stringify(v11));
  assert.ok(migrated);
  assert.equal(migrated.version, 12);
  assert.deepEqual(migrated.combatResearch, { schema: 1, matchups: [], reactions: [] });

  // Fake v11 carrying combatResearch is rejected cleanly
  assert.equal(parseSave(JSON.stringify({ ...v11, combatResearch: { schema: 1, matchups: [], reactions: [] } })), null);
});
