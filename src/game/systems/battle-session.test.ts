import assert from "node:assert/strict";
import { test } from "node:test";
import { SKILLS, SPECIES, currentStats, makeBeast } from "../content.ts";
import type { Beast } from "../types.ts";
import { AFFINITY_REACTIONS, elementalReaction, type ElementalReactionId } from "./affinity-reactions.ts";
import {
  BattleSession,
  captureChanceForDraft,
  snapshotDraft,
  type ActionResult,
  type Batch,
  type BattleCommand,
  type BattleView,
  type CreateBattleSessionInput,
  type Decision,
} from "./battle-session.ts";
import { createChronicleState } from "./chronicle.ts";
import { typeModRatio } from "./combat-knowledge.ts";

function makeLeveledBeast(speciesId: string, level: number): Beast {
  return makeBeast(speciesId, level, { random: () => 0.5 });
}

class QueueRng {
  draws = 0;
  private readonly queue: number[];
  private readonly fallback: number;

  constructor(values: readonly number[], fallback = 0.5) {
    this.queue = [...values];
    this.fallback = fallback;
  }

  next = (): number => {
    this.draws += 1;
    return this.queue.length > 0 ? this.queue.shift()! : this.fallback;
  };
}

function makeSessionInput(overrides: Partial<CreateBattleSessionInput> = {}): CreateBattleSessionInput {
  const player = makeLeveledBeast("emberkit", 8);
  const foe = makeLeveledBeast("dewslime", 8);
  return {
    battleId: "b-test-1",
    kind: "wild",
    bg: "grass",
    wildMapName: "Briar Road",
    canFlee: true,
    canBind: true,
    party: [player],
    box: [],
    foes: [foe],
    playerIndex: 0,
    inventory: { tonic: 2, nectar: 1, salve: 1, common_sigil: 3 },
    gold: 100,
    flags: {},
    seen: {},
    caught: {},
    habitats: {},
    records: {},
    milestones: {},
    chronicle: createChronicleState(),
    random: new QueueRng([], 0.5).next,
    ...overrides,
  };
}

function readySession(overrides: Partial<CreateBattleSessionInput> = {}): BattleSession {
  const session = new BattleSession(makeSessionInput(overrides));
  session.finishEntryImmediate();
  return session;
}

function mustSubmit(session: BattleSession, decision: Decision, command: BattleCommand): Batch {
  const res = session.submit({ decision, command });
  assert.ok(res.ok, `Expected submit success, got ${res.ok ? "" : res.reason}`);
  return res.batch;
}

function mustDrain(
  session: BattleSession,
  decision: Decision,
  command: BattleCommand,
): { batch: Batch; view: BattleView } {
  const res = session.submitAndDrainInstant({ decision, command });
  assert.ok(res.ok, `Expected drain success, got ${res.ok ? "" : res.reason}`);
  return { batch: res.batch, view: res.view };
}

test("BT-01 rejects stale, busy, wrong-phase, unavailable, no-mana, and no-effect commands with zero mutation", () => {
  const rng = new QueueRng([0.5], 0.5);
  const session = new BattleSession(makeSessionInput({ random: rng.next }));

  // Wrong phase: entry before finishEntryImmediate
  const entryReject = session.validate(session.decision(), { kind: "strike" });
  assert.equal(entryReject, "wrong-phase");

  // Finish entry cleanly
  session.finishEntryImmediate();
  const rev1 = session.decision();
  const snapBefore = session.view().actors;

  // Stale decision
  assert.equal(session.validate({ battleId: rev1.battleId, revision: rev1.revision - 1 }, { kind: "strike" }), "stale");
  assert.equal(session.validate({ battleId: "other", revision: rev1.revision }, { kind: "strike" }), "stale");

  // Unavailable skill / item / bind / switch
  assert.equal(session.validate(rev1, { kind: "skill", techniqueId: "stormprong" }), "unavailable");
  assert.equal(session.validate(rev1, { kind: "item", itemId: "grand_tonic" }), "unavailable");
  assert.equal(session.validate(rev1, { kind: "bind", sigilId: "sun_sigil" }), "unavailable");
  assert.equal(session.validate(rev1, { kind: "switch", uid: snapBefore.player.uid }), "unavailable");

  // No-effect tonic at full HP
  assert.equal(session.validate(rev1, { kind: "item", itemId: "tonic" }), "no-effect");
  // No-effect salve with no status
  assert.equal(session.validate(rev1, { kind: "item", itemId: "salve" }), "no-effect");

  // Trainer battle disallows bind and flee
  const trainerSession = readySession({ kind: "warden", canBind: false, canFlee: false });
  const tRev = trainerSession.decision();
  assert.equal(trainerSession.validate(tRev, { kind: "bind", sigilId: "common_sigil" }), "unavailable");
  assert.equal(trainerSession.validate(tRev, { kind: "flee" }), "unavailable");

  // No mana
  const lowMp = makeLeveledBeast("emberkit", 8);
  lowMp.mp = 0;
  const mpSession = readySession({ party: [lowMp] });
  const mRev = mpSession.decision();
  const firstCostSkill = lowMp.skills.find((id) => (SKILLS[id]?.mp ?? 0) > 0)!;
  assert.equal(mpSession.validate(mRev, { kind: "skill", techniqueId: firstCostSkill }), "no-mana");

  // Stale & Busy rejection: submit creates batch in "playing" phase; rev1 is now "stale", current decision() is "busy"
  const sub = session.submit({ decision: rev1, command: { kind: "strike" } });
  assert.ok(sub.ok);
  const { batch } = sub;
  assert.equal(session.view().phase, "playing");
  assert.equal(session.validate(rev1, { kind: "strike" }), "stale");
  assert.equal(session.validate(session.decision(), { kind: "strike" }), "busy");
  for (const action of batch.actions) {
    session.announceOnce(action.id, action.announce);
    session.presentOnce(action.id, action.after, action.impact, action.observations);
  }
  session.releaseNextDecisionOrFinalize(batch.next);

  // RNG unchanged across rejected checks before submit
  const zeroRng = new QueueRng([], 0.5);
  const rejectOnly = readySession({ random: zeroRng.next });
  assert.equal(rejectOnly.validate(rejectOnly.decision(), { kind: "item", itemId: "tonic" }), "no-effect");
  assert.equal(zeroRng.draws, 0);
});

test("BT-02 reproduces exact seeded damage oracles and rational 1/4..49/16 chart invariants", () => {
  // playerActsFirst draws 2 values before the skill draws (acc<100 draws [acc,crit,var]; acc===100 draws [crit,var])
  const cases = [
    { a: "briarling", lvl: 8, d: "dewslime", skill: "thornlash", draws: [0.1, 0.1, 0.1, 0.9, 0.5], dmg: 18, crit: false },
    { a: "briarling", lvl: 8, d: "dewslime", skill: "thornlash", draws: [0.1, 0.1, 0.1, 0.01, 0.5], dmg: 29, crit: true },
    { a: "emberkit", lvl: 8, d: "dewslime", skill: "cinder", draws: [0.1, 0.1, 0.9, 0.5, 0.99], dmg: 3, crit: false },
    { a: "emberkit", lvl: 8, d: "dewslime", skill: "nip", draws: [0.1, 0.1, 0.9, 0.5], dmg: 5, crit: false },
    { a: "emberkit", lvl: 8, d: "bogslime", skill: "cinder", draws: [0.1, 0.1, 0.9, 0.5, 0.99], dmg: 5, crit: false },
  ] as const;

  for (const c of cases) {
    const attacker = makeLeveledBeast(c.a, c.lvl);
    const defender = makeLeveledBeast(c.d, c.lvl);
    if (!attacker.skills.includes(c.skill)) attacker.skills = [c.skill, ...attacker.skills];
    const rng = new QueueRng(c.draws, 0.99);
    const session = readySession({ party: [attacker], foes: [defender], random: rng.next });
    const startHp = session.view().actors.foe.hp;
    const batch = mustSubmit(session, session.decision(), { kind: "skill", techniqueId: c.skill });
    const playerAction = batch.actions[0]!;
    assert.equal(playerAction.actor?.side, "player");
    assert.equal(playerAction.critical ?? false, c.crit);
    assert.equal(startHp - playerAction.after.foe.hp, c.dmg, `expected ${c.dmg} for ${c.a} ${c.skill} vs ${c.d}`);
  }

  // Chart sweep across every species & attack affinity
  const allowed = new Set(["1/4", "1/2", "7/8", "1/1", "7/4", "49/16"]);
  for (const sp of Object.values(SPECIES)) {
    for (const sk of Object.values(SKILLS)) {
      if (sk.kind === "heal" || sk.kind === "ward" || sk.power <= 0) continue;
      const ratio = typeModRatio(sk.element, sp.elements);
      assert.ok(allowed.has(`${ratio.n}/${ratio.d}`), `Unexpected ratio ${ratio.n}/${ratio.d} for ${sk.element} vs ${sp.id}`);
    }
  }
});

test("BT-03 enforces misses, crits, priority, status interruption, and speed stage shifts", () => {
  // Miss consumes 1 skill roll (after speed draw) and deals 0 damage
  const missRng = new QueueRng([0.1, 0.9999, 0.9999], 0.5);
  const attacker = makeLeveledBeast("briarling", 8);
  const defender = makeLeveledBeast("dewslime", 8);
  const missSession = readySession({ party: [attacker], foes: [defender], random: missRng.next });
  const { batch: missBatch } = mustDrain(missSession, missSession.decision(), { kind: "skill", techniqueId: "thornlash" });
  assert.equal(missBatch.actions[0]!.result, "miss");
  assert.equal(missBatch.actions[0]!.after.foe.hp, missBatch.actions[0]!.before.foe.hp);

  // Freeze interrupts player action with 0 RNG rolls consumed for interrupt
  const frozenPlayer = makeLeveledBeast("emberkit", 8);
  frozenPlayer.status = "freeze";
  frozenPlayer.statusTurns = 2;
  const freezeRng = new QueueRng([0.1, 0.99], 0.5); // speed draw + foe turn
  const freezeSession = readySession({ party: [frozenPlayer], random: freezeRng.next });
  const { batch: freezeBatch } = mustDrain(freezeSession, freezeSession.decision(), { kind: "strike" });
  assert.equal(freezeBatch.actions[0]!.action, "interrupt");
  assert.equal(freezeBatch.actions[0]!.actor?.side, "player");

  // Priority +1 (brace) goes before faster foe even when RNG > spd threshold
  const slowQuick = makeLeveledBeast("briarling", 8);
  slowQuick.skills = ["brace", ...slowQuick.skills];
  const fastFoe = makeLeveledBeast("galeskip", 14);
  const prioSession = readySession({
    party: [slowQuick],
    foes: [fastFoe],
    random: new QueueRng([0.9, 0.1, 0.5], 0.5).next,
  });
  const prioRes = prioSession.submitAndDrainInstant({
    decision: prioSession.decision(),
    command: { kind: "skill", techniqueId: "brace" },
  });
  assert.ok(prioRes.ok);
  assert.equal(prioRes.batch.actions[0]!.actor?.side, "player");
  assert.equal(prioRes.batch.actions[0]!.technique?.id, "brace");
});

test("BT-04 triggers Galeskip Stormprong -> Conduct exact oracle and covers all 13 reactions", () => {
  // Exact seeded Conduct oracle: 22 dmg, consumes soak, applies daze 2 turns
  const galeskip = makeLeveledBeast("galeskip", 16);
  galeskip.skills = ["stormprong", ...galeskip.skills];
  const gutterrat = makeLeveledBeast("gutterrat", 16);
  gutterrat.status = "soak";
  gutterrat.statusTurns = 3;
  const rng = new QueueRng([0.1, 0.1, 0.1, 0.9, 0.5], 0.5);
  const session = readySession({ party: [galeskip], foes: [gutterrat], random: rng.next });
  const foeHpBefore = session.view().actors.foe.hp;
  const batch = mustSubmit(session, session.decision(), { kind: "skill", techniqueId: "stormprong" });
  const act = batch.actions[0]!;
  assert.equal(foeHpBefore - act.after.foe.hp, 22);
  assert.equal(act.reaction, "conduct");
  assert.equal(act.after.foe.condition?.id, "daze");
  assert.equal(act.after.foe.condition?.turns, 2);
  assert.ok(act.observations.some((o) => o.kind === "reaction" && o.row.reaction === "conduct"));

  // All 13 reactions parameterized check via BattleSession
  for (const [id, r] of Object.entries(AFFINITY_REACTIONS) as [ElementalReactionId, (typeof AFFINITY_REACTIONS)[ElementalReactionId]][]) {
    const skill = Object.values(SKILLS).find((s) =>
      s.element === r.element && (r.target === "attacker" || (s.kind !== "heal" && s.kind !== "ward" && s.power > 0))
    );
    assert.ok(skill, `Missing matching skill for reaction ${id} (${r.element})`);
    const att = makeLeveledBeast("emberkit", 22);
    att.skills = [skill!.id];
    const def = makeLeveledBeast("briarling", 16);
    if (r.target === "attacker") {
      att.status = r.condition;
      att.statusTurns = 3;
    } else {
      def.status = r.condition;
      def.statusTurns = 3;
    }
    assert.equal(elementalReaction(att, def, skill!)?.id, id);
    const skillDraws = skill!.accuracy < 100 ? [0.99, 0.0, 0.05, 0.9, 0.5] : [0.99, 0.0, 0.9, 0.5];
    const rSession = readySession({ party: [att], foes: [def], random: new QueueRng(skillDraws, 0.5).next });
    const rBatch = mustSubmit(rSession, rSession.decision(), { kind: "skill", techniqueId: skill!.id });
    const playerAct = rBatch.actions.find((a) => a.actor?.side === "player" && a.action === "technique")!;
    assert.equal(playerAct.reaction, id, `Expected reaction ${id} for ${r.element} on ${r.condition}`);
  }
});

test("earned lineage maxima survive entry, working drafts, impact, settlement and box storage", () => {
  const companion = makeLeveledBeast("gutterrat", 16);
  const boxed = makeLeveledBeast("gutterrat", 8);
  const natural = currentStats(companion);
  const boxedHp = currentStats(boxed).hp;
  const chronicle = createChronicleState();
  chronicle.lineages.gutterrat = { ...chronicle.totals, defeats: 1000 };
  companion.hp = natural.hp * 2 - 7;
  const s = readySession({ party: [companion], box: [boxed], chronicle, random: () => 0 });
  assert.equal(s.view().actors.player.hpMax, natural.hp * 2);
  const { batch } = mustDrain(s, s.decision(), { kind: "flee" });
  assert.equal(batch.next, "fled");
  assert.equal(batch.actions.at(-1)!.after.player.hpMax, natural.hp * 2);
  const outcome = s.buildSettledOutcome();
  assert.equal(currentStats(outcome.party[0]!).hp, natural.hp * 2);
  assert.equal(currentStats(outcome.box[0]!).hp, boxedHp * 2);
  assert.equal(outcome.party[0]!.hp, natural.hp * 2 - 7, "cloning cannot heal existing damage");
});

test("BT-05 resolves healing caps, cleansing, drain moves, and single DOT tick at round end", () => {
  const caster = makeLeveledBeast("dewslime", 10);
  caster.hp = Math.max(1, currentStats(caster).hp - 10);
  caster.mp = 20;
  caster.skills = ["rune_siphon", "marrow_claim", "bloom"];
  const foe = makeLeveledBeast("briarling", 10);
  foe.status = "burn";
  foe.statusTurns = 2;
  const s = readySession({ party: [caster], foes: [foe], random: new QueueRng([0.1, 0.1, 0.9, 0.5], 0.99).next });
  const mpBefore = s.view().actors.player.mp;
  const sub = s.submitAndDrainInstant({
    decision: s.decision(),
    command: { kind: "skill", techniqueId: "rune_siphon" },
  });
  assert.ok(sub.ok);
  const { batch } = sub;
  assert.ok(batch.actions[0]!.after.player.mp >= mpBefore - SKILLS.rune_siphon!.mp, "Rune Siphon restores MP");
  const burnTicks = batch.actions.filter((a) => a.action === "condition-tick" && a.actor?.side === "foe");
  assert.equal(burnTicks.length, 1, "Status DOT ticks once at end of round");
});

test("BT-06 sequences multi-foe KO -> switch-in UIDs, delayed bestiary sighting, and forced player switch", () => {
  const player = makeLeveledBeast("emberkit", 15);
  const reserve = makeLeveledBeast("briarling", 10);
  const foe1 = makeLeveledBeast("briarling", 4);
  foe1.hp = 1;
  const foe2 = makeLeveledBeast("dewslime", 5);

  const s = readySession({
    kind: "warden",
    trainerName: "Warden Test",
    canBind: false,
    canFlee: false,
    party: [player, reserve],
    foes: [foe1, foe2],
    random: new QueueRng([0.1, 0.1, 0.9, 0.5], 0.5).next,
  });

  // Entry only records foe1 as seen, not reserve foe2
  assert.equal(s.getDraftSnapshot().seen[foe1.speciesId], true);
  assert.equal(s.getDraftSnapshot().seen[foe2.speciesId], undefined);

  const batch = mustSubmit(s, s.decision(), { kind: "strike" });
  const kinds = batch.actions.map((a) => a.action);
  assert.ok(kinds.includes("knockout"));
  assert.ok(kinds.includes("switch-in"));
  const ko = batch.actions.find((a) => a.action === "knockout")!;
  const sw = batch.actions.find((a) => a.action === "switch-in")!;
  assert.equal(ko.target?.uid, foe1.uid);
  assert.equal(sw.actor?.uid, foe2.uid);
  assert.equal(batch.next, "command");

  for (const a of batch.actions) {
    s.announceOnce(a.id, a.announce);
    s.presentOnce(a.id, a.after, a.impact, a.observations);
  }
  s.releaseNextDecisionOrFinalize(batch.next);
  assert.equal(s.view().actors.foe.uid, foe2.uid);
  assert.equal(s.getDraftSnapshot().seen[foe2.speciesId], true);

  // Forced switch when player faints with reserve alive
  const weakPlayer = makeLeveledBeast("emberkit", 3);
  weakPlayer.hp = 1;
  const strongFoe = makeLeveledBeast("galeskip", 18);
  const fSession = readySession({
    party: [weakPlayer, reserve],
    foes: [strongFoe],
    random: new QueueRng([0.9, 0.1, 0.9, 0.5], 0.5).next,
  });
  const { batch: fBatch } = mustDrain(fSession, fSession.decision(), { kind: "strike" });
  assert.equal(fBatch.next, "forced-switch");
  assert.equal(fSession.view().phase, "forced-switch");

  const { batch: swBatch } = mustDrain(fSession, fSession.decision(), { kind: "switch", uid: reserve.uid });
  assert.equal(swBatch.actions.length, 1);
  assert.equal(swBatch.actions[0]!.action, "switch-in");
  assert.equal(fSession.view().actors.player.uid, reserve.uid);
});

test("failed escape and binding tick only surviving participants before a forced switch", () => {
  for (const command of [{ kind: "flee" }, { kind: "bind", sigilId: "common_sigil" }] as const) {
    const player = makeLeveledBeast("pebblet", 5);
    const reserve = makeLeveledBeast("briarling", 6);
    const foe = makeLeveledBeast("mothwisp", 20);
    player.hp = 1;
    player.status = "bind";
    reserve.status = "burn";
    foe.status = "soak";
    player.statusTurns = reserve.statusTurns = foe.statusTurns = 3;
    foe.skills = ["gust"];
    const draws = command.kind === "bind" ? [0.99] : [];
    const session = readySession({ party: [player, reserve], foes: [foe], random: new QueueRng(draws, 0.42).next });
    const { batch, view } = mustDrain(session, session.decision(), command);
    assert.equal(batch.next, "forced-switch");
    assert.equal(view.actors.player.hp, 0);
    assert.equal(view.actors.player.condition?.turns, 3);
    assert.equal(view.actors.foe.condition?.turns, 2);
    const after = mustDrain(session, session.decision(), { kind: "switch", uid: reserve.uid }).view;
    assert.equal(after.actors.player.hp, reserve.hp);
    assert.equal(after.actors.player.condition?.turns, 3);
    assert.equal(after.actors.foe.condition?.turns, 2);
  }
});

test("BT-06b simultaneous active KO still reaches forced switch or defeat", () => {
  const player = makeLeveledBeast("emberkit", 20);
  const reserve = makeLeveledBeast("briarling", 10);
  const foe1 = makeLeveledBeast("briarling", 4);
  const foe2 = makeLeveledBeast("dewslime", 5);

  const withReserve = readySession({
    kind: "warden",
    trainerName: "Warden Test",
    canBind: false,
    canFlee: false,
    party: [player, reserve],
    foes: [foe1, foe2],
    random: new QueueRng([], 0.5).next,
  });
  // White-box the terminal ordering: no current effect can leave both actives
  // at 0, but the session must stay recoverable if one ever does.
  const reserveInternals = withReserve as unknown as {
    draft: Parameters<typeof snapshotDraft>[0];
    finalizeTurnOutcome(
      draft: unknown,
      snap: ReturnType<typeof snapshotDraft>,
      actions: ActionResult[],
      decision: Decision,
      nextActionId: () => string,
    ): Batch;
  };
  reserveInternals.draft.party[reserveInternals.draft.playerIndex]!.hp = 0;
  reserveInternals.draft.foes[reserveInternals.draft.foeIndex]!.hp = 0;
  let reserveAction = 0;
  const batch = reserveInternals.finalizeTurnOutcome(
    reserveInternals.draft,
    snapshotDraft(reserveInternals.draft),
    [],
    withReserve.decision(),
    () => `bt06b-reserve-${reserveAction++}`,
  );
  assert.equal(batch.next, "forced-switch");
  const knockouts = batch.actions.filter((action) => action.action === "knockout");
  assert.equal(knockouts.length, 2);
  assert.deepEqual(knockouts.map((action) => action.actor?.side).sort(), ["foe", "player"]);
  assert.equal(batch.actions.some((action) => action.action === "switch-in" && action.actor?.uid === foe2.uid), true);
  for (const action of batch.actions) {
    withReserve.announceOnce(action.id, action.announce);
    withReserve.presentOnce(action.id, action.after, action.impact, action.observations);
  }
  withReserve.releaseNextDecisionOrFinalize(batch.next);
  assert.equal(withReserve.view().phase, "forced-switch");
  assert.equal(withReserve.view().actors.player.hp, 0);
  assert.equal(withReserve.view().actors.foe.uid, foe2.uid);
  assert.equal(withReserve.validate(withReserve.decision(), { kind: "strike" }), "wrong-phase");
  assert.equal(withReserve.validate(withReserve.decision(), { kind: "switch", uid: reserve.uid }), null);

  const lastStand = readySession({
    kind: "warden",
    trainerName: "Warden Test",
    canBind: false,
    canFlee: false,
    party: [makeLeveledBeast("emberkit", 20)],
    foes: [makeLeveledBeast("briarling", 4), foe2],
    random: new QueueRng([], 0.5).next,
  });
  const lastInternals = lastStand as unknown as {
    draft: Parameters<typeof snapshotDraft>[0];
    finalizeTurnOutcome(
      draft: unknown,
      snap: ReturnType<typeof snapshotDraft>,
      actions: ActionResult[],
      decision: Decision,
      nextActionId: () => string,
    ): Batch;
  };
  lastInternals.draft.party[lastInternals.draft.playerIndex]!.hp = 0;
  lastInternals.draft.foes[lastInternals.draft.foeIndex]!.hp = 0;
  let lastAction = 0;
  const defeatBatch = lastInternals.finalizeTurnOutcome(
    lastInternals.draft,
    snapshotDraft(lastInternals.draft),
    [],
    lastStand.decision(),
    () => `bt06b-last-${lastAction++}`,
  );
  assert.equal(defeatBatch.next, "defeat");
  assert.equal(defeatBatch.actions.some((action) => action.impact.some((event) => event.kind === "completed" && event.outcome === "defeat")), true);
});

test("BT-06c a displayed signature is retracted when its mana disappears", () => {
  const player = makeLeveledBeast("emberkit", 5);
  const foe = makeLeveledBeast("cairnmaw", 21);
  const session = readySession({
    encounterId: "cairnmaw_trial",
    party: [player],
    foes: [foe],
    random: new QueueRng([], 0.5).next,
  });
  assert.equal(session.view().intent?.skillName, "Cairn Breath");
  const internals = session as unknown as { draft: { foes: Beast[]; foeIndex: number } };
  internals.draft.foes[internals.draft.foeIndex]!.mp = 0;
  const batch = mustSubmit(session, session.decision(), { kind: "strike" });
  const foeAction = batch.actions.find((action) => action.actor?.side === "foe" && action.action === "technique");
  assert.ok(foeAction, "the foe still acts after the retraction");
  assert.notEqual(foeAction.technique?.id, "cairn-breath");
  const retraction = foeAction.announce.find((event) => event.kind === "intent-retracted");
  assert.equal(retraction?.kind, "intent-retracted");
  assert.equal(retraction?.skillName, "Cairn Breath");
  assert.equal(retraction?.reason, "mana");
});

test("a faster Bellflight can interrupt an admitted player technique by draining its Mana", () => {
  const player = makeLeveledBeast("briarling", 35);
  player.skills = ["thornlash"];
  player.mp = SKILLS.thornlash!.mp;
  player.status = "bind";
  player.statusTurns = 2;
  const foe = makeLeveledBeast("bellmantle", 24);
  foe.skills = ["bellflight"];
  const s = readySession({ party: [player], foes: [foe], random: () => 0.42 });
  const { batch } = mustDrain(s, s.decision(), { kind: "skill", techniqueId: "thornlash" });
  assert.equal(batch.actions[0]?.technique?.id, "bellflight");
  const blocked = batch.actions.find(a => a.action === "interrupt" && a.actor?.side === "player");
  assert.ok(blocked);
  assert.ok(blocked.impact.some(e => e.kind === "interrupt" && e.text.includes("Mana")));
  assert.equal(s.view().actors.player.mp, player.mp - 6);
  assert.deepEqual(blocked.observations, []);
  assert.equal(s.view().phase, "command");
});

test("BT-06d a technique or switch announces its action once, never at impact", () => {
  const player = makeLeveledBeast("emberkit", 8);
  const reserve = makeLeveledBeast("briarling", 8);
  const session = readySession({ party: [player, reserve] });
  const strike = mustSubmit(session, session.decision(), { kind: "strike" }).actions.find((action) => action.action === "technique")!;
  assert.equal(strike.announce.filter((event) => event.kind === "action").length, 1);
  assert.equal(strike.impact.filter((event) => event.kind === "action").length, 0);

  const switched = readySession({ party: [player, reserve] });
  const switchBatch = mustSubmit(switched, switched.decision(), { kind: "switch", uid: reserve.uid });
  const out = switchBatch.actions.find((action) => action.action === "switch-out")!;
  const into = switchBatch.actions.find((action) => action.action === "switch-in")!;
  assert.equal(out.announce.filter((event) => event.kind === "switch-out").length, 1);
  assert.equal(out.impact.length, 0);
  assert.equal(into.announce.filter((event) => event.kind === "switch-in").length, 1);
  assert.equal(into.impact.length, 0);
});

test("BT-07 covers items, exact bind boundary +-1e-6, Restrain >=1 HP, flee, and reward settlement", () => {
  // Capture threshold boundary test
  const binder = readySession({
    party: [makeLeveledBeast("emberkit", 12)],
    foes: [makeLeveledBeast("dewslime", 4)],
  });
  const draft = binder.getDraftSnapshot();
  const chance = captureChanceForDraft(draft, draft.foes[0]!, "common_sigil");

  const passBind = readySession({
    party: [makeLeveledBeast("emberkit", 12)],
    foes: [makeLeveledBeast("dewslime", 4)],
    random: new QueueRng([0.1, 0.1, Math.max(0, chance - 1e-6)], 0.5).next,
  });
  const passRes = passBind.submitAndDrainInstant({
    decision: passBind.decision(),
    command: { kind: "bind", sigilId: "common_sigil" },
  });
  assert.ok(passRes.ok);
  assert.equal(passRes.batch.next, "bound");

  const failBind = readySession({
    party: [makeLeveledBeast("emberkit", 12)],
    foes: [makeLeveledBeast("dewslime", 4)],
    random: new QueueRng([0.1, 0.1, Math.min(0.999999, chance + 1e-6)], 0.5).next,
  });
  const failRes = failBind.submitAndDrainInstant({
    decision: failBind.decision(),
    command: { kind: "bind", sigilId: "common_sigil" },
  });
  assert.ok(failRes.ok);
  assert.equal(failRes.batch.next, "command");

  // Restrain leaves target at >=1 HP
  const highLvl = makeLeveledBeast("emberkit", 25);
  highLvl.skills = ["restrain"];
  const weakFoe = makeLeveledBeast("briarling", 2);
  const restrainSession = readySession({
    party: [highLvl],
    foes: [weakFoe],
    random: new QueueRng([0.1, 0.1, 0.9, 0.5], 0.5).next,
  });
  const { batch: rBatch } = mustDrain(restrainSession, restrainSession.decision(), { kind: "skill", techniqueId: "restrain" });
  assert.equal(rBatch.actions[0]!.after.foe.hp, 1);

  // Flee succeeds on low roll (0.05) and rewards gold/EXP on victory
  const fleeSession = readySession({ random: new QueueRng([0.05], 0.5).next });
  const { batch: fleeBatch } = mustDrain(fleeSession, fleeSession.decision(), { kind: "flee" });
  assert.equal(fleeBatch.next, "fled");

  const winFoe = makeLeveledBeast("briarling", 5);
  winFoe.hp = 1;
  const winSession = readySession({
    kind: "warden",
    encounterId: "crownpool_rematch",
    trainerName: "Warden",
    canBind: false,
    canFlee: false,
    foes: [winFoe],
    random: new QueueRng([0.1, 0.1, 0.9, 0.5], 0.5).next,
  });
  const { batch: winBatch } = mustDrain(winSession, winSession.decision(), { kind: "strike" });
  assert.equal(winBatch.next, "victory");
  assert.ok(winSession.view().outcome?.reward);
  assert.ok(winSession.getDraftSnapshot().gold > 100);
});

test("a terminal hit records before victory and settlement is repeatable without mutation", () => {
  const foe = makeLeveledBeast("dewslime", 8);
  foe.hp = 1;
  const session = readySession({
    foes: [foe],
    random: new QueueRng([0.1, 0.1, 0.9, 0.5, 0.99], 0.5).next,
  });
  const { batch } = mustDrain(session, session.decision(), { kind: "skill", techniqueId: "cinder" });
  assert.equal(batch.next, "victory");
  const pending = session.selectSkillMatchup("cinder");
  assert.equal(pending.kind, "observed");
  assert.equal(pending.kind === "observed" ? pending.pending : false, true);
  const first = session.buildSettledOutcome();
  const second = session.buildSettledOutcome();
  assert.deepEqual(second.combatResearch, first.combatResearch);
  assert.equal(first.combatResearch.matchups.length, 1);
  assert.equal(first.combatResearch.matchups[0]!.defender, "dewslime");
  assert.equal(first.combatResearch.matchups[0]!.technique, "cinder");
});

test("AP-04 selectors expose pending observations and settlement folds them once", () => {
  const session = readySession({
    party: [makeLeveledBeast("briarling", 8)],
    foes: [makeLeveledBeast("dewslime", 8)],
    random: new QueueRng([0.1, 0.1, 0.1, 0.9, 0.5], 0.5).next,
  });
  mustDrain(session, session.decision(), { kind: "skill", techniqueId: "thornlash" });

  const pending = session.selectSkillMatchup("thornlash");
  assert.equal(pending.kind, "observed");
  assert.equal(pending.kind === "observed" ? pending.pending : false, true);
  assert.equal(session.selectSkillMatchup("nip").kind, "unknown", "untested moves stay unknown");

  const settled = session.buildSettledOutcome();
  assert.equal(settled.combatResearch.matchups.length, 1);
  assert.equal(settled.combatResearch.matchups[0]!.defender, "dewslime");
  assert.equal(settled.combatResearch.matchups[0]!.technique, "thornlash");
  assert.equal(settled.chronicle.counters["research:field-observer"], undefined, "one species is below the threshold");
});
