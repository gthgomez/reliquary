/** Optional, repeatable post-story challenge at Crownpool. */
export interface CrownpoolRematchDef {
	id: string;
	mapId: string;
	requiredFlags: readonly string[];
	foes: readonly { speciesId: string; level: number }[];
	intro: readonly string[];
	rewards: { gold: number; items: Record<string, number> };
	uniqueReward: { id: string; flag: string; items: Record<string, number> };
}

/**
 * The old king returns with a bogslime anchoring its tide. The bogslime can
 * soak a target before the King's heavier Tideburst, so the rematch asks for
 * status cleansing and focused target choice instead of replaying the solo
 * story fight. Its level is authored once; it never scales to party level.
 */
export const CROWNPOOL_REMATCH: CrownpoolRematchDef = {
	id: "crownpool_rematch",
	mapId: "crownpool",
	requiredFlags: ["defeated_slime_king"],
	foes: [
		{ speciesId: "bogslime", level: 18 },
		{ speciesId: "slime_king", level: 18 },
	],
	intro: [
		"The crown's reflection breaks into two ripples.",
		"A Bogslime clouds the water; the Slime King gathers behind it.",
	],
	rewards: { gold: 35, items: { thorn_sigil: 1, panacea: 1 } },
	uniqueReward: {
		id: "crownpool_rematch_relic_sigil",
		flag: "crownpool_rematch_relic_sigil_claimed",
		items: { relic_sigil: 1 },
	},
};
