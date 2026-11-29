import type { RandomSource } from "../rng.ts";

/** Maximum unsigned 32-bit value accepted for replay seeds and step indexes. */
export const MAX_JOURNEY_SEED_VALUE = 0xffff_ffff;

export type JourneyEncounterRandomInput =
	| { mode: "standard"; standard: RandomSource }
	| { mode: "seeded"; runSeed: number; eligibleStep: number };

function requireUint32(value: number, label: string): number {
	if (!Number.isSafeInteger(value) || value < 0 || value > MAX_JOURNEY_SEED_VALUE) {
		throw new RangeError(`${label} must be an integer from 0 to ${MAX_JOURNEY_SEED_VALUE}`);
	}
	return value;
}

/**
 * Resolve the encounter stream for one eligible travel step.
 * Standard mode preserves the caller's source by identity. Seeded mode accepts
 * unsigned 32-bit run seeds and step indexes, so each eligible step has its
 * own reproducible stream independent of menu actions or wall-clock input.
 */
export function journeyEncounterRandom(input: JourneyEncounterRandomInput): RandomSource {
	if (input.mode === "standard") return input.standard;

	const runSeed = requireUint32(input.runSeed, "runSeed");
	const eligibleStep = requireUint32(input.eligibleStep, "eligibleStep");
	// The odd multiplier is invertible modulo 2^32, so each valid step maps to
	// a distinct initial state for a fixed run seed.
	let state = (runSeed + Math.imul(eligibleStep, 0x9e37_79b1)) >>> 0;

	return () => {
		// Mulberry32: deterministic 32-bit output with no external inputs.
		state = (state + 0x6d2b_79f5) >>> 0;
		let value = state;
		value = Math.imul(value ^ (value >>> 15), value | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000;
	};
}
