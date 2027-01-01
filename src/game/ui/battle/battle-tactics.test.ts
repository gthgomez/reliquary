import assert from "node:assert/strict";
import { test } from "node:test";
import { currentStats, makeBeast, SKILLS } from "../../content.ts";
import { applyStatus } from "../../systems/status.ts";
import type { BattleState } from "../../types.ts";
import { partyDetails, resolveBattleActionDetails } from "./battle-action-details.ts";
import { commandCue, fieldLesson, reactionOption } from "./battle-tactics.ts";

const beast = (id: string) => makeBeast(id, 12, { random: () => .5 });

function opening(id = "ironnewt") {
  const battle: BattleState = {
    kind: "wild", bg: "grass", playerIndex: 0, foes: [beast(id)], foeIndex: 0,
    log: [], recap: [], phase: "command", menuIndex: 0, shake: 0, animCue: null,
    animElapsedMs: 0, catchStone: null, escaped: false, canBind: true, canFlee: true,
  };
  return { battle, party: [beast("emberkit"), beast("mirewhelp")], skillIds: ["brace"] };
}

test("P1 · Bind cue uses real offered sigil odds and disappears outside the command window", () => {
  const input = { ...opening(), chance: .8, sigilId: "common_sigil" };
  const foe = input.battle.foes[0]!;
  const half = Math.floor(currentStats(foe).hp / 2);
  const details = () => resolveBattleActionDetails({
    ...input, command: "Bind", phase: "bind", playerIndex: 0, foe, canBind: true, canFlee: true,
    inventory: { common_sigil: 1 }, usableItemIds: [], bindIds: [input.sigilId],
    menuIndex: 0, bindChance: () => input.chance,
  }).meta.find(m => m.label === "Half health")!.value;
  foe.hp = half + 1;
  assert.equal(commandCue(input), null);
  assert.match(details(), new RegExp(half + " HP or less"));
  foe.hp = half;
  assert.equal(commandCue(input)?.command, "Bind");
  assert.equal(commandCue(input)?.tag, "80%");
  assert.match(details(), /Another attack/);
  assert.equal(commandCue({ ...input, chance: .799 }), null);
  assert.equal(commandCue({ ...input, chance: null }), null);
  assert.equal(commandCue({ ...input, sigilId: undefined }), null);
  input.battle.phase = "bind";
  assert.equal(commandCue(input), null);
  input.battle.phase = "command";
  input.battle.canBind = false;
  assert.equal(commandCue(input), null);
});

test("P1 · short Soak supports an active reaction but no switch after its last tick", () => {
  const input = opening();
  const foe = input.battle.foes[0]!, ally = input.party[1]!;
  applyStatus(foe, "soak", 2);
  assert.equal(commandCue(input)?.command, "Party");
  assert.match(commandCue(input)!.line, /Flickerspark.*Conduct/);
  const follow = () => partyDetails(1, input.party, 0, foe).meta.find(m => m.label === "Follow-up");
  assert.match(follow()!.value, /Conduct/);
  foe.statusTurns = 1;
  assert.equal(follow(), undefined);
  assert.equal(commandCue(input), null);
  input.battle.playerIndex = 1;
  input.skillIds = ally.skills;
  assert.equal(commandCue(input)?.skillId, "flickerspark");
  ally.mp = 0;
  assert.equal(commandCue(input), null);
  ally.mp = 50;
  applyStatus(ally, "freeze", 2);
  assert.equal(reactionOption(ally, foe, false), null);
});

test("P1 · Ironbite prompts Brace or a conscious reserve, with its tested defense shown before commitment", () => {
  const input = { ...opening("keepdrake"), intent: SKILLS.ironbite };
  const ally = input.party[0]!;
  assert.equal(commandCue(input)?.tag, "Brace");
  const meta = (intent = input.intent) => Object.fromEntries(partyDetails(
    1, input.party, 0, input.battle.foes[0]!, intent,
  ).meta.map(m => [m.label, m.value]));
  assert.match(meta()["On entry"]!, /Ironbite.*Defense/);
  assert.match(meta(SKILLS.gleam)["On entry"]!, /Gleam.*Resistance/);
  assert.ok(meta().Role && meta().Defense && meta().Resistance);
  applyStatus(ally, "ward", 2);
  assert.equal(commandCue(input)?.tag, "Ward");
  assert.match(meta()["Pass Ward"]!, /2 turns including switch/);
  applyStatus(ally, "burn", 2);
  assert.equal(meta()["Pass Ward"], undefined);
  assert.equal(commandCue(input)?.tag, "Cover");
  input.party[1]!.hp = 0;
  assert.equal(commandCue(input), null);
});

test("P1 · defeat advice follows the stopping point and the victory lesson identifies only participants", () => {
  const { battle, party } = opening();
  assert.equal(fieldLesson(battle, party, null), null);
  battle.kind = "trial";
  battle.foes.push(beast("chapelite"), beast("keepdrake"));
  battle.phase = "lose";
  for (const [index, message] of [/Ironnewt.*warded/, /Chapelite.*Ram/, /Keepdrake.*Ironbite/].entries()) {
    battle.foeIndex = index;
    assert.match(fieldLesson(battle, party, null)!, message);
    battle.foes[index]!.hp = 0;
  }
  battle.participants = [party[0]!.uid];
  battle.phase = "win";
  assert.equal(fieldLesson(battle, party, null), null);
  battle.reward = { outcome: "victory", gold: 0, items: {}, experience: [], discoveries: [] };
  assert.match(fieldLesson(battle, party, null)!, /Emberkit took the field. 3 foes/);
  assert.doesNotMatch(fieldLesson(battle, party, null)!, /Mirewhelp/);
  battle.wakeApplied = true;
  assert.equal(fieldLesson(battle, party, null), null);
});

test("P1 · only Cael’s opening Ram points at the Brace page when a Ward can be passed", () => {
  const input = { ...opening(), intent: SKILLS.ram };
  assert.equal(commandCue(input), null);
  input.battle.kind = "trial";
  assert.equal(commandCue(input)?.tag, "Brace");
  input.battle.phase = "skills";
  assert.equal(commandCue(input)?.skillId, "brace");
  input.party[1]!.hp = 0;
  assert.equal(commandCue(input), null);
});

test("Ward choice shows its live switch cost and warns when Ironnewt can copy the stance", () => {
  const input = { ...opening("ironnewt"), intent: SKILLS.brace };
  applyStatus(input.party[0]!, "ward", 3);
  assert.doesNotMatch(commandCue(input)!.line, /copying/);
  input.battle.kind = "trial";
  const cue = commandCue(input);
  assert.equal(cue?.tag, "Ward");
  assert.match(cue!.line, /pass Ward for 3 turns.*including the switch turn/);
  assert.match(cue!.line, /Ironnewt is copying your stance/);
  input.battle.foes[0]!.speciesId = "chapelite";
  assert.doesNotMatch(commandCue(input)!.line, /copying/);
});
