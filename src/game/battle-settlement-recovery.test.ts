import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { makeBeast } from "./content.ts";
import { ReliquaryGame } from "./engine.ts";
import { loadSave, parseSave, readNameDraft, writeNameDraft, SAVE_BACKUP, SAVE_KEY } from "./save.ts";
import { currentMatchupToken, MAX_REACTION_ROWS } from "./systems/combat-knowledge.ts";

test("import rejects contradictory current research and preserves a full historical journal through victory", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const game = new ReliquaryGame({ random: () => 0.25 });
  Object.assign(game, { mode: "world", mapId: "briar_road", tx: 4, ty: 22, slotStorage: storage });
  const lead = makeBeast("vesperion", 40, { random: () => 0.5 });
  lead.status = "bless";
  lead.statusTurns = 3;
  const base = { ...game.currentSave(), party: [lead] };
  const row = { defender: "gutterrat", technique: "strike", affinity: "ember", revision: currentMatchupToken("gutterrat", "strike", "ember"), n: 3, d: 1 };
  const invalid = JSON.stringify({ ...base, combatResearch: { schema: 1, matchups: [row], reactions: [] } });
  assert.equal(game.importGame(invalid), false);
  assert.equal(storage.getItem(SAVE_KEY), null);
  game.confirm();
  const historic = Array.from({ length: MAX_REACTION_ROWS }, (_, i) => ({
    defender: `former_${String(i).padStart(4, "0")}`, reaction: "conduct", revision: "1111111111111111",
  }));
  const saved = { ...base, combatResearch: { schema: 1, matchups: [], reactions: historic } };
  assert.equal(game.importGame(JSON.stringify(saved)), true);
  game.setBattleSpeed("instant");
  (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("gutterrat", 1);
  game.chooseBattleCommand("Skill");
  const slot = game.battleSkillIds().indexOf("star-decree");
  assert.ok(slot >= 0);
  game.chooseBattle(slot);
  assert.equal(game.battle?.phase, "win");
  assert.equal(game.getSnapshot().progressionSaved, true);
  assert.match(game.battle!.history!.join(" "), /journal full/i);
  const result = loadSave(storage)!;
  assert.deepEqual(result.combatResearch!.reactions, historic);
  assert.equal(result.combatResearch!.matchups.length, 1, "space in the other table remains usable");
  assert.equal(result.progressionReward?.outcome, "victory");
});

function encounter(t: TestContext, outcome: "victory" | "bound" | "fled" | "defeat", interruptEntry = false) {
  const values = new Map<string, string>();
  let primaryMode: "ok" | "quota" | "throw-after" | "unconfirmed" | "drop" = "ok";
  let unreadable = 0;
  const storage = {
    getItem(key: string) {
      if (key === SAVE_KEY && unreadable > 0) { unreadable--; throw new Error("readback unavailable"); }
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (key === SAVE_KEY && primaryMode === "quota") throw new Error("quota");
      if (key === SAVE_KEY && primaryMode === "drop") return;
      values.set(key, value);
      if (key === SAVE_KEY && primaryMode === "unconfirmed") unreadable = 2;
      if (key === SAVE_KEY && primaryMode === "throw-after") throw new Error("interrupted after write");
    },
    removeItem: (key: string) => { values.delete(key); },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const game = new ReliquaryGame({ random: () => 0 });
  game.mode = "world";
  game.gold = 100;
  game.party = [makeBeast("emberkit", outcome === "defeat" ? 1 : 40)];
  if (outcome === "defeat") game.party[0]!.hp = 1;
  game.inventory.relic_sigil = 1;
  game.setBattleSpeed("instant");
  assert.equal(game.persist(), true);
  if (interruptEntry) primaryMode = "unconfirmed";
  (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("gutterrat", outcome === "defeat" ? 40 : 1);
  const predecessor = storage.getItem(SAVE_KEY);
  primaryMode = "ok";
  assert.ok(predecessor, "production battle entry saved its predecessor");
  let exported = "";
  game.exportFile = (_name, text) => { exported = text; return true; };
  function resolve() {
    if (outcome === "fled") {
      game.chooseBattleCommand("Flee");
      game.confirmBattleFlee();
    } else if (outcome === "bound") {
      game.chooseBattleCommand("Bind");
      game.chooseBattle(1);
    } else {
      game.chooseBattleCommand("Strike");
      if (outcome === "defeat") {
        assert.equal(game.battle?.phase, "lose");
        assert.equal(game.gold, 100, "loss awaits Wake consent");
        game.confirm();
      }
    }
  }
  return { game, values, storage, predecessor, resolve, exported: () => exported, fault(mode: typeof primaryMode) { primaryMode = mode; } };
}

for (const outcome of ["victory", "bound", "fled", "defeat"] as const) {
  test(`production ${outcome} keeps one frozen settlement through failure, export and retry`, (t) => {
    const { game, storage, predecessor, resolve, exported, fault } = encounter(t, outcome);
    fault("quota");
    resolve();
    assert.equal(game.getSnapshot().progressionSaved, false);
    assert.equal(storage.getItem(SAVE_KEY), predecessor);
    assert.equal(game.exportRecovery(), true);
    const frozen = exported();
    const settled = parseSave(frozen)!;
    assert.ok(settled);
    if (outcome === "defeat") {
      assert.equal(settled.gold, 85);
      assert.equal(settled.mapId, "elderhall");
      assert.ok(settled.party[0]!.hp > 1);
    } else if (outcome === "bound") {
      assert.equal(settled.party.length, 2);
      assert.equal(settled.inventory.relic_sigil, 0);
    } else if (outcome === "victory") assert.equal(settled.progressionReward?.outcome, "victory");
    else assert.equal(game.battle?.escaped, true);
    game.confirm();
    assert.ok(game.battle, "generic confirmation cannot silently discard the failed settlement");
    game.playTime += 7; // The engine clock runs while a recovery panel is open.
    game.party[0]!.nickname = "Changed after settlement";
    assert.equal(game.exportRecovery(), true);
    assert.equal(exported(), frozen, "export keeps nested state and clock at settlement");
    fault("drop");
    game.retryProgressionSave();
    assert.equal(game.getSnapshot().progressionSaved, false);
    fault("ok");
    game.retryProgressionSave();
    assert.equal(game.getSnapshot().progressionSaved, true);
    assert.equal(storage.getItem(SAVE_KEY), frozen);
    assert.deepEqual(loadSave(storage), parseSave(frozen), "a fresh reader sees exactly one settlement");
    const backup = storage.getItem(SAVE_BACKUP);
    game.retryProgressionSave();
    assert.equal(storage.getItem(SAVE_BACKUP), backup, "repeated Retry cannot rotate backup");
  });
}

test("production settlement refuses a replaced journey even before its first commit", (t) => {
  const { game, values, predecessor, resolve, exported } = encounter(t, "victory");
  const foreign = JSON.stringify({ ...JSON.parse(predecessor), playerName: "Second writer" });
  values.set(SAVE_KEY, foreign);
  resolve();
  assert.equal(game.getSnapshot().progressionSaved, false);
  assert.equal(values.get(SAVE_KEY), foreign);
  game.retryProgressionSave();
  assert.equal(values.get(SAVE_KEY), foreign);
  assert.equal(game.exportRecovery(), true);
  assert.equal(parseSave(exported())?.progressionReward?.outcome, "victory");
  game.continueSessionOnly();
  game.confirm();
  assert.equal(game.mode, "world");
  assert.equal(game.persist(), false);
  assert.equal(values.get(SAVE_KEY), foreign, "continuing for this session never overwrites the competing journey");
});

test("a late readback repairs the exact backup after victory, including an unconfirmed entry save", (t) => {
  const { game, storage, predecessor, resolve, fault } = encounter(t, "victory", true);
  fault("unconfirmed");
  resolve();
  assert.equal(game.getSnapshot().progressionSaved, false);
  const landed = storage.getItem(SAVE_KEY);
  assert.equal(parseSave(landed!)?.progressionReward?.outcome, "victory");
  fault("ok");
  game.playTime += 2;
  game.retryProgressionSave();
  assert.equal(game.getSnapshot().progressionSaved, true);
  assert.equal(storage.getItem(SAVE_KEY), landed);
  assert.equal(storage.getItem(SAVE_BACKUP), predecessor);
});

test("world Retry recognizes its own landed write after play time advances and never adopts a foreign primary", () => {
  const values = new Map<string, string>();
  let mode: "ok" | "unconfirmed" | "quota" = "ok";
  let unreadable = 0;
  const storage = {
    getItem(key: string) {
      if (key === SAVE_KEY && unreadable > 0) { unreadable--; throw new Error("readback unavailable"); }
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (key === SAVE_KEY && mode === "quota") throw new Error("quota");
      values.set(key, value);
      if (key === SAVE_KEY && mode === "unconfirmed") unreadable = 2;
    },
    removeItem: (key: string) => { values.delete(key); },
  };
  const game = new ReliquaryGame();
  Object.assign(game, { mode: "world", gold: 77, slotStorage: storage });
  assert.ok(game.persist());
  game.gold = 79;
  mode = "unconfirmed";
  assert.equal(game.persist(), false);
  const landed = storage.getItem(SAVE_KEY)!;
  assert.equal(parseSave(landed)?.gold, 79);
  game.playTime += 2;
  mode = "quota";
  assert.equal(game.retrySaveWrite(), false);
  game.playTime += 2;
  mode = "ok";
  assert.ok(game.retrySaveWrite());
  assert.equal(loadSave(storage)?.playTime, game.playTime);
  assert.equal(storage.getItem(SAVE_BACKUP), landed);
  mode = "unconfirmed";
  game.playTime++;
  assert.equal(game.persist(), false);
  const foreign = JSON.stringify({ ...game.currentSave(), playerName: "Another journey" });
  values.set(SAVE_KEY, foreign);
  mode = "ok";
  game.playTime++;
  assert.equal(game.retrySaveWrite(), false);
  assert.equal(game.getSnapshot().saveIssue, "conflict");
  assert.equal(storage.getItem(SAVE_KEY), foreign);
});

for (const changedDraft of [undefined, "Bracken"]) test(`ambiguous import restores its rollback point with a ${changedDraft ? "newer" : "stale"} name draft`, () => {
  const values = new Map<string, string>();
  let rejectReadback = false;
  let remaining = 0;
  const storage = {
    getItem(key: string) {
      if (key === SAVE_KEY && remaining > 0) { remaining--; throw new Error("unreadable primary"); }
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
      if (key === SAVE_KEY && rejectReadback) remaining = 2;
    },
    removeItem: (key: string) => { values.delete(key); },
  };
  const game = new ReliquaryGame();
  Object.assign(game, { mode: "world", slotStorage: storage, gold: 70 });
  assert.ok(game.persist());
  game.gold = 80;
  assert.ok(game.persist());
  const predecessor = storage.getItem(SAVE_KEY);
  const beast = makeBeast("emberkit", 5, { random: () => 0.5 });
  writeNameDraft(beast.uid, "Old draft", storage);
  const incoming = JSON.stringify({ ...game.currentSave(), playerName: "Incoming", gold: 90, party: [beast],
    flags: { starter: true, [`name_offer_tame:${beast.uid}`]: true }, seen: { emberkit: true }, caught: { emberkit: true } });
  rejectReadback = true;
  assert.equal(game.importGame(incoming), false);
  assert.equal(game.gold, 80);
  const landed = storage.getItem(SAVE_KEY);
  assert.equal(parseSave(landed!)?.gold, 90);
  rejectReadback = false;
  game.playTime += 2;
  assert.equal(game.persist(), false);
  assert.equal(storage.getItem(SAVE_KEY), landed);
  if (changedDraft) writeNameDraft(beast.uid, changedDraft, storage);
  game.confirm();
  assert.ok(game.importGame(incoming));
  assert.equal(game.gold, 90);
  assert.equal(storage.getItem(SAVE_BACKUP), predecessor);
  assert.equal(game.getSnapshot().namePrompt?.draft, changedDraft ?? "Emberkit");
});

test("importing a binding receipt clears the prior file's draft before the delayed naming offer", t => {
  const { storage, resolve } = encounter(t, "bound");
  resolve();
  const record = loadSave(storage)!;
  const uid = record.party[1]!.uid;
  writeNameDraft(uid, "Old draft", storage);
  const imported = new ReliquaryGame();
  Object.assign(imported, { mode: "world", slotStorage: storage });
  assert.ok(record.flags[`name_offer_tame:${uid}`]);
  assert.ok(imported.importGame(JSON.stringify({ ...record, playerName: "Replacement", flags: { ...record.flags, starter: true } })));
  assert.ok(imported.getSnapshot().progressionReward);
  assert.equal(imported.getSnapshot().namePrompt, null);
  imported.dismissProgressionReward();
  assert.equal(imported.getSnapshot().namePrompt?.draft, record.party[1]!.nickname);
});

test("a stale file confirmation acknowledges identical bytes without displacing a second writer's backup", () => {
  const values = new Map<string, string>();
  const writes: string[] = [];
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) { writes.push(key); values.set(key, value); },
    removeItem: (key: string) => { writes.push(key); values.delete(key); },
  };
  const first = new ReliquaryGame();
  const second = new ReliquaryGame();
  for (const game of [first, second]) Object.assign(game, { mode: "world", menu: "settings", slotStorage: storage });
  assert.ok(first.persist());
  const beast = makeBeast("emberkit", 5, { random: () => 0.5 });
  const x = JSON.stringify({ ...first.currentSave(), playerName: "Journey X", party: [beast],
    flags: { starter: true, [`name_offer_tame:${beast.uid}`]: true }, seen: { emberkit: true }, caught: { emberkit: true } });
  const y = JSON.stringify({ ...first.currentSave(), playerName: "Journey Y" });
  assert.ok(first.importGame(x, { confirm: true }));
  assert.ok(second.importGame(y));
  assert.ok(second.importGame(x));
  second.updateCreatureNameDraft("Bracken");
  assert.equal(readNameDraft(beast.uid, storage), "Bracken");
  const rollback = storage.getItem(SAVE_BACKUP);
  assert.equal(parseSave(rollback!)?.playerName, "Journey Y");
  writes.length = 0;
  first.confirm();
  assert.equal(first.playerName, "Journey X");
  assert.equal(first.getSnapshot().namePrompt?.draft, "Bracken", "joining the same saved naming offer preserves the typed draft");
  assert.deepEqual(writes, []);
  assert.equal(storage.getItem(SAVE_BACKUP), rollback);
});

test("a late verified battle does not replace a backup another writer has already rotated", (t) => {
  const { game, values, storage, resolve, fault, predecessor } = encounter(t, "victory");
  fault("unconfirmed");
  resolve();
  const landed = storage.getItem(SAVE_KEY);
  const other = JSON.stringify({ ...JSON.parse(predecessor), playerName: "Writer B" });
  values.set(SAVE_BACKUP, other);
  fault("ok");
  game.retryProgressionSave();
  assert.equal(game.getSnapshot().progressionSaved, true);
  assert.equal(storage.getItem(SAVE_KEY), landed);
  assert.equal(storage.getItem(SAVE_BACKUP), other);
});

test("production settlement recognizes an already-landed write and respects revoked ownership", (t) => {
  const { game, storage, predecessor, resolve, fault, exported } = encounter(t, "fled");
  game.setSaveWriteAllowed(false);
  resolve();
  assert.equal(game.getSnapshot().progressionSaved, false);
  assert.equal(storage.getItem(SAVE_KEY), predecessor);
  assert.equal(game.exportRecovery(), true);
  game.setSaveWriteAllowed(true);
  fault("throw-after");
  game.retryProgressionSave();
  assert.equal(game.getSnapshot().progressionSaved, true);
  assert.equal(storage.getItem(SAVE_KEY), exported());
  assert.equal(storage.getItem(SAVE_BACKUP), predecessor, "verified late write still rotates its predecessor");
});
