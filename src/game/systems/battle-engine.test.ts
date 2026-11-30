import assert from "node:assert/strict";
import { test } from "node:test";
import { SKILLS, makeBeast, currentStats } from "../content.ts";
import { sequenceRandom } from "../rng.ts";
import * as conditions from "./status.ts";
import * as battle from "./battle-engine.ts";
import { applySkillEvents, basicStrike, chooseFoeSkill, resolveSkillUse } from "./battle-engine.ts";
import { skillHitChance } from "./combat.ts";
import type { ElementId, Skill, StatusId } from "../types.ts";

function pair() {
  return { atk: makeBeast("emberkit", 12), def: makeBeast("mothwisp", 12) };
}

test("Quiet Heart wardens telegraph on different rounds and reserve mana for their signature", () => {
  const fenwitch = makeBeast("fenwitch", 17, { random: () => 0.5 });
  const rootwight = makeBeast("rootwight", 18, { random: () => 0.5 });
  const target = makeBeast("mirewhelp", 20, { random: () => 0.5 });
  const encounterId = "westroad_watch";
  assert.equal(battle.plannedFoeSkill(fenwitch, 1, encounterId), undefined);
  assert.equal(battle.plannedFoeSkill(fenwitch, 2, encounterId)?.id, "rune_siphon");
  assert.equal(battle.plannedFoeSkill(rootwight, 1, encounterId)?.id, "rootgrasp");
  assert.equal(battle.plannedFoeSkill(rootwight, 2, encounterId), undefined);
  assert.equal(battle.plannedFoeSkill(rootwight, 5, encounterId)?.id, "rootgrasp");
  assert.equal(battle.plannedFoeSkill(rootwight, 1), undefined);
  assert.notEqual(chooseFoeSkill(rootwight, target, { encounterId }).id, "rootgrasp");
  rootwight.mp = SKILLS.rootgrasp!.mp - 1;
  assert.equal(battle.plannedFoeSkill(rootwight, 5, encounterId), undefined);
});

test("a missed strike consumes only the accuracy roll and logs the miss", () => {
  const { atk, def } = pair();
  // Ram has 95 accuracy; the near-certain roll must miss (a 100-accuracy
  // skill short-circuits to always hit and cannot test this path).
  const events = resolveSkillUse(atk, def, SKILLS.ram, sequenceRandom([0.9999]));
  assert.deepEqual(events.map((e) => e.kind), ["miss"]);
  const log = applySkillEvents(atk, def, SKILLS.ram, events);
  assert.equal(log, `${atk.nickname}'s Ram misses.`);
  assert.equal(def.hp, currentStats(def).hp); // untouched
});

test("heal restores bounded HP and reports the actual gain", () => {
  const { atk, def } = pair();
  atk.hp = 5;
  const healSkill = Object.values(SKILLS).find((s) => s.kind === "heal")!;
  const events = resolveSkillUse(atk, def, healSkill, sequenceRandom([0.5]));
  assert.equal(events[0]!.kind, "heal");
  const log = applySkillEvents(atk, def, healSkill, events);
  const event = events[0]! as Extract<typeof events[number], { kind: "heal" }>;
  assert.ok(event.amount >= 1);
  assert.equal(atk.hp, 5 + event.amount);
  assert.match(log!, /mends for \d+\./);
});

test("zero-power hex applies its status to the defender without damage", () => {
  const { atk, def } = pair();
  const hex = Object.values(SKILLS).find((s) => s.kind === "hex" && s.power === 0 && s.status)!;
  const events = resolveSkillUse(atk, def, hex, sequenceRandom([0.5]));
  assert.equal(events[0]!.kind, "status-only");
  const log = applySkillEvents(atk, def, hex, events);
  assert.match(log!, new RegExp(`${def.nickname} is `));
  assert.equal(def.status, hex.status);
  assert.equal(def.hp, currentStats(def).hp);
});

test("a damaging skill applies context modifiers and the full log line", () => {
  const { atk, def } = pair();
  conditions.applyStatus(def, "ward");
  conditions.applyStatus(atk, "bless");
  // Guaranteed hit, no crit, max variance.
  const events = resolveSkillUse(atk, def, SKILLS.slash, sequenceRandom([0.5, 0.99, 0.5]));
  const event = events[0]!;
  assert.equal(event.kind, "damage");
  if (event.kind !== "damage") return;
  const log = applySkillEvents(atk, def, SKILLS.slash, events);
  assert.equal(def.hp, currentStats(def).hp - event.amount);
  assert.match(log!, /damage\./);
});

test("a lethal strike gates the status roll on the defender surviving", () => {
  const { atk, def } = pair();
  def.hp = 1;
  // Status chance would succeed, but the defender does not survive the hit:
  // the roll must still be consumed (RNG order) yet no status may apply.
  const events = resolveSkillUse(atk, def, SKILLS.cinder, sequenceRandom([0.5, 0.99, 0.5, 0.0]));
  const event = events[0]!;
  assert.equal(event.kind, "damage");
  if (event.kind !== "damage") return;
  applySkillEvents(atk, def, SKILLS.cinder, events);
  assert.equal(def.hp, 0);
  assert.equal(event.status, null);
  assert.equal(def.status, null);
});

test("shared battle AI chooses low-HP heal, STAB type advantage, or basic strike deterministically", () => {
  const river = makeBeast("riverguard", 15);
  const ember = makeBeast("emberkit", 15);
  const picked = chooseFoeSkill(river, ember);
  assert.equal(picked.id, "stonefist");
  assert.equal(picked.element, "stone");

  river.skills = ["torrent", "nip"];
  assert.equal(chooseFoeSkill(river, ember).id, "torrent");

  river.hp = Math.floor(currentStats(river).hp * 0.25);
  river.skills = ["lickwounds", "torrent"];
  assert.equal(chooseFoeSkill(river, ember).id, "lickwounds");

  river.hp = currentStats(river).hp;
  river.mp = 0;
  assert.equal(chooseFoeSkill(river, ember).id, basicStrike(river).id);
});

test("Restrain keeps 1 HP even when mastery would otherwise knock out its target", () => {
  const attacker = makeBeast("gutterrat", 40, { random: () => 0.5 });
  const defender = makeBeast("mothwisp", 4, { random: () => 0.5 });
  const technique = SKILLS.restrain!;
  const resolved = resolveSkillUse(attacker, defender, technique, () => 0.5, { damageMultiplier: 1000 });
  applySkillEvents(attacker, defender, technique, resolved);
  assert.equal(defender.hp, 1);
  applySkillEvents(attacker, defender, technique, resolveSkillUse(attacker, defender, technique, () => 0.5));
  assert.equal(defender.hp, 1);
});

test("status-only techniques respect their advertised odds and learned duration", () => {
  const attacker = makeBeast("mothwisp", 6, { random: () => 0.5 });
  const defender = makeBeast("gutterrat", 6, { random: () => 0.5 });
  const technique = SKILLS.howl!;
  const miss = resolveSkillUse(attacker, defender, technique, () => 0.6);
  applySkillEvents(attacker, defender, technique, miss);
  assert.equal(defender.status, null);
  const hit = resolveSkillUse(attacker, defender, technique, () => 0.2);
  applySkillEvents(attacker, defender, technique, hit, 0);
  assert.equal(defender.status, null);
  applySkillEvents(attacker, defender, technique, hit, 1);
  assert.equal(defender.status, "daze");
  assert.equal(defender.statusTurns, 1);
});

const spark: Skill = { ...SKILLS.cinder!, id: "test-spark", element: "lightning", status: undefined };

test("Conduct uses a previous Soak exactly once and amplified damage has no extra rolls", () => {
  const { atk, def } = pair();
  const dry = structuredClone(def);
  conditions.applyStatus(def, "soak");
  const draws = [0.99, 0.5];
  const [ordinary] = resolveSkillUse(atk, dry, spark, sequenceRandom(draws));
  const [conducted] = resolveSkillUse(atk, def, spark, sequenceRandom(draws));
  assert.equal(ordinary?.kind, "damage");
  assert.equal(conducted?.kind, "damage");
  if (ordinary?.kind !== "damage" || conducted?.kind !== "damage") return;
  assert.equal(conducted.reaction, "conduct");
  assert.equal(conducted.amount, Math.floor(ordinary.amount * 1.4));
  applySkillEvents(atk, def, spark, [conducted]);
  assert.equal(def.status, "daze");
  assert.equal(def.statusTurns, 2);
  const [second] = resolveSkillUse(atk, def, spark, sequenceRandom(draws));
  assert.equal(second?.kind === "damage" && second.reaction, undefined);
});

test("a miss leaves the reaction setup in place, and immunity applies to the replacement status", () => {
  const { atk, def } = pair();
  conditions.applyStatus(def, "soak");
  const r = resolveSkillUse(atk, def, { ...spark, accuracy: 1 }, sequenceRandom([0.99]));
  applySkillEvents(atk, def, spark, r);
  assert.equal(r[0]?.kind, "miss");
  assert.equal(def.status, "soak");
  const hit = resolveSkillUse(atk, def, spark, sequenceRandom([0.99, 0.5]), { statusDuration: () => 0 });
  applySkillEvents(atk, def, spark, hit);
  assert.equal(hit[0]?.kind === "damage" && hit[0].reaction, "conduct");
  assert.equal(def.status, null);
  assert.equal(def.statusTurns, 0);
});

test("Phase evasion uses the same probability for previews and guarantees, while Freeze spends no RNG", () => {
  const { atk, def } = pair();
  conditions.applyStatus(def, "phase");
  assert.ok(skillHitChance(spark, atk, 0, def) < 100);
  assert.equal(resolveSkillUse(atk, def, spark, sequenceRandom([0.99]))[0]?.kind, "miss");
  conditions.applyStatus(atk, "freeze", 2);
  assert.equal(conditions.conditionStopsAction(atk, () => { throw Error("Freeze must not roll."); }), true);
  assert.equal(atk.status, "freeze");
  conditions.tickStatus(atk);
  conditions.tickStatus(atk);
  assert.equal(atk.status, null);
  assert.equal(atk.statusTurns, 0);
});

test("extreme earned power still resolves a safe, meaningful HP deduction", () => {
  const { atk, def } = pair();
  def.hp = Number.MAX_SAFE_INTEGER;
  const [event] = resolveSkillUse(atk, def, SKILLS.slash!, sequenceRandom([0.99, 0.5]), { damageMultiplier: Number.MAX_VALUE });
  assert.equal(event?.kind, "damage");
  if (event?.kind === "damage") assert.equal(event.amount, Number.MAX_SAFE_INTEGER);
});

test("the Crownpool intent and executed opener share a deterministic plan", () => {
  const bog = makeBeast("bogslime", 20);
  assert.equal(battle.plannedFoeSkill?.(bog, 1, "crownpool_rematch")?.id, "soak");
  assert.equal(battle.plannedFoeSkill?.(bog, 2, "crownpool_rematch"), undefined);
  bog.mp = 0;
  assert.equal(battle.plannedFoeSkill?.(bog, 1, "crownpool_rematch"), undefined);
});

test("optional waterkeeper and Crownpool signatures are encounter-scoped and budgeted", () => {
  const defender = makeBeast("emberkit", 24, { random: () => .5 });
  const fenwitch = makeBeast("fenwitch", 17, { random: () => .5 });
  const king = makeBeast("slime_king", 18, { random: () => .5 });
  const bogslime = makeBeast("bogslime", 15, { random: () => .5 });

  assert.equal(battle.plannedFoeSkill(king, 1, "crownpool_rematch")?.id, "tideburst");
  assert.equal(battle.plannedFoeSkill(king, 1, "slime_king"), undefined);
  assert.equal(chooseFoeSkill(king, defender, { encounterId: "slime_king" }).id, "tideburst");
  assert.equal(battle.plannedFoeSkill(bogslime, 1, "reedcrypt_watch")?.id, "soak");
  assert.equal(battle.plannedFoeSkill(fenwitch, 1, "reedcrypt_watch")?.id, "rune_siphon");
  assert.equal(battle.plannedFoeSkill(fenwitch, 2, "reedcrypt_watch"), undefined);
  assert.equal(battle.plannedFoeSkill(fenwitch, 4, "reedcrypt_watch")?.id, "rune_siphon");
  assert.equal(battle.plannedFoeSkill(fenwitch, 1), undefined);

  for (const [foe, encounterId, reserved] of [
    [fenwitch, "reedcrypt_watch", "rune_siphon"],
    [king, "crownpool_rematch", "tideburst"],
  ] as const) {
    foe.mp = SKILLS[reserved]!.mp;
    assert.equal(chooseFoeSkill(foe, defender, { encounterId }).id, "strike");
    conditions.applyStatus(foe, "freeze");
    assert.equal(battle.plannedFoeSkill(foe, 4, encounterId), undefined);
    conditions.clearStatus(foe);
    foe.mp -= 1;
    assert.equal(battle.plannedFoeSkill(foe, 4, encounterId), undefined);
  }
});

test("all thirteen reactions require a live condition and resolve one deterministic outcome", () => {
  const combinations: [ElementId, StatusId, string, StatusId | null, number, ("attacker" | "defender")?][] = [
    ["lightning", "soak", "conduct", "daze", 2],
    ["ice", "soak", "freeze", "freeze", 2],
    ["ember", "bind", "ignite", "burn", 4],
    ["stone", "freeze", "shatter", "exposed", 2],
    ["gale", "burn", "wildfire", "burn", 4],
    ["blood", "poison", "bloodrot", "curse", 3],
    ["steel", "soak", "corrosion", "exposed", 3],
    ["light", "curse", "eclipse", null, 0],
    ["arcane", "phase", "resonance", null, 0],
    ["void", "ward", "unravel", null, 0],
    ["dragon", "burn", "dragonflame", "burn", 5],
    ["celestial", "exposed", "singularity", null, 0],
    ["celestial", "bless", "astral-concord", "ward", 4, "attacker"],
  ];
  for (const [element, condition, reaction, replacement, duration, side = "defender"] of combinations) {
    const { atk, def } = pair();
    const subject = side === "attacker" ? atk : def;
    const technique = { ...spark, element, power: 10 };
    const normal = resolveSkillUse(atk, def, technique, () => 0.5);
    assert.equal(normal[0]?.kind === "damage" && normal[0].reaction, undefined, reaction);
    conditions.applyStatus(subject, condition);
    const events = resolveSkillUse(atk, def, technique, () => 0.5);
    assert.equal(events.length, 1, reaction);
    assert.equal(events[0]?.kind === "damage" && events[0].reaction, reaction);
    applySkillEvents(atk, def, technique, events);
    assert.equal(subject.status, replacement, reaction);
    assert.equal(subject.statusTurns, duration, reaction);
  }
});

test("penetration, mana drain and lifesteal use live armor, remaining mana, and actual damage", () => {
  // Fix individual growth so the penetration bonus crosses damage rounding.
  const atk = makeBeast("emberkit", 12, { random: () => .5 });
  const def = makeBeast("mothwisp", 12, { random: () => .5 });
  atk.hp = 1;
  def.mp = 3;
  const base = { ...SKILLS.slash!, power: 20 };
  const technique = { ...base, penetration: .3, mpDrain: 8, drain: .5 };
  const normal = resolveSkillUse(atk, def, base, () => .5);
  const events = resolveSkillUse(atk, def, technique, () => .5);
  const expected = normal[0];
  const actual = events[0];
  assert.equal(expected?.kind, "damage");
  assert.equal(actual?.kind, "damage");
  if (expected?.kind !== "damage" || actual?.kind !== "damage") return;
  assert.ok(actual.amount > expected.amount);
  assert.equal(actual.restoredHp, Math.floor(actual.amount * .5));
  assert.equal(actual.drainedMp, 3);
  applySkillEvents(atk, def, technique, events);
  assert.equal(atk.hp, 1 + actual.restoredHp);
  assert.equal(def.mp, 0);
});

test("free Brace cannot erase an adverse condition, while a purifying ward may replace it", () => {
  const { atk, def } = pair();
  conditions.applyStatus(atk, "soak", 2);
  const brace = SKILLS.brace!;
  applySkillEvents(atk, def, brace, resolveSkillUse(atk, def, brace, () => .5));
  assert.equal(atk.status, "soak");
  assert.equal(atk.statusTurns, 2);
  const shelter = SKILLS.star_shelter!;
  applySkillEvents(atk, def, shelter, resolveSkillUse(atk, def, shelter, () => .5));
  assert.equal(atk.status, "bless");
  assert.equal(atk.statusTurns, 3);
});

test("legendary signature intent matches cadence, equipped technique, mana and ability to act", () => {
  for (const [species, id, first] of [["cairnmaw", "cairn-breath", 1], ["vesperion", "star-decree", 2]] as const) {
    const foe = makeBeast(species, 40, { random: () => .5 });
    const player = makeBeast("emberkit", 40, { random: () => .5 });
    assert.equal(battle.plannedFoeSkill(foe, first)?.id, id);
    assert.equal(battle.plannedFoeSkill(foe, first + 1), undefined);
    assert.notEqual(chooseFoeSkill(foe, player).id, id);
    assert.equal(battle.plannedFoeSkill(foe, first + 3)?.id, id);
    conditions.applyStatus(foe, "freeze");
    assert.equal(battle.plannedFoeSkill(foe, first + 3), undefined);
    conditions.clearStatus(foe);
    foe.mp = 0;
    assert.equal(battle.plannedFoeSkill(foe, first), undefined);
  }
});
