import assert from "node:assert/strict";
import { test } from "node:test";
import { createChronicleState, getAdverseStatusDuration, getAvailableChronicleTitles, getChronicleAchievements, getLineageDamageBonus, getLineageDamageMultiplier, getLineageCompanionBonus, getLineageCaptureBonus, getMerchantPriceMultiplier, getMovementMultiplier, getNextLineageDamageThreshold, getNextMovementThreshold, getRootLineageId, grantResearchAchievements, isChronicleState, migrateChronicleState, reduceChronicle, selectChronicleTitle } from "./chronicle.ts";
import { SKILLS, SPECIES } from "../content.ts";
import { currentMatchupToken, typeModRatio, type CombatResearchV1 } from "./combat-knowledge.ts";

test("committed defeats earn permanent lineage thresholds, including large increments", () => {
  const base = createChronicleState();
  assert.equal(reduceChronicle(base, { type: "defeats", lineageId: "emberkit", amount: 50, committed: false }), base);
  const earned = reduceChronicle(base, { type: "defeats", lineageId: "emberkit", amount: 50, committed: true });
  const root = getRootLineageId("pyrefox");
  assert.equal(getLineageDamageBonus(earned, root), 0.03);
  assert.equal(getLineageDamageMultiplier(earned, root), 1.03);
  assert.equal(getLineageCompanionBonus(earned, root), 0.05);
  assert.equal(Object.keys(earned.lineages).length, 1);
  assert.equal(getNextLineageDamageThreshold(earned, root), 100);
  assert.ok(getAvailableChronicleTitles(earned).includes("Emberkit Scout"));
  assert.ok(getAvailableChronicleTitles(earned).includes("Emberkit Hunter"));
});

test("large unbounded progression remains compact and safely represented", () => {
  const state = reduceChronicle(createChronicleState(), { type: "defeats", lineageId: "mothwisp", amount: 99_999_999, committed: true });
  assert.equal(state.lineages.mothwisp?.defeats, 99_999_999);
  assert.equal(Object.keys(state.lineages).length, 1);
});

test("completed Lodge lessons are compact, durable Chronicle practice records", () => {
  const base = createChronicleState();
  assert.equal(reduceChronicle(base, { type: "lodgeLesson", committed: false }), base);
  const first = reduceChronicle(base, { type: "lodgeLesson", committed: true });
  const repeated = reduceChronicle(first, { type: "lodgeLesson", amount: 2, committed: true });
  assert.equal(first.counters.lodgeLesson, 1);
  assert.equal(repeated.counters.lodgeLesson, 3);
  assert.equal(isChronicleState(migrateChronicleState(repeated)), true);
});

test("damage and movement continue growing past exceptional marks", () => {
  let state = reduceChronicle(createChronicleState(), { type: "defeats", lineageId: "mothwisp", amount: 100_000, committed: true });
  assert.ok(getLineageDamageBonus(state, "mothwisp") > 0.1);
  assert.equal(getNextLineageDamageThreshold(state, "mothwisp"), 101_000);
  state = reduceChronicle(state, { type: "movement", amount: 3_000_000, committed: true });
  assert.equal(getMovementMultiplier(state), 31);
  assert.equal(getNextMovementThreshold(state), 3_001_000);
  assert.ok(getChronicleAchievements(state).some((achievement) => achievement.id === "long-way-home"));
});

test("legacy knowledge and record totals migrate to lineage roots", () => {
  const state = migrateChronicleState(null, { seen: { emberkit: true }, caught: { pyrefox: true }, records: { pyrefox: { defeatedCount: 12, boundCount: 4 } } });
  const root = getRootLineageId("emberkit");
  assert.equal(state.lineages[root]?.sightings, 1);
  assert.equal(state.lineages[root]?.captures, 4);
  assert.equal(state.lineages[root]?.defeats, 12);
  assert.equal(isChronicleState(state), true);
  assert.equal(isChronicleState({ ...state, lineages: { bad: { defeats: -1 } } }), false);
});

test("earned title choices are independent of mechanical effects", () => {
  const state = reduceChronicle(createChronicleState(), { type: "sightings", lineageId: "mothwisp", amount: 60, committed: true });
  assert.ok(getAvailableChronicleTitles(state).includes("Wayfinder"));
  const titled = selectChronicleTitle(state, "Wayfinder");
  assert.equal(titled.displayTitle, "Wayfinder");
  assert.equal(getLineageDamageBonus(titled, "mothwisp"), getLineageDamageBonus(state, "mothwisp"));
  assert.equal(selectChronicleTitle(state, "Locked title"), state);
});

test("merchant familiarity favors buying while keeping resale below acquisition", () => {
  const state = createChronicleState();
  const traded = reduceChronicle(state, { type: "purchase", merchantId: "glen", itemId: "tonic", amount: 50, committed: true });
  assert.ok(getLineageCaptureBonus(traded, "glen") === 0);
  assert.ok(getMerchantPriceMultiplier(traded, "glen", "tonic", "buy") < 1);
  assert.ok(getMerchantPriceMultiplier(traded, "glen", "tonic", "buy") < getMerchantPriceMultiplier(traded, "glen", "tonic", "sell"));
});


test("valid lineage totals stay serializable at the integer representation boundary", () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const huge = migrateChronicleState(null, { records: {
    emberkit: { defeatedCount: limit },
    gutterrat: { defeatedCount: limit },
  } });
  assert.equal(huge.totals.defeats, limit);
  assert.equal(isChronicleState(huge), true);
  const played = reduceChronicle(huge, { type: "defeats", lineageId: "mothwisp", committed: true });
  assert.equal(played.totals.defeats, limit);
  assert.equal(played.lineages.mothwisp?.defeats, 1);
  assert.equal(isChronicleState(played), true);
});


test("a secret combination grants its permanent effect independently of the displayed title", () => {
  let state = reduceChronicle(createChronicleState(), { type: "discovery", locationId: "elderhall", discoveryId: "hollowmere_lantern", committed: true });
  state = reduceChronicle(state, { type: "escapes", lineageId: "hollowowl", amount: 3, committed: true });
  assert.equal(getLineageCaptureBonus(state, "hollowowl"), 0);
  state = reduceChronicle(state, { type: "captures", lineageId: "hollowowl", committed: true });
  assert.equal(getLineageCaptureBonus(state, "hollowowl"), .02);
  assert.ok(getChronicleAchievements(state).some((achievement) => achievement.id === "silent-watch" && achievement.secret));
  const displayed = selectChronicleTitle(state, "A Silent Watch");
  assert.equal(getLineageCaptureBonus(displayed, "hollowowl"), getLineageCaptureBonus(state, "hollowowl"));
});

test("status mastery is source-specific and unattributed history grants no global immunity", () => {
  const legacy = { ...createChronicleState(), counters: { "statusTaken:burn": 100 } };
  assert.equal(getAdverseStatusDuration(legacy, "burn", "emberkit"), 3);
  let state = reduceChronicle(legacy, { type: "statusTaken", statusId: "burn", lineageId: "emberkit", amount: 25, committed: true });
  assert.equal(getAdverseStatusDuration(state, "burn", "emberkit"), 2);
  assert.equal(getAdverseStatusDuration(state, "burn", "gutterrat"), 3);
  state = reduceChronicle(state, { type: "statusTaken", statusId: "burn", lineageId: "emberkit", amount: 75, committed: true });
  assert.equal(getAdverseStatusDuration(state, "burn", "emberkit"), 0);
  assert.equal(getAdverseStatusDuration(state, "burn", "gutterrat"), 3);
  assert.equal(getAdverseStatusDuration(state, "bind", "emberkit"), 3);
  assert.equal(getAdverseStatusDuration(state, "burn"), 3);
  assert.equal(state.counters["statusTaken:burn"], 200);
  assert.equal(isChronicleState(state), true);
});

test("merchant and item mastery continues beyond early ranks without reducing other merchants' progress", () => {
  const early = reduceChronicle(createChronicleState(), { type: "purchase", merchantId: "glen", itemId: "tonic", amount: 500, committed: true });
  const late = reduceChronicle(early, { type: "purchase", merchantId: "glen", itemId: "tonic", amount: 50_000, committed: true });
  assert.ok(getMerchantPriceMultiplier(late, "glen", "tonic", "buy") < getMerchantPriceMultiplier(early, "glen", "tonic", "buy"));
  assert.ok(getMerchantPriceMultiplier(late, "glen", "tonic", "buy") < getMerchantPriceMultiplier(late, "glen", "salve", "buy"));
  assert.equal(getMerchantPriceMultiplier(late, "other", "tonic", "buy"), 1);
  assert.ok(getMerchantPriceMultiplier(late, "glen", "tonic", "sell") > getMerchantPriceMultiplier(early, "glen", "tonic", "sell"));
});

test("research milestones are one-time, cosmetic, and tied to durable current observations", () => {
  const speciesIds = Object.keys(SPECIES).filter((id) => SPECIES[id]?.collection !== "legend").slice(0, 8);
  const affinities = ["ember", "tide", "gale"] as const;
  const damaging = Object.values(SKILLS).filter((skill) => skill.power > 0 && skill.kind !== "heal" && skill.kind !== "ward");
  const rows = speciesIds.map((defender, index) => {
    const affinity = affinities[index % affinities.length]!;
    const technique = damaging.find((skill) => skill.element === affinity)!;
    const revision = currentMatchupToken(defender, technique.id, affinity)!;
    const ratio = typeModRatio(affinity, SPECIES[defender]!.elements);
    return { defender, technique: technique.id, affinity, revision, n: ratio.n, d: ratio.d };
  });
  assert.equal(rows.length, 8);

  const threeSpecies: CombatResearchV1 = { schema: 1, matchups: rows.slice(0, 3), reactions: [] };
  const observer = grantResearchAchievements(createChronicleState(), threeSpecies);
  assert.equal(observer.counters["research:field-observer"], 1);
  assert.equal(observer.counters["research:pact-researcher"], undefined);
  assert.ok(getChronicleAchievements(observer).some((achievement) =>
    achievement.title === "Field Observer" && /Cosmetic/.test(achievement.description)));
  assert.ok(getAvailableChronicleTitles(observer).includes("Field Observer"));
  assert.equal(grantResearchAchievements(observer, threeSpecies), observer, "an earned milestone is never re-awarded");

  const eightSpecies: CombatResearchV1 = { schema: 1, matchups: rows, reactions: [] };
  const researcher = grantResearchAchievements(observer, eightSpecies);
  assert.equal(researcher.counters["research:pact-researcher"], 1);
  assert.ok(getChronicleAchievements(researcher).some((achievement) =>
    achievement.title === "Pact Researcher" && /Cosmetic/.test(achievement.description)));
  assert.ok(getAvailableChronicleTitles(researcher).includes("Pact Researcher"));
  assert.deepEqual(grantResearchAchievements(researcher, eightSpecies), researcher);
});
