import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { ELEMENT_LIST, SKILLS, SPECIES, makeBeast } from "../content.ts";
import { basicStrike, resolveSkillUse } from "./battle-engine.ts";
import {
  candidateFromResolved,
  currentMatchupToken,
  currentReactionToken,
  emptyCombatResearch,
  emptyPendingResearch,
  formatMatchupRatio,
  legitimateResearchMetrics,
  MAX_RESEARCH_UTF8_BYTES,
  matchupLabelForRatio,
  mergeForCheckpoint,
  normalizeCombatResearch,
  observeAtImpact,
  ratioFromMultiplier,
  selectMatchup,
  selectResearch,
  sha256Hex16,
  typeModRatio,
  type CombatResearchV1,
} from "./combat-knowledge.ts";

test("sha256Hex16 matches Node crypto SHA-256 prefix", () => {
  for (const sample of ["", "abc", "reliquary|v1|briarling", "matchup|t1|ember"]) {
    const expected = createHash("sha256").update(sample, "utf8").digest("hex").slice(0, 16);
    assert.equal(sha256Hex16(sample), expected);
  }
});

test("rational chart ratios and matchup labels match exact effectiveness tiers", () => {
  assert.deepEqual(ratioFromMultiplier(0.25), { n: 1, d: 4 });
  assert.deepEqual(ratioFromMultiplier(0.5), { n: 1, d: 2 });
  assert.deepEqual(ratioFromMultiplier(0.875), { n: 7, d: 8 });
  assert.deepEqual(ratioFromMultiplier(1), { n: 1, d: 1 });
  assert.deepEqual(ratioFromMultiplier(1.75), { n: 7, d: 4 });
  assert.deepEqual(ratioFromMultiplier(3.0625), { n: 49, d: 16 });

  assert.equal(formatMatchupRatio({ n: 49, d: 16 }), "×3.0625");
  assert.equal(matchupLabelForRatio({ n: 1, d: 4 }), "Strongly resisted");
  assert.equal(matchupLabelForRatio({ n: 1, d: 2 }), "Resisted");
  assert.equal(matchupLabelForRatio({ n: 7, d: 8 }), "Resisted");
  assert.equal(matchupLabelForRatio({ n: 1, d: 1 }), "Neutral");
  assert.equal(matchupLabelForRatio({ n: 7, d: 4 }), "Effective");
  assert.equal(matchupLabelForRatio({ n: 49, d: 16 }), "Strongly effective");

  assert.deepEqual(typeModRatio("ember", ["verdant"]), { n: 7, d: 4 });
  assert.deepEqual(typeModRatio("lightning", ["steel", "tide"]), { n: 49, d: 16 });
  assert.deepEqual(typeModRatio("ember", ["stone", "tide"]), { n: 1, d: 4 });
});

test("candidateFromResolved learns only from landed player damaging actions and tracks Strike affinity", () => {
  const ember = makeBeast("emberkit", 6);
  const briar = makeBeast("briarling", 5);
  const strike = basicStrike(ember);
  assert.equal(strike.element, "ember");

  const hit = resolveSkillUse(
    ember,
    briar,
    strike,
    () => 0,
  )[0]!;
  const hitCandidates = candidateFromResolved(
    { side: "player", defenderFormId: briar.speciesId, skill: strike },
    hit,
  );
  assert.equal(hitCandidates.length, 1);
  assert.equal(hitCandidates[0]!.kind, "matchup");
  if (hitCandidates[0]!.kind === "matchup") {
    assert.deepEqual(
      [hitCandidates[0]!.row.defender, hitCandidates[0]!.row.technique, hitCandidates[0]!.row.affinity],
      ["briarling", "strike", "ember"],
    );
    assert.deepEqual([hitCandidates[0]!.row.n, hitCandidates[0]!.row.d], [7, 4]);
  }

  // Misses teach nothing
  const flare = SKILLS.flare!;
  const miss = resolveSkillUse(
    ember,
    briar,
    flare,
    () => 0.999999,
  )[0]!;
  assert.equal(miss.kind, "miss");
  assert.deepEqual(
    candidateFromResolved({ side: "player", defenderFormId: briar.speciesId, skill: flare }, miss),
    [],
  );

  // Support / ward moves teach nothing
  const ward = SKILLS.wardveil!;
  const support = resolveSkillUse(ember, ember, ward, () => 0)[0]!;
  assert.deepEqual(
    candidateFromResolved({ side: "player", defenderFormId: briar.speciesId, skill: ward }, support),
    [],
  );

  // Foe attacks never teach player combat research
  assert.deepEqual(
    candidateFromResolved({ side: "foe", defenderFormId: ember.speciesId, skill: strike }, hit),
    [],
  );
});

test("observeAtImpact is idempotent per actionId, tracks reactions, and updates selectMatchup", () => {
  const ember = makeBeast("emberkit", 6);
  const dew = makeBeast("dewslime", 6);
  dew.status = "bind";
  dew.statusTurns = 2;
  const flare = SKILLS.flare!;

  const reactionHit = resolveSkillUse(
    ember,
    dew,
    flare,
    () => 0,
  )[0]!;
  assert.equal(reactionHit.kind, "damage");
  assert.equal(reactionHit.reaction, "ignite");

  const candidates = candidateFromResolved(
    { side: "player", defenderFormId: dew.speciesId, skill: flare },
    reactionHit,
  );
  assert.equal(candidates.length, 2);

  let pending = emptyPendingResearch();
  pending = observeAtImpact(pending, "b1/1/0", candidates);
  pending = observeAtImpact(pending, "b1/1/0", candidates);
  assert.equal(pending.matchups.size, 1);
  assert.equal(pending.reactions.size, 1);

  const view = selectMatchup(emptyCombatResearch(), pending, { speciesId: "dewslime" }, flare);
  assert.equal(view.kind, "observed");
  if (view.kind === "observed") {
    assert.equal(view.pending, true);
    assert.equal(view.label, "Resisted");
    assert.deepEqual(view.ratio, { n: 1, d: 2 });
  }

  const confirmed = mergeForCheckpoint(emptyCombatResearch(), pending);
  assert.equal(confirmed.matchups.length, 1);
  assert.equal(confirmed.reactions.length, 1);

  const committedView = selectMatchup(confirmed, null, { speciesId: "dewslime" }, flare);
  assert.equal(committedView.kind, "observed");
  if (committedView.kind === "observed") {
    assert.equal(committedView.pending, false);
  }
});

test("revision mismatch marks historic observations unknown in battle and historic in Bestiary", () => {
  const token = currentMatchupToken("briarling", "flare", "ember")!;
  const stale: CombatResearchV1 = {
    schema: 1,
    matchups: [{
      defender: "briarling",
      technique: "flare",
      affinity: "ember",
      revision: token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"),
      n: 7,
      d: 4,
    }],
    reactions: [{
      defender: "briarling",
      reaction: "ignite",
      revision: currentReactionToken("ignite")!.slice(0, -1) + "f",
    }],
  };

  const inBattle = selectMatchup(stale, null, { speciesId: "briarling" }, SKILLS.flare!);
  assert.deepEqual(inBattle, { kind: "unknown", historic: true });

  const notKnown = selectResearch(stale, { speciesId: "briarling" }, { isKnown: false });
  assert.equal(notKnown.eligible, false);
  assert.deepEqual(notKnown.rows, []);

  const known = selectResearch(stale, { speciesId: "briarling" }, { isKnown: true });
  assert.equal(known.eligible, true);
  assert.equal(known.rows.length, 1);
  assert.equal(known.rows[0]!.historic, true);
  assert.equal(known.testedCount, 0);
  assert.equal(known.reactions[0]!.historic, true);
});

test("normalizeCombatResearch rejects malformed, non-reduced, duplicate-conflicting, and oversized inputs", () => {
  const validToken = currentMatchupToken("briarling", "flare", "ember")!;
  const validReactionToken = currentReactionToken("ignite")!;
  const normalized = normalizeCombatResearch({
    schema: 1,
    matchups: [{
      defender: "briarling",
      technique: "flare",
      affinity: "ember",
      revision: validToken,
      n: 7,
      d: 4,
    }],
    reactions: [{
      defender: "briarling",
      reaction: "ignite",
      revision: validReactionToken,
    }],
  });
  assert.ok(normalized);
  assert.equal(normalized.matchups.length, 1);
  const historic = { ...normalized.matchups[0]!, revision: validToken.replace(/^1:/, "2:"), n: 1, d: 1 };
  assert.deepEqual(normalizeCombatResearch({ ...normalized, matchups: [historic] })?.matchups, [historic]);

  assert.equal(normalizeCombatResearch({
    schema: 1,
    matchups: [{ defender: "briarling", technique: "flare", affinity: "ember", revision: validToken, n: 14, d: 8 }],
    reactions: [],
  }), null);

  assert.equal(normalizeCombatResearch({
    schema: 1,
    matchups: [],
    reactions: [],
    extra: true,
  }), null);

  assert.equal(normalizeCombatResearch({
    schema: 1,
    matchups: [{ defender: "briarling", technique: "flare", affinity: "ember", revision: "bad:1234", n: 7, d: 4 }],
    reactions: [],
  }), null);

  assert.equal(normalizeCombatResearch({
    schema: 1,
    matchups: [
      { defender: "briarling", technique: "flare", affinity: "ember", revision: validToken, n: 7, d: 4 },
      { defender: "briarling", technique: "flare", affinity: "ember", revision: validToken, n: 1, d: 1 },
    ],
    reactions: [],
  }), null);
});

test("legitimateResearchMetrics counts only verified current matchups for valid species", () => {
  const speciesIds = Object.keys(SPECIES).slice(0, 8);
  const affinities = ELEMENT_LIST.filter((el) =>
    Object.values(SKILLS).some((s) => s.kind !== "heal" && s.kind !== "ward" && s.power > 0 && s.element === el)
  ).slice(0, 3);
  const matchups = speciesIds.map((spId, idx) => {
    const affinity = affinities[idx % affinities.length]!;
    const technique = Object.values(SKILLS).find((s) => s.kind !== "heal" && s.kind !== "ward" && s.power > 0 && s.element === affinity)!.id;
    const revision = currentMatchupToken(spId, technique, affinity)!;
    const ratio = typeModRatio(affinity, SPECIES[spId]!.elements);
    return { defender: spId, technique, affinity, revision, n: ratio.n, d: ratio.d };
  });
  const research: CombatResearchV1 = {
    schema: 1,
    matchups: [
      ...matchups,
      {
        defender: "nonexistent_species",
        technique: "flare",
        affinity: "ember",
        revision: "m1:0000000000000000",
        n: 1,
        d: 1,
      },
    ],
    reactions: [],
  };
  const metrics = legitimateResearchMetrics(research);
  assert.equal(metrics.speciesCount, 8);
  assert.equal(metrics.affinityCount, 3);
});

test("a journal at the UTF-8 boundary retains its historic rows when a new observation will not fit", () => {
  const row = {
    defender: "old_00000", technique: "former_technique", affinity: "ember" as const,
    revision: "2:1111111111111111:2222222222222222:3333333333333333", n: 1, d: 1,
  };
  const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
  const count = Math.floor((MAX_RESEARCH_UTF8_BYTES - size(emptyCombatResearch()) + 1) / (size(row) + 1));
  const entries = Array.from({ length: count }, (_, i) => ({ ...row, defender: `old_${String(i).padStart(5, "0")}` }));
  const saved = { ...emptyCombatResearch(), matchups: entries };
  let padding = MAX_RESEARCH_UTF8_BYTES - size(saved);
  for (const entry of entries) {
    if (!padding) break;
    const extra = Math.min(padding, 63 - entry.technique.length);
    entry.technique += "x".repeat(extra);
    padding -= extra;
  }
  assert.ok(normalizeCombatResearch(saved));
  assert.equal(size(saved), MAX_RESEARCH_UTF8_BYTES);
  const pending = observeAtImpact(emptyPendingResearch(), "observed", [{
    kind: "reaction", row: { defender: "dewslime", reaction: "ignite", revision: currentReactionToken("ignite")! },
  }]);
  let missed = 0;
  const result = mergeForCheckpoint(saved, pending, count => { missed = count; });
  assert.equal(missed, 1);
  assert.deepEqual(result, saved);
});
