import assert from "node:assert/strict";
import test from "node:test";
import { journeyEncounterRandom, MAX_JOURNEY_SEED_VALUE } from "./journey-seed.ts";

function take(source: () => number, count: number): number[] {
	return Array.from({ length: count }, () => source());
}

test("seeded journey streams replay from run seed and eligible step", () => {
	const first = take(journeyEncounterRandom({ mode: "seeded", runSeed: 7241, eligibleStep: 3 }), 8);
	const replay = take(journeyEncounterRandom({ mode: "seeded", runSeed: 7241, eligibleStep: 3 }), 8);
	assert.deepEqual(replay, first);
	assert.ok(first.every((value) => value >= 0 && value < 1));
});

test("each eligible step gets a distinct stream for the same run seed", () => {
	const early = take(journeyEncounterRandom({ mode: "seeded", runSeed: 7241, eligibleStep: 3 }), 8);
	const next = take(journeyEncounterRandom({ mode: "seeded", runSeed: 7241, eligibleStep: 4 }), 8);
	assert.notDeepEqual(next, early);
	assert.notEqual(next[0], early[0]);
});

test("seed and step inputs are bounded unsigned 32-bit integers", () => {
	const valid = journeyEncounterRandom({
		mode: "seeded",
		runSeed: MAX_JOURNEY_SEED_VALUE,
		eligibleStep: MAX_JOURNEY_SEED_VALUE,
	});
	assert.ok(valid() >= 0 && valid() < 1);
	for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_JOURNEY_SEED_VALUE + 1]) {
		assert.throws(
			() => journeyEncounterRandom({ mode: "seeded", runSeed: value, eligibleStep: 1 }),
			RangeError,
		);
		assert.throws(
			() => journeyEncounterRandom({ mode: "seeded", runSeed: 1, eligibleStep: value }),
			RangeError,
		);
	}
});

test("standard mode delegates the original random source unchanged", () => {
	const standard = () => 0.42;
	assert.equal(journeyEncounterRandom({ mode: "standard", standard }), standard);
	assert.equal(journeyEncounterRandom({ mode: "standard", standard })(), 0.42);
});
