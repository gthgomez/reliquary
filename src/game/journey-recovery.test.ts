import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, makeBeast } from "./content.ts";
import { ReliquaryGame } from "./engine.ts";
import { loadSave } from "./save.ts";
import { awardBattleGrowth } from "./systems/battle-rewards.ts";
import { recoverySummary } from "./systems/combat-events.ts";
import type { Beast } from "./types.ts";

function journey() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const game = new ReliquaryGame({ random: () => 0 });
  Object.assign(game, { mode: "world", mapId: "thornkeep", tx: 8, ty: 9, dir: 3, slotStorage: storage });
  game.party = [makeBeast("emberkit", 1)];
  game.gold = 100;
  game.flags.starter = true;
  game.setBattleSpeed("instant");
  const battle = game as unknown as { beginWarden(foes: Beast[]): void; startWildFrom(id: string, level: number): void };
  return { game, storage, battle };
}

for (const route of ["no rest", "elderhall", "thornkeep", "wild"] as const) {
  test(`defeat wake — ${route} charges once, restores the party and persists only the chosen route`, () => {
    const { game, storage, battle } = journey();
    if (route !== "no rest") {
      game.confirm();
      assert.match(game.getSnapshot().dialog?.text ?? "", /wake here or in Elderhall/);
      assert.equal(loadSave(storage)?.flags.restedThornkeep, true);
      game.confirm();
    }
    const lead = game.party[0]!;
    Object.assign(lead, { hp: 1, mp: 0, status: "daze", statusTurns: 2 });
    if (route === "wild") battle.startWildFrom("gutterrat", 40);
    else battle.beginWarden([makeBeast("gutterrat", 40)]);
    game.wakeAtShrine();
    assert.equal(game.battle?.phase, "command");
    game.chooseBattleCommand("Strike");
    assert.equal(game.battle?.phase, "lose");
    assert.equal(game.gold, 100);
    assert.equal(game.defeatRecovery().crownsLost, 15);
    const offered = route === "elderhall" || route === "thornkeep";
    assert.equal(game.canWakeAtShrine(), offered);
    if (route === "thornkeep") game.wakeAtShrine();
    else {
      if (!offered) game.wakeAtShrine();
      assert.equal(game.gold, 100);
      game.confirm();
    }
    game.wakeAtShrine();
    assert.equal(game.gold, 85);
    const saved = loadSave(storage)!;
    assert.deepEqual([saved.mapId, saved.x, saved.y, saved.dir],
      route === "thornkeep" ? ["thornkeep", 8, 9, 3] : ["elderhall", 12, 14, 0]);
    assert.equal(saved.gold, 85);
    assert.ok(!saved.flags.trial && !saved.progressionReward);
    const member = saved.party[0]!;
    const stats = currentStats(member);
    assert.deepEqual([member.hp, member.mp, member.status, member.statusTurns], [stats.hp, stats.mp, null, 0]);
    assert.match(game.getSnapshot().dialog?.text ?? "", route === "thornkeep" ? /wake in Thornkeep/ : /wake in Elderhall/);
  });
}

test("wild recovery reports only the capped heal and the actual condition left after battle", () => {
  const lead = makeBeast("emberkit", 8);
  lead.hp--;
  lead.mp -= 2;
  lead.status = "daze";
  lead.statusTurns = 2;
  const award = awardBattleGrowth(lead, 1, true);
  assert.equal(recoverySummary(award), "+1 HP · +2 MP · Daze · 2 turns left");
  assert.deepEqual(award.recovery, { hp: 1, mp: 2, status: lead.status, turns: lead.statusTurns });
  const veteran = makeBeast("emberkit", 13);
  veteran.hp--;
  assert.equal(recoverySummary(awardBattleGrowth(veteran, 1, true)), "");
  assert.equal(recoverySummary(awardBattleGrowth(makeBeast("emberkit", 5), 1, false)), "");
});

test("a healed companion keeps the live receipt without changing the strict v12 save payload", () => {
  const { game, storage, battle } = journey();
  game.party = [makeBeast("emberkit", 11)];
  game.party[0]!.hp -= 4;
  battle.startWildFrom("gutterrat", 1);
  game.chooseBattleCommand("Strike");
  assert.equal(game.battle?.phase, "win");
  const receipt = game.battle.reward!.experience[0]!;
  assert.ok(receipt.recovery?.hp);
  const latest = loadSave(storage)!;
  assert.equal(latest.gold, game.gold);
  assert.equal(latest.party[0]!.hp, game.party[0]!.hp);
  assert.equal("recovery" in latest.progressionReward!.experience[0]!, false);
  assert.equal("recovery" in game.currentSave().progressionReward!.experience[0]!, false);
  assert.ok(receipt.recovery.hp, "saving does not remove the visible recovery");
});
